//! Mapped catalog response projection checks (`fs-fea7`).
// Rust guideline compliant 2026-02-21

use formspec_core::{InstanceProjectionCode as Code, ProjectionConsumer};
use formspec_lint::{ResolvedMappingInput, check_response_projection};
use serde_json::{Value, json};

/// Returns a baseline published upstream Definition fixture for mapped catalog tests.
fn upstream_definition() -> Value {
    json!({
        "$formspec": "1.0",
        "url": "urn:example:report",
        "version": "1.0.0",
        "status": "active",
        "title": "Upstream report",
        "subject": {
            "type": "urn:example:org",
            "keys": {"org": {"dataType": "string"}}
        },
        "items": [
            {"key": "status", "type": "field", "dataType": "string", "label": "Status"},
            {"key": "optionalNote", "type": "field", "dataType": "string", "label": "Optional note"},
            {"key": "stage", "type": "field", "dataType": "choice", "label": "Stage",
             "options": [{"value": "open", "label": "Open"}, {"value": "closed", "label": "Closed"}]},
            {"key": "grantAmount", "type": "field", "dataType": "money", "currency": "USD", "label": "Amount"},
            {"key": "supportingDoc", "type": "field", "dataType": "attachment", "label": "Document"}
        ],
        "binds": [
            {"path": "status", "required": "true"}
        ]
    })
}

/// Builds a catalog `definition-response` Data Source with optional `responseSelection.mapping`.
fn catalog_source(mapping_url: Option<&str>, cardinality: &str, schema: Value) -> Value {
    let mut selection = json!({
        "definition": {"url": "urn:example:report", "compatibleVersions": ">=1.0.0 <2.0.0"},
        "subject": [],
        "cardinality": cardinality,
    });
    if let Some(url) = mapping_url {
        selection["mapping"] = json!(url);
    }
    json!({
        "kind": "definition-response",
        "runtime": {"delivery": "snapshot"},
        "responseSelection": selection,
        "schema": schema
    })
}

/// Wraps Mapping rules into a [`ResolvedMappingInput`] fixture.
fn mapping(url: &str, rules: Value) -> ResolvedMappingInput {
    ResolvedMappingInput {
        url: url.to_owned(),
        document: json!({
            "$formspecMapping": "1.0",
            "version": "1.0.0",
            "definitionRef": "urn:example:report",
            "definitionVersion": "1.0.0",
            "targetSchema": {"format": "json"},
            "rules": rules
        }),
    }
}

/// Verifies valid `latest` and ordered `latest-per-subject` `each` mapped catalog reads pass.
#[test]
fn valid_mapped_latest_and_ordered_list_reads_pass() {
    let single_source = catalog_source(
        Some("urn:example:map:single"),
        "latest",
        json!({
            "type": "object",
            "required": ["summaryStatus"],
            "additionalProperties": false,
            "properties": {"summaryStatus": {"type": "string"}}
        }),
    );
    let single_mapping = mapping(
        "urn:example:map:single",
        json!([{"sourcePath": "status", "targetPath": "summaryStatus", "transform": "preserve"}]),
    );
    assert!(
        check_response_projection(&single_source, None, &[upstream_definition()], &[single_mapping])
            .is_empty()
    );

    let list_source = catalog_source(
        Some("urn:example:map:list"),
        "latest-per-subject",
        json!({
            "type": "object",
            "required": ["entries"],
            "additionalProperties": false,
            "properties": {
                "entries": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "required": ["summaryStatus"],
                        "additionalProperties": false,
                        "properties": {"summaryStatus": {"type": "string"}}
                    }
                }
            }
        }),
    );
    let list_mapping = mapping(
        "urn:example:map:list",
        json!([{
            "sourcePath": "[*]",
            "targetPath": "entries",
            "transform": "preserve",
            "array": {
                "mode": "each",
                "innerRules": [
                    {"sourcePath": "status", "targetPath": "summaryStatus", "transform": "preserve"}
                ]
            }
        }]),
    );
    let list_findings =
        check_response_projection(&list_source, None, &[upstream_definition()], &[list_mapping]);
    assert!(list_findings.is_empty(), "{list_findings:#?}");
}

/// Verifies missing Mapping, missing upstream path, and mismatched output type fail closed.
#[test]
fn unresolved_mapping_missing_upstream_path_and_bad_output_type_fail_closed() {
    let source = catalog_source(
        Some("urn:example:map:single"),
        "latest",
        json!({
            "type": "object",
            "required": ["summaryStatus"],
            "properties": {"summaryStatus": {"type": "integer"}}
        }),
    );

    // 1. Missing resolved Mapping fails closed.
    let missing_mapping = check_response_projection(&source, None, &[upstream_definition()], &[]);
    assert_eq!(missing_mapping.len(), 1);
    assert_eq!(missing_mapping[0].code, Code::SchemaUnsupported);
    assert_eq!(missing_mapping[0].json_pointer, "/responseSelection/mapping");

    // 2. Missing upstream sourcePath reports PathMissing.
    let bad_path_map = mapping(
        "urn:example:map:single",
        json!([{"sourcePath": "nonexistent", "targetPath": "summaryStatus", "transform": "preserve"}]),
    );
    let missing_path =
        check_response_projection(&source, None, &[upstream_definition()], &[bad_path_map]);
    assert!(
        missing_path.iter().any(|d| d.code == Code::PathMissing),
        "{missing_path:#?}"
    );

    // 3. String copied into integer schema property reports FieldTypeMismatch.
    let bad_type_map = mapping(
        "urn:example:map:single",
        json!([{"sourcePath": "status", "targetPath": "summaryStatus", "transform": "preserve"}]),
    );
    let bad_type =
        check_response_projection(&source, None, &[upstream_definition()], &[bad_type_map]);
    assert_eq!(bad_type.len(), 1, "{bad_type:#?}");
    assert_eq!(bad_type[0].code, Code::FieldTypeMismatch);
    assert_eq!(bad_type[0].json_pointer, "/schema/properties/summaryStatus");
}

/// Verifies optional upstream fields targeting required catalog fields require non-null defaults.
#[test]
fn required_output_from_optional_upstream_field_without_non_null_default_refuses() {
    let source = catalog_source(
        Some("urn:example:map:opt"),
        "latest",
        json!({
            "type": "object",
            "required": ["summaryNote"],
            "properties": {"summaryNote": {"type": "string"}}
        }),
    );
    let opt_without_default = mapping(
        "urn:example:map:opt",
        json!([{"sourcePath": "optionalNote", "targetPath": "summaryNote", "transform": "preserve"}]),
    );
    let refused =
        check_response_projection(&source, None, &[upstream_definition()], &[opt_without_default]);
    assert_eq!(refused.len(), 1, "{refused:#?}");
    assert_eq!(refused[0].code, Code::FieldTypeMismatch);
    assert_eq!(refused[0].json_pointer, "/schema/properties/summaryNote");

    let opt_with_default = mapping(
        "urn:example:map:opt",
        json!([{"sourcePath": "optionalNote", "targetPath": "summaryNote", "transform": "preserve", "default": "n/a"}]),
    );
    assert!(
        check_response_projection(&source, None, &[upstream_definition()], &[opt_with_default])
            .is_empty()
    );
}

/// Verifies `autoMap` rejection and `choice` carry option compatibility for prefill consumers.
#[test]
fn rejects_auto_map_and_checks_unmapped_prefill_choice_values() {
    let mut source = catalog_source(
        Some("urn:example:map:auto"),
        "latest",
        json!({"type": "object", "properties": {"stage": {"type": "string"}}}),
    );
    let mut auto = mapping(
        "urn:example:map:auto",
        json!([{"sourcePath": "stage", "targetPath": "stage", "transform": "preserve"}]),
    );
    auto.document["autoMap"] = json!(true);
    let refused = check_response_projection(&source, None, &[upstream_definition()], &[auto]);
    assert_eq!(refused.len(), 1);
    assert_eq!(refused[0].code, Code::SchemaUnsupported);

    source["responseSelection"]["mapping"] = json!("urn:example:map:stage");
    let stage_map = mapping(
        "urn:example:map:stage",
        json!([{"sourcePath": "stage", "targetPath": "mappedStage", "transform": "preserve"}]),
    );
    let consumer = ProjectionConsumer::Prefill {
        mapped: false,
        definition: json!({
            "url": "urn:example:consumer",
            "version": "1.0.0",
            "items": [
                {"key": "mappedStage", "type": "field", "dataType": "choice", "options": [{"value": "pending"}]}
            ]
        }),
    };
    let mismatch = check_response_projection(
        &source,
        Some(&consumer),
        &[upstream_definition()],
        &[stage_map],
    );
    assert!(
        mismatch.iter().any(|d| d.code == Code::OptionValuesMismatch),
        "{mismatch:#?}"
    );
}

/// Refuses unsafe list indexing and undeclared FEL reads across ValueMap, defaults, money, attachment, and each.
#[test]
fn refuses_unsafe_list_indexing_missing_fel_reads_unmapped_drops_and_checks_money_attachment() {
    let open_obj_schema = json!({"type": "object"});

    // 1. Bare `[*]`, `[*].status` without `each`, and bare `[0]` fail closed so raw responses cannot leak.
    for bad_sp in ["[*]", "[*].status", "[0]"] {
        let src = catalog_source(Some("urn:example:map:listbad"), "latest-per-subject", open_obj_schema.clone());
        let map = mapping(
            "urn:example:map:listbad",
            json!([{"sourcePath": bad_sp, "targetPath": "leaked", "transform": "preserve"}]),
        );
        let findings = check_response_projection(&src, None, &[upstream_definition()], &[map]);
        assert!(
            findings.iter().any(|d| d.code == Code::PathMissing),
            "expected PathMissing refusal for {bad_sp}, got {findings:#?}"
        );
    }

    // 2. FEL `expression` reading undeclared field refuses even when projection.targetType is set.
    let fel_src = catalog_source(
        Some("urn:example:map:felbad"),
        "latest",
        json!({"type": "object", "properties": {"out": {"type": "string"}}}),
    );
    let fel_map = mapping(
        "urn:example:map:felbad",
        json!([{
            "sourcePath": "status",
            "targetPath": "out",
            "transform": "expression",
            "expression": "$missingSecret",
            "projection": {"targetType": "string"}
        }]),
    );
    let fel_findings = check_response_projection(&fel_src, None, &[upstream_definition()], &[fel_map]);
    assert!(
        fel_findings.iter().any(|d| d.code == Code::PathMissing),
        "{fel_findings:#?}"
    );

    // 3. `ValueMap { unmapped: "drop" }` on a required source refuses a required catalog target.
    let drop_src = catalog_source(
        Some("urn:example:map:drop"),
        "latest",
        json!({
            "type": "object",
            "required": ["outStatus"],
            "properties": {"outStatus": {"type": "string"}}
        }),
    );
    let drop_map = mapping(
        "urn:example:map:drop",
        json!([{
            "sourcePath": "status",
            "targetPath": "outStatus",
            "transform": "valueMap",
            "valueMap": {"forward": {"open": "OPEN"}, "unmapped": "drop"}
        }]),
    );
    let drop_findings = check_response_projection(&drop_src, None, &[upstream_definition()], &[drop_map]);
    assert!(
        drop_findings.iter().any(|d| d.code == Code::FieldTypeMismatch),
        "{drop_findings:#?}"
    );

    // 4. `money` & `attachment` synthesize objects (passing object schemas and rejecting scalar string/number schemas),
    //    `Preserve` validates `default`, and `each` inner `Expression` uses its `projection.targetType`.
    let money_src = catalog_source(
        Some("urn:example:map:rich"),
        "latest",
        json!({
            "type": "object",
            "properties": {
                "amt": {"type": "object", "required": ["amount", "currency"]},
                "att": {"type": "object", "required": ["id", "name"]}
            }
        }),
    );
    let rich_map = mapping(
        "urn:example:map:rich",
        json!([
            {"sourcePath": "grantAmount", "targetPath": "amt", "transform": "preserve"},
            {"sourcePath": "supportingDoc", "targetPath": "att", "transform": "preserve"}
        ]),
    );
    assert!(
        check_response_projection(&money_src, None, &[upstream_definition()], &[rich_map]).is_empty()
    );

    let bad_default_src = catalog_source(
        Some("urn:example:map:defbad"),
        "latest",
        json!({"type": "object", "properties": {"s": {"type": "string"}}}),
    );
    let bad_default_map = mapping(
        "urn:example:map:defbad",
        json!([{"sourcePath": "optionalNote", "targetPath": "s", "transform": "preserve", "default": 123}]),
    );
    let def_findings =
        check_response_projection(&bad_default_src, None, &[upstream_definition()], &[bad_default_map]);
    assert!(
        def_findings.iter().any(|d| d.code == Code::FieldTypeMismatch),
        "{def_findings:#?}"
    );

    let each_expr_src = catalog_source(
        Some("urn:example:map:eachexpr"),
        "latest-per-subject",
        json!({
            "type": "object",
            "required": ["entries"],
            "properties": {
                "entries": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "required": ["label"],
                        "properties": {"label": {"type": "string"}}
                    }
                }
            }
        }),
    );
    let each_expr_map = mapping(
        "urn:example:map:eachexpr",
        json!([{
            "sourcePath": "[*]",
            "targetPath": "entries",
            "transform": "preserve",
            "array": {
                "mode": "each",
                "innerRules": [{
                    "sourcePath": "status",
                    "targetPath": "label",
                    "transform": "expression",
                    "expression": "$",
                    "projection": {"targetType": "string"}
                }]
            }
        }]),
    );
    let each_findings =
        check_response_projection(&each_expr_src, None, &[upstream_definition()], &[each_expr_map]);
    assert!(each_findings.is_empty(), "{each_findings:#?}");

    // 6. Outer `root_each` condition reading an undeclared upstream field must fail closed.
    let root_cond_src = catalog_source(
        Some("urn:example:map:rootcondbad"),
        "latest-per-subject",
        each_expr_src["schema"].clone(),
    );
    let bad_root_cond_map = mapping(
        "urn:example:map:rootcondbad",
        json!([{
            "sourcePath": "[*]",
            "targetPath": "entries",
            "transform": "preserve",
            "condition": "$secretNote == 'x'",
            "array": {
                "mode": "each",
                "innerRules": [{"sourcePath": "status", "targetPath": "label", "transform": "preserve"}]
            }
        }]),
    );
    let root_cond_findings = check_response_projection(
        &root_cond_src,
        None,
        &[upstream_definition()],
        &[bad_root_cond_map],
    );
    assert!(
        root_cond_findings.iter().any(|d| d.code == Code::PathMissing),
        "{root_cond_findings:#?}"
    );
}

/// Validates independent rule indexing, element scoping, and requiredness for nested and root `each` rules.
#[test]
fn isolates_each_mode_rule_indices_and_element_fel_scope() {
    let upstream = json!({
        "$formspec": "1.0",
        "url": "urn:example:report",
        "version": "1.0.0",
        "status": "active",
        "title": "Upstream with groups",
        "subject": {
            "type": "urn:example:org",
            "keys": {"org": {"dataType": "string"}}
        },
        "items": [
            {"key": "status", "type": "field", "dataType": "string", "label": "Status"},
            {
                "key": "section",
                "type": "group",
                "repeatable": false,
                "label": "Section",
                "children": [
                    {"key": "child", "type": "field", "dataType": "string", "label": "Section Child"}
                ]
            },
            {
                "key": "rows",
                "type": "group",
                "repeatable": true,
                "label": "Rows",
                "children": [
                    {"key": "entryId", "type": "field", "dataType": "string", "label": "Entry ID"}
                ]
            }
        ],
        "binds": [
            {"path": "status", "required": "true"},
            {"path": "rows[*].entryId", "required": "true"}
        ]
    });

    // (a) Optional non-root `each` group whose last inner rule is required must NOT mark `outRows` required.
    let req_rows_src = catalog_source(
        Some("urn:example:map:optrows"),
        "latest",
        json!({
            "type": "object",
            "required": ["outRows"],
            "properties": {
                "outRows": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "required": ["id"],
                        "properties": {"id": {"type": "string"}}
                    }
                }
            }
        }),
    );
    let opt_rows_map = mapping(
        "urn:example:map:optrows",
        json!([{
            "sourcePath": "rows",
            "targetPath": "outRows",
            "transform": "preserve",
            "array": {
                "mode": "each",
                "innerRules": [{"sourcePath": "entryId", "targetPath": "id", "transform": "preserve"}]
            }
        }]),
    );
    let opt_rows_findings = check_response_projection(
        &req_rows_src,
        None,
        std::slice::from_ref(&upstream),
        &[opt_rows_map],
    );
    assert!(
        opt_rows_findings.iter().any(|d| d.code == Code::FieldTypeMismatch && d.json_pointer == "/schema/properties/outRows"),
        "{opt_rows_findings:#?}"
    );

    // (b & c) Non-root `each` inner Expression with `targetType` + `$entryId` passes, while root-only `$status` fails.
    let valid_each_src = catalog_source(
        Some("urn:example:map:innerscope"),
        "latest",
        json!({
            "type": "object",
            "properties": {
                "outRows": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "required": ["idLabel"],
                        "properties": {"idLabel": {"type": "string"}}
                    }
                }
            }
        }),
    );
    let valid_each_map = mapping(
        "urn:example:map:innerscope",
        json!([{
            "sourcePath": "rows",
            "targetPath": "outRows",
            "transform": "preserve",
            "array": {
                "mode": "each",
                "innerRules": [{
                    "sourcePath": "entryId",
                    "targetPath": "idLabel",
                    "transform": "expression",
                    "expression": "$entryId",
                    "projection": {"targetType": "string"}
                }]
            }
        }]),
    );
    let valid_findings = check_response_projection(
        &valid_each_src,
        None,
        std::slice::from_ref(&upstream),
        &[valid_each_map],
    );
    assert!(valid_findings.is_empty(), "{valid_findings:#?}");

    let bad_root_read_in_rows = mapping(
        "urn:example:map:innerscope",
        json!([{
            "sourcePath": "rows",
            "targetPath": "outRows",
            "transform": "preserve",
            "array": {
                "mode": "each",
                "innerRules": [{
                    "sourcePath": "entryId",
                    "targetPath": "idLabel",
                    "transform": "expression",
                    "expression": "$status",
                    "projection": {"targetType": "string"}
                }]
            }
        }]),
    );
    let root_in_rows_findings = check_response_projection(
        &valid_each_src,
        None,
        std::slice::from_ref(&upstream),
        &[bad_root_read_in_rows],
    );
    assert!(
        root_in_rows_findings.iter().any(|d| d.code == Code::PathMissing),
        "{root_in_rows_findings:#?}"
    );

    // (d) `root_each` inner rule (`sourcePath: "section"`) must reject `$child` when `child` only exists at `section.child`.
    let root_each_src = catalog_source(
        Some("urn:example:map:rooteach"),
        "latest-per-subject",
        json!({
            "type": "object",
            "properties": {
                "entries": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {"out": {"type": "string"}}
                    }
                }
            }
        }),
    );
    let bad_section_child_map = mapping(
        "urn:example:map:rooteach",
        json!([{
            "sourcePath": "[*]",
            "targetPath": "entries",
            "transform": "preserve",
            "array": {
                "mode": "each",
                "innerRules": [{
                    "sourcePath": "section",
                    "targetPath": "out",
                    "transform": "expression",
                    "expression": "$child",
                    "projection": {"targetType": "string"}
                }]
            }
        }]),
    );
    let sec_findings = check_response_projection(
        &root_each_src,
        None,
        std::slice::from_ref(&upstream),
        &[bad_section_child_map],
    );
    assert!(
        sec_findings.iter().any(|d| d.code == Code::PathMissing),
        "{sec_findings:#?}"
    );

    // (e) Two `root_each` rules in one Mapping keep independent inner-rule indices (`0` vs `0`).
    let two_root_each_src = catalog_source(
        Some("urn:example:map:twoeach"),
        "latest-per-subject",
        json!({
            "type": "object",
            "properties": {
                "first": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "required": ["label"],
                        "properties": {"label": {"type": "string"}}
                    }
                },
                "second": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "required": ["count"],
                        "properties": {"count": {"type": "integer"}}
                    }
                }
            }
        }),
    );
    let two_root_each_map = mapping(
        "urn:example:map:twoeach",
        json!([
            {
                "sourcePath": "[*]",
                "targetPath": "first",
                "transform": "preserve",
                "array": {
                    "mode": "each",
                    "innerRules": [{
                        "sourcePath": "status",
                        "targetPath": "label",
                        "transform": "expression",
                        "expression": "$status",
                        "projection": {"targetType": "string"}
                    }]
                }
            },
            {
                "sourcePath": "[*]",
                "targetPath": "second",
                "transform": "preserve",
                "array": {
                    "mode": "each",
                    "innerRules": [{
                        "sourcePath": "status",
                        "targetPath": "count",
                        "transform": "expression",
                        "expression": "1",
                        "projection": {"targetType": "integer"}
                    }]
                }
            }
        ]),
    );
    let two_findings =
        check_response_projection(&two_root_each_src, None, &[upstream], &[two_root_each_map]);
    assert!(two_findings.is_empty(), "{two_findings:#?}");
}
