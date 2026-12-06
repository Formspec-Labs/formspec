//! Registry client, vocabulary resolution, and extension usage validation (`wasm_bindgen`).
// Rust guideline compliant 2026-02-21

#[cfg(feature = "registry-api")]
use std::collections::HashMap;

use formspec_core::JsonWireStyle;
use formspec_core::registry_client::{
    Registry, parse_vocabulary_filter_value, resolve_vocabulary_across,
    resolved_vocabulary_to_json_value,
};
#[cfg(feature = "registry-api")]
use formspec_core::registry_client::{
    self, parse_registry_entry_status, registry_entry_to_json_value,
    registry_parse_summary_to_json_value, version_constraint_option,
};
#[cfg(feature = "registry-api")]
use formspec_core::{
    extension_usage_issues_to_json_value, json_definition_items_tree_from_value,
    map_registry_from_extension_entry_map, validate_extension_usage,
};
use serde_json::Value;
use wasm_bindgen::prelude::*;

#[cfg(feature = "registry-api")]
use crate::json_host::parse_json_as;
use crate::json_host::{parse_value_str, to_json_string};

#[cfg(feature = "registry-api")]
#[wasm_bindgen(js_name = "parseRegistry")]
pub fn parse_registry(registry_json: &str) -> Result<String, JsError> {
    let val: Value = parse_value_str(registry_json, "JSON").map_err(|e| JsError::new(&e))?;
    let registry = Registry::from_json(&val).map_err(|e| JsError::new(&e.to_string()))?;
    let issues = registry.validate();
    let json =
        registry_parse_summary_to_json_value(&registry, &val, &issues, JsonWireStyle::JsCamel);
    to_json_string(&json).map_err(|e| JsError::new(&e))
}

#[cfg(feature = "registry-api")]
#[wasm_bindgen(js_name = "findRegistryEntry")]
pub fn find_registry_entry(
    registry_json: &str,
    name: &str,
    version_constraint: &str,
) -> Result<String, JsError> {
    find_registry_entry_inner(registry_json, name, version_constraint).map_err(|e| JsError::new(&e))
}

#[cfg(feature = "registry-api")]
pub(crate) fn find_registry_entry_inner(
    registry_json: &str,
    name: &str,
    version_constraint: &str,
) -> Result<String, String> {
    let val: Value = parse_value_str(registry_json, "JSON")?;
    let registry = Registry::from_json(&val).map_err(|e| e.to_string())?;
    let entry = registry.find_one(name, version_constraint_option(version_constraint));
    match entry {
        Some(e) => {
            let json = registry_entry_to_json_value(e, JsonWireStyle::JsCamel);
            to_json_string(&json)
        }
        None => Ok("null".to_string()),
    }
}

#[cfg(feature = "registry-api")]
#[wasm_bindgen(js_name = "validateLifecycleTransition")]
pub fn validate_lifecycle_transition_wasm(from: &str, to: &str) -> bool {
    let from_status = match parse_registry_entry_status(from) {
        Some(s) => s,
        None => return false,
    };
    let to_status = match parse_registry_entry_status(to) {
        Some(s) => s,
        None => return false,
    };
    registry_client::validate_lifecycle_transition(from_status, to_status)
}

#[cfg(feature = "registry-api")]
#[wasm_bindgen(js_name = "wellKnownRegistryUrl")]
pub fn well_known_registry_url(base_url: &str) -> String {
    registry_client::well_known_url(base_url)
}

#[cfg(feature = "registry-api")]
#[wasm_bindgen(js_name = "validateExtensionUsage")]
pub fn validate_extension_usage_wasm(
    items_json: &str,
    registry_entries_json: &str,
) -> Result<String, JsError> {
    let item_values: Value =
        parse_value_str(items_json, "items JSON").map_err(|e| JsError::new(&e))?;
    let items =
        json_definition_items_tree_from_value(&item_values).map_err(|e| JsError::new(&e))?;
    let registry_entries: HashMap<String, Value> =
        parse_json_as(registry_entries_json, "registry entries JSON")
            .map_err(|e| JsError::new(&e))?;
    let registry = map_registry_from_extension_entry_map(&registry_entries);
    let issues = validate_extension_usage(&items, &registry);
    let json = extension_usage_issues_to_json_value(&issues);
    to_json_string(&json).map_err(|e| JsError::new(&e))
}

/// Resolve a terminology binding across loaded Registry documents with optional Ontology overrides.
///
/// # Errors
///
/// Returns a `JsError` when `registries_json` or `filter_json` is malformed or the vocabulary
/// system cannot be resolved.
#[wasm_bindgen(js_name = "resolveVocabulary")]
pub fn resolve_vocabulary_wasm(
    registries_json: &str,
    system: &str,
    version: Option<String>,
    filter_json: Option<String>,
) -> Result<String, JsError> {
    resolve_vocabulary_inner(
        registries_json,
        system,
        version.as_deref(),
        filter_json.as_deref(),
    )
    .map_err(|e| JsError::new(&e))
}

/// Parse JSON inputs, resolve vocabulary `system` across registries, and return camelCase JSON.
pub(crate) fn resolve_vocabulary_inner(
    registries_json: &str,
    system: &str,
    version: Option<&str>,
    filter_json: Option<&str>,
) -> Result<String, String> {
    let raw_registries: Value = parse_value_str(registries_json, "registries JSON")?;
    let docs = raw_registries
        .as_array()
        .ok_or("registries JSON must be an array")?;
    let mut registries = Vec::with_capacity(docs.len());
    for doc in docs {
        registries.push(Registry::from_json(doc).map_err(|e| e.to_string())?);
    }

    let filter = match filter_json
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "null")
    {
        Some(raw_filter) => {
            let filter_val: Value = parse_value_str(raw_filter, "filter JSON")?;
            Some(parse_vocabulary_filter_value(&filter_val).map_err(|e| e.to_string())?)
        }
        None => None,
    };

    let version = version.filter(|s| !s.is_empty());
    let resolved = resolve_vocabulary_across(&registries, system, version, filter.as_ref())
        .map_err(|e| e.to_string())?;
    let json = resolved_vocabulary_to_json_value(&resolved, JsonWireStyle::JsCamel);
    to_json_string(&json)
}
