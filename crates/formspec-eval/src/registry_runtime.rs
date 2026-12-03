//! Registry 1.1 runtime built-ins and host-precedence FEL extension adapter.
// Rust guideline compliant 2026-02-21

use std::collections::HashMap;

use fel_core::exact_json::Value as JsonValue;
use fel_core::types::{Date as FelDate, Value as FelValue};
use fel_core::{
    Environment, ExtensionFunctions, FormspecEnvironment, evaluate as evaluate_fel,
    parse as parse_fel, parse_date_literal, parse_datetime_literal,
};
use formspec_core::registry_client::registry_name_to_fel_name;
use rust_decimal::Decimal;
use rust_decimal::prelude::ToPrimitive;

use crate::eval_options::ExtensionConstraintOutcome;
use crate::types::ExtensionConstraint;

/// Canonical registry name for Luhn check-digit validation (`formspec-common.registry.json`).
const LUHN_NAME: &str = "x-formspec-luhn";
/// Canonical registry name for whole-year age calculation (`formspec-common.registry.json`).
const AGE_NAME: &str = "x-formspec-age";
/// Canonical registry name for trailing-visible string masking (`formspec-common.registry.json`).
const MASK_NAME: &str = "x-formspec-mask";
/// Canonical registry name for CLDR cardinal plural category lookup (`formspec-common.registry.json`).
const PLURAL_CATEGORY_NAME: &str = "x-formspec-plural-category";

/// Returns whether `extension_name` has a built-in item-constraint validator.
pub(crate) fn is_builtin_constraint(extension_name: &str) -> bool {
    extension_name == LUHN_NAME
}

/// Evaluates a built-in registry item constraint against a non-empty field `value`.
pub(crate) fn evaluate_builtin_constraint(
    extension_name: &str,
    value: &JsonValue,
    label: &str,
) -> ExtensionConstraintOutcome {
    if extension_name != LUHN_NAME {
        return ExtensionConstraintOutcome::Unsupported;
    }
    match value.as_str() {
        Some(text) if is_valid_luhn(text) => ExtensionConstraintOutcome::Pass,
        Some(_) => ExtensionConstraintOutcome::Fail(Some(format!("Must be a valid {label}"))),
        None => ExtensionConstraintOutcome::Fail(Some(format!(
            "Must be a valid {label} numeric digit string"
        ))),
    }
}

/// Finds a registry-declared `function` or `constraint` entry matching FEL identifier `fel_name`.
pub(crate) fn find_declared_callable<'a>(
    constraints: &'a [ExtensionConstraint],
    fel_name: &str,
) -> Option<&'a ExtensionConstraint> {
    constraints
        .iter()
        .find(|entry| entry_matches_fel_name(entry, fel_name))
}

/// Returns whether a registry `function` or `constraint` entry exposes `fel_name`.
fn entry_matches_fel_name(entry: &ExtensionConstraint, fel_name: &str) -> bool {
    if !matches!(
        entry.category.as_deref(),
        Some("function" | "constraint")
    ) {
        return false;
    }
    if entry.name == fel_name {
        return true;
    }
    if entry.fel_name.as_deref() == Some(fel_name) {
        return true;
    }
    registry_name_to_fel_name(&entry.name).as_deref() == Some(fel_name)
}

/// Combined FEL extension resolver giving host callbacks precedence over registry built-ins.
///
/// Built-in implementations (`x-formspec-luhn`, `x-formspec-age`, `x-formspec-mask`,
/// `x-formspec-plural-category`) activate only when declared in `constraints` and not
/// shadowed by a host [`ExtensionFunctions`] implementation.
pub(crate) struct RegistryExtensionFunctions<'a> {
    /// Optional host-supplied extension functions (checked before built-ins).
    host: Option<&'a dyn ExtensionFunctions>,
    /// Declared `function` / `constraint` entries keyed by raw, converted, and `felName` identifiers.
    declared_by_fel: HashMap<String, &'a ExtensionConstraint>,
    /// Evaluation wall-clock timestamp used as default `referenceDate` by `x-formspec-age`.
    now_iso: Option<&'a str>,
    /// Active BCP 47 locale used as default `locale` by `x-formspec-plural-category`.
    locale: Option<&'a str>,
}

impl<'a> RegistryExtensionFunctions<'a> {
    /// Build an adapter combining optional `host` callbacks with loaded `constraints` metadata.
    pub(crate) fn new(
        host: Option<&'a dyn ExtensionFunctions>,
        constraints: &'a [ExtensionConstraint],
        now_iso: Option<&'a str>,
        locale: Option<&'a str>,
    ) -> Self {
        let mut declared_by_fel = HashMap::new();
        for entry in constraints {
            if !matches!(
                entry.category.as_deref(),
                Some("function" | "constraint")
            ) {
                continue;
            }
            declared_by_fel
                .entry(entry.name.clone())
                .or_insert(entry);
            if let Some(converted) = registry_name_to_fel_name(&entry.name) {
                declared_by_fel.entry(converted).or_insert(entry);
            }
            if let Some(alias) = entry.fel_name.as_deref().filter(|s| !s.is_empty()) {
                declared_by_fel.entry(alias.to_owned()).or_insert(entry);
            }
        }
        Self {
            host,
            declared_by_fel,
            now_iso,
            locale,
        }
    }
}

impl ExtensionFunctions for RegistryExtensionFunctions<'_> {
    fn arity(&self, name: &str) -> Option<(usize, Option<usize>)> {
        if let Some(arity) = self.host.and_then(|host| host.arity(name)) {
            return Some(arity);
        }
        let entry = self.declared_by_fel.get(name)?;
        builtin_fel_arity(&entry.name)
    }

    fn invoke(&self, name: &str, args: &[FelValue]) -> Result<FelValue, String> {
        if let Some(host) = self.host
            && host.arity(name).is_some()
        {
            return host.invoke(name, args);
        }
        let entry = self
            .declared_by_fel
            .get(name)
            .ok_or_else(|| format!("undefined extension function '{name}'"))?;
        invoke_builtin_fel(&entry.name, args, self.now_iso, self.locale)
    }
}

/// Built-in FEL arity bounds `(min_args, max_args)` by canonical registry name.
fn builtin_fel_arity(canonical_name: &str) -> Option<(usize, Option<usize>)> {
    match canonical_name {
        LUHN_NAME => Some((1, Some(1))),
        AGE_NAME => Some((1, Some(2))),
        MASK_NAME => Some((2, Some(3))),
        PLURAL_CATEGORY_NAME => Some((1, Some(2))),
        _ => None,
    }
}

/// Execute a built-in Registry 1.1 FEL callable by canonical registry name.
fn invoke_builtin_fel(
    canonical_name: &str,
    args: &[FelValue],
    now_iso: Option<&str>,
    locale: Option<&str>,
) -> Result<FelValue, String> {
    match canonical_name {
        LUHN_NAME => invoke_luhn(args),
        AGE_NAME => invoke_age(args, now_iso),
        MASK_NAME => invoke_mask(args),
        PLURAL_CATEGORY_NAME => invoke_plural_category(args, locale),
        _ => Err(format!(
            "extension '{canonical_name}' has no built-in FEL implementation"
        )),
    }
}

/// Validates digits-only string against the Luhn mod-10 checksum.
fn is_valid_luhn(value: &str) -> bool {
    if value.is_empty() || !value.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    let mut sum: u32 = 0;
    for (idx_from_right, byte) in value.bytes().rev().enumerate() {
        let mut digit = u32::from(byte - b'0');
        if idx_from_right % 2 == 1 {
            digit *= 2;
            if digit > 9 {
                digit -= 9;
            }
        }
        sum += digit;
    }
    sum.is_multiple_of(10)
}

/// Built-in `x-formspec-luhn(value) -> boolean`.
fn invoke_luhn(args: &[FelValue]) -> Result<FelValue, String> {
    let [value] = args else {
        return Err(format!("x_formspec_luhn: expected 1 argument, got {}", args.len()));
    };
    match value {
        FelValue::String(s) => Ok(FelValue::Boolean(is_valid_luhn(s))),
        _ => Err("x_formspec_luhn: value must be a string".into()),
    }
}

/// Extract `(year, month, day)` from a FEL date/datetime value or ISO string.
fn parse_calendar_date(value: &FelValue) -> Result<(i32, u32, u32), String> {
    match value {
        FelValue::Date(FelDate::Date { year, month, day })
        | FelValue::Date(FelDate::DateTime {
            year, month, day, ..
        }) => Ok((*year, *month, *day)),
        FelValue::String(raw) => {
            let trimmed = raw.trim();
            let literal = if trimmed.starts_with('@') {
                trimmed.to_owned()
            } else {
                format!("@{trimmed}")
            };
            if let Some(dt) = parse_date_literal(&literal).or_else(|| parse_datetime_literal(&literal))
            {
                return Ok((dt.year(), dt.month(), dt.day()));
            }
            Err(format!("invalid ISO 8601 date: '{raw}'"))
        }
        _ => Err("date argument must be a date or ISO date string".into()),
    }
}

/// Built-in `x-formspec-age(birthDate, referenceDate?) -> integer | null`.
fn invoke_age(args: &[FelValue], now_iso: Option<&str>) -> Result<FelValue, String> {
    if args.is_empty() || args.len() > 2 {
        return Err(format!(
            "x_formspec_age: expected 1 or 2 arguments, got {}",
            args.len()
        ));
    }
    let birth = parse_calendar_date(&args[0])
        .map_err(|err| format!("x_formspec_age: invalid birthDate: {err}"))?;
    let reference = if args.len() == 2 {
        parse_calendar_date(&args[1])
            .map_err(|err| format!("x_formspec_age: invalid referenceDate: {err}"))?
    } else {
        let Some(iso) = now_iso else {
            return Err(
                "x_formspec_age: referenceDate omitted and evaluation clock nowIso is absent"
                    .into(),
            );
        };
        let mut env = FormspecEnvironment::default();
        env.set_now_from_iso(iso);
        let today = env.current_date().map_err(|err| {
            format!("x_formspec_age: could not resolve current date from nowIso: {err}")
        })?;
        (today.year(), today.month(), today.day())
    };
    if birth > reference {
        return Ok(FelValue::Null);
    }
    let mut years = reference.0 - birth.0;
    if (reference.1, reference.2) < (birth.1, birth.2) {
        years -= 1;
    }
    Ok(FelValue::Number(Decimal::from(years)))
}

/// Built-in `x-formspec-mask(value, visibleChars, maskChar?) -> string`.
fn invoke_mask(args: &[FelValue]) -> Result<FelValue, String> {
    if args.len() < 2 || args.len() > 3 {
        return Err(format!(
            "x_formspec_mask: expected 2 or 3 arguments, got {}",
            args.len()
        ));
    }
    let FelValue::String(value) = &args[0] else {
        return Err("x_formspec_mask: value must be a string".into());
    };
    let FelValue::Number(visible) = &args[1] else {
        return Err("x_formspec_mask: visibleChars must be an integer".into());
    };
    if !visible.fract().is_zero() || visible.is_sign_negative() {
        return Err("x_formspec_mask: visibleChars must be a non-negative integer".into());
    }
    let visible_chars = visible
        .to_usize()
        .ok_or_else(|| "x_formspec_mask: visibleChars is out of range".to_string())?;
    let mask_char = if args.len() == 3 {
        let FelValue::String(ch) = &args[2] else {
            return Err("x_formspec_mask: maskChar must be a string".into());
        };
        if ch.is_empty() {
            return Err("x_formspec_mask: maskChar must not be empty".into());
        }
        ch.as_str()
    } else {
        "*"
    };

    let chars: Vec<char> = value.chars().collect();
    if visible_chars >= chars.len() {
        return Ok(FelValue::String(value.clone()));
    }
    let masked_count = chars.len() - visible_chars;
    let mut out = String::with_capacity(masked_count * mask_char.len() + value.len());
    for _ in 0..masked_count {
        out.push_str(mask_char);
    }
    for ch in &chars[masked_count..] {
        out.push(*ch);
    }
    Ok(FelValue::String(out))
}

/// Built-in `x-formspec-plural-category(count, locale?) -> string | null`.
///
/// Delegates to `fel_core`'s built-in `pluralCategory()` evaluator so CLDR cardinal rules
/// match Core FEL identically.
fn invoke_plural_category(args: &[FelValue], default_locale: Option<&str>) -> Result<FelValue, String> {
    if args.is_empty() || args.len() > 2 {
        return Err(format!(
            "x_formspec_plural_category: expected 1 or 2 arguments, got {}",
            args.len()
        ));
    }
    let FelValue::Number(_) = &args[0] else {
        return Err("x_formspec_plural_category: count must be a number".into());
    };
    let mut env = FormspecEnvironment::default();
    env.data.insert("count".to_owned(), args[0].clone());
    let expr_src = if args.len() == 2 {
        let FelValue::String(_) = &args[1] else {
            return Err("x_formspec_plural_category: locale must be a string".into());
        };
        env.data.insert("locale".to_owned(), args[1].clone());
        "pluralCategory($count, $locale)"
    } else {
        env.locale = default_locale.map(str::to_owned);
        "pluralCategory($count)"
    };
    let parsed = parse_fel(expr_src)
        .map_err(|err| format!("x_formspec_plural_category: parse failed: {err}"))?;
    let res = evaluate_fel(&parsed, &env);
    if let Some(diag) = res
        .diagnostics
        .iter()
        .find(|d| d.severity == fel_core::error::Severity::Error)
    {
        return Err(diag.message.clone());
    }
    Ok(res.value)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::missing_docs_in_private_items)]
    use super::*;

    #[test]
    fn luhn_accepts_valid_and_rejects_invalid_strings() {
        assert!(is_valid_luhn("4111111111111111"));
        assert!(is_valid_luhn("79927398713"));
        assert!(!is_valid_luhn("4111111111111112"));
        assert!(!is_valid_luhn("4111-1111"));
        assert!(!is_valid_luhn(""));
    }

    #[test]
    fn age_handles_leap_and_future_dates() {
        let age = invoke_age(
            &[FelValue::String("2000-06-15".into())],
            Some("2026-06-14T10:00:00Z"),
        )
        .unwrap();
        assert_eq!(age, FelValue::Number(Decimal::from(25)));

        let birthday = invoke_age(
            &[FelValue::String("2000-06-15".into())],
            Some("2026-06-15T00:00:00Z"),
        )
        .unwrap();
        assert_eq!(birthday, FelValue::Number(Decimal::from(26)));

        let future = invoke_age(
            &[
                FelValue::String("2030-01-01".into()),
                FelValue::String("2026-06-15".into()),
            ],
            None,
        )
        .unwrap();
        assert_eq!(future, FelValue::Null);
    }

    #[test]
    fn mask_handles_unicode_and_oversized_visible_count() {
        let masked = invoke_mask(&[
            FelValue::String("123456789".into()),
            FelValue::Number(Decimal::from(4)),
        ])
        .unwrap();
        assert_eq!(masked, FelValue::String("*****6789".into()));

        let custom = invoke_mask(&[
            FelValue::String("café123".into()),
            FelValue::Number(Decimal::from(3)),
            FelValue::String("#".into()),
        ])
        .unwrap();
        assert_eq!(custom, FelValue::String("####123".into()));

        let unchanged = invoke_mask(&[
            FelValue::String("abc".into()),
            FelValue::Number(Decimal::from(5)),
        ])
        .unwrap();
        assert_eq!(unchanged, FelValue::String("abc".into()));
    }

    #[test]
    fn plural_category_uses_explicit_and_default_locale() {
        let polish_few = invoke_plural_category(
            &[
                FelValue::Number(Decimal::from(3)),
                FelValue::String("pl".into()),
            ],
            None,
        )
        .unwrap();
        assert_eq!(polish_few, FelValue::String("few".into()));

        let english_default =
            invoke_plural_category(&[FelValue::Number(Decimal::from(1))], Some("en")).unwrap();
        assert_eq!(english_default, FelValue::String("one".into()));

        let missing_locale =
            invoke_plural_category(&[FelValue::Number(Decimal::from(1))], None).unwrap();
        assert_eq!(missing_locale, FelValue::Null);
    }
}
