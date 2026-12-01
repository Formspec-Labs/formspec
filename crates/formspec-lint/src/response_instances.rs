//! Diagnose Definition-local response instances and subject declarations.
// Rust guideline compliant 2026-02-21

use jsonschema::{ValidationError, error::ValidationErrorKind};
use serde_json::Value;

use crate::semantic_helpers::{error, json_path_member};
use crate::{LintCode, LintDiagnostic};

/// Give authored fixes to Definition schema errors for specific Core requirements.
pub(crate) fn schema_diagnostic(doc: &Value, err: &ValidationError<'_>) -> Option<LintDiagnostic> {
    let pointer = err.instance_path().as_str();
    let (code, path, message) = match err.schema_path().as_str() {
        "/$defs/Instance/oneOf" => {
            let instance = err.instance().as_object()?;
            let path = instance_path(pointer)?;
            match (
                instance.contains_key("source"),
                instance.contains_key("response"),
            ) {
                (true, true) => (
                    LintCode::E305,
                    path,
                    "An instance may declare either source or response, or inline data alone",
                ),
                (false, true) if !instance.contains_key("schema") => (
                    LintCode::E308,
                    format!("{path}.schema"),
                    "A response instance requires a path-keyed schema",
                ),
                (false, false) if !instance.contains_key("data") => (
                    LintCode::E305,
                    path,
                    "An instance requires source, response, or inline data",
                ),
                _ => return None,
            }
        }
        "/$defs/Instance/properties/schema/type" => {
            let instance_pointer = pointer.strip_suffix("/schema")?;
            doc.pointer(instance_pointer)?.get("response")?;
            (
                LintCode::E308,
                format!("{}.schema", instance_path(instance_pointer)?),
                "A response instance requires a path-keyed schema object",
            )
        }
        "/properties/subject/properties/keys/additionalProperties/dependentSchemas/authorizationParent/properties/dataType/const" => {
            (
                LintCode::E309,
                subject_key_path(pointer.strip_suffix("/dataType")?, "authorizationParent")?,
                "authorizationParent requires a string subject key",
            )
        }
        "/properties/subject/properties/keys/additionalProperties/properties/minted/type" => (
            LintCode::E312,
            subject_key_path(pointer.strip_suffix("/minted")?, "minted")?,
            "minted must be a boolean",
        ),
        "/properties/subject/properties/keys/additionalProperties/then/properties/dataType/const" => {
            (
                LintCode::E312,
                subject_key_path(pointer.strip_suffix("/dataType")?, "minted")?,
                "minted requires a string subject key",
            )
        }
        "/properties/subject/properties/keys/additionalProperties/then/properties/authorizationParent" => {
            (
                LintCode::E312,
                subject_key_path(pointer.strip_suffix("/authorizationParent")?, "minted")?,
                "A minted subject key cannot declare authorizationParent",
            )
        }
        "/properties/subject/properties/keys/additionalProperties/properties/dataType/enum" => (
            LintCode::E311,
            subject_key_path(pointer.strip_suffix("/dataType")?, "dataType")?,
            "A subject key must declare dataType string or integer",
        ),
        "/properties/subject/properties/keys/additionalProperties/required" if matches!(err.kind(), ValidationErrorKind::Required { property } if property == "dataType") => {
            (
                LintCode::E311,
                subject_key_path(pointer, "dataType")?,
                "A subject key must declare dataType string or integer",
            )
        }
        _ => return None,
    };
    Some(error(code, code.pass(), path, message))
}

/// Format a schema error at a named Definition instance.
fn instance_path(pointer: &str) -> Option<String> {
    let name = pointer.strip_prefix("/instances/")?;
    Some(json_path_member("$.instances", &decode_pointer_key(name)))
}

/// Format a schema error at a declaration property of a named subject key.
fn subject_key_path(pointer: &str, property: &str) -> Option<String> {
    let key = pointer.strip_prefix("/subject/keys/")?;
    let path = json_path_member("$.subject.keys", &decode_pointer_key(key));
    Some(format!("{path}.{property}"))
}

/// Decode one escaped JSON Pointer member name.
fn decode_pointer_key(key: &str) -> String {
    key.replace("~1", "/").replace("~0", "~")
}

/// Check selection predicates and repeatable-group `rowReferences` against the consuming Definition.
pub(crate) fn lint_definition(doc: &Value) -> Vec<LintDiagnostic> {
    let mut diagnostics = Vec::new();
    let subject_keys = doc.pointer("/subject/keys").and_then(Value::as_object);
    if let Some(instances) = doc.get("instances").and_then(Value::as_object) {
        for (name, instance) in instances {
            let Some(predicates) = instance
                .pointer("/response/subject")
                .and_then(Value::as_array)
            else {
                continue;
            };
            let instance_path = json_path_member("$.instances", name);
            for (index, predicate) in predicates.iter().enumerate() {
                let path = format!("{instance_path}.response.subject[{index}]");
                if predicate.pointer("/from/routeParam").is_some() {
                    diagnostics.push(error(
                        LintCode::E306,
                        3,
                        format!("{path}.from.routeParam"),
                        "Definition instance predicates must use from.subject",
                    ));
                }

                let Some(key) = predicate.pointer("/from/subject").and_then(Value::as_str) else {
                    continue;
                };
                if !subject_keys.is_some_and(|keys| keys.contains_key(key)) {
                    diagnostics.push(error(
                        LintCode::E307,
                        3,
                        format!("{path}.from.subject"),
                        format!("Subject key {key:?} is not declared in this Definition"),
                    ));
                }
            }
        }
    }
    check_row_references(doc, subject_keys, &mut diagnostics);
    diagnostics
}

/// Validate repeatable-group `rowReferences` (`keyField`, `targetPath`, `selection.status`, `selection.subject`).
fn check_row_references(
    doc: &Value,
    subject_keys: Option<&serde_json::Map<String, Value>>,
    diagnostics: &mut Vec<LintDiagnostic>,
) {
    let Some(items) = doc.get("items").and_then(Value::as_array) else {
        return;
    };
    check_row_reference_items(items, "$.items", subject_keys, false, diagnostics);
}

/// Recursively validate `rowReferences` across Definition item arrays.
fn check_row_reference_items(
    items: &[Value],
    json_parent: &str,
    subject_keys: Option<&serde_json::Map<String, Value>>,
    in_repeatable_ancestor: bool,
    diagnostics: &mut Vec<LintDiagnostic>,
) {
    use formspec_core::definition_items::{
        DefinitionItemKeyPolicy, visit_definition_items_json_shallow,
    };
    use formspec_core::path_utils::Path;

    visit_definition_items_json_shallow(
        items,
        json_parent,
        None,
        DefinitionItemKeyPolicy::RequireStringKey,
        &mut |entry| {
            let item = entry.item;
            let children = item.get("children").and_then(Value::as_array);
            let is_repeat_group = item.get("type").and_then(Value::as_str) == Some("group")
                && item.get("repeatable") == Some(&Value::Bool(true));
            if is_repeat_group
                && let Some(refs) = item.get("rowReferences").and_then(Value::as_array)
            {
                for (idx, row_ref) in refs.iter().enumerate() {
                    let ref_path = format!("{}.rowReferences[{idx}]", entry.json_path);
                    if in_repeatable_ancestor {
                        diagnostics.push(error(
                            LintCode::E300,
                            3,
                            ref_path.clone(),
                            "rowReferences cannot be declared inside an ancestor repeatable group",
                        ));
                    }
                    if let Some(key_field) = row_ref.get("keyField").and_then(Value::as_str) {
                        let valid_key_child = children.is_some_and(|kids| {
                            kids.iter().any(|child| {
                                child.get("key").and_then(Value::as_str) == Some(key_field)
                                    && child.get("type").and_then(Value::as_str) == Some("field")
                                    && matches!(
                                        child.get("dataType").and_then(Value::as_str),
                                        Some("string" | "text" | "integer" | "choice" | "uri")
                                    )
                            })
                        });
                        if !valid_key_child {
                            diagnostics.push(error(
                                LintCode::E300,
                                3,
                                format!("{ref_path}.keyField"),
                                format!(
                                    "rowReferences.keyField {key_field:?} must name a direct string or integer scalar child field of this repeatable group"
                                ),
                            ));
                        }
                    }
                    if let Some(target_path) = row_ref.get("targetPath").and_then(Value::as_str) {
                        let parsed = Path::parse(target_path);
                        let valid_path = !parsed.segments.is_empty()
                            && !target_path.starts_with('.')
                            && !target_path.ends_with('.')
                            && !target_path.contains("..");
                        if !valid_path {
                            diagnostics.push(error(
                                LintCode::E300,
                                3,
                                format!("{ref_path}.targetPath"),
                                format!("rowReferences.targetPath {target_path:?} must be a valid non-empty FieldRef"),
                            ));
                        }
                    }
                    if let Some(selection) = row_ref.get("selection") {
                        if selection.get("status").and_then(Value::as_str) != Some("completed") {
                            diagnostics.push(error(
                                LintCode::E305,
                                3,
                                format!("{ref_path}.selection.status"),
                                "rowReferences.selection.status must be \"completed\"",
                            ));
                        }
                        if selection.get("mapping").is_some() {
                            diagnostics.push(error(
                                LintCode::E305,
                                3,
                                format!("{ref_path}.selection.mapping"),
                                "rowReferences.selection cannot declare mapping",
                            ));
                        }
                        if let Some(predicates) =
                            selection.get("subject").and_then(Value::as_array)
                        {
                            for (p_idx, predicate) in predicates.iter().enumerate() {
                                let p_path = format!("{ref_path}.selection.subject[{p_idx}]");
                                if predicate.pointer("/from/routeParam").is_some() {
                                    diagnostics.push(error(
                                        LintCode::E306,
                                        3,
                                        format!("{p_path}.from.routeParam"),
                                        "Definition rowReferences predicates must use from.subject",
                                    ));
                                }
                                let Some(key) =
                                    predicate.pointer("/from/subject").and_then(Value::as_str)
                                else {
                                    continue;
                                };
                                if !subject_keys.is_some_and(|keys| keys.contains_key(key)) {
                                    diagnostics.push(error(
                                        LintCode::E307,
                                        3,
                                        format!("{p_path}.from.subject"),
                                        format!(
                                            "Subject key {key:?} is not declared in this Definition"
                                        ),
                                    ));
                                }
                            }
                        }
                    }
                }
            }
            if let Some(kids) = children {
                check_row_reference_items(
                    kids,
                    &format!("{}.children", entry.json_path),
                    subject_keys,
                    in_repeatable_ancestor || is_repeat_group,
                    diagnostics,
                );
            }
        },
    );
}
