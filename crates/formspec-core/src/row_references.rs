//! Cross-form repeatable-group referential integrity helpers (`rowReferences`, Core §4.2.2.2).
// Rust guideline compliant 2026-02-21

use std::collections::{BTreeSet, HashSet};

use fel_core::exact_json::JsonTree;
use serde_json::Value;

use crate::definition_items::{
    DefinitionItemKeyPolicy, visit_definition_items_json_shallow,
};
use crate::path_utils::{Path, PathSegment};

/// Minimal evaluation rule extracted for Submit-time referential integrity checking.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RowReferenceRule {
    /// Dotted Group path in Response `data` (e.g. `"entries"` or `"section.entries"`).
    pub group_path: String,
    /// Direct scalar child field key identifying each repeat row.
    pub key_field: String,
    /// Optional authored refusal message.
    pub message: Option<String>,
}

/// A parsed `rowReferences` declaration attached to a repeatable Group in a Definition.
#[derive(Debug, Clone, PartialEq)]
pub struct RowReferenceDecl {
    /// Dotted Group path in Response `data` (e.g. `"entries"` or `"section.entries"`).
    pub group_path: String,
    /// Direct scalar child field key identifying each repeat row (e.g. `"entryId"`).
    pub key_field: String,
    /// Authored `ResponseSelection` finding filed Responses that may reference this Group's rows.
    pub selection: Value,
    /// FieldRef path in each selected Response's `data` holding referenced row key(s).
    pub target_path: String,
    /// Optional authored refusal message.
    pub message: Option<String>,
}

/// Extracts all `rowReferences` declarations from a Definition's `items`.
///
/// # Examples
///
/// ```
/// use formspec_core::row_references::extract_row_references;
/// use serde_json::json;
///
/// assert!(extract_row_references(&json!({"items": []})).is_empty());
/// ```
pub fn extract_row_references(definition: &Value) -> Vec<RowReferenceDecl> {
    let mut decls = Vec::new();
    let Some(items) = definition.get("items").and_then(Value::as_array) else {
        return decls;
    };
    collect_from_items(items, "$", None, &mut decls);
    decls
}

/// JSON tree node extensions needed for reading boolean flags and integer row keys.
pub trait RowReferenceTree: JsonTree {
    /// Returns a boolean value if this node is a JSON boolean.
    fn as_bool_flag(&self) -> Option<bool>;
    /// Returns an exact integer key string if this node is a JSON integer.
    fn as_int_key_string(&self) -> Option<String>;
}

impl RowReferenceTree for fel_core::exact_json::Value {
    fn as_bool_flag(&self) -> Option<bool> {
        self.as_bool()
    }

    fn as_int_key_string(&self) -> Option<String> {
        if let Some(n) = self.as_i64() {
            Some(n.to_string())
        } else {
            self.as_u64().map(|n| n.to_string())
        }
    }
}

impl RowReferenceTree for Value {
    fn as_bool_flag(&self) -> Option<bool> {
        self.as_bool()
    }

    fn as_int_key_string(&self) -> Option<String> {
        if let Some(n) = self.as_i64() {
            Some(n.to_string())
        } else {
            self.as_u64().map(|n| n.to_string())
        }
    }
}

/// Extracts minimal [`RowReferenceRule`] rules from a Definition tree.
///
/// # Examples
///
/// ```
/// use formspec_core::row_references::extract_row_reference_rules;
/// use serde_json::json;
///
/// assert!(extract_row_reference_rules(&json!({"items": []})).is_empty());
/// ```
pub fn extract_row_reference_rules<V: RowReferenceTree>(definition: &V) -> Vec<RowReferenceRule> {
    let mut rules = Vec::new();
    let Some(items) = definition.get("items").and_then(V::as_array) else {
        return rules;
    };
    collect_rules_from_items(items, None, &mut rules);
    rules
}

/// Recursively collects full `rowReferences` declarations from repeatable Group items.
fn collect_from_items(
    items: &[Value],
    json_parent: &str,
    parent_path: Option<&str>,
    out: &mut Vec<RowReferenceDecl>,
) {
    visit_definition_items_json_shallow(
        items,
        json_parent,
        parent_path,
        DefinitionItemKeyPolicy::RequireStringKey,
        &mut |entry| {
            let item = entry.item;
            let is_repeat_group = item.get("type").and_then(Value::as_str) == Some("group")
                && item.get("repeatable") == Some(&Value::Bool(true));
            if is_repeat_group
                && let Some(refs) = item.get("rowReferences").and_then(Value::as_array)
            {
                for row_ref in refs {
                    let Some(key_field) = row_ref
                        .get("keyField")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                    else {
                        continue;
                    };
                    let Some(target_path) = row_ref
                        .get("targetPath")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                    else {
                        continue;
                    };
                    let Some(selection) = row_ref.get("selection") else {
                        continue;
                    };
                    let message = row_ref
                        .get("message")
                        .and_then(Value::as_str)
                        .filter(|s| !s.is_empty())
                        .map(str::to_owned);
                    out.push(RowReferenceDecl {
                        group_path: entry.dotted_path.clone(),
                        key_field: key_field.to_owned(),
                        selection: selection.clone(),
                        target_path: target_path.to_owned(),
                        message,
                    });
                }
            }
            if let Some(children) = item.get("children").and_then(Value::as_array) {
                let mut child_parent = entry.dotted_path.clone();
                if is_repeat_group {
                    child_parent.push_str("[*]");
                }
                collect_from_items(
                    children,
                    &format!("{}.children", entry.json_path),
                    Some(&child_parent),
                    out,
                );
            }
        },
    );
}

/// Recursively collects minimal Submit-check rules across any [`RowReferenceTree`] Definition.
fn collect_rules_from_items<V: RowReferenceTree>(
    items: &[V],
    parent_path: Option<&str>,
    out: &mut Vec<RowReferenceRule>,
) {
    for item in items {
        let Some(key) = item
            .get("key")
            .and_then(V::as_str)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        let dotted_path = match parent_path {
            Some(prefix) => format!("{prefix}.{key}"),
            None => key.to_owned(),
        };
        let is_repeat_group = item.get("type").and_then(V::as_str) == Some("group")
            && item
                .get("repeatable")
                .is_some_and(|v| v.as_bool_flag() == Some(true));
        if is_repeat_group
            && let Some(refs) = item.get("rowReferences").and_then(V::as_array)
        {
            for row_ref in refs {
                let Some(key_field) = row_ref
                    .get("keyField")
                    .and_then(V::as_str)
                    .filter(|s| !s.is_empty())
                else {
                    continue;
                };
                let message = row_ref
                    .get("message")
                    .and_then(V::as_str)
                    .filter(|s| !s.is_empty())
                    .map(str::to_owned);
                out.push(RowReferenceRule {
                    group_path: dotted_path.clone(),
                    key_field: key_field.to_owned(),
                    message,
                });
            }
        }
        if let Some(children) = item.get("children").and_then(V::as_array) {
            let mut child_parent = dotted_path;
            if is_repeat_group {
                child_parent.push_str("[*]");
            }
            collect_rules_from_items(children, Some(&child_parent), out);
        }
    }
}

/// Converts a scalar row identifier JSON value (`string` or integer) into its canonical key string.
fn canonical_row_key(value: &Value) -> Option<String> {
    match value {
        Value::String(s) if !s.is_empty() => Some(s.clone()),
        Value::Number(n) if n.is_i64() || n.is_u64() => Some(n.to_string()),
        _ => None,
    }
}

/// Converts any exact/standard [`RowReferenceTree`] node into its canonical scalar key string.
fn canonical_row_key_tree<V: RowReferenceTree>(value: &V) -> Option<String> {
    if let Some(s) = value.as_str() {
        return (!s.is_empty()).then(|| s.to_owned());
    }
    value.as_int_key_string()
}

/// Collects distinct referenced keys at `target_path` across delivered values.
///
/// Handles dotted navigation, `[*]` repeat arrays, explicit `[index]` access, and scalar or array leaf values.
///
/// # Examples
///
/// ```
/// use formspec_core::row_references::collect_referenced_keys;
/// use serde_json::json;
///
/// let doc = json!({"refs": [{"entryId": "r1"}]});
/// assert!(collect_referenced_keys("refs[*].entryId", &[&doc]).contains("r1"));
/// ```
pub fn collect_referenced_keys(target_path: &str, response_data_values: &[&Value]) -> BTreeSet<String> {
    let mut keys = BTreeSet::new();
    let parsed = Path::parse(target_path);
    if parsed.segments.is_empty() {
        return keys;
    }
    for value in response_data_values {
        collect_at_segments(value, &parsed.segments, &mut keys);
    }
    keys
}

/// Recursively walks a JSON value along `segments` and collects referenced leaf scalar keys.
fn collect_at_segments(current: &Value, segments: &[PathSegment], out: &mut BTreeSet<String>) {
    let Some((first, tail)) = segments.split_first() else {
        if let Some(arr) = current.as_array() {
            for elem in arr {
                if let Some(k) = canonical_row_key(elem) {
                    out.insert(k);
                }
            }
        } else if let Some(k) = canonical_row_key(current) {
            out.insert(k);
        }
        return;
    };
    match first {
        PathSegment::Exact(key) => {
            if let Some(next) = current.as_object().and_then(|obj| obj.get(key)) {
                collect_at_segments(next, tail, out);
            }
        }
        PathSegment::Wildcard => {
            if let Some(arr) = current.as_array() {
                for elem in arr {
                    collect_at_segments(elem, tail, out);
                }
            }
        }
        PathSegment::Indexed(idx) => {
            if let Some(next) = current.as_array().and_then(|arr| arr.get(*idx)) {
                collect_at_segments(next, tail, out);
            }
        }
        _ => {}
    }
}

/// Returns sorted referenced keys missing from `data` rows.
///
/// # Examples
///
/// ```
/// use std::collections::BTreeSet;
/// use formspec_core::row_references::missing_referenced_row_keys;
/// use serde_json::json;
///
/// let refs = BTreeSet::from(["r1".to_owned()]);
/// let missing = missing_referenced_row_keys("entries", "entryId", &json!({"entries": []}), &refs);
/// assert_eq!(missing, vec!["r1".to_owned()]);
/// ```
pub fn missing_referenced_row_keys<V: RowReferenceTree>(
    group_path: &str,
    key_field: &str,
    data: &V,
    referenced_keys: &BTreeSet<String>,
) -> Vec<String> {
    if referenced_keys.is_empty() {
        return Vec::new();
    }
    let parsed = Path::parse(group_path);
    let mut present = HashSet::new();
    if !parsed.segments.is_empty() {
        collect_present_row_keys(data, &parsed.segments, key_field, &mut present);
    }
    referenced_keys
        .iter()
        .filter(|key| !present.contains(key.as_str()))
        .cloned()
        .collect()
}

/// Walks `data` along `segments` to reach row array(s) and records every present row's `key_field`.
fn collect_present_row_keys<V: RowReferenceTree>(
    current: &V,
    segments: &[PathSegment],
    key_field: &str,
    present: &mut HashSet<String>,
) {
    let Some((first, tail)) = segments.split_first() else {
        let Some(rows) = current.as_array() else {
            return;
        };
        for row in rows {
            if let Some(val) = row.get(key_field)
                && let Some(key) = canonical_row_key_tree(val)
            {
                present.insert(key);
            }
        }
        return;
    };
    match first {
        PathSegment::Exact(key) => {
            if let Some(next) = current.get(key) {
                collect_present_row_keys(next, tail, key_field, present);
            }
        }
        PathSegment::Wildcard => {
            if let Some(arr) = current.as_array() {
                for elem in arr {
                    collect_present_row_keys(elem, tail, key_field, present);
                }
            }
        }
        PathSegment::Indexed(idx) => {
            if let Some(arr) = current.as_array()
                && let Some(elem) = arr.get(*idx)
            {
                collect_present_row_keys(elem, tail, key_field, present);
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn extracts_and_detects_missing_referenced_row_keys() {
        let def = json!({
            "items": [{
                "key": "entries",
                "type": "group",
                "repeatable": true,
                "label": "Entries",
                "rowReferences": [{
                    "keyField": "entryId",
                    "selection": {
                        "definition": {"url": "urn:example:followup"},
                        "subject": [],
                        "status": "completed",
                        "cardinality": "latest-per-subject"
                    },
                    "targetPath": "refs[*].entryId"
                }],
                "children": [{"key": "entryId", "type": "field", "dataType": "string", "label": "ID"}]
            }]
        });

        let decls = extract_row_references(&def);
        assert_eq!(decls.len(), 1);
        assert_eq!(decls[0].group_path, "entries");
        assert_eq!(decls[0].key_field, "entryId");
        assert_eq!(extract_row_reference_rules(&def).len(), 1);

        let filing = json!({"refs": [{"entryId": "row-1"}, {"entryId": "row-2"}]});
        let referenced = collect_referenced_keys(&decls[0].target_path, &[&filing]);
        assert_eq!(
            referenced,
            BTreeSet::from(["row-1".to_owned(), "row-2".to_owned()])
        );

        let intact = json!({"entries": [{"entryId": "row-1"}, {"entryId": "row-2"}, {"entryId": "row-3"}]});
        assert!(missing_referenced_row_keys("entries", "entryId", &intact, &referenced).is_empty());

        let removed = json!({"entries": [{"entryId": "row-1"}]});
        assert_eq!(
            missing_referenced_row_keys("entries", "entryId", &removed, &referenced),
            vec!["row-2".to_owned()]
        );
    }
}
