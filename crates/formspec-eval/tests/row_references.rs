//! Tests Submit-time repeatable row referential integrity (`REFERENCED_ROW_REMOVED`, `fs-rir8`).
// Rust guideline compliant 2026-02-21

use std::collections::{BTreeMap, BTreeSet, HashMap};

use fel_core::exact_json::{Value, native_json as json};
use formspec_core::{collect_referenced_keys, extract_row_references};
use formspec_eval::types::{ConstraintKind, ValidationCode};
use formspec_eval::{EvalOptions, EvalTrigger, evaluate};

/// Builds a single-`rowReferences` Definition fixture for Submit integrity tests.
fn list_definition() -> Value {
    json!({
        "$formspec": "1.0",
        "url": "urn:example:entries-list",
        "version": "1.0.0",
        "status": "active",
        "title": "Entries list",
        "subject": {"type": "urn:example:org", "keys": {"org": {"dataType": "string"}}},
        "items": [{
            "key": "entries",
            "type": "group",
            "repeatable": true,
            "label": "Entries",
            "rowReferences": [{
                "keyField": "entryId",
                "selection": {
                    "definition": {"url": "urn:example:followup"},
                    "subject": [{"key": "org", "op": "eq", "from": {"subject": "org"}}],
                    "status": "completed",
                    "cardinality": "latest-per-subject",
                    "pin": "none"
                },
                "targetPath": "refs[*].entryId"
            }],
            "children": [
                {"key": "entryId", "type": "field", "dataType": "string", "label": "Entry ID"},
                {"key": "externalCode", "type": "field", "dataType": "string", "label": "External Code"},
                {"key": "name", "type": "field", "dataType": "string", "label": "Name"}
            ]
        }]
    })
}

/// Builds `EvalOptions` with referenced keys keyed by `(groupPath, keyField)`.
fn eval_options_with_refs(
    trigger: EvalTrigger,
    by_key_field: BTreeMap<String, BTreeSet<String>>,
) -> EvalOptions<'static> {
    let mut map = BTreeMap::new();
    map.insert("entries".to_owned(), by_key_field);
    let mut opts = EvalOptions {
        trigger,
        ..Default::default()
    };
    opts.context.referenced_row_keys = map;
    opts
}

/// Verifies Submit refusal for missing referenced rows without blocking edits or leaking foreign payloads.
#[test]
fn submit_refuses_removing_referenced_row_while_allowing_unreferenced_removal_and_editing() {
    let def = list_definition();
    let std_def: serde_json::Value = serde_json::to_value(&def).expect("serialize definition");
    let decls = extract_row_references(&std_def);
    assert_eq!(decls.len(), 1);

    let filed_followup = serde_json::json!({
        "refs": [{"entryId": "row-referenced"}],
        "sensitiveNote": "other-form-private-text"
    });
    let referenced = collect_referenced_keys(&decls[0].target_path, &[&filed_followup]);
    assert_eq!(referenced, BTreeSet::from(["row-referenced".to_owned()]));
    let refs_map = BTreeMap::from([("entryId".to_owned(), referenced)]);

    // Removing the unreferenced row `row-unreferenced` while keeping `row-referenced` passes Submit.
    let mut keep_referenced = HashMap::new();
    keep_referenced.insert(
        "entries".to_owned(),
        json!([{"entryId": "row-referenced", "externalCode": "ext-1", "name": "Keep"}]),
    );
    let pass_res = evaluate(
        &def,
        &keep_referenced,
        &eval_options_with_refs(EvalTrigger::Submit, refs_map.clone()),
    );
    assert!(pass_res.validations.is_empty(), "{:#?}", pass_res.validations);

    // Removing `row-referenced` refuses Submit cleanly, naming missingKey with zero foreign disclosure.
    let mut drop_referenced = HashMap::new();
    drop_referenced.insert(
        "entries".to_owned(),
        json!([{"entryId": "row-other", "externalCode": "ext-other", "name": "Other"}]),
    );
    let edit_res = evaluate(
        &def,
        &drop_referenced,
        &eval_options_with_refs(EvalTrigger::Continuous, refs_map.clone()),
    );
    assert!(
        edit_res.validations.is_empty(),
        "Continuous editing should not block row removal: {:#?}",
        edit_res.validations
    );

    let submit_res = evaluate(
        &def,
        &drop_referenced,
        &eval_options_with_refs(EvalTrigger::Submit, refs_map),
    );
    assert_eq!(submit_res.validations.len(), 1, "{:#?}", submit_res.validations);
    let finding = &submit_res.validations[0];
    assert_eq!(finding.code, ValidationCode::ReferencedRowRemoved);
    assert_eq!(finding.constraint_kind, ConstraintKind::Constraint);
    assert_eq!(finding.path, "entries");
    assert_eq!(
        finding.context.as_ref().and_then(|c| c.get("missingKey")),
        Some(&json!("row-referenced"))
    );
    assert!(!finding.message.contains("other-form-private-text"));
    assert!(!finding.message.contains("urn:example:followup"));
}

/// Verifies multiple `rowReferences` rules with distinct `keyField`s on one group do not cross-contaminate.
#[test]
fn multiple_row_references_with_distinct_key_fields_stay_isolated() {
    let mut def = list_definition();
    let second_rule = json!({
        "keyField": "externalCode",
        "selection": {
            "definition": {"url": "urn:example:audit"},
            "subject": [{"key": "org", "op": "eq", "from": {"subject": "org"}}],
            "status": "completed",
            "cardinality": "latest-per-subject",
            "pin": "none"
        },
        "targetPath": "audit[*].code"
    });
    def["items"][0]["rowReferences"]
        .as_array_mut()
        .expect("rowReferences array")
        .push(second_rule);

    let refs_map = BTreeMap::from([
        ("entryId".to_owned(), BTreeSet::from(["row-1".to_owned()])),
        ("externalCode".to_owned(), BTreeSet::from(["ext-2".to_owned()])),
    ]);

    let mut both_present = HashMap::new();
    both_present.insert(
        "entries".to_owned(),
        json!([
            {"entryId": "row-1", "externalCode": "ext-A", "name": "First"},
            {"entryId": "row-B", "externalCode": "ext-2", "name": "Second"}
        ]),
    );
    let pass_res = evaluate(
        &def,
        &both_present,
        &eval_options_with_refs(EvalTrigger::Submit, refs_map.clone()),
    );
    assert!(pass_res.validations.is_empty(), "{:#?}", pass_res.validations);

    // Dropping only row-1 reports only missingKey="row-1" for keyField="entryId".
    let mut dropped_first = HashMap::new();
    dropped_first.insert(
        "entries".to_owned(),
        json!([{"entryId": "row-B", "externalCode": "ext-2", "name": "Second"}]),
    );
    let fail_res = evaluate(
        &def,
        &dropped_first,
        &eval_options_with_refs(EvalTrigger::Submit, refs_map),
    );
    assert_eq!(fail_res.validations.len(), 1, "{:#?}", fail_res.validations);
    assert_eq!(
        fail_res.validations[0].context.as_ref().and_then(|c| c.get("keyField")),
        Some(&json!("entryId"))
    );
    assert_eq!(
        fail_res.validations[0].context.as_ref().and_then(|c| c.get("missingKey")),
        Some(&json!("row-1"))
    );
}
