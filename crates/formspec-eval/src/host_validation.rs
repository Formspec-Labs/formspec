//! Platform-adapted regex pattern and URI validation primitives.
//!
//! On native targets, delegates to `fancy-regex` (ECMA-262 lookarounds/backreferences)
//! and `url` (WHATWG URL parser). On `wasm32`, delegates to the host JavaScript
//! engine's built-in `RegExp` and `URL` constructors so the WASM bundle does not
//! duplicate regex engines or ICU/IDNA Unicode tables.
// Rust guideline compliant 2026-02-21

/// Validates that `pattern` is a syntactically valid regular expression.
///
/// # Errors
///
/// Returns an error message describing the syntax failure when `pattern` cannot
/// be compiled.
#[cfg(not(target_arch = "wasm32"))]
pub(crate) fn validate_pattern(pattern: &str) -> Result<(), String> {
    fancy_regex::Regex::new(pattern)
        .map(|_| ())
        .map_err(|err| err.to_string())
}

/// Validates that `pattern` is a syntactically valid ECMA-262 regular expression.
///
/// # Errors
///
/// Returns the host JavaScript `SyntaxError` description when `pattern` cannot
/// be compiled by `new RegExp(pattern, "u")`.
#[cfg(target_arch = "wasm32")]
pub(crate) fn validate_pattern(pattern: &str) -> Result<(), String> {
    wasm_host::JsRegExp::new(pattern, "u")
        .map(|_| ())
        .map_err(|err| wasm_host::js_error_message(&err))
}

/// Reports whether `text` matches `pattern`, or `None` if `pattern` is invalid.
#[cfg(not(target_arch = "wasm32"))]
pub(crate) fn pattern_matches(pattern: &str, text: &str) -> Option<bool> {
    let re = fancy_regex::Regex::new(pattern).ok()?;
    Some(re.is_match(text).unwrap_or(false))
}

/// Reports whether `text` matches `pattern`, or `None` if `pattern` is invalid.
#[cfg(target_arch = "wasm32")]
pub(crate) fn pattern_matches(pattern: &str, text: &str) -> Option<bool> {
    let re = wasm_host::JsRegExp::new(pattern, "u").ok()?;
    Some(re.test(text))
}

/// Reports whether `s` is a valid non-empty WHATWG URL / RFC 3986 URI.
#[cfg(not(target_arch = "wasm32"))]
pub(crate) fn is_valid_uri(s: &str) -> bool {
    !s.is_empty() && url::Url::parse(s).is_ok()
}

/// Reports whether `s` is a valid non-empty WHATWG URL / RFC 3986 URI.
#[cfg(target_arch = "wasm32")]
pub(crate) fn is_valid_uri(s: &str) -> bool {
    !s.is_empty() && wasm_host::JsUrl::new(s).is_ok()
}

/// Minimal `wasm-bindgen` host bindings for `RegExp` and `URL`.
#[cfg(target_arch = "wasm32")]
mod wasm_host {
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    extern "C" {
        /// JavaScript `RegExp` instance.
        #[wasm_bindgen(js_name = RegExp)]
        pub(super) type JsRegExp;

        /// Compiles a JavaScript regular expression, catching `SyntaxError`.
        #[wasm_bindgen(catch, constructor, js_class = "RegExp")]
        pub(super) fn new(pattern: &str, flags: &str) -> Result<JsRegExp, JsValue>;

        /// Evaluates `RegExp.prototype.test(text)`.
        #[wasm_bindgen(method)]
        pub(super) fn test(this: &JsRegExp, text: &str) -> bool;

        /// JavaScript `URL` instance.
        #[wasm_bindgen(js_name = URL)]
        pub(super) type JsUrl;

        /// Parses a WHATWG URL string, catching `TypeError`.
        #[wasm_bindgen(catch, constructor, js_class = "URL")]
        pub(super) fn new(input: &str) -> Result<JsUrl, JsValue>;

        /// Converts an arbitrary JS value to its string representation via `String(val)`.
        #[wasm_bindgen(js_name = String)]
        fn js_string(val: &JsValue) -> String;
    }

    /// Formats a caught JS exception value into a readable message.
    pub(super) fn js_error_message(err: &JsValue) -> String {
        err.as_string().unwrap_or_else(|| js_string(err))
    }
}
