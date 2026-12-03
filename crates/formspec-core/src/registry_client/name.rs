//! Extension name pattern validation (`x-` prefix and segments).

/// Check if a name matches `^x-[a-z][a-z0-9]*(-[a-z][a-z0-9]*)*$`.
pub(super) fn is_valid_extension_name(name: &str) -> bool {
    let bytes = name.as_bytes();
    if bytes.len() < 3 || bytes[0] != b'x' || bytes[1] != b'-' {
        return false;
    }
    // After "x-", expect one or more segments separated by '-'.
    // Each segment: starts with [a-z], followed by [a-z0-9]*.
    let rest = &bytes[2..];
    if rest.is_empty() {
        return false;
    }
    let mut i = 0;
    loop {
        // Start of segment: must be [a-z]
        if i >= rest.len() || !rest[i].is_ascii_lowercase() {
            return false;
        }
        i += 1;
        // Rest of segment: [a-z0-9]*
        while i < rest.len() && (rest[i].is_ascii_lowercase() || rest[i].is_ascii_digit()) {
            i += 1;
        }
        // End of string or next segment
        if i == rest.len() {
            return true;
        }
        if rest[i] == b'-' {
            i += 1; // consume hyphen, next iteration expects a segment
        } else {
            return false; // invalid character
        }
    }
}

/// Convert a valid `x-*` extension name to its canonical underscore FEL identifier.
///
/// FEL identifiers disallow `-` (`fel-core` lexer), so Registry entries such as
/// `x-formspec-age` bind in FEL under `x_formspec_age`. Returns `None` when `name`
/// is not a valid Formspec extension identifier.
#[must_use]
pub fn registry_name_to_fel_name(name: &str) -> Option<String> {
    is_valid_extension_name(name).then(|| name.replace('-', "_"))
}

/// Convert a canonical underscore FEL extension identifier back to `x-*`.
///
/// Returns `None` unless replacing `_` with `-` produces a valid Formspec
/// extension identifier matching `^x-[a-z][a-z0-9]*(-[a-z][a-z0-9]*)*$`.
#[must_use]
pub fn fel_name_to_registry_name(fel_name: &str) -> Option<String> {
    if !fel_name.starts_with("x_") || fel_name.contains('-') {
        return None;
    }
    let candidate = fel_name.replace('_', "-");
    is_valid_extension_name(&candidate).then_some(candidate)
}
