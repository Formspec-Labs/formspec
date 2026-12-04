//! Formspec Linter — static analysis and validation pipeline.
// Rust guideline compliant 2026-02-21
//!
//! Pass 1 (E100): Document type detection
//! Pass 1b (E101; E305/E308/E309/E311/E312/E317 for specific Core requirements): JSON Schema validation against embedded schemas
//! Pass 2 (E200/E201): Tree indexing, duplicate key/path detection
//! Pass 3 (E300/E301/E302/W300): Reference validation — bind paths, shape targets, optionSets
//! Pass 3 (E314/E318): Warning answer modes on Shapes (Core §5.2.1)
//! Pass 3 (E306/E307): Definition response selection predicates
//! Pass 3 (E313): Definition Groups that still need assembly
//! Pass 3b (E600/E601/E602): Extension resolution against registry documents
//! Pass 3b (E613): Item `accessControl.class` resolution against the Access-Class Registry
//! Pass 3c (E603/E604): Module contribution resolution + payload-schema validation (ADR 0150 §4.2/§4.3)
//! Pass 3e (E608/E609): Posture admission — module field-equality + actor URN scan (ADR 0150 §4.4/§5.4)
//! Pass 4 (E400): FEL expression compilation
//! Pass 5 (E500): Dependency cycle detection
//! Pass 6 (W700-W714/E710): Theme — token validation, contrast, reference integrity, page semantics
//! Pass 7 (E800-E807/W800-W807): Components — tree validation, type compatibility, bind resolution
//! Pass 8 (E606-E607/E610, E900-E902): Surface route graph and Response
//! cross-field invariants (ADR 0150 §6)
//! Registry-only E611 is emitted by the TypeScript AppGraphValidator, not this crate.
//! Pass 9 (E1100-E1805/W1100-W1802): Companion document semantic lint
//! Additional checks: accessibility rules (E1900-E1904/W1900-W1905) and
//! Definition/Screener Bind advisories (W900-W902, Core §3.10.3).
//!
//! ## Documentation
//!
//! - Human overview: crate `README.md` (pass map, options, module layout).
//! - API reference: `cargo doc -p formspec-lint --no-deps --open`.
//! - Markdown API export: `docs/rustdoc-md/API.md` (see README; regenerate with `npm run docs:formspec-lint`).
#![warn(missing_docs)]
#![warn(clippy::missing_docs_in_private_items)]

mod access_classes;
pub mod app_graph_report;
mod bind_consistency;
mod definition_version;
mod document_declarations;
mod generated;
mod lint_json;
mod metadata;
pub(crate) mod pass_accessibility;
mod pass_experience;
mod pass_issuer;
pub(crate) mod pass_locale;
pub mod pass_mapping;
pub mod pass_modules;
pub mod pass_ontology;
mod pass_posture;
mod pass_references_doc;
mod pass_response_actions;
mod pass_screener;
mod pass_surface;
pub mod posture_admission;
mod response_documents;
mod schema_validation;
mod semantic_helpers;
mod shape_explanations;
mod types;
mod ui_policy;

pub mod component_matrix;
pub mod dependencies;
pub mod expressions;
pub mod extensions;
pub mod instance_projection;
pub mod pass_component;
pub mod pass_response;
pub mod pass_theme;
pub mod references;
mod definition_expression_checks;
mod expression_semantics;
mod repeat_references;
mod response_instances;
mod unguarded_inequality;
pub mod tree;

use serde_json::Value;

use formspec_core::{DocumentType, detect_document_type};

// Re-export public types
#[doc(inline)]
pub use app_graph_report::{
    AppGraphLintDiagnostic, AppGraphLintReport, AppGraphReportSchemaError,
    app_graph_lint_report_to_json_value, bridge_app_graph_report,
};
pub use expression_semantics::analyze_expression_in_definition;
pub use generated::LintCode;
#[doc(inline)]
pub use instance_projection::{ResolvedMappingInput, check_response_projection};
pub use lint_json::lint_result_to_json_value;
pub use metadata::wcag_criteria;
pub use pass_accessibility::{
    AccessibilityChecks, AccessibilityFinding, AccessibilityOutcome, AccessibilityRuleResult,
    check_accessibility,
};
pub use schema_validation::{validate_mapping_source, validate_mapping_source_association};
pub use types::{
    LintDiagnostic, LintMode, LintOptions, LintResult, LintSeverity, MappingSourceContext,
    sort_diagnostics,
};

// ── Lint pipeline ───────────────────────────────────────────────

/// Run the full lint pipeline on a Formspec document with default options.
pub fn lint(doc: &Value) -> LintResult {
    lint_with_options(doc, &LintOptions::default())
}

/// Run the full lint pipeline with explicit options.
pub fn lint_with_options(doc: &Value, options: &LintOptions) -> LintResult {
    let mut diagnostics = Vec::new();

    // Pass 3d: bundle-graph Component id-uniqueness (E605 / COMP-BUNDLE-ID-COLLISION).
    // ADR 0150 §5.3. Runs unconditionally — the binding operates only on
    // `bundle_component_documents` and is independent of the primary document's
    // type. This placement also lets E605 fire when the caller hands the App
    // Manifest as `doc` (an App Manifest is not a DocumentType the linter
    // dispatches on; emitting E605 BEFORE the doc-type gate makes the bundle
    // check work for that caller).
    diagnostics.extend(pass_modules::check_bundle_component_ids(
        &options.bundle_component_documents,
    ));
    let (app_graph_report, app_graph_diagnostics) = bridge_app_graph_report_for_lint(options);
    diagnostics.extend(app_graph_diagnostics);

    let Some(doc_type) = detect_document_type(doc) else {
        diagnostics.push(crate::metadata::with_metadata(LintDiagnostic::error(
            crate::LintCode::E100,
            1,
            "$",
            "Cannot determine document type",
        )));
        sort_diagnostics(&mut diagnostics);
        return LintResult {
            document_type: None,
            diagnostics,
            app_graph_report,
            valid: false,
        };
    };

    diagnostics.extend(schema_validation::validate_schema(doc, doc_type));

    if options.schema_only {
        return finalize_lint_result(doc_type, diagnostics, options, app_graph_report);
    }

    // Pass 3c: module contribution resolution (E603) + payload-schema validation (E604).
    // Safe for any doc type — emits nothing when modules[] or registry_documents is absent.
    let doc_type_name = doc_type_name_for_pass_modules(doc_type);
    diagnostics.extend(pass_modules::check_module_contributions(
        doc,
        doc_type_name,
        &options.registry_documents,
    ));
    diagnostics.extend(pass_posture::check_posture_admission(
        doc,
        options.posture_declaration.as_ref(),
    ));

    match doc_type {
        DocumentType::Definition => {
            if let Some(result) = lint_definition(doc, options, &mut diagnostics) {
                return result;
            }
        }
        DocumentType::Screener => lint_screener(doc, options, &mut diagnostics),
        DocumentType::Determination => {
            diagnostics.extend(pass_screener::lint_determination_record(doc));
        }
        DocumentType::Mapping => {
            diagnostics.extend(
                pass_mapping::analyze_mapping_with_context(
                    doc,
                    options.definition_document.as_ref(),
                    options.mapping_source_context.as_ref(),
                )
                .diagnostics,
            );
        }
        DocumentType::Ontology => {
            diagnostics.extend(pass_ontology::lint_ontology(
                doc,
                options.definition_document.as_ref(),
            ));
        }
        DocumentType::References => {
            diagnostics.extend(pass_references_doc::lint_references_doc(
                doc,
                options.definition_document.as_ref(),
            ));
        }
        DocumentType::Locale => {
            diagnostics.extend(pass_locale::lint_locale(doc, options));
            diagnostics.extend(pass_accessibility::lint_locale(
                doc,
                options.definition_document.as_ref(),
                &options.locale_documents,
            ));
        }
        DocumentType::Experience => {
            diagnostics.extend(pass_experience::lint_experience(
                doc,
                options.definition_document.as_ref(),
            ));
        }
        DocumentType::Surface => {
            diagnostics.extend(pass_surface::lint_surface(doc));
        }
        DocumentType::Theme => lint_theme_doc(doc, options, &mut diagnostics),
        DocumentType::Component => lint_component_doc(doc, options, &mut diagnostics),
        DocumentType::Response => {
            diagnostics.extend(pass_response::lint_response(doc));
            diagnostics.extend(response_documents::lint_document_attestations(
                doc,
                options.definition_document.as_ref(),
            ));
        }
        DocumentType::ResponseActions => {
            diagnostics.extend(pass_response_actions::lint_response_actions(
                doc,
                options.definition_document.as_ref(),
                &options.component_documents,
            ));
        }
        DocumentType::Issuer => {
            diagnostics.extend(pass_issuer::lint_issuer(doc));
        }
        _ => {}
    }

    finalize_lint_result(doc_type, diagnostics, options, app_graph_report)
}

/// Run the Definition passes; returns the result early when an error from pass 2 or later precedes them.
fn lint_definition(
    doc: &Value,
    options: &LintOptions,
    diagnostics: &mut Vec<LintDiagnostic>,
) -> Option<LintResult> {
    let mut tree_index = tree::build_item_index(doc);
    diagnostics.append(&mut tree_index.diagnostics);

    let earlier_errors = diagnostics
        .iter()
        .any(|d| d.severity == LintSeverity::Error && d.pass >= 2);
    diagnostics.extend(
        formspec_core::assembler::unassembled_definition_references(doc)
            .into_iter()
            .map(|(path, message)| {
                metadata::with_metadata(LintDiagnostic::error(LintCode::E313, 3, path, message))
            }),
    );
    if earlier_errors {
        return Some(finalize_lint_result(
            DocumentType::Definition,
            std::mem::take(diagnostics),
            options,
            None,
        ));
    }

    diagnostics.extend(definition_version::check(doc));
    diagnostics.extend(references::check_references(doc, &tree_index));
    diagnostics.extend(shape_explanations::check(doc));
    diagnostics.extend(document_declarations::lint_documents(doc));
    diagnostics.extend(response_instances::lint_definition(doc));
    diagnostics.extend(extensions::check_extensions(
        doc,
        &options.registry_documents,
    ));
    diagnostics.extend(access_classes::check_access_classes(
        doc,
        &options.registry_documents,
    ));

    diagnostics.extend(pass_accessibility::lint_definition(doc));

    if !options.no_fel {
        let compilation = expressions::compile_expressions(doc);
        diagnostics.extend(compilation.diagnostics);
        diagnostics.extend(expressions::seed_predicate_diagnostics(doc));
        definition_expression_checks::check_definition(
            doc,
            &tree_index,
            &compilation.compiled,
            &options.registry_documents,
            diagnostics,
        );
        diagnostics.extend(dependencies::analyze_dependencies(
            &compilation.compiled,
            &tree_index,
            doc,
        ));
    }

    diagnostics.extend(bind_consistency::check_bind_consistency(doc));
    None
}

fn lint_screener(doc: &Value, options: &LintOptions, diagnostics: &mut Vec<LintDiagnostic>) {
    diagnostics.extend(pass_screener::lint_screener_semantics(doc, !options.no_fel));
    diagnostics.extend(bind_consistency::check_bind_consistency(doc));
    if !options.no_fel {
        let compilation = expressions::compile_screener_expressions(doc);
        diagnostics.extend(compilation.diagnostics);
        diagnostics.extend(dependencies::analyze_dependencies(
            &compilation.compiled,
            &tree::build_item_index(doc),
            doc,
        ));
    }
}

fn lint_theme_doc(doc: &Value, options: &LintOptions, diagnostics: &mut Vec<LintDiagnostic>) {
    diagnostics.extend(pass_theme::lint_theme(
        doc,
        options.definition_document.as_ref(),
    ));
}

fn lint_component_doc(doc: &Value, options: &LintOptions, diagnostics: &mut Vec<LintDiagnostic>) {
    diagnostics.extend(pass_component::lint_component_with_context(
        doc,
        options.definition_document.as_ref(),
        options.theme_document.as_ref(),
    ));
}

/// Map [`DocumentType`] to the string identifier used by
/// [`pass_modules::check_module_contributions`].
fn doc_type_name_for_pass_modules(doc_type: DocumentType) -> &'static str {
    match doc_type {
        DocumentType::Experience => "experience",
        DocumentType::Theme => "theme",
        DocumentType::Mapping => "mapping",
        DocumentType::Screener => "screener",
        DocumentType::Changelog => "changelog",
        DocumentType::Surface => "surface",
        // respondent-ledger-event isn't a top-level DocumentType today; the
        // dispatch surface widens as P1 binds module-extensible enums on more
        // documents. Leaving "" routes the document past the pass with no
        // diagnostics (matches the default-module-set behavior).
        _ => "",
    }
}

fn finalize_lint_result(
    doc_type: DocumentType,
    mut diagnostics: Vec<LintDiagnostic>,
    options: &LintOptions,
    app_graph_report: Option<AppGraphLintReport>,
) -> LintResult {
    sort_diagnostics(&mut diagnostics);

    if options.mode == LintMode::Strict {
        for d in &mut diagnostics {
            d.promote_in_strict_mode(options.mode);
        }
    }

    diagnostics.retain(|d| !d.suppressed_in(options.mode));

    let app_graph_valid = app_graph_report.as_ref().map_or(true, |report| {
        report.ok && report.diagnostics.iter().all(|d| d.severity != "error")
    });
    let valid = diagnostics
        .iter()
        .all(|d| d.severity != LintSeverity::Error)
        && app_graph_valid;
    LintResult {
        document_type: Some(doc_type),
        diagnostics,
        app_graph_report,
        valid,
    }
}

fn bridge_app_graph_report_for_lint(
    options: &LintOptions,
) -> (Option<AppGraphLintReport>, Vec<LintDiagnostic>) {
    let Some(report) = &options.app_graph_validation_report else {
        return (None, Vec::new());
    };

    match bridge_app_graph_report(report) {
        Ok(report) => (Some(report), Vec::new()),
        Err(error) => (
            None,
            vec![crate::metadata::with_metadata(LintDiagnostic::error(
                crate::LintCode::E101,
                1,
                "$.appGraphValidationReport",
                format!("AppGraph validation report failed schema validation: {error}"),
            ))],
        ),
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::missing_docs_in_private_items)]
    use super::*;
    use serde_json::json;

    // ── Integration tests ──────────────────────────────────────────
    //
    // These tests exercise the full `lint()` / `lint_with_options()` pipeline.
    // Each one verifies cross-pass behaviour that module-level unit tests
    // cannot: document-type routing, pass gating, diagnostic sorting/filtering,
    // lint-mode suppression, and multi-pass diagnostic merging.
    //
    // Single-pass behaviour (E302, W300, E301, wildcard binds, extension
    // details) is tested exhaustively in the per-module tests. Duplicating
    // those here would add maintenance cost without additional confidence.
    //
    // All definition fixtures use schema-valid format: binds as array with
    // `path`, items with `type`+`label`, shapes with `id`+`message`.

    // Shared schema-required fields for definition fixtures.
    const DEF_URL: &str = "https://example.com/forms/test";
    const DEF_VER: &str = "1.0.0";

    fn app_graph_report_with_error() -> Value {
        json!({
            "ok": false,
            "summary": {
                "artifacts": 1,
                "loadedArtifacts": 1,
                "schemaFailures": 0,
                "unvalidatedArtifacts": 0,
                "graphErrors": 1,
                "errors": 1,
                "warnings": 0,
                "infos": 0,
                "importedDiagnostics": 1,
                "unsupportedFeatures": 0,
                "skippedPhases": 0
            },
            "schemaResults": [],
            "evidenceResults": [],
            "diagnostics": [{
                "code": "MODULE-CONTRIBUTION-OWNER",
                "severity": "error",
                "phase": "module-resolution",
                "origin": "module-resolver",
                "message": "Widget evidence is owned by a different module."
            }],
            "phases": [{"phase": "module-resolution", "status": "completed"}]
        })
    }

    #[test]
    fn seed_predicates_are_linted_at_the_authored_location() {
        let mut doc = serde_json::json!({
            "$formspec":"1.0", "url":"urn:test:seed-lint", "version":"1.0.0", "title":"Seed",
            "instances":{"records":{"data":[]}},
            "items":[{"key":"rows","type":"group","label":"Rows","repeatable":true,
                      "children":[],"seedFrom":{"instance":"records","path":"","where":"empty($.closed)"}}]
        });
        let path = "$.items[0].seedFrom.where";
        let diagnostics = |doc: &Value| lint(doc).diagnostics;
        assert!(diagnostics(&doc).iter().all(|finding| finding.path != path));
        for (source, code) in [
            ("$.closed =", "E400"),
            ("@answer", "E407"),
            ("empty()", "E407"),
        ] {
            doc["items"][0]["seedFrom"]["where"] = serde_json::json!(source);
            assert!(
                diagnostics(&doc)
                    .iter()
                    .any(|finding| finding.path == path && finding.code.as_wire_str() == code),
                "{source}"
            );
        }
    }

    /// Spec: spec.md §2.1 — "$formspec" key identifies a valid definition document
    #[test]
    fn valid_definition_passes_all_passes() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [{ "key": "name", "type": "field", "label": "Name", "dataType": "string" }],
            "binds": [{ "path": "name", "required": "true" }]
        });
        let result = lint(&def);
        assert!(
            result.valid,
            "got: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
        assert_eq!(result.document_type, Some(DocumentType::Definition));
    }

    #[test]
    fn app_graph_report_bridge_preserves_codes_and_invalidates_lint_result() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [{ "key": "name", "type": "field", "label": "Name", "dataType": "string" }],
            "binds": [{ "path": "name", "required": "true" }]
        });
        let result = lint_with_options(
            &def,
            &LintOptions {
                app_graph_validation_report: Some(app_graph_report_with_error()),
                ..LintOptions::default()
            },
        );

        assert!(!result.valid);
        assert!(result.diagnostics.is_empty());
        let app_graph_report = result
            .app_graph_report
            .expect("completed AppGraph report should bridge into lint result");
        assert_eq!(app_graph_report.diagnostics.len(), 1);
        assert_eq!(
            app_graph_report.diagnostics[0].code,
            "MODULE-CONTRIBUTION-OWNER"
        );
        assert_eq!(app_graph_report.diagnostics[0].origin, "module-resolver");
        assert_eq!(app_graph_report.diagnostics[0].phase, "module-resolution");
    }

    #[test]
    fn app_graph_report_bridge_rejects_invalid_report_in_lint_result() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [{ "key": "name", "type": "field", "label": "Name", "dataType": "string" }],
            "binds": [{ "path": "name", "required": "true" }]
        });
        let result = lint_with_options(
            &def,
            &LintOptions {
                app_graph_validation_report: Some(json!({"diagnostics": []})),
                ..LintOptions::default()
            },
        );

        assert!(!result.valid);
        assert!(result.app_graph_report.is_none());
        assert!(result.diagnostics.iter().any(|diagnostic| {
            diagnostic.code == crate::LintCode::E101
                && diagnostic.path == "$.appGraphValidationReport"
        }));
    }

    #[test]
    fn app_graph_report_bridge_runs_before_document_type_gate() {
        let result = lint_with_options(
            &json!({"$formspecApp": "2.2"}),
            &LintOptions {
                app_graph_validation_report: Some(app_graph_report_with_error()),
                ..LintOptions::default()
            },
        );

        assert!(!result.valid);
        assert!(
            result
                .diagnostics
                .iter()
                .any(|diagnostic| diagnostic.code == crate::LintCode::E100)
        );
        let app_graph_report = result.app_graph_report.expect(
            "unknown graph-root documents should still preserve completed AppGraph reports",
        );
        assert_eq!(
            app_graph_report.diagnostics[0].code,
            "MODULE-CONTRIBUTION-OWNER"
        );
    }

    /// Spec: issuer sidecar - "$formspecIssuer" identifies a valid Issuer document.
    #[test]
    fn valid_issuer_passes_schema_lint() {
        let issuer = json!({
            "$formspecIssuer": "1.0",
            "url": "https://example.com/issuers/acme.json",
            "version": "1.0.0",
            "name": "Acme",
            "kind": "organization"
        });
        let result = lint(&issuer);
        assert!(
            result.valid,
            "got: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
        assert_eq!(result.document_type, Some(DocumentType::Issuer));
    }

    #[test]
    fn department_issuer_without_parent_emits_semantic_warning() {
        let issuer = json!({
            "$formspecIssuer": "1.0",
            "url": "https://example.com/issuers/department.json",
            "version": "1.0.0",
            "name": "Department",
            "kind": "department"
        });

        let result = lint(&issuer);

        assert_eq!(result.document_type, Some(DocumentType::Issuer));
        assert!(
            result.valid,
            "issuer warning must not make document invalid: {:?}",
            result.diagnostics
        );
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::W1600),
            "department issuer should emit W1600, got: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
    }

    #[test]
    fn individual_issuer_with_parent_emits_semantic_warning() {
        let issuer = json!({
            "$formspecIssuer": "1.0",
            "url": "https://example.com/issuers/individual.json",
            "version": "1.0.0",
            "name": "Individual",
            "kind": "individual",
            "parentOrganization": "https://example.com/issuers/org.json"
        });

        let result = lint(&issuer);

        assert_eq!(result.document_type, Some(DocumentType::Issuer));
        assert!(
            result.valid,
            "issuer warning must not make document invalid: {:?}",
            result.diagnostics
        );
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::W1600),
            "individual issuer should emit W1600, got: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
    }

    #[test]
    fn invalid_issuer_emits_e101_not_e100() {
        let issuer = json!({
            "$formspecIssuer": "1.0",
            "url": "https://example.com/issuers/acme.json",
            "version": "1.0.0",
            "name": "Acme"
        });
        let result = lint(&issuer);
        assert_eq!(result.document_type, Some(DocumentType::Issuer));
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E101),
            "invalid issuer should emit schema E101, got: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
        assert!(
            result
                .diagnostics
                .iter()
                .all(|d| d.code != crate::LintCode::E100),
            "issuer marker should not fall through to E100"
        );
    }

    /// Spec: spec.md §2.1 — unrecognized document types emit E100 and halt
    #[test]
    fn unknown_document_emits_e100_and_halts() {
        let doc = json!({ "random": "data" });
        let result = lint(&doc);
        assert!(!result.valid);
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E100)
        );
        assert_eq!(result.diagnostics.len(), 1, "Should halt after E100");
    }

    /// Spec: spec.md §7.2 — structural errors in pass 2 prevent passes 3-5
    #[test]
    fn pass_gating_stops_on_structural_errors() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "name", "type": "field", "label": "N" },
                { "key": "name", "type": "field", "label": "N" }
            ],
            "binds": [
                { "path": "nonexistent", "required": "true" },
                { "path": "name", "calculate": "invalid ++" }
            ]
        });
        let result = lint(&def);
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E201)
        );
        assert_eq!(
            result.diagnostics.iter().filter(|d| d.pass >= 3).count(),
            0,
            "No diagnostics from pass 3+ when pass 2 has structural errors"
        );
    }

    /// Spec: spec.md §7 — diagnostics sorted by (pass, severity, path)
    #[test]
    fn diagnostic_sorting_uses_lexicographic_tuple() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "name", "type": "field", "label": "N", "dataType": "string" },
                { "key": "color", "type": "field", "label": "C", "dataType": "boolean", "optionSet": "missing_set" }
            ],
            "binds": [{ "path": "name", "calculate": "invalid ++" }]
        });
        let result = lint(&def);
        assert!(result.diagnostics.len() >= 2);
        for window in result.diagnostics.windows(2) {
            let (a, b) = (&window[0], &window[1]);
            assert!(
                (a.pass, a.severity, &a.path) <= (b.pass, b.severity, &b.path),
                "Diagnostics not sorted: ({}, {:?}, {}) should come before ({}, {:?}, {})",
                a.pass,
                a.severity,
                a.path,
                b.pass,
                b.severity,
                b.path,
            );
        }
    }

    /// Spec: spec.md §7 — LintMode::Authoring suppresses W300 and W802
    #[test]
    fn lint_mode_authoring_suppresses_w300() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [{ "key": "f", "type": "field", "label": "F", "dataType": "boolean", "optionSet": "opts" }],
            "optionSets": { "opts": { "options": [{ "value": "yes" }] } }
        });
        let rt = lint_with_options(
            &def,
            &LintOptions {
                mode: LintMode::Runtime,
                ..Default::default()
            },
        );
        assert_eq!(
            rt.diagnostics
                .iter()
                .filter(|d| d.code == crate::LintCode::W300)
                .count(),
            1
        );
        let auth = lint_with_options(
            &def,
            &LintOptions {
                mode: LintMode::Authoring,
                ..Default::default()
            },
        );
        assert_eq!(
            auth.diagnostics
                .iter()
                .filter(|d| d.code == crate::LintCode::W300)
                .count(),
            0
        );
    }

    #[test]
    fn test_diagnostic_sorting() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "name", "type": "field", "label": "N", "dataType": "string" },
                { "key": "color", "type": "field", "label": "C", "dataType": "boolean", "optionSet": "missing_set" }
            ],
            "binds": [{ "path": "name", "calculate": "invalid ++" }]
        });
        let result = lint(&def);
        assert!(
            result.diagnostics.len() >= 2,
            "Should have multiple diagnostics"
        );

        for window in result.diagnostics.windows(2) {
            let a = &window[0];
            let b = &window[1];
            assert!(
                a.pass < b.pass
                    || (a.pass == b.pass && a.severity <= b.severity)
                    || (a.pass == b.pass && a.severity == b.severity && a.path <= b.path),
                "Diagnostics not sorted: ({}, {:?}, {}) should come before ({}, {:?}, {})",
                a.pass,
                a.severity,
                a.path,
                b.pass,
                b.severity,
                b.path,
            );
        }
    }

    #[test]
    fn test_pass_gating_on_structural_errors() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "name", "type": "field", "label": "N" },
                { "key": "name", "type": "field", "label": "N" }
            ],
            "binds": [
                { "path": "nonexistent", "required": "true" },
                { "path": "name", "calculate": "invalid ++" }
            ]
        });
        let result = lint(&def);

        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E201),
            "E201 should be present"
        );
        assert!(
            !result.valid,
            "Document with structural errors should be invalid"
        );

        let pass3_plus = result.diagnostics.iter().filter(|d| d.pass >= 3).count();
        assert_eq!(
            pass3_plus, 0,
            "No diagnostics from pass 3+ should exist when pass 2 has structural errors"
        );
    }

    #[test]
    fn test_lint_mode_authoring_suppresses_w300() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "field1", "type": "field", "label": "F1", "dataType": "boolean", "optionSet": "opts" }
            ],
            "optionSets": {
                "opts": { "options": [{ "value": "yes" }] }
            }
        });

        let runtime_result = lint_with_options(
            &def,
            &LintOptions {
                mode: LintMode::Runtime,
                ..Default::default()
            },
        );
        let w300_runtime = runtime_result
            .diagnostics
            .iter()
            .filter(|d| d.code == crate::LintCode::W300)
            .count();
        assert_eq!(w300_runtime, 1, "Runtime mode should emit W300");

        let authoring_result = lint_with_options(
            &def,
            &LintOptions {
                mode: LintMode::Authoring,
                ..Default::default()
            },
        );
        let w300_authoring = authoring_result
            .diagnostics
            .iter()
            .filter(|d| d.code == crate::LintCode::W300)
            .count();
        assert_eq!(w300_authoring, 0, "Authoring mode should suppress W300");
    }

    #[test]
    fn test_e600_extension_resolution() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                {
                    "key": "email", "type": "field", "label": "Email",
                    "dataType": "string",
                    "extensions": {
                        "x-formspec-url": true,
                        "x-unknown-ext": true
                    }
                }
            ]
        });
        let registry = json!({ "entries": [{ "name": "x-formspec-url", "status": "active" }] });
        let result = lint_with_options(
            &def,
            &LintOptions {
                registry_documents: vec![registry],
                ..Default::default()
            },
        );
        let e600 = result
            .diagnostics
            .iter()
            .filter(|d| d.code == crate::LintCode::E600)
            .collect::<Vec<_>>();
        assert_eq!(e600.len(), 1);
        assert!(e600[0].message.contains("x-unknown-ext"));
    }

    /// No registries → every enabled extension emits E600.
    #[test]
    fn no_registries_emits_e600() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [{ "key": "e", "type": "field", "label": "E", "extensions": { "x-formspec-url": true } }]
        });
        let result = lint(&def);
        assert_eq!(
            result
                .diagnostics
                .iter()
                .filter(|d| d.code == crate::LintCode::E600)
                .count(),
            1,
            "Should emit E600 for enabled extension with no registries"
        );
    }

    /// Spec: theme-spec.md §1 — "$formspecTheme" routes to pass 6
    #[test]
    fn theme_document_routes_to_pass_6() {
        let theme = json!({
            "$formspecTheme": "1.0",
            "version": "1.0.0",
            "targetDefinition": { "url": DEF_URL },
            "tokens": { "color.primary": "#000" },
            "selectors": [{
                "match": "*",
                "properties": { "color": "$token.color.primary", "bg": "$token.missing" }
            }]
        });
        let result = lint(&theme);
        assert_eq!(result.document_type, Some(DocumentType::Theme));
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::W704)
        );
        // Expect W704 (missing token ref), W708/W709 (registry checks), plus E101 from schema
        // Filter to only W704 — the core check this test validates
        let w704_count = result
            .diagnostics
            .iter()
            .filter(|d| d.code == crate::LintCode::W704)
            .count();
        assert_eq!(
            w704_count,
            1,
            "Exactly one W704 expected, got: {:?}",
            result
                .diagnostics
                .iter()
                .filter(|d| d.code == crate::LintCode::W704)
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
    }

    /// Spec: component-spec.md §4.6 — W802 (compatible-with-warning) is suppressed
    /// in Authoring mode but present in Runtime mode.
    #[test]
    fn test_w802_authoring_mode_suppression() {
        let comp = json!({
            "$formspecComponent": "1.0",
            "version": "1.0.0",
            "targetDefinition": { "url": DEF_URL },
            "tree": {
                "component": "Stack",
                "children": [
                    { "component": "TextInput", "bind": "age" }
                ]
            }
        });
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [{ "key": "age", "type": "field", "label": "Age", "dataType": "integer" }]
        });

        let runtime_result = lint_with_options(
            &comp,
            &LintOptions {
                mode: LintMode::Runtime,
                definition_document: Some(def.clone()),
                ..Default::default()
            },
        );
        assert_eq!(
            runtime_result
                .diagnostics
                .iter()
                .filter(|d| d.code == crate::LintCode::W802)
                .count(),
            1,
            "Runtime mode should emit W802"
        );

        let authoring_result = lint_with_options(
            &comp,
            &LintOptions {
                mode: LintMode::Authoring,
                definition_document: Some(def),
                ..Default::default()
            },
        );
        assert_eq!(
            authoring_result
                .diagnostics
                .iter()
                .filter(|d| d.code == crate::LintCode::W802)
                .count(),
            0,
            "Authoring mode should suppress W802"
        );
    }

    #[test]
    fn component_document_routes_to_pass_7() {
        let comp = json!({
            "$formspecComponent": "1.0",
            "version": "1.0.0",
            "targetDefinition": { "url": DEF_URL },
            "tree": { "children": [] }
        });
        let result = lint(&comp);
        assert_eq!(result.document_type, Some(DocumentType::Component));
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E800)
        );
    }

    /// Cross-pass integration: definition with errors across passes 3, 4, and 5.
    #[test]
    fn multi_pass_definition_collects_all_diagnostics() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "a", "type": "field", "label": "A" },
                { "key": "b", "type": "field", "label": "B" }
            ],
            "binds": [
                { "path": "ghost", "required": "true" },
                { "path": "a", "calculate": "$b + 1" },
                { "path": "b", "calculate": "$a + 1" }
            ],
            "shapes": [{ "id": "s1", "target": "phantom", "message": "bad", "constraint": "true" }]
        });
        let result = lint(&def);
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E300),
            "Should have E300"
        );
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E301),
            "Should have E301"
        );
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E500),
            "Should have E500"
        );
        let passes: Vec<u8> = result.diagnostics.iter().map(|d| d.pass).collect();
        for w in passes.windows(2) {
            assert!(w[0] <= w[1], "Passes should be non-decreasing");
        }
    }

    // ── schema_only: returns after pass 1 + 1b ──────────────────

    /// schema_only returns document type and schema diagnostics only.
    #[test]
    fn schema_only_skips_all_semantic_passes() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "a", "type": "field", "label": "A", "dataType": "string" },
                { "key": "b", "type": "field", "label": "B", "dataType": "string" }
            ],
            "binds": [
                { "path": "ghost", "required": "true" },
                { "path": "a", "calculate": "invalid ++" }
            ]
        });
        let result = lint_with_options(
            &def,
            &LintOptions {
                schema_only: true,
                ..Default::default()
            },
        );
        assert_eq!(result.document_type, Some(DocumentType::Definition));
        assert!(
            result.diagnostics.is_empty(),
            "schema_only should produce no diagnostics for a schema-valid document, got: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
        assert!(result.valid);
    }

    /// schema_only still reports E100 for unrecognized documents.
    #[test]
    fn schema_only_still_reports_e100() {
        let doc = json!({ "random": "data" });
        let result = lint_with_options(
            &doc,
            &LintOptions {
                schema_only: true,
                ..Default::default()
            },
        );
        assert!(!result.valid);
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E100)
        );
    }

    // ── no_fel: skips passes 4 and 5 ────────────────────────────

    /// no_fel skips expression compilation (pass 4) and dependency detection (pass 5).
    #[test]
    fn no_fel_skips_expression_and_dependency_passes() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "a", "type": "field", "label": "A" },
                { "key": "b", "type": "field", "label": "B" }
            ],
            "binds": [
                { "path": "a", "calculate": "invalid ++" },
                { "path": "b", "calculate": "$a + 1" }
            ]
        });
        let full_result = lint(&def);
        assert!(
            full_result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E400),
            "Full lint should report E400"
        );

        let result = lint_with_options(
            &def,
            &LintOptions {
                no_fel: true,
                ..Default::default()
            },
        );
        assert!(
            !result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E400),
            "no_fel should skip E400"
        );
        assert!(
            !result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E500),
            "no_fel should skip E500"
        );
    }

    /// no_fel still runs passes 2 and 3 (tree indexing and references).
    #[test]
    fn no_fel_still_runs_reference_checks() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [{ "key": "name", "type": "field", "label": "N" }],
            "binds": [{ "path": "ghost", "required": "true" }]
        });
        let result = lint_with_options(
            &def,
            &LintOptions {
                no_fel: true,
                ..Default::default()
            },
        );
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E300),
            "no_fel should still run pass 3 reference checks"
        );
    }

    // ── Strict mode: promotes component warnings to errors ──────

    /// Strict mode promotes W800/W802/W803/W804 to errors.
    #[test]
    fn strict_mode_promotes_component_warnings_to_errors() {
        let comp = json!({
            "$formspecComponent": "1.0",
            "version": "1.0.0",
            "targetDefinition": { "url": DEF_URL },
            "tree": {
                "component": "Stack",
                "children": [
                    { "component": "TextInput", "bind": "age" }
                ]
            }
        });
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [{ "key": "age", "type": "field", "label": "Age", "dataType": "integer" }]
        });
        let result = lint_with_options(
            &comp,
            &LintOptions {
                mode: LintMode::Strict,
                definition_document: Some(def),
                ..Default::default()
            },
        );
        let w802 = result
            .diagnostics
            .iter()
            .filter(|d| d.code == crate::LintCode::W802)
            .collect::<Vec<_>>();
        assert_eq!(w802.len(), 1);
        assert_eq!(
            w802[0].severity,
            LintSeverity::Error,
            "Strict mode should promote W802 to Error"
        );
        assert!(
            !result.valid,
            "Document with promoted error should be invalid"
        );
    }

    // ── E600: no-registry emits E600 for every enabled extension ──

    /// When no registries are loaded, every enabled extension is unresolved.
    #[test]
    fn no_registries_emits_e600_for_all_enabled_extensions() {
        let def = json!({
            "$formspec": "1.0",
            "url": DEF_URL, "version": DEF_VER, "status": "draft", "title": "T",
            "items": [
                { "key": "a", "type": "field", "label": "A", "extensions": { "x-foo": true, "x-bar": false } },
                { "key": "b", "type": "field", "label": "B", "extensions": { "x-baz": { "opt": 1 } } }
            ]
        });
        let result = lint(&def);
        let e600: Vec<_> = result
            .diagnostics
            .iter()
            .filter(|d| d.code == crate::LintCode::E600)
            .collect();
        assert_eq!(
            e600.len(),
            2,
            "Should emit E600 for x-foo and x-baz (x-bar is disabled), got: {:?}",
            e600.iter().map(|d| &d.message).collect::<Vec<_>>()
        );
    }

    // ── E101: Schema validation ──────────────────────────────────

    /// Schema validation detects invalid enum values like "blob" for dataType.
    #[test]
    fn schema_validation_detects_invalid_data_type() {
        let def = json!({
            "$formspec": "1.0",
            "url": "https://example.com/forms/x",
            "version": "1.0.0",
            "status": "draft",
            "title": "X",
            "items": [{"key": "f1", "type": "field", "label": "F1", "dataType": "blob"}]
        });
        let result = lint(&def);
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E101),
            "Should emit E101 for invalid dataType 'blob', got: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
    }

    /// A fully valid definition should not produce E101 diagnostics.
    #[test]
    fn schema_validation_passes_valid_definition() {
        let def = json!({
            "$formspec": "1.0",
            "url": "https://example.com/forms/x",
            "version": "1.0.0",
            "status": "draft",
            "title": "X",
            "items": [{"key": "f1", "type": "field", "label": "F1", "dataType": "string"}]
        });
        let result = lint(&def);
        assert!(
            !result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E101),
            "Valid definition should not produce E101, got: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| (&d.code, &d.message))
                .collect::<Vec<_>>()
        );
    }

    // ── Response pass (8): signed-payload pin invariants ────────

    /// Spec: core/spec.md §2.1.6 — `signedPayload.responseId` MUST equal top-level `id`.
    /// `lint(resp)` must reject the pin-mismatch case so Rust + Python verifier agree.
    #[test]
    fn response_pin_mismatch_emits_e900() {
        let resp = json!({
            "$formspecResponse": "1.0",
            "definitionUrl": "https://example.org/forms/x",
            "definitionVersion": "1.0.0",
            "id": "resp-1",
            "status": "completed",
            "data": {},
            "authored": "2026-04-22T12:00:00Z",
            "authoredSignatures": [{
                "signatureId": "sig-1",
                "documentId": "d",
                "signingIntent": "urn:x:y:z",
                "signatureValue": "AA==",
                "signedPayload": {
                    "canonicalization": "formspec-response-signing-v1",
                    "digestAlgorithm": "sha-256",
                    "digest": "0".repeat(64),
                    "responseId": "resp-OTHER",
                    "definitionUrl": "https://example.org/forms/x",
                    "definitionVersion": "1.0.0",
                    "signedAt": "2026-04-22T12:00:00Z",
                    "signingIntent": "urn:x:y:z",
                }
            }]
        });
        let result = lint(&resp);
        assert_eq!(result.document_type, Some(DocumentType::Response));
        assert!(
            result
                .diagnostics
                .iter()
                .any(|d| d.code == crate::LintCode::E900),
            "lint MUST reject pin-mismatch — got codes: {:?}",
            result
                .diagnostics
                .iter()
                .map(|d| &d.code)
                .collect::<Vec<_>>()
        );
        assert!(!result.valid);
    }

    /// E101 path should point to the specific location of the error.
    #[test]
    fn schema_validation_reports_correct_path() {
        let def = json!({
            "$formspec": "1.0",
            "url": "https://example.com/forms/x",
            "version": "1.0.0",
            "status": "draft",
            "title": "X",
            "items": [{"key": "f1", "type": "field", "label": "F1", "dataType": "blob"}]
        });
        let result = lint(&def);
        let e101: Vec<_> = result
            .diagnostics
            .iter()
            .filter(|d| d.code == crate::LintCode::E101)
            .collect();
        assert!(!e101.is_empty());
        // The path should reference items[0].dataType
        assert!(
            e101.iter()
                .any(|d| d.path.contains("items") && d.path.contains("dataType")),
            "E101 path should reference the dataType location, got paths: {:?}",
            e101.iter().map(|d| &d.path).collect::<Vec<_>>()
        );
    }
}
