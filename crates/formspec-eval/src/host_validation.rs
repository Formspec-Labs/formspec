//! Regex pattern and URI validation primitives shared across native and `wasm32`.
//!
//! Regex matching uses linear-time `regex-lite` on all targets so native Rust,
//! Python (PyO3), and browser WASM share identical NFA semantics without ReDoS
//! backtracking risk. URI validation delegates to `url` natively and the browser's
//! WHATWG `URL` constructor on `wasm32` so WASM avoids duplicating IDNA/ICU tables.
// Rust guideline compliant 2026-02-21

use regex_lite::RegexBuilder;

/// Compiled NFA byte cap preventing oversized regex allocations on untrusted patterns.
const REGEX_SIZE_LIMIT_BYTES: usize = 1_000_000;

/// Compiles a linear-time `regex-lite` pattern under the workspace size cap.
fn compile_pattern(pattern: &str) -> Result<regex_lite::Regex, String> {
    RegexBuilder::new(pattern)
        .size_limit(REGEX_SIZE_LIMIT_BYTES)
        .build()
        .map_err(|err| err.to_string())
}

/// Validates that `pattern` is a syntactically valid regular expression.
///
/// # Errors
///
/// Returns an error message describing the syntax or size-limit failure when
/// `pattern` cannot be compiled.
pub(crate) fn validate_pattern(pattern: &str) -> Result<(), String> {
    compile_pattern(pattern).map(|_| ())
}

/// Reports whether `text` matches `pattern`, or `None` if `pattern` is invalid.
pub(crate) fn pattern_matches(pattern: &str, text: &str) -> Option<bool> {
    let re = compile_pattern(pattern).ok()?;
    Some(re.is_match(text))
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

/// Minimal `wasm-bindgen` host binding for WHATWG `URL`.
#[cfg(target_arch = "wasm32")]
mod wasm_host {
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    extern "C" {
        /// JavaScript `URL` instance.
        #[wasm_bindgen(js_name = URL)]
        pub(super) type JsUrl;

        /// Parses a WHATWG URL string, catching `TypeError`.
        #[wasm_bindgen(catch, constructor, js_class = "URL")]
        pub(super) fn new(input: &str) -> Result<JsUrl, JsValue>;
    }
}

#[cfg(test)]
mod tests {
    use super::{pattern_matches, validate_pattern};

    const SSN_PATTERN: &str = r"^(?:0(?:0[1-9]|[1-9]\d)|[1-578]\d{2}|6(?:[0-57-9]\d|6[0-57-9]))-(?:0[1-9]|[1-9]\d)-(?:000[1-9]|00[1-9]\d|0[1-9]\d{2}|[1-9]\d{3})$";

    #[test]
    fn ssn_pattern_matches_exact_valid_domain_without_lookahead() {
        assert!(validate_pattern(SSN_PATTERN).is_ok());
        // Exhaustively verify all 1,000 area codes (000..=999).
        for area in 0..=999u16 {
            let candidate = format!("{area:03}-12-3456");
            let expected = area != 0 && area != 666 && area < 900;
            assert_eq!(
                pattern_matches(SSN_PATTERN, &candidate),
                Some(expected),
                "area {area:03}"
            );
        }
        // Exhaustively verify all 100 group codes (00..=99).
        for group in 0..=99u8 {
            let candidate = format!("123-{group:02}-3456");
            let expected = group != 0;
            assert_eq!(
                pattern_matches(SSN_PATTERN, &candidate),
                Some(expected),
                "group {group:02}"
            );
        }
        // Verify boundary serial codes (0000 rejected; 0001, 0010, 0100, 1000, 9999 accepted).
        for (serial, expected) in [
            ("0000", false),
            ("0001", true),
            ("0010", true),
            ("0100", true),
            ("1000", true),
            ("9999", true),
        ] {
            let candidate = format!("123-45-{serial}");
            assert_eq!(
                pattern_matches(SSN_PATTERN, &candidate),
                Some(expected),
                "serial {serial}"
            );
        }
    }

    #[test]
    fn pattern_matches_is_redos_safe_and_ascii_digit_consistent() {
        let adversarial = format!("{}!", "a".repeat(60));
        assert_eq!(pattern_matches("^(a+)+$", &adversarial), Some(false));
        assert_eq!(pattern_matches(r"^\d$", "١"), Some(false));
        assert_eq!(pattern_matches(r"^\d$", "1"), Some(true));
        assert!(validate_pattern("[invalid").is_err());
        assert_eq!(pattern_matches("[invalid", "abc"), None);
    }
}
