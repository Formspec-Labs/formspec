//! Canonical defaults and metadata readers for Definition Validation Shapes.
//!
//! Centralizes the Core §2.5.1 and §5.2.1 rules for Shape severity, effective
//! warning explanation mode, and result codes so `formspec-core`, `formspec-lint`,
//! and `formspec-eval` evaluate identical defaults across `serde_json::Value` and
//! `fel_core::exact_json::Value`.
// Rust guideline compliant 2026-02-21

/// Default result `code` emitted when a Shape declares no nonempty `code` (Core §2.5.1).
pub const DEFAULT_SHAPE_CODE: &str = "SHAPE_FAILED";

/// Read-only access to string fields on JSON objects across DOM representations.
///
/// Allows `serde_json::Value` (schema linting) and `fel_core::exact_json::Value`
/// (expression evaluation) to share one implementation of each Shape rule.
pub trait JsonShapeFields {
    /// Returns the string stored under `key` when `self` is an object with a string member.
    fn shape_str_field(&self, key: &str) -> Option<&str>;

    /// Returns whether `self` is an object containing `key` (even when its value is `null`).
    fn has_shape_field(&self, key: &str) -> bool;
}

impl JsonShapeFields for serde_json::Value {
    fn shape_str_field(&self, key: &str) -> Option<&str> {
        self.get(key).and_then(Self::as_str)
    }

    fn has_shape_field(&self, key: &str) -> bool {
        self.get(key).is_some()
    }
}

impl JsonShapeFields for fel_core::exact_json::Value {
    fn shape_str_field(&self, key: &str) -> Option<&str> {
        self.get(key).and_then(Self::as_str)
    }

    fn has_shape_field(&self, key: &str) -> bool {
        self.get(key).is_some()
    }
}

/// Returns a Shape severity (`"error"` by default).
///
/// Missing or non-string `severity` fields default to `"error"` (Core §5.2.1).
///
/// # Examples
///
/// ```
/// use formspec_core::definition_shapes::shape_severity;
/// use serde_json::json;
///
/// assert_eq!(shape_severity(&json!({})), "error");
/// assert_eq!(shape_severity(&json!({"severity": "warning"})), "warning");
/// ```
pub fn shape_severity<V: JsonShapeFields>(shape: &V) -> &str {
    shape.shape_str_field("severity").unwrap_or("error")
}

/// Returns a Shape's effective explanation mode (Core §5.2.1, ADR 0173 §4.1).
///
/// Uses the Shape's own `explanation` when present (including `null` or other
/// non-string values, which stop fallback), otherwise the Definition's
/// `warningExplanation`, otherwise `"none"`.
///
/// # Examples
///
/// ```
/// use formspec_core::definition_shapes::effective_explanation_mode;
/// use serde_json::json;
///
/// let def = json!({"warningExplanation": "explain"});
/// assert_eq!(effective_explanation_mode(&json!({}), &def), "explain");
/// assert_eq!(effective_explanation_mode(&json!({"explanation": null}), &def), "none");
/// ```
pub fn effective_explanation_mode<'a, V: JsonShapeFields>(
    shape: &'a V,
    definition: &'a V,
) -> &'a str {
    if shape.has_shape_field("explanation") {
        shape.shape_str_field("explanation").unwrap_or("none")
    } else {
        definition
            .shape_str_field("warningExplanation")
            .unwrap_or("none")
    }
}

/// Returns a Shape's nonempty `code`, or [`DEFAULT_SHAPE_CODE`].
///
/// # Examples
///
/// ```
/// use formspec_core::definition_shapes::{DEFAULT_SHAPE_CODE, shape_result_code};
/// use serde_json::json;
///
/// assert_eq!(shape_result_code(&json!({"code": ""})), DEFAULT_SHAPE_CODE);
/// assert_eq!(shape_result_code(&json!({"code": "CUSTOM"})), "CUSTOM");
/// ```
pub fn shape_result_code<V: JsonShapeFields>(shape: &V) -> &str {
    shape
        .shape_str_field("code")
        .filter(|code| !code.is_empty())
        .unwrap_or(DEFAULT_SHAPE_CODE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shape_defaults_and_fallbacks_cover_null_non_string_and_empty_values() {
        let def_with_explain = serde_json::json!({ "warningExplanation": "explain" });
        let def_exact: fel_core::exact_json::Value =
            serde_json::from_str(r#"{"warningExplanation":"acknowledge"}"#).unwrap();

        let null_explanation = serde_json::json!({
            "explanation": null,
            "code": 42
        });
        assert_eq!(shape_severity(&null_explanation), "error");
        assert_eq!(
            effective_explanation_mode(&null_explanation, &def_with_explain),
            "none",
            "explicit explanation: null must stop fallback to definition.warningExplanation"
        );
        assert_eq!(
            shape_result_code(&null_explanation),
            DEFAULT_SHAPE_CODE,
            "non-string code must fall back to DEFAULT_SHAPE_CODE"
        );

        let empty_code_inherited: fel_core::exact_json::Value =
            serde_json::from_str(r#"{"severity":"warning","code":""}"#).unwrap();
        assert_eq!(shape_severity(&empty_code_inherited), "warning");
        assert_eq!(
            effective_explanation_mode(&empty_code_inherited, &def_exact),
            "acknowledge"
        );
        assert_eq!(
            shape_result_code(&empty_code_inherited),
            DEFAULT_SHAPE_CODE,
            "empty code must fall back to DEFAULT_SHAPE_CODE"
        );

        let explicit = serde_json::json!({
            "severity": "info",
            "explanation": "confirm",
            "code": "CUSTOM_CODE"
        });
        assert_eq!(shape_severity(&explicit), "info");
        assert_eq!(
            effective_explanation_mode(&explicit, &def_with_explain),
            "confirm"
        );
        assert_eq!(shape_result_code(&explicit), "CUSTOM_CODE");
    }
}
