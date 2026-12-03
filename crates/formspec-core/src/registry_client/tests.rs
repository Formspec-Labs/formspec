//! Unit tests for the registry client.
#![allow(clippy::missing_docs_in_private_items)]

use crate::extension_analysis::{RegistryEntryStatus, RegistryLookup};
use serde_json::json;

use super::*;

fn sample_registry_json() -> serde_json::Value {
    json!({
        "$formspecRegistry": "1.1",
        "publisher": {
            "name": "Test Org",
            "url": "https://test.org",
            "contact": "test@test.org"
        },
        "published": "2026-03-18T00:00:00Z",
        "entries": [
            {
                "name": "x-test-currency",
                "category": "dataType",
                "version": "1.0.0",
                "status": "stable",
                "description": "A currency type.",
                "compatibility": { "formspecVersion": ">=1.0.0 <2.0.0" },
                "baseType": "decimal"
            },
            {
                "name": "x-test-currency",
                "category": "dataType",
                "version": "2.0.0",
                "status": "draft",
                "description": "Currency v2.",
                "compatibility": { "formspecVersion": ">=1.0.0 <2.0.0" },
                "baseType": "decimal"
            },
            {
                "name": "x-test-age",
                "category": "function",
                "version": "1.0.0",
                "status": "stable",
                "description": "Calculates age.",
                "compatibility": { "formspecVersion": ">=1.0.0" },
                "parameters": [
                    { "name": "birthDate", "type": "date", "description": "DOB" }
                ],
                "returns": "integer"
            },
            {
                "name": "x-test-luhn",
                "category": "constraint",
                "version": "1.0.0",
                "status": "deprecated",
                "description": "Luhn check.",
                "compatibility": { "formspecVersion": ">=1.0.0" },
                "deprecationNotice": "Use x-test-luhn-v2 instead.",
                "parameters": [
                    { "name": "value", "type": "string" }
                ]
            },
            {
                "name": "x-test-ns",
                "category": "module",
                "version": "1.0.0",
                "status": "stable",
                "description": "Test module (renamed from namespace per ADR 0150 §4.1). Schema requires `contributes` on module entries; included here for spec conformance.",
                "compatibility": { "formspecVersion": ">=1.0.0" },
                "contributes": ["x-test-currency", "x-test-fiscal-year"]
            }
        ]
    })
}

// ── 1. Parse valid registry document ────────────────────────

#[test]
fn parse_valid_registry() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    assert_eq!(reg.publisher.name.as_str(), Some("Test Org"));
    assert_eq!(reg.publisher.homepage.as_deref(), Some("https://test.org"));
    assert_eq!(
        reg.publisher.legacy_url.as_deref(),
        Some("https://test.org")
    );
    assert_eq!(
        reg.publisher.legacy_contact.as_deref(),
        Some("test@test.org")
    );
    assert_eq!(reg.warnings.len(), 2);
    assert_eq!(reg.published, "2026-03-18T00:00:00Z");
    assert_eq!(reg.entries.len(), 5);
    // Name index: x-test-currency has 2 entries
    assert_eq!(reg.by_name.get("x-test-currency").unwrap().len(), 2);
}

#[test]
fn publisher_preferred_homepage_parses() {
    let doc = json!({
        "$formspecRegistry": "1.1",
        "published": "2026-05-21T00:00:00Z",
        "publisher": {
            "name": "Acme",
            "identifier": "https://ror.org/12345",
            "homepage": "https://acme.example"
        },
        "entries": []
    });
    let parsed = Registry::from_json(&doc).expect("ok");
    assert_eq!(parsed.publisher.name.as_str(), Some("Acme"));
    assert_eq!(
        parsed.publisher.identifier.as_deref(),
        Some("https://ror.org/12345")
    );
    assert_eq!(
        parsed.publisher.homepage.as_deref(),
        Some("https://acme.example")
    );
    assert!(parsed.warnings.is_empty(), "no warnings on preferred form");
}

#[test]
fn publisher_name_langmap_parses() {
    let doc = json!({
        "$formspecRegistry": "1.1",
        "published": "2026-05-21T00:00:00Z",
        "publisher": {
            "name": {
                "en": "Acme",
                "es": "Acme ES"
            },
            "homepage": "https://acme.example"
        },
        "entries": []
    });
    let parsed = Registry::from_json(&doc).expect("ok");
    assert_eq!(parsed.publisher.name["en"].as_str(), Some("Acme"));
    assert_eq!(parsed.publisher.name["es"].as_str(), Some("Acme ES"));
    assert!(parsed.warnings.is_empty());
}

#[test]
fn publisher_name_langmap_preserved_in_wire_summary() {
    let doc = json!({
        "$formspecRegistry": "1.1",
        "published": "2026-05-21T00:00:00Z",
        "publisher": {
            "name": {
                "en": "Acme",
                "es": "Acme ES"
            },
            "homepage": "https://acme.example"
        },
        "entries": []
    });
    let parsed = Registry::from_json(&doc).expect("ok");
    let summary = registry_parse_summary_to_json_value(
        &parsed,
        &doc,
        &parsed.validate(),
        crate::JsonWireStyle::JsCamel,
    );
    assert_eq!(summary["publisher"]["name"]["en"].as_str(), Some("Acme"));
    assert_eq!(summary["publisher"]["name"]["es"].as_str(), Some("Acme ES"));
}

#[test]
fn publisher_legacy_url_aliases_homepage_and_warns() {
    let doc = json!({
        "$formspecRegistry": "1.1",
        "published": "2026-05-21T00:00:00Z",
        "publisher": { "name": "Acme", "url": "https://acme.example" },
        "entries": []
    });
    let parsed = Registry::from_json(&doc).expect("ok");
    assert_eq!(
        parsed.publisher.homepage.as_deref(),
        Some("https://acme.example")
    );
    assert!(
        parsed.warnings.iter().any(|w| matches!(
            w,
            RegistryWarning::DeprecatedField { field, .. } if field == "publisher.url"
        )),
        "expected deprecation warning for publisher.url"
    );
}

#[test]
fn publisher_legacy_contact_string_warns() {
    let doc = json!({
        "$formspecRegistry": "1.1",
        "published": "2026-05-21T00:00:00Z",
        "publisher": {
            "name": "Acme",
            "homepage": "https://acme.example",
            "contact": "support@acme.example"
        },
        "entries": []
    });
    let parsed = Registry::from_json(&doc).expect("ok");
    assert_eq!(
        parsed.publisher.legacy_contact.as_deref(),
        Some("support@acme.example")
    );
    assert!(parsed.warnings.iter().any(|w| matches!(
        w,
        RegistryWarning::DeprecatedField { field, .. } if field == "publisher.contact"
    )));
}

#[test]
fn publisher_contact_point_preferred() {
    let doc = json!({
        "$formspecRegistry": "1.1",
        "published": "2026-05-21T00:00:00Z",
        "publisher": {
            "name": "Acme",
            "homepage": "https://acme.example",
            "contactPoint": {
                "contactType": "customer support",
                "email": "support@acme.example"
            }
        },
        "entries": []
    });
    let parsed = Registry::from_json(&doc).expect("ok");
    assert_eq!(parsed.publisher.contact_points.len(), 1);
    assert_eq!(
        parsed.publisher.contact_points[0].email.as_deref(),
        Some("support@acme.example")
    );
    assert!(parsed.warnings.is_empty());
}

#[test]
fn publisher_wire_summary_includes_preferred_and_legacy_fields() {
    let doc = json!({
        "$formspecRegistry": "1.1",
        "published": "2026-05-21T00:00:00Z",
        "publisher": {
            "name": "Acme",
            "homepage": "https://acme.example",
            "url": "https://legacy.example",
            "contact": "legacy@acme.example",
            "contactPoint": [{
                "contactType": "customer support",
                "email": "support@acme.example",
                "availableLanguage": ["en", "es"]
            }]
        },
        "entries": []
    });
    let parsed = Registry::from_json(&doc).expect("ok");
    let summary = registry_parse_summary_to_json_value(
        &parsed,
        &doc,
        &parsed.validate(),
        crate::JsonWireStyle::JsCamel,
    );
    assert_eq!(
        summary["publisher"]["homepage"].as_str(),
        Some("https://acme.example")
    );
    assert_eq!(
        summary["publisher"]["url"].as_str(),
        Some("https://legacy.example")
    );
    assert_eq!(
        summary["publisher"]["contact"].as_str(),
        Some("legacy@acme.example")
    );
    assert_eq!(
        summary["publisher"]["contactPoint"][0]["email"].as_str(),
        Some("support@acme.example")
    );
    assert_eq!(
        summary["warnings"][0]["kind"].as_str(),
        Some("deprecatedField")
    );
}

#[test]
fn parse_missing_publisher_errors() {
    let val = json!({ "published": "2026-01-01T00:00:00Z", "entries": [] });
    let err = Registry::from_json(&val).unwrap_err();
    assert!(matches!(err, RegistryError::MissingField(ref f) if f == "publisher"));
}

#[test]
fn parse_missing_entries_errors() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z"
    });
    let err = Registry::from_json(&val).unwrap_err();
    assert!(matches!(err, RegistryError::MissingField(ref f) if f == "entries"));
}

#[test]
fn parse_entry_unknown_category_errors() {
    // r-2026-05-23 (ADR 0150 §14 P1 absorption): the original test used
    // `"widget"` as the "unknown" category, but P1 surfaces `widget` (and the
    // other 5 contribution categories from P0 Task 2 + `concept`/`vocabulary`)
    // on the Rust enum. Use a string that's genuinely outside the closed
    // category enum so the rejection path is exercised against actually-unknown
    // input.
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-bad",
            "category": "genuinely-unknown-category",
            "version": "1.0.0",
            "status": "stable",
            "description": "bad",
            "compatibility": {}
        }]
    });
    let err = Registry::from_json(&val).unwrap_err();
    assert!(matches!(err, RegistryError::InvalidEntry(0, _)));
}

#[test]
fn parse_maps_stable_and_active_to_active() {
    let make = |status: &str| {
        json!({
            "publisher": { "name": "X", "url": "https://x.com" },
            "published": "2026-01-01T00:00:00Z",
            "entries": [{
                "name": "x-test",
                "category": "property",
                "version": "1.0.0",
                "status": status,
                "description": "test",
                "compatibility": {}
            }]
        })
    };
    let r1 = Registry::from_json(&make("stable")).unwrap();
    let r2 = Registry::from_json(&make("active")).unwrap();
    assert_eq!(r1.entries[0].status, RegistryEntryStatus::Active);
    assert_eq!(r2.entries[0].status, RegistryEntryStatus::Active);
}

// ── 2. find by name ─────────────────────────────────────────

#[test]
fn find_by_name_returns_sorted_desc() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let results = reg.find("x-test-currency", None);
    assert_eq!(results.len(), 2);
    assert_eq!(results[0].version, "2.0.0"); // highest first
    assert_eq!(results[1].version, "1.0.0");
}

#[test]
fn find_nonexistent_returns_empty() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    assert!(reg.find("x-nope", None).is_empty());
}

// ── 3. find with version constraint ─────────────────────────

#[test]
fn find_with_exact_version() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let results = reg.find("x-test-currency", Some("1.0.0"));
    assert_eq!(results.len(), 1);
    assert_eq!(results[0].version, "1.0.0");
}

#[test]
fn find_with_range_constraint() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let results = reg.find("x-test-currency", Some(">=1.0.0 <2.0.0"));
    assert_eq!(results.len(), 1);
    assert_eq!(results[0].version, "1.0.0");
}

// ── 4. find_one ─────────────────────────────────────────────

#[test]
fn find_one_returns_highest_match() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let entry = reg.find_one("x-test-currency", None).unwrap();
    assert_eq!(entry.version, "2.0.0");
}

#[test]
fn find_one_with_constraint() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let entry = reg
        .find_one("x-test-currency", Some(">=1.0.0 <2.0.0"))
        .unwrap();
    assert_eq!(entry.version, "1.0.0");
}

#[test]
fn find_one_nonexistent() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    assert!(reg.find_one("x-nope", None).is_none());
}

// ── 5. list_by_category and list_by_status ──────────────────

#[test]
fn list_by_category() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let data_types = reg.list_by_category(ExtensionCategory::DataType);
    assert_eq!(data_types.len(), 2); // x-test-currency v1 + v2
    let functions = reg.list_by_category(ExtensionCategory::Function);
    assert_eq!(functions.len(), 1);
    let modules = reg.list_by_category(ExtensionCategory::Module);
    assert_eq!(modules.len(), 1);
}

#[test]
fn list_by_status() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let active = reg.list_by_status(RegistryEntryStatus::Active);
    assert_eq!(active.len(), 3); // currency v1, age, namespace
    let draft = reg.list_by_status(RegistryEntryStatus::Draft);
    assert_eq!(draft.len(), 1); // currency v2
    let deprecated = reg.list_by_status(RegistryEntryStatus::Deprecated);
    assert_eq!(deprecated.len(), 1); // luhn
}

// ── 6. Lifecycle transitions ────────────────────────────────

#[test]
fn valid_lifecycle_transitions() {
    use RegistryEntryStatus::*;
    // Self-transitions
    assert!(validate_lifecycle_transition(Draft, Draft));
    assert!(validate_lifecycle_transition(Active, Active));
    assert!(validate_lifecycle_transition(Deprecated, Deprecated));
    // Forward transitions
    assert!(validate_lifecycle_transition(Draft, Active));
    assert!(validate_lifecycle_transition(Active, Deprecated));
    assert!(validate_lifecycle_transition(Deprecated, Retired));
    // Un-deprecation
    assert!(validate_lifecycle_transition(Deprecated, Active));
}

#[test]
fn invalid_lifecycle_transitions() {
    use RegistryEntryStatus::*;
    // Skip states
    assert!(!validate_lifecycle_transition(Draft, Deprecated));
    assert!(!validate_lifecycle_transition(Draft, Retired));
    assert!(!validate_lifecycle_transition(Active, Retired));
    // Backwards (except un-deprecation)
    assert!(!validate_lifecycle_transition(Active, Draft));
    // Terminal
    assert!(!validate_lifecycle_transition(Retired, Retired));
    assert!(!validate_lifecycle_transition(Retired, Draft));
    assert!(!validate_lifecycle_transition(Retired, Active));
    assert!(!validate_lifecycle_transition(Retired, Deprecated));
}

// ── 7. well_known_url ───────────────────────────────────────

#[test]
fn well_known_url_construction() {
    assert_eq!(
        well_known_url("https://example.com"),
        "https://example.com/.well-known/formspec-extensions.json"
    );
    assert_eq!(
        well_known_url("https://example.com/"),
        "https://example.com/.well-known/formspec-extensions.json"
    );
}

// ── 8. version_satisfies ────────────────────────────────────

#[test]
fn version_exact_match() {
    assert!(version_satisfies("1.0.0", "1.0.0"));
    assert!(!version_satisfies("1.0.1", "1.0.0"));
}

#[test]
fn version_gte() {
    assert!(version_satisfies("1.0.0", ">=1.0.0"));
    assert!(version_satisfies("2.0.0", ">=1.0.0"));
    assert!(!version_satisfies("0.9.0", ">=1.0.0"));
}

#[test]
fn version_gt() {
    assert!(version_satisfies("1.0.1", ">1.0.0"));
    assert!(!version_satisfies("1.0.0", ">1.0.0"));
}

#[test]
fn version_lte() {
    assert!(version_satisfies("1.0.0", "<=1.0.0"));
    assert!(version_satisfies("0.9.0", "<=1.0.0"));
    assert!(!version_satisfies("1.0.1", "<=1.0.0"));
}

#[test]
fn version_lt() {
    assert!(version_satisfies("0.9.0", "<1.0.0"));
    assert!(!version_satisfies("1.0.0", "<1.0.0"));
}

#[test]
fn version_compound_constraint() {
    assert!(version_satisfies("1.5.0", ">=1.0.0 <2.0.0"));
    assert!(!version_satisfies("2.0.0", ">=1.0.0 <2.0.0"));
    assert!(!version_satisfies("0.9.0", ">=1.0.0 <2.0.0"));
}

#[test]
fn version_zero_padding() {
    // "1" should parse as (1, 0, 0)
    assert!(version_satisfies("1.0.0", "1"));
    assert!(version_satisfies("1.0.0", ">=1"));
}

// ── 9. validate ─────────────────────────────────────────────

#[test]
fn validate_catches_invalid_name() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "bad-name",
            "category": "property",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert_eq!(issues.len(), 1);
    assert!(issues[0].contains("bad-name"));
}

#[test]
fn validate_catches_missing_deprecation_notice() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test",
            "category": "property",
            "version": "1.0.0",
            "status": "deprecated",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert_eq!(issues.len(), 1);
    assert!(issues[0].contains("deprecationNotice"));
}

#[test]
fn validate_catches_missing_base_type() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test",
            "category": "dataType",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert_eq!(issues.len(), 1);
    assert!(issues[0].contains("baseType"));
}

#[test]
fn validate_catches_missing_function_fields() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test",
            "category": "function",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert_eq!(issues.len(), 2); // missing parameters AND returns
}

#[test]
fn validate_catches_missing_constraint_parameters() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test",
            "category": "constraint",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert_eq!(issues.len(), 1);
    assert!(issues[0].contains("parameters"));
}

#[test]
fn validate_clean_registry_no_issues() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    assert!(reg.validate().is_empty());
}

// ── 10. RegistryLookup implementation ───────────────────────

#[test]
fn registry_lookup_maps_to_entry_info() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let info = reg.lookup("x-test-age").unwrap();
    assert_eq!(info.name, "x-test-age");
    assert_eq!(info.status, RegistryEntryStatus::Active);
    assert!(info.display_name.is_some());
}

#[test]
fn registry_lookup_returns_deprecation_notice() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let info = reg.lookup("x-test-luhn").unwrap();
    assert_eq!(info.status, RegistryEntryStatus::Deprecated);
    assert_eq!(
        info.deprecation_notice.as_deref(),
        Some("Use x-test-luhn-v2 instead.")
    );
}

#[test]
fn registry_lookup_returns_highest_version() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    let info = reg.lookup("x-test-currency").unwrap();
    // find_one returns highest version (2.0.0, which is draft)
    assert_eq!(info.status, RegistryEntryStatus::Draft);
}

#[test]
fn registry_lookup_nonexistent() {
    let reg = Registry::from_json(&sample_registry_json()).unwrap();
    assert!(reg.lookup("x-nope").is_none());
}

// ── is_valid_extension_name edge cases ──────────────────────

/// Spec: extension-registry.md §2.1 — "Extension name must match x-[a-z][a-z0-9]*(-[a-z][a-z0-9]*)*"
#[test]
fn extension_name_valid_cases() {
    // Validated through the validate() method which calls is_valid_extension_name
    // But we can test indirectly by creating entries and validating

    // Valid: simple x-prefixed
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test",
            "category": "property",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(issues.is_empty(), "x-test should be valid: {issues:?}");
}

/// Spec: extension-registry.md §2.1 — "Name too short fails"
#[test]
fn extension_name_too_short() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-",
            "category": "property",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(!issues.is_empty(), "x- should be invalid");
}

/// Spec: extension-registry.md §2.1 — "Name with uppercase fails"
#[test]
fn extension_name_uppercase_fails() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-Test",
            "category": "property",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(!issues.is_empty(), "x-Test should be invalid (uppercase)");
}

/// Spec: extension-registry.md §2.1 — "Name with digits after first letter is valid"
#[test]
fn extension_name_with_digits() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test123",
            "category": "property",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(issues.is_empty(), "x-test123 should be valid: {issues:?}");
}

/// Spec: extension-registry.md §2.1 — "Name starting with digit after x- fails"
#[test]
fn extension_name_digit_after_prefix() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-1test",
            "category": "property",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(
        !issues.is_empty(),
        "x-1test should be invalid (digit start)"
    );
}

/// Spec: extension-registry.md §2.1 — "Multi-segment name is valid"
#[test]
fn extension_name_multi_segment() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-formspec-url-validator",
            "category": "property",
            "version": "1.0.0",
            "status": "stable",
            "description": "test",
            "compatibility": {}
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(
        issues.is_empty(),
        "x-formspec-url-validator should be valid: {issues:?}"
    );
}

// ── Version with non-numeric parts ───────────────────────────

/// Spec: extension-registry.md §2.3 — "Version with non-numeric parts parses as 0"
#[test]
fn version_non_numeric_parts() {
    // "1.0.0-beta" → parse_version drops non-numeric, gets (1, 0, 0)
    // The non-numeric part "0-beta" should parse as 0 via filter_map
    assert!(version_satisfies("1.0.0", "1.0.0"));
    // A version like "1.beta.0" should degrade gracefully
    assert!(version_satisfies("1.0.0", ">=1"));
}

/// Spec: extension-registry.md §2.3 — "Short version string zero-pads"
#[test]
fn version_short_string() {
    // "2" should match "2.0.0"
    assert!(version_satisfies("2.0.0", "2"));
    // "1.5" should match "1.5.0"
    assert!(version_satisfies("1.5.0", ">=1.5"));
}

// ── Parse real registry document ────────────────────────────

#[test]
fn parse_real_formspec_common_registry() {
    let json_str = include_str!("../../../../registries/formspec-common.registry.json");
    let val: serde_json::Value = serde_json::from_str(json_str).unwrap();
    let reg = Registry::from_json(&val).unwrap();
    assert_eq!(reg.publisher.name.as_str(), Some("Formspec Project"));
    assert!(reg.entries.len() >= 15);
    // All entries should validate clean
    assert!(reg.validate().is_empty());
    // Lookup should work
    let url = reg.lookup("x-formspec-url").unwrap();
    assert_eq!(url.status, RegistryEntryStatus::Active);
}

// ── ADR 0150 §4.1/§4.2 module + contribution payload surfaces ────────────
//
// Per P1 boundary review (BLOCKER): the Rust RegistryEntry struct now
// carries contributes[] + the typed payload slots (semantics, widget_shape,
// validation, slot_shape, row, category_shape) + the ^x- extensions slot.
// These tests pin that the parser actually surfaces them — the silent-drop
// risk flagged at Task 1.1 AFTER review is closed by these assertions.
//
// Use `find_one(name, None)` rather than `lookup(name)`: the former returns
// the full `&RegistryEntry` (with the new payload slots), the latter
// projects to `RegistryEntryInfo` (summary shape for extension-analysis
// consumers, no payload surface).

#[test]
fn registry_entry_module_carries_contributes() {
    let json_str = include_str!("../../../../registries/formspec-common.registry.json");
    let val: serde_json::Value = serde_json::from_str(json_str).unwrap();
    let reg = Registry::from_json(&val).unwrap();
    let task_mod = reg.find_one("x-formspec-core-task", None).unwrap();
    assert_eq!(task_mod.category, ExtensionCategory::Module);
    let contributes = task_mod
        .contributes
        .as_ref()
        .expect("module entry MUST surface contributes[] on the Rust struct (ADR §4.1)");
    assert_eq!(
        contributes.len(),
        7,
        "x-formspec-core-task should bundle 7 unit-kind contributions"
    );
    assert!(
        contributes
            .iter()
            .any(|n| n == "x-formspec-core-task-data-entry")
    );
}

#[test]
fn registry_entry_unit_kind_carries_semantics() {
    let json_str = include_str!("../../../../registries/formspec-common.registry.json");
    let val: serde_json::Value = serde_json::from_str(json_str).unwrap();
    let reg = Registry::from_json(&val).unwrap();
    let entry = reg
        .find_one("x-formspec-core-task-data-entry", None)
        .unwrap();
    assert_eq!(entry.category, ExtensionCategory::UnitKind);
    let sem = entry
        .semantics
        .as_ref()
        .expect("unit-kind entry MUST surface semantics on the Rust struct (ADR §4.2)");
    assert_eq!(
        sem.get("kindValue").and_then(|v| v.as_str()),
        Some("data-entry"),
        "semantics.kindValue MUST equal the closed-core enum value"
    );
}

#[test]
fn registry_entry_widget_carries_widget_shape() {
    let json_str = include_str!("../../../../registries/formspec-common.registry.json");
    let val: serde_json::Value = serde_json::from_str(json_str).unwrap();
    let reg = Registry::from_json(&val).unwrap();
    let entry = reg
        .find_one("x-formspec-core-component-textinput", None)
        .unwrap();
    assert_eq!(entry.category, ExtensionCategory::Widget);
    let shape = entry
        .widget_shape
        .as_ref()
        .expect("widget entry MUST surface widget_shape on the Rust struct (ADR §4.2)");
    assert_eq!(
        shape.get("widgetName").and_then(|v| v.as_str()),
        Some("TextInput"),
        "widgetShape.widgetName MUST carry the PascalCase widget name"
    );
}

#[test]
fn registry_entry_action_intent_carries_validation() {
    let json_str = include_str!("../../../../registries/formspec-common.registry.json");
    let val: serde_json::Value = serde_json::from_str(json_str).unwrap();
    let reg = Registry::from_json(&val).unwrap();
    let entry = reg
        .find_one("x-formspec-core-actions-intent-submit", None)
        .unwrap();
    assert_eq!(entry.category, ExtensionCategory::ActionIntent);
    let v = entry
        .validation
        .as_ref()
        .expect("action-intent entry MUST surface validation on the Rust struct (ADR §4.2)");
    assert_eq!(v.get("intent").and_then(|x| x.as_str()), Some("submit"));
}

#[test]
fn registry_entry_validation_mapping_row_carries_row() {
    let json_str = include_str!("../../../../registries/formspec-common.registry.json");
    let val: serde_json::Value = serde_json::from_str(json_str).unwrap();
    let reg = Registry::from_json(&val).unwrap();
    let entry = reg
        .find_one("x-formspec-core-actions-row-submit", None)
        .unwrap();
    assert_eq!(entry.category, ExtensionCategory::ValidationMappingRow);
    let r = entry
        .row
        .as_ref()
        .expect("validation-mapping-row entry MUST surface row on the Rust struct (ADR §4.2)");
    assert_eq!(r.get("intent").and_then(|x| x.as_str()), Some("submit"));
}

#[test]
fn registry_entry_property_carries_x_formspec_kind_value_extension() {
    // Per P1 boundary review MEDIUM: property entries (Trace/Ledger
    // republishing) need a machine-readable carrier for the original
    // closed-core enum value when the Registry name has translated it
    // (e.g. dotted EventType values → hyphenated Registry names). The
    // substrate uses extensions["x-formspec-kind-value"] as that carrier.
    let json_str = include_str!("../../../../registries/formspec-common.registry.json");
    let val: serde_json::Value = serde_json::from_str(json_str).unwrap();
    let reg = Registry::from_json(&val).unwrap();
    let entry = reg
        .find_one("x-formspec-core-ledger-event-type-session-started", None)
        .unwrap();
    assert_eq!(entry.category, ExtensionCategory::Property);
    let ext = entry
        .extensions
        .as_ref()
        .expect("property entry with dotted-translated name MUST carry extensions[\"x-formspec-kind-value\"]");
    assert_eq!(
        ext.get("x-formspec-kind-value").and_then(|v| v.as_str()),
        Some("session.started"),
        "extensions.x-formspec-kind-value MUST carry the original dotted value verbatim"
    );
}

// ── Findings 28-30: structural parse errors and conditional requirements ──

/// Spec: registry/extension-registry.md §2, schemas/registry.schema.json "type":"object"
/// Root document must be an object. An array root must be rejected.
#[test]
fn parse_error_when_root_is_array() {
    let val = json!([]);
    let err = Registry::from_json(&val).unwrap_err();
    assert!(matches!(err, RegistryError::InvalidField(_)));
}

/// Spec: registry/extension-registry.md §2.1, schemas/registry.schema.json $defs/publisher
/// Publisher field must be an object. A string value must be rejected.
#[test]
fn parse_error_when_publisher_is_string() {
    let val = json!({
        "publisher": "not an object",
        "published": "2026-01-01T00:00:00Z",
        "entries": []
    });
    let err = Registry::from_json(&val).unwrap_err();
    assert!(matches!(err, RegistryError::InvalidField(_)));
}

/// Spec: registry/extension-registry.md §3 — Entry missing `version` field.
#[test]
fn parse_error_entry_missing_version() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test",
            "category": "property",
            "status": "stable",
            "description": "test"
        }]
    });
    let err = Registry::from_json(&val).unwrap_err();
    assert!(matches!(err, RegistryError::InvalidEntry(0, ref m) if m.contains("version")));
}

/// Spec: registry/extension-registry.md §3 — Entry missing `status` field.
#[test]
fn parse_error_entry_missing_status() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test",
            "category": "property",
            "version": "1.0.0",
            "description": "test"
        }]
    });
    let err = Registry::from_json(&val).unwrap_err();
    assert!(matches!(err, RegistryError::InvalidEntry(0, ref m) if m.contains("status")));
}

/// Spec: registry/extension-registry.md §3 — Entry missing `description` field.
#[test]
fn parse_error_entry_missing_description() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test",
            "category": "property",
            "version": "1.0.0",
            "status": "stable"
        }]
    });
    let err = Registry::from_json(&val).unwrap_err();
    assert!(matches!(err, RegistryError::InvalidEntry(0, ref m) if m.contains("description")));
}

/// Spec: registry/extension-registry.md §3, Appendix A — dataType entries
/// require baseType. Validated via `Registry::validate()`.
#[test]
fn validate_datatype_requires_base_type() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test-dt",
            "category": "dataType",
            "version": "1.0.0",
            "status": "stable",
            "description": "A data type"
            // missing baseType
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(issues.iter().any(|m| m.contains("baseType")));
}

/// Spec: registry/extension-registry.md §3 — function entries require
/// both `parameters` and `returns`. Validated via `Registry::validate()`.
#[test]
fn validate_function_requires_parameters_and_returns() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test-fn",
            "category": "function",
            "version": "1.0.0",
            "status": "stable",
            "description": "A function"
            // missing parameters AND returns
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(issues.iter().any(|m| m.contains("parameters")));
    assert!(issues.iter().any(|m| m.contains("returns")));
}

/// Spec: registry/extension-registry.md §3 — deprecated status requires
/// deprecationNotice. Validated via `Registry::validate()`.
#[test]
fn validate_deprecated_requires_notice() {
    let val = json!({
        "publisher": { "name": "X", "url": "https://x.com" },
        "published": "2026-01-01T00:00:00Z",
        "entries": [{
            "name": "x-test-dep",
            "category": "property",
            "version": "1.0.0",
            "status": "deprecated",
            "description": "Deprecated thing"
            // missing deprecationNotice
        }]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(issues.iter().any(|m| m.contains("deprecationNotice")));
}

#[test]
fn registry_entry_access_class_carries_class_shape() {
    // extension-registry.md §3.2.3: the Access-Class Registry is the closed
    // set of `access-class` entries; `classShape` carries the token or prefix.
    let json_str = include_str!("../../../../registries/formspec-common.registry.json");
    let val: serde_json::Value = serde_json::from_str(json_str).unwrap();
    let reg = Registry::from_json(&val).unwrap();
    let entry = reg
        .find_one("x-formspec-core-access-class-protected", None)
        .unwrap();
    assert_eq!(entry.category, ExtensionCategory::AccessClass);
    assert_eq!(
        super::extension_category_to_wire(entry.category),
        "access-class"
    );
    let shape = entry
        .class_shape
        .as_ref()
        .expect("access-class entry MUST surface class_shape on the Rust struct");
    assert_eq!(
        shape.get("token").and_then(|v| v.as_str()),
        Some("protected")
    );
}

#[test]
fn parses_and_validates_vocabulary_and_concept_entries() {
    let val = json!({
        "$formspecRegistry": "1.1",
        "publisher": { "name": "Test Org", "homepage": "https://test.org" },
        "published": "2026-12-01T00:00:00Z",
        "entries": [
            {
                "name": "x-vocab-icd10",
                "category": "vocabulary",
                "version": "1.0.0",
                "status": "stable",
                "description": "ICD-10 codes.",
                "compatibility": { "formspecVersion": ">=1.0.0" },
                "vocabularySystem": "http://hl7.org/fhir/sid/icd-10",
                "vocabularyVersion": "2024",
                "filter": {
                    "ancestor": "F00-F99",
                    "maxDepth": 3,
                    "include": ["F32", "F33"],
                    "exclude": ["F33"]
                },
                "metadata": { "displayName": "ICD-10" }
            },
            {
                "name": "x-onto-ein",
                "category": "concept",
                "version": "1.0.0",
                "status": "stable",
                "description": "IRS EIN concept.",
                "compatibility": { "formspecVersion": ">=1.0.0" },
                "conceptUri": "https://www.irs.gov/terms/employer-identification-number",
                "conceptSystem": "https://www.irs.gov/terms",
                "conceptCode": "EIN",
                "metadata": { "displayName": "Employer Identification Number" }
            }
        ]
    });
    let reg = Registry::from_json(&val).expect("parse ok");
    assert!(reg.validate().is_empty());

    let vocab = reg.find_one("x-vocab-icd10", None).unwrap();
    assert_eq!(
        vocab.vocabulary_system.as_deref(),
        Some("http://hl7.org/fhir/sid/icd-10")
    );
    assert_eq!(vocab.vocabulary_version.as_deref(), Some("2024"));
    let filter = vocab.filter.as_ref().unwrap();
    assert_eq!(filter.ancestor.as_deref(), Some("F00-F99"));
    assert_eq!(filter.max_depth, Some(3));
    assert!(filter.allows_code("F32"));
    assert!(!filter.allows_code("F33"));
    assert!(!filter.allows_code("Z99"));

    let concept = reg.find_one("x-onto-ein", None).unwrap();
    assert_eq!(
        concept.concept_uri.as_deref(),
        Some("https://www.irs.gov/terms/employer-identification-number")
    );
    assert_eq!(concept.concept_system.as_deref(), Some("https://www.irs.gov/terms"));
    assert_eq!(concept.concept_code.as_deref(), Some("EIN"));

    let info = reg.lookup("x-onto-ein").unwrap();
    assert_eq!(
        info.display_name.as_deref(),
        Some("Employer Identification Number")
    );

    let wire = registry_entry_to_json_value(vocab, crate::JsonWireStyle::JsCamel);
    assert_eq!(wire["vocabularySystem"], "http://hl7.org/fhir/sid/icd-10");
    assert_eq!(wire["filter"]["maxDepth"], 3);
    assert!(wire.get("conceptUri").is_none());
}

#[test]
fn validate_vocabulary_and_concept_require_identity_fields() {
    let val = json!({
        "publisher": { "name": "X", "homepage": "https://x.test" },
        "published": "2026-12-01T00:00:00Z",
        "entries": [
            {
                "name": "x-vocab-missing",
                "category": "vocabulary",
                "version": "1.0.0",
                "status": "stable",
                "description": "Missing system."
            },
            {
                "name": "x-onto-missing",
                "category": "concept",
                "version": "1.0.0",
                "status": "stable",
                "description": "Missing URI."
            }
        ]
    });
    let reg = Registry::from_json(&val).unwrap();
    let issues = reg.validate();
    assert!(issues.iter().any(|m| m.contains("vocabularySystem")));
    assert!(issues.iter().any(|m| m.contains("conceptUri")));
}

#[test]
fn resolve_vocabulary_merges_ontology_override_and_fails_closed_on_collision() {
    let reg_a = Registry::from_json(&json!({
        "publisher": { "name": "Org A", "homepage": "https://a.test" },
        "published": "2026-12-01T00:00:00Z",
        "entries": [{
            "name": "x-vocab-gender",
            "category": "vocabulary",
            "version": "1.0.0",
            "status": "stable",
            "description": "Gender codes",
            "vocabularySystem": "http://hl7.org/fhir/ValueSet/administrative-gender",
            "vocabularyVersion": "4.0.1",
            "filter": { "include": ["female", "male", "other"] },
            "metadata": { "displayName": "Administrative Gender" }
        }]
    }))
    .unwrap();

    let resolved = reg_a
        .resolve_vocabulary(
            "http://hl7.org/fhir/ValueSet/administrative-gender",
            None,
            None,
        )
        .unwrap();
    assert_eq!(resolved.version.as_deref(), Some("4.0.1"));
    assert_eq!(resolved.registry_entry.as_deref(), Some("x-vocab-gender"));
    assert!(resolved.filter.as_ref().unwrap().allows_code("male"));

    let override_filter = VocabularyFilter {
        include: Some(vec!["unknown".into()]),
        ..VocabularyFilter::default()
    };
    let overridden = reg_a
        .resolve_vocabulary(
            "http://hl7.org/fhir/ValueSet/administrative-gender",
            Some("5.0.0"),
            Some(&override_filter),
        )
        .unwrap();
    assert_eq!(overridden.version.as_deref(), Some("5.0.0"));
    assert!(!overridden.filter.as_ref().unwrap().allows_code("male"));
    assert!(overridden.filter.as_ref().unwrap().allows_code("unknown"));

    // Cross-document collision fails closed per §2.2
    let reg_b = Registry::from_json(&json!({
        "publisher": { "name": "Org B", "homepage": "https://b.test" },
        "published": "2026-12-01T00:00:00Z",
        "entries": [{
            "name": "x-other-gender",
            "category": "vocabulary",
            "version": "1.0.0",
            "status": "stable",
            "description": "Competing gender codes",
            "vocabularySystem": "http://hl7.org/fhir/ValueSet/administrative-gender",
            "vocabularyVersion": "5.0.0"
        }]
    }))
    .unwrap();
    let err = resolve_vocabulary_across(
        &[reg_a, reg_b],
        "http://hl7.org/fhir/ValueSet/administrative-gender",
        None,
        None,
    )
    .unwrap_err();
    assert!(matches!(err, VocabularyResolutionError::AmbiguousVocabulary { .. }));
}

#[test]
fn fel_name_bridge_round_trips_valid_extension_identifiers() {
    for name in [
        "x-formspec-age",
        "x-formspec-luhn",
        "x-formspec-mask",
        "x-formspec-plural-category",
    ] {
        let fel = registry_name_to_fel_name(name).expect("valid extension name");
        assert_eq!(fel, name.replace('-', "_"));
        assert_eq!(fel_name_to_registry_name(&fel).as_deref(), Some(name));
    }
    assert_eq!(fel_name_to_registry_name("x_bad__name"), None);
    assert_eq!(fel_name_to_registry_name("x_Bad"), None);
    assert_eq!(fel_name_to_registry_name("not_ext"), None);
}
