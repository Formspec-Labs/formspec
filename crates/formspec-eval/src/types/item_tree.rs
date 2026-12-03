//! Item tree nodes built from the definition.

use fel_core::exact_json::Value;
use formspec_core::value_coerce::LetterCase;
use std::{collections::HashSet, sync::Arc};

use super::modes::{ExcludedValueMode, NrbMode, WhitespaceMode};

/// Remote option list reference for a `choice` or `multiChoice` field (Core §4.2.3, §4.6).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RemoteOptionSource {
    /// Named `optionSets` entry backed by an external `source` URI.
    OptionSet {
        /// Key in `definition.optionSets`.
        name: String,
        /// External `source` URI declared on the option set.
        source: String,
    },
    /// External URI supplied directly in `Item.options`.
    Uri(String),
}

/// Relevance, requirement, and readonly evaluation state (MIP).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MipState {
    /// Whether the item is relevant (visible).
    pub relevant: bool,
    /// Whether the item is required.
    pub required: bool,
    /// Whether the item is readonly.
    pub readonly: bool,
    /// Previous relevance state (for tracking transitions).
    pub prev_relevant: bool,
}

impl Default for MipState {
    fn default() -> Self {
        Self {
            relevant: true,
            required: false,
            readonly: false,
            prev_relevant: true,
        }
    }
}

/// A node in the evaluation item tree.
#[derive(Debug, Clone)]
pub struct ItemInfo {
    /// Item key (leaf name, not full path).
    pub key: String,
    /// Full dotted path from root (e.g. "address.city").
    pub path: String,
    /// Normalized item type ("field", "group", "display", etc.).
    pub item_type: String,
    /// Data type (string, number, boolean, date, etc.).
    pub data_type: Option<String>,
    /// Fixed currency for money fields, or the definition default currency.
    pub currency: Option<String>,
    /// Current value.
    pub value: Value,
    /// MIP state (relevance, requirement, readonly, previous relevance).
    pub mip: MipState,
    /// Calculated expression (if any).
    pub calculate: Option<String>,
    /// Numeric precision for calculated values.
    pub precision: Option<u32>,
    /// Constraint expression (if any).
    pub constraint: Option<String>,
    /// Author-provided constraint failure message (if any).
    pub constraint_message: Option<String>,
    /// Relevance expression (if any).
    pub relevance: Option<String>,
    /// Required expression (if any).
    pub required_expr: Option<String>,
    /// Readonly expression (if any).
    pub readonly_expr: Option<String>,
    /// Whitespace normalization mode (if any).
    pub whitespace: Option<WhitespaceMode>,
    /// Letter-case conversion on input, when enabled for a text field.
    pub letter_case: Option<LetterCase>,
    /// Non-relevant behavior override for this bind.
    pub nrb: Option<NrbMode>,
    /// Excluded value behavior when non-relevant.
    pub excluded_value: Option<ExcludedValueMode>,
    /// Default value to apply on non-relevant → relevant transition when field is empty.
    pub default_value: Option<Value>,
    /// FEL expression default (without `=` prefix) for relevance transitions.
    pub default_expression: Option<String>,
    /// Initial value for field seeding (literal or "=expr").
    pub initial_value: Option<Value>,
    /// Parent path (None for top-level items).
    pub parent_path: Option<String>,
    /// Whether this group is repeatable.
    pub repeatable: bool,
    /// Minimum repeat count (for repeatable groups).
    pub repeat_min: Option<u64>,
    /// Maximum repeat count (for repeatable groups).
    pub repeat_max: Option<u64>,
    /// Valid inline option values for choice/multiChoice fields.
    pub option_values: Arc<HashSet<String>>,
    /// Remote option source when a choice/multiChoice field references a URL-backed optionSet or URI options.
    pub option_source: Option<RemoteOptionSource>,
    /// Accepted MIME types for attachment fields (e.g. ["image/*", "application/pdf"]).
    pub accept_types: Vec<String>,
    /// Extension names declared on this item (only enabled ones, value=true).
    pub extensions: Vec<String>,
    /// Pre-populate instance name (e.g. "userProfile").
    pub pre_populate_instance: Option<String>,
    /// Pre-populate path within the instance (e.g. "contactEmail").
    pub pre_populate_path: Option<String>,
    /// Whether `prePopulate.editable: false` locks this field.
    pub pre_populate_locked: bool,
    /// Child items.
    /// Extension configs declared on this item (non-false, non-null values from `item.extensions`).
    pub extension_configs: std::collections::HashMap<String, Value>,
    /// Child items.
    pub children: Vec<ItemInfo>,
}

impl Default for ItemInfo {
    fn default() -> Self {
        Self {
            key: String::new(),
            path: String::new(),
            item_type: "field".to_string(),
            data_type: None,
            currency: None,
            value: Value::Null,
            mip: MipState::default(),
            calculate: None,
            precision: None,
            constraint: None,
            constraint_message: None,
            relevance: None,
            required_expr: None,
            readonly_expr: None,
            whitespace: None,
            letter_case: None,
            nrb: None,
            excluded_value: None,
            default_value: None,
            default_expression: None,
            initial_value: None,
            parent_path: None,
            repeatable: false,
            repeat_min: None,
            repeat_max: None,
            option_values: Arc::default(),
            option_source: None,
            accept_types: Vec::new(),
            extensions: Vec::new(),
            pre_populate_instance: None,
            pre_populate_path: None,
            pre_populate_locked: false,
            extension_configs: std::collections::HashMap::new(),
            children: Vec::new(),
        }
    }
}
