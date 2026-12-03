//! Integration tests for Registry 1.1 runtime support in `formspec-eval`.

use std::collections::HashMap;

use fel_core::exact_json::{Value as JsonValue, native_json as json};
use fel_core::{ExtensionFunctions, Value as FelValue};
use formspec_eval::types::ValidationCode;
use formspec_eval::{
    CreateOptions, EvalContext, EvalOptions, EvalTrigger, ExtensionConstraint,
    ExtensionConstraintEvaluator, ExtensionConstraintOutcome, HostFelContext, PreparedDefinition,
    create_response, evaluate, validated_extension_constraints_from_registry_documents,
};
use rust_decimal::Decimal;

fn common_registry_doc() -> JsonValue {
    let raw: JsonValue = fel_core::exact_json::from_str(include_str!(
        "../../../registries/formspec-common.registry.json"
    ))
    .expect("embedded common registry must parse");
    raw
}

fn common_constraints() -> Vec<ExtensionConstraint> {
    validated_extension_constraints_from_registry_documents(&[common_registry_doc()])
        .expect("common registry constraints must extract cleanly")
}

struct OverrideAgeAndHostCheck {
    fail_with_error: bool,
}

impl ExtensionFunctions for OverrideAgeAndHostCheck {
    fn arity(&self, name: &str) -> Option<(usize, Option<usize>)> {
        match name {
            "x_formspec_age" => Some((1, Some(2))),
            "check_org_code" => Some((1, Some(1))),
            _ => None,
        }
    }

    fn invoke(&self, name: &str, args: &[FelValue]) -> Result<FelValue, String> {
        match name {
            "x_formspec_age" => Ok(FelValue::Number(Decimal::from(99))),
            "check_org_code" => Ok(FelValue::Boolean(matches!(
                args.first(),
                Some(FelValue::String(s)) if s == "ORG-OK"
            ))),
            _ => Err(format!("unexpected call {name}")),
        }
    }
}

impl ExtensionConstraintEvaluator for OverrideAgeAndHostCheck {
    fn supports(&self, extension_name: &str) -> Result<bool, String> {
        Ok(matches!(
            extension_name,
            "x-formspec-luhn" | "x-custom-range" | "x-throwing"
        ))
    }

    fn evaluate_constraint(
        &self,
        extension_name: &str,
        value: &JsonValue,
        config: Option<&JsonValue>,
        _item_path: &str,
    ) -> ExtensionConstraintOutcome {
        match extension_name {
            "x-formspec-luhn" => {
                if value.as_str() == Some("HOST-OVERRIDE") {
                    ExtensionConstraintOutcome::Pass
                } else {
                    ExtensionConstraintOutcome::Fail(Some("Host override rejected value".into()))
                }
            }
            "x-custom-range" => {
                let min = config
                    .and_then(|c| c.get("min"))
                    .and_then(|v| v.as_i64())
                    .unwrap_or(0);
                let got = value.as_i64().unwrap_or(-1);
                if got >= min {
                    ExtensionConstraintOutcome::Pass
                } else {
                    ExtensionConstraintOutcome::Fail(Some(format!("Must be >= {min}")))
                }
            }
            "x-throwing" => {
                if self.fail_with_error {
                    ExtensionConstraintOutcome::Error("boom in custom evaluator".into())
                } else {
                    ExtensionConstraintOutcome::Pass
                }
            }
            _ => ExtensionConstraintOutcome::Unsupported,
        }
    }
}

#[test]
fn builtins_evaluate_all_four_common_extensions_when_declared() {
    let def = json!({
        "$formspec": "1.0",
        "url": "urn:test:builtins",
        "version": "1.0.0",
        "title": "Built-ins",
        "items": [
            { "key": "card", "type": "field", "dataType": "string", "extensions": { "x-formspec-luhn": true } },
            { "key": "dob", "type": "field", "dataType": "date" },
            { "key": "ssn", "type": "field", "dataType": "string" },
            { "key": "itemsCount", "type": "field", "dataType": "integer" },
            { "key": "ageYears", "type": "field", "dataType": "integer" },
            { "key": "maskedSsn", "type": "field", "dataType": "string" },
            { "key": "pluralLabel", "type": "field", "dataType": "string" },
            { "key": "pluralExplicit", "type": "field", "dataType": "string" }
        ],
        "binds": [
            { "path": "ageYears", "calculate": "x_formspec_age($dob)" },
            { "path": "maskedSsn", "calculate": "x_formspec_mask($ssn, 4, '#')" },
            { "path": "pluralLabel", "calculate": "x_formspec_plural_category($itemsCount)" },
            { "path": "pluralExplicit", "calculate": "x_formspec_plural_category($itemsCount, 'pl')" }
        ]
    });

    let options = EvalOptions::new()
        .extension_constraints(common_constraints())
        .context(EvalContext {
            now_iso: Some("2026-06-15T12:00:00Z".into()),
            locale: Some("en-US".into()),
            ..EvalContext::default()
        });

    let mut valid_data = HashMap::new();
    valid_data.insert("card".into(), json!("4111111111111111"));
    valid_data.insert("dob".into(), json!("2000-06-15"));
    valid_data.insert("ssn".into(), json!("123456789"));
    valid_data.insert("itemsCount".into(), json!(3));

    let res = evaluate(&def, &valid_data, &options);
    assert!(!res.refused, "{:?}", res.validations);
    assert!(res.validations.is_empty(), "{:?}", res.validations);
    assert_eq!(res.values.get("ageYears"), Some(&json!(26)));
    assert_eq!(res.values.get("maskedSsn"), Some(&json!("#####6789")));
    assert_eq!(res.values.get("pluralLabel"), Some(&json!("other")));
    assert_eq!(res.values.get("pluralExplicit"), Some(&json!("few")));

    let mut invalid_data = valid_data;
    invalid_data.insert("card".into(), json!("4111111111111112"));
    invalid_data.insert("dob".into(), json!("2030-01-01"));
    let bad = evaluate(&def, &invalid_data, &options);
    assert_eq!(bad.validations.len(), 1, "{:?}", bad.validations);
    assert_eq!(bad.validations[0].path, "card");
    assert_eq!(bad.validations[0].code, ValidationCode::ConstraintFailed);
    assert_eq!(bad.values.get("ageYears"), Some(&json!(null)));
}

#[test]
fn builtins_stay_disabled_unless_declared_in_registry_constraints() {
    let def = json!({
        "$formspec": "1.0",
        "url": "urn:test:ungated",
        "version": "1.0.0",
        "title": "Ungated",
        "items": [
            { "key": "dob", "type": "field", "dataType": "date" },
            { "key": "age", "type": "field", "dataType": "integer" }
        ],
        "binds": [
            { "path": "age", "calculate": "x_formspec_age($dob, '2026-06-15')" }
        ]
    });
    let mut data = HashMap::new();
    data.insert("dob".into(), json!("2000-01-01"));
    let res = evaluate(&def, &data, &EvalOptions::default());
    assert!(res.refused);
    assert_eq!(res.validations[0].code, ValidationCode::UndefinedFunction);
}

#[test]
fn host_precedence_config_forwarding_and_throwing_evaluator_fail_closed() {
    let custom = vec![
        ExtensionConstraint {
            name: "x-formspec-luhn".into(),
            category: Some("constraint".into()),
            ..ExtensionConstraint::default()
        },
        ExtensionConstraint {
            name: "x-formspec-age".into(),
            category: Some("function".into()),
            ..ExtensionConstraint::default()
        },
        ExtensionConstraint {
            name: "x-custom-range".into(),
            category: Some("constraint".into()),
            ..ExtensionConstraint::default()
        },
        ExtensionConstraint {
            name: "x-throwing".into(),
            category: Some("constraint".into()),
            ..ExtensionConstraint::default()
        },
    ];
    let host = OverrideAgeAndHostCheck {
        fail_with_error: true,
    };
    let def = json!({
        "$formspec": "1.0",
        "url": "urn:test:host-precedence",
        "version": "1.0.0",
        "title": "Host precedence",
        "items": [
            { "key": "card", "type": "field", "dataType": "string", "extensions": { "x-formspec-luhn": true } },
            { "key": "score", "type": "field", "dataType": "integer", "extensions": { "x-custom-range": { "min": 10 } } },
            { "key": "boom", "type": "field", "dataType": "string", "extensions": { "x-throwing": true } },
            { "key": "dob", "type": "field", "dataType": "date" },
            { "key": "age", "type": "field", "dataType": "integer" }
        ],
        "binds": [
            { "path": "age", "calculate": "x_formspec_age($dob)" }
        ]
    });

    let mut data = HashMap::new();
    data.insert("card".into(), json!("HOST-OVERRIDE"));
    data.insert("score".into(), json!(5));
    data.insert("boom".into(), json!("anything"));
    data.insert("dob".into(), json!("2000-01-01"));

    let res = evaluate(
        &def,
        &data,
        &EvalOptions::new()
            .extension_constraints(custom)
            .extensions(&host)
            .constraint_evaluator(&host),
    );
    assert!(!res.refused);
    assert_eq!(res.values.get("age"), Some(&json!(99)));
    assert!(
        !res.validations.iter().any(|v| v.path == "card"),
        "{:?}",
        res.validations
    );
    let score_err = res.validations.iter().find(|v| v.path == "score").unwrap();
    assert_eq!(score_err.code, ValidationCode::ConstraintFailed);
    assert_eq!(score_err.message, "Must be >= 10");

    let boom_err = res.validations.iter().find(|v| v.path == "boom").unwrap();
    assert_eq!(boom_err.code, ValidationCode::ConstraintFailed);
    assert!(boom_err.message.contains("boom in custom evaluator"));
    assert!(res.diagnostics.iter().any(|d| {
        d.path == "boom"
            && d.code.as_deref() == Some("EXTENSION_CONSTRAINT_ERROR")
            && d.message == "boom in custom evaluator"
    }));
}

#[test]
fn unsupported_constraint_fails_closed_even_when_empty_while_vocab_concept_function_do_not_interfere() {
    let constraints = vec![
        ExtensionConstraint {
            name: "x-unsupported-rule".into(),
            category: Some("constraint".into()),
            ..ExtensionConstraint::default()
        },
        ExtensionConstraint {
            name: "x-vocab-tag".into(),
            category: Some("vocabulary".into()),
            ..ExtensionConstraint::default()
        },
        ExtensionConstraint {
            name: "x-concept-tag".into(),
            category: Some("concept".into()),
            ..ExtensionConstraint::default()
        },
        ExtensionConstraint {
            name: "x-fn-tag".into(),
            category: Some("function".into()),
            ..ExtensionConstraint::default()
        },
    ];
    let def = json!({
        "$formspec": "1.0",
        "url": "urn:test:unsupported-and-noninterference",
        "version": "1.0.0",
        "title": "Unsupported vs Noninterference",
        "items": [
            { "key": "emptyChecked", "type": "field", "dataType": "string", "extensions": { "x-unsupported-rule": true } },
            { "key": "vocabField", "type": "field", "dataType": "string", "extensions": { "x-vocab-tag": true } },
            { "key": "conceptField", "type": "field", "dataType": "string", "extensions": { "x-concept-tag": true } },
            { "key": "fnField", "type": "field", "dataType": "string", "extensions": { "x-fn-tag": true } }
        ]
    });
    let mut data = HashMap::new();
    data.insert("vocabField".into(), json!("ok"));
    data.insert("conceptField".into(), json!("ok"));
    data.insert("fnField".into(), json!("ok"));

    let res = evaluate(
        &def,
        &data,
        &EvalOptions::new().extension_constraints(constraints),
    );
    assert!(!res.refused);
    assert_eq!(res.validations.len(), 1, "{:?}", res.validations);
    assert_eq!(res.validations[0].path, "emptyChecked");
    assert_eq!(res.validations[0].code, ValidationCode::UnsupportedExtension);
}

#[test]
fn prepared_definition_cache_isolates_registry_changes_and_emits_non_refusal_lifecycle_findings() {
    let def = json!({
        "$formspec": "1.0",
        "url": "urn:test:cache-and-lifecycle",
        "version": "1.0.0",
        "title": "Cache and Lifecycle",
        "items": [
            { "key": "dob", "type": "field", "dataType": "date" },
            { "key": "age", "type": "field", "dataType": "integer" }
        ],
        "binds": [
            { "path": "age", "calculate": "age_years($dob, '2026-06-15')" }
        ]
    });
    let prepared = PreparedDefinition::new(def);
    let mut data = HashMap::new();
    data.insert("dob".into(), json!("2000-06-15"));

    // 1. No registry and no host -> generic UNDEFINED_FUNCTION refusal
    let first = prepared.evaluate(&data, &EvalOptions::default());
    assert!(first.refused);
    assert_eq!(first.validations[0].code, ValidationCode::UndefinedFunction);
    assert!(!first.validations[0].message.contains("loaded registry"));

    // 2. Declared-but-unimplemented registry function -> enriched message (cache must miss!)
    let unimplemented = vec![ExtensionConstraint {
        name: "x-custom-helper".into(),
        category: Some("function".into()),
        fel_name: Some("age_years".into()),
        status: "active".into(),
        ..ExtensionConstraint::default()
    }];
    let second = prepared.evaluate(
        &data,
        &EvalOptions::new().extension_constraints(unimplemented),
    );
    assert!(second.refused);
    assert_eq!(second.validations[0].code, ValidationCode::UndefinedFunction);
    assert!(second.validations[0].message.contains("loaded registry"));

    // 3. Deprecated built-in aliased via metadata.felName -> succeeds without refusal & emits Info
    let deprecated_builtin = vec![ExtensionConstraint {
        name: "x-formspec-age".into(),
        category: Some("function".into()),
        fel_name: Some("age_years".into()),
        status: "deprecated".into(),
        deprecation_notice: Some("Use exact_age instead".into()),
        ..ExtensionConstraint::default()
    }];
    let third = prepared.evaluate(
        &data,
        &EvalOptions::new().extension_constraints(deprecated_builtin),
    );
    assert!(!third.refused, "{:?}", third.validations);
    assert_eq!(third.values.get("age"), Some(&json!(26)));
    assert_eq!(third.validations.len(), 1);
    assert_eq!(third.validations[0].code, ValidationCode::ExtensionDeprecated);
    assert_eq!(third.validations[0].message, "Use exact_age instead");

    let disabled = prepared.evaluate(
        &data,
        &EvalOptions::new()
            .trigger(EvalTrigger::Disabled)
            .extension_constraints(vec![ExtensionConstraint {
                name: "x-formspec-age".into(),
                category: Some("function".into()),
                fel_name: Some("age_years".into()),
                status: "retired".into(),
                ..ExtensionConstraint::default()
            }]),
    );
    assert!(!disabled.refused);
    assert!(disabled.validations.is_empty());
}

#[test]
fn create_response_supports_registry_builtins_in_initial_value() {
    let def = json!({
        "$formspec": "1.0",
        "url": "urn:test:create-age",
        "version": "1.0.0",
        "title": "Create Age",
        "items": [
            { "key": "dob", "type": "field", "dataType": "date" },
            { "key": "age", "type": "field", "dataType": "integer", "initialValue": "=x_formspec_age($dob)" }
        ]
    });
    let created = create_response(
        &def,
        json!({ "dob": "2000-06-15" }),
        &CreateOptions {
            now_iso: Some("2026-06-15T00:00:00Z".into()),
            extension_constraints: common_constraints(),
            ..CreateOptions::default()
        },
    );
    assert!(!created.refused, "{:?}", created.diagnostics);
    assert_eq!(created.data.get("age"), Some(&json!(26)));
}

#[test]
fn supports_error_fails_closed_on_both_empty_and_populated_fields() {
    struct BrokenSupportEvaluator;
    impl ExtensionConstraintEvaluator for BrokenSupportEvaluator {
        fn supports(&self, extension_name: &str) -> Result<bool, String> {
            Err(format!("supports failed for {extension_name}"))
        }

        fn evaluate_constraint(
            &self,
            _extension_name: &str,
            _value: &JsonValue,
            _config: Option<&JsonValue>,
            _item_path: &str,
        ) -> ExtensionConstraintOutcome {
            ExtensionConstraintOutcome::Pass
        }
    }

    let def = json!({
        "$formspec": "1.0",
        "url": "urn:test:broken-supports",
        "version": "1.0.0",
        "title": "Broken supports",
        "items": [
            { "key": "emptyField", "type": "field", "dataType": "string", "extensions": { "x-org-rule": true } },
            { "key": "filledField", "type": "field", "dataType": "string", "extensions": { "x-org-rule": true } }
        ]
    });
    let constraints = vec![ExtensionConstraint {
        name: "x-org-rule".into(),
        category: Some("constraint".into()),
        ..ExtensionConstraint::default()
    }];
    let mut data = HashMap::new();
    data.insert("filledField".into(), json!("abc"));

    let res = evaluate(
        &def,
        &data,
        &EvalOptions::new()
            .extension_constraints(constraints)
            .constraint_evaluator(&BrokenSupportEvaluator),
    );
    assert!(!res.refused);
    for path in ["emptyField", "filledField"] {
        assert!(
            res.validations.iter().any(|v| {
                v.path == path
                    && v.code == ValidationCode::ConstraintFailed
                    && v.message.contains("supports failed for x-org-rule")
            }),
            "{:?}",
            res.validations
        );
        assert!(
            res.diagnostics.iter().any(|d| {
                d.path == path
                    && d.code.as_deref() == Some("EXTENSION_CONSTRAINT_ERROR")
                    && d.message == "supports failed for x-org-rule"
            }),
            "{:?}",
            res.diagnostics
        );
    }
}

#[test]
fn host_fel_context_evaluates_and_interpolates_registry_builtins() {
    let def = json!({
        "$formspec": "1.0",
        "url": "urn:test:host-fel-builtins",
        "version": "1.0.0",
        "title": "HostFelContext built-ins",
        "items": [
            { "key": "dob", "type": "field", "dataType": "date" },
            { "key": "ssn", "type": "field", "dataType": "string" }
        ]
    });
    let options = EvalOptions::new()
        .extension_constraints(common_constraints())
        .context(EvalContext {
            now_iso: Some("2026-06-15T12:00:00Z".into()),
            locale: Some("pl".into()),
            ..EvalContext::default()
        });
    let mut data = HashMap::new();
    data.insert("dob".into(), json!("2000-06-15"));
    data.insert("ssn".into(), json!("123456789"));

    let evaluated = evaluate(&def, &data, &options);
    let ctx = HostFelContext::from_evaluation(&def, &evaluated, &options);

    let age_eval = ctx
        .evaluate("x_formspec_age($dob)", "", false, Some("2026-06-15T12:00:00Z"), None)
        .unwrap();
    assert_eq!(age_eval.value, FelValue::Number(Decimal::from(26)));

    let (plural_eval, trace) = ctx
        .evaluate_traced("x_formspec_plural_category(3)", "", false, None, None)
        .unwrap();
    assert_eq!(plural_eval.value, FelValue::String("few".into()));
    assert!(!trace.steps.is_empty());

    let interp = ctx.interpolate("SSN {{x_formspec_mask($ssn, 4)}}", "", false, None, None);
    assert_eq!(interp.text, "SSN *****6789");
}
