//! Bind-level validation: required, type, constraint, cardinality, extension constraints.
#![allow(clippy::missing_docs_in_private_items)]

use std::collections::HashMap;

use chrono::NaiveDate;
use fancy_regex::Regex;
use fel_core::exact_json::Value;
use formspec_core::registry_client::version_satisfies;
use url::Url;

use fel_core::parse;

use crate::convert::resolve_value_by_path;
use crate::eval_options::{ExtensionConstraintEvaluator, ExtensionConstraintOutcome};
use crate::interpolation::interpolate_fel;
use crate::registry_runtime::{evaluate_builtin_constraint, is_builtin_constraint};
use crate::resolved_options::ResolvedOptionLists;
use crate::types::{
    ConstraintKind, EvalDiagnostic, ExtensionConstraint, ItemInfo, RemoteOptionSource, Severity,
    ValidationCode, ValidationResult, ValidationSource,
};

use crate::value_predicate::is_empty_bind_value;

use super::expr::{ConstraintSite, constraint_passes};
use super::{Findings, Validation};

impl Validation<'_> {
    /// Validates `items` and their descendants: required, type, constraint, extensions, cardinality.
    pub(super) fn validate_items(&self, items: &[ItemInfo], findings: &mut Findings) {
        for item in items {
            self.validate_item(item, findings);
        }
    }

    fn validate_item(&self, item: &ItemInfo, findings: &mut Findings) {
        let values = self.values;
        // Skip non-relevant items (validation suppressed per S5.6)
        if !item.mip.relevant {
            return;
        }

        // 9d: resolve value by walking nested objects for dotted paths
        let val = resolve_value_by_path(values, &item.path);

        // Required check
        if item.mip.required && is_empty_bind_value(&val) {
            findings.results.push(ValidationResult {
                path: item.path.clone(),
                severity: Severity::Error,
                constraint_kind: ConstraintKind::Required,
                code: ValidationCode::Required,
                message: "Required".to_string(),
                constraint: None,
                source: Some(ValidationSource::Bind),
                shape_id: None,
                context: None,
            });
        }

        // Type mismatch check — covers all 13 spec dataTypes.
        // Skip for null AND empty values (same gate as constraint checks per §3.8.1).
        if !is_empty_bind_value(&val)
            && let Some(ref dt) = item.data_type
        {
            if matches!(dt.as_str(), "choice" | "multiChoice") {
                validate_choice_membership(
                    item,
                    dt.as_str(),
                    &val,
                    self.resolved_option_lists,
                    &mut findings.results,
                );
            } else {
                let mismatch = match dt.as_str() {
                    // String-family: must be a JSON string
                    "string" | "text" => !val.is_string(),

                    // Numeric: integer must be whole, decimal any number
                    "integer" => !val
                        .as_decimal()
                        .is_some_and(|number| number.fract().is_zero()),
                    "number" | "decimal" => val.as_decimal().is_none(),

                    "boolean" => !val.is_boolean(),

                    // Date: string in YYYY-MM-DD format with valid ranges
                    "date" => !val.as_str().map_or(false, is_valid_date),

                    // DateTime: string in ISO 8601 date-time format
                    "dateTime" => !val.as_str().map_or(false, is_valid_datetime),

                    // Time: string in HH:MM:SS format
                    "time" => !val.as_str().map_or(false, is_valid_time),

                    // URI: string with a scheme component
                    "uri" => !val.as_str().map_or(false, is_valid_uri),

                    // money: object with amount (string or number) + currency (string, 3 uppercase letters)
                    // Spec requires string amounts in responses, but we accept numeric for Postel's Law.
                    "money" => {
                        !val.as_object().map_or(false, |obj| {
                            let amount_ok = obj.get("amount").map_or(false, |a| {
                                // Accept string decimal
                                a.as_str().map_or(false, |s| {
                                    !s.is_empty()
                                        && s.bytes()
                                            .all(|b| b.is_ascii_digit() || b == b'.' || b == b'-')
                                        && rust_decimal::Decimal::from_str_exact(s).is_ok()
                                })
                                // Also accept numeric (Postel's Law — inbound values may use numbers)
                                || a.is_number()
                            });
                            let currency_ok = obj
                                .get("currency")
                                .and_then(Value::as_str)
                                .map_or(false, |s| {
                                    s.len() == 3 && s.bytes().all(|b| b.is_ascii_uppercase())
                                });
                            amount_ok && currency_ok
                        })
                    }

                    // attachment: object with contentType (string).
                    // url/data completeness is a submission-level check, not a type check.
                    // If the item declares accepted MIME types, contentType must match one.
                    "attachment" => {
                        !val.as_object().map_or(false, |obj| {
                            let ct = obj.get("contentType").and_then(Value::as_str);
                            ct.map_or(false, |s| {
                                if item.accept_types.is_empty() {
                                    !s.is_empty()
                                } else {
                                    item.accept_types.iter().any(|accepted| {
                                        // Support wildcard like "image/*"
                                        if let Some(prefix) = accepted.strip_suffix("/*") {
                                            s.starts_with(prefix)
                                                && s.as_bytes().get(prefix.len()) == Some(&b'/')
                                        } else {
                                            s == accepted
                                        }
                                    })
                                }
                            })
                        })
                    }

                    _ => false,
                };
                if mismatch {
                    findings.results.push(ValidationResult {
                        path: item.path.clone(),
                        severity: Severity::Error,
                        constraint_kind: ConstraintKind::Type,
                        code: ValidationCode::TypeMismatch,
                        message: format!("Invalid {dt}"),
                        constraint: None,
                        source: Some(ValidationSource::Bind),
                        shape_id: None,
                        context: None,
                    });
                }
            }
        }

        // Constraint check — skip for empty values (§3.8.1).
        // "A constraint that cannot be evaluated due to null inputs is not considered
        // violated."  The `required` bind, not `constraint`, enforces non-emptiness.
        if !is_empty_bind_value(&val)
            && let Some(ref expr) = item.constraint
        {
            let env = self.state.site(self.index, &item.path);

            // The full evaluator refuses invalid expressions at Rebuild. The direct
            // revalidate entry point still identifies errors when given an Item tree.
            let site = ConstraintSite {
                path: &item.path,
                shape_id: None,
                fel: self.fel,
            };
            let outcome = match parse(expr) {
                Ok(parsed) => site
                    .settle(
                        self.fel.evaluate(&parsed, &env),
                        expr,
                        &mut findings.diagnostics,
                    )
                    .map_err(|detail| (ValidationCode::UndefinedFunction, detail)),
                Err(e) => Err((ValidationCode::SyntaxError, e.to_string())),
            };
            let failure = match outcome {
                Ok(value) if constraint_passes(&value) => None,
                // `{{expression}}` in the message resolves while `$` and repeat siblings are still
                // bound to this field, the same way a Shape message does (Core §5: a surfaced message
                // carries no unresolved template).
                Ok(_) => Some((
                    ValidationCode::ConstraintFailed,
                    match item.constraint_message.as_deref() {
                        Some(message) => interpolate_fel(message, &env, self.fel).text,
                        None => format!("Constraint failed: {expr}"),
                    },
                )),
                Err((code, detail)) => {
                    Some((code, format!("Constraint expression error: {detail}")))
                }
            };
            if let Some((code, message)) = failure {
                findings.results.push(ValidationResult {
                    path: item.path.clone(),
                    severity: Severity::Error,
                    constraint_kind: if code == ValidationCode::ConstraintFailed {
                        ConstraintKind::Constraint
                    } else {
                        ConstraintKind::Definition
                    },
                    source: Some(if code == ValidationCode::ConstraintFailed {
                        ValidationSource::Bind
                    } else {
                        ValidationSource::Definition
                    }),
                    code,
                    message,
                    constraint: Some(expr.clone()),
                    shape_id: None,
                    context: None,
                });
            }
        }

        // Extension constraint enforcement
        validate_extension_constraints(
            item,
            &val,
            &self.ext_by_name,
            self.constraint_evaluators,
            self.formspec_version,
            &mut findings.results,
            &mut findings.diagnostics,
        );

        // Cardinality check for repeatable groups
        if item.repeatable {
            let count = self.index.count(&item.path) as u64;
            if let Some(min) = item.repeat_min
                && count < min
            {
                findings.results.push(ValidationResult {
                    path: item.path.clone(),
                    severity: Severity::Error,
                    constraint_kind: ConstraintKind::Cardinality,
                    code: ValidationCode::MinRepeat,
                    message: format!("Minimum {min} entries required"),
                    constraint: None,
                    source: None,
                    shape_id: None,
                    context: None,
                });
            }
            if let Some(max) = item.repeat_max
                && count > max
            {
                findings.results.push(ValidationResult {
                    path: item.path.clone(),
                    severity: Severity::Error,
                    constraint_kind: ConstraintKind::Cardinality,
                    code: ValidationCode::MaxRepeat,
                    message: format!("Maximum {max} entries allowed"),
                    constraint: None,
                    source: None,
                    shape_id: None,
                    context: None,
                });
            }
        }

        self.validate_items(&item.children, findings);
    }
}

// ── Choice / multiChoice option membership ────────────────────────

/// Enforce `choice` / `multiChoice` structural type and normative option membership (Core §4.2.3, §4.6).
///
/// Remote option lists (`optionSets[name].source` or URI-string `Item.options`) require a host-supplied
/// resolved list in `resolved_option_lists`; when absent, emit `OPTIONS_UNAVAILABLE` instead of
/// silently accepting arbitrary values.
fn validate_choice_membership(
    item: &ItemInfo,
    dt: &str,
    val: &Value,
    resolved_option_lists: &ResolvedOptionLists,
    results: &mut Vec<ValidationResult>,
) {
    let type_mismatch = || ValidationResult {
        path: item.path.clone(),
        severity: Severity::Error,
        constraint_kind: ConstraintKind::Type,
        code: ValidationCode::TypeMismatch,
        message: format!("Invalid {dt}"),
        constraint: None,
        source: Some(ValidationSource::Bind),
        shape_id: None,
        context: None,
    };

    let selected: Vec<&str> = match dt {
        "choice" => match val.as_str() {
            Some(s) => vec![s],
            None => {
                results.push(type_mismatch());
                return;
            }
        },
        "multiChoice" => match val.as_array() {
            Some(arr) => {
                let mut out = Vec::with_capacity(arr.len());
                for entry in arr {
                    match entry.as_str() {
                        Some(s) => out.push(s),
                        None => {
                            results.push(type_mismatch());
                            return;
                        }
                    }
                }
                out
            }
            None => {
                results.push(type_mismatch());
                return;
            }
        },
        _ => return,
    };

    if let Some(remote) = &item.option_source {
        let resolved = match remote {
            RemoteOptionSource::OptionSet { name, source } => {
                resolved_option_lists.resolve_option_set(name, Some(source.as_str()))
            }
            RemoteOptionSource::Uri(uri) => resolved_option_lists.resolve_uri(uri),
        };
        let Some(allowed) = resolved else {
            let message = match remote {
                RemoteOptionSource::OptionSet { name, .. } => format!(
                    "Options unavailable for optionSet '{name}': no resolved option list supplied"
                ),
                RemoteOptionSource::Uri(uri) => {
                    format!("Options unavailable for '{uri}': no resolved option list supplied")
                }
            };
            results.push(ValidationResult {
                path: item.path.clone(),
                severity: Severity::Error,
                constraint_kind: ConstraintKind::Type,
                code: ValidationCode::OptionsUnavailable,
                message,
                constraint: None,
                source: Some(ValidationSource::Bind),
                shape_id: None,
                context: None,
            });
            return;
        };
        if !selected.iter().all(|s| allowed.contains(*s)) {
            results.push(type_mismatch());
        }
        return;
    }

    if !item.option_values.is_empty() && !selected.iter().all(|s| item.option_values.contains(*s)) {
        results.push(type_mismatch());
    }
}

// ── Format validators for date/time/uri types ─────────────────────

/// YYYY-MM-DD — parsed and validated by chrono.
fn is_valid_date(s: &str) -> bool {
    // Require exactly YYYY-MM-DD format (10 chars) to reject looser chrono parses.
    s.len() == 10 && NaiveDate::parse_from_str(s, "%Y-%m-%d").is_ok()
}

/// ISO 8601 date-time — must have T separator, valid date, valid time, optional timezone.
///
/// Seconds are optional: `datetime-local` inputs emit `YYYY-MM-DDThh:mm`.
fn is_valid_datetime(s: &str) -> bool {
    // Try RFC 3339 (strict ISO 8601 profile with timezone)
    if chrono::DateTime::parse_from_rfc3339(s).is_ok() {
        return true;
    }
    [
        "%Y-%m-%dT%H:%M:%S%.f",
        "%Y-%m-%dT%H:%M",
        "%Y-%m-%dT%H:%MZ",
        "%Y-%m-%dT%H:%M%:z",
    ]
    .iter()
    .any(|format| chrono::NaiveDateTime::parse_from_str(s, format).is_ok())
}

/// HH:MM or HH:MM:SS with valid ranges — parsed by chrono.
fn is_valid_time(s: &str) -> bool {
    (s.len() == 5 && chrono::NaiveTime::parse_from_str(s, "%H:%M").is_ok())
        || (s.len() == 8 && chrono::NaiveTime::parse_from_str(s, "%H:%M:%S").is_ok())
}

/// RFC 3986 URI — parsed by the `url` crate.
fn is_valid_uri(s: &str) -> bool {
    !s.is_empty() && Url::parse(s).is_ok()
}

/// Check extension constraints (pattern, maxLength, min/max, built-ins, host evaluators, status, compatibility) for a field.
fn validate_extension_constraints(
    item: &ItemInfo,
    val: &Value,
    ext_by_name: &HashMap<&str, &ExtensionConstraint>,
    constraint_evaluators: &[&dyn ExtensionConstraintEvaluator],
    formspec_version: &str,
    results: &mut Vec<ValidationResult>,
    diagnostics: &mut Vec<EvalDiagnostic>,
) {
    for ext_name in &item.extensions {
        let Some(constraint) = ext_by_name.get(ext_name.as_str()) else {
            // Extension not found in any loaded registry
            results.push(ValidationResult {
                path: item.path.clone(),
                severity: Severity::Error,
                constraint_kind: ConstraintKind::Constraint,
                code: ValidationCode::UnresolvedExtension,
                message: format!(
                    "Unresolved extension '{ext_name}': no matching registry entry loaded"
                ),
                constraint: None,
                source: Some(ValidationSource::External),
                shape_id: None,
                context: None,
            });
            continue;
        };

        // Status enforcement (§7.4)
        match constraint.status.as_str() {
            "retired" => {
                results.push(ValidationResult {
                    path: item.path.clone(),
                    severity: Severity::Warning,
                    constraint_kind: ConstraintKind::Constraint,
                    code: ValidationCode::ExtensionRetired,
                    message: format!("Extension '{ext_name}' is retired"),
                    constraint: None,
                    source: Some(ValidationSource::External),
                    shape_id: None,
                    context: None,
                });
            }
            "deprecated" => {
                let message = match &constraint.deprecation_notice {
                    Some(notice) => notice.clone(),
                    None => format!("Extension '{ext_name}' is deprecated"),
                };
                results.push(ValidationResult {
                    path: item.path.clone(),
                    severity: Severity::Info,
                    constraint_kind: ConstraintKind::Constraint,
                    code: ValidationCode::ExtensionDeprecated,
                    message,
                    constraint: None,
                    source: Some(ValidationSource::External),
                    shape_id: None,
                    context: None,
                });
            }
            _ => {} // stable, draft — no status warnings
        }

        // Compatibility check (§7.3)
        if let Some(ref compat_range) = constraint.compatibility_version {
            if !version_satisfies(formspec_version, compat_range) {
                results.push(ValidationResult {
                    path: item.path.clone(),
                    severity: Severity::Warning,
                    constraint_kind: ConstraintKind::Constraint,
                    code: ValidationCode::ExtensionCompatibilityMismatch,
                    message: format!(
                        "Extension '{ext_name}' requires formspec version {compat_range}"
                    ),
                    constraint: None,
                    source: Some(ValidationSource::External),
                    shape_id: None,
                    context: None,
                });
            }
        }

        // Core §8.1.1 / Registry §3.2.2 non-interference: vocabulary/concept/function declarations never block item validation.
        if matches!(
            constraint.category.as_deref(),
            Some("vocabulary" | "concept" | "function")
        ) {
            continue;
        }

        let has_declarative = constraint.pattern.is_some()
            || constraint.max_length.is_some()
            || constraint.minimum.is_some()
            || constraint.maximum.is_some();
        let mut supporting_evaluators = Vec::new();
        let mut support_error: Option<String> = None;
        for evaluator in constraint_evaluators {
            match evaluator.supports(ext_name) {
                Ok(true) => supporting_evaluators.push(*evaluator),
                Ok(false) => {}
                Err(err_message) => {
                    support_error = Some(err_message);
                    break;
                }
            }
        }
        if let Some(err_message) = support_error {
            results.push(ValidationResult {
                path: item.path.clone(),
                severity: Severity::Error,
                constraint_kind: ConstraintKind::Constraint,
                code: ValidationCode::ConstraintFailed,
                message: format!(
                    "Extension constraint '{ext_name}' availability check failed: {err_message}"
                ),
                constraint: None,
                source: Some(ValidationSource::External),
                shape_id: None,
                context: None,
            });
            diagnostics.push(EvalDiagnostic {
                path: item.path.clone(),
                expression: format!("extension:{ext_name}"),
                shape_id: None,
                code: Some("EXTENSION_CONSTRAINT_ERROR".to_owned()),
                message: err_message,
            });
            continue;
        }
        let host_supports = !supporting_evaluators.is_empty();
        let builtin_supports = is_builtin_constraint(ext_name);

        if constraint.category.as_deref() == Some("constraint")
            && !has_declarative
            && !host_supports
            && !builtin_supports
        {
            results.push(ValidationResult {
                path: item.path.clone(),
                severity: Severity::Error,
                constraint_kind: ConstraintKind::Constraint,
                code: ValidationCode::UnsupportedExtension,
                message: format!(
                    "Extension constraint '{ext_name}' has no host or built-in evaluator"
                ),
                constraint: None,
                source: Some(ValidationSource::External),
                shape_id: None,
                context: None,
            });
            continue;
        }

        // Skip value constraints if the value is null/empty (§3.8.1)
        if is_empty_bind_value(val) {
            continue;
        }

        let label = constraint
            .display_name
            .as_deref()
            .unwrap_or(ext_name.as_str());

        // Pattern constraint (string values only)
        if let Some(ref pattern) = constraint.pattern {
            if let Some(s) = val.as_str() {
                if let Ok(re) = Regex::new(pattern) {
                    if !re.is_match(s).unwrap_or(false) {
                        results.push(ValidationResult {
                            path: item.path.clone(),
                            severity: Severity::Error,
                            constraint_kind: ConstraintKind::Constraint,
                            code: ValidationCode::PatternMismatch,
                            message: format!("Must be a valid {label}"),
                            constraint: None,
                            source: Some(ValidationSource::External),
                            shape_id: None,
                            context: None,
                        });
                    }
                }
            }
        }

        // MaxLength constraint (string values only)
        if let Some(max_len) = constraint.max_length {
            if let Some(s) = val.as_str() {
                if s.chars().count() as u64 > max_len {
                    results.push(ValidationResult {
                        path: item.path.clone(),
                        severity: Severity::Error,
                        constraint_kind: ConstraintKind::Constraint,
                        code: ValidationCode::MaxLengthExceeded,
                        message: format!("{label} must be at most {max_len} characters"),
                        constraint: None,
                        source: Some(ValidationSource::External),
                        shape_id: None,
                        context: None,
                    });
                }
            }
        }

        // Minimum constraint (numeric values)
        if let Some(min) = constraint.minimum {
            if let Some(n) = val.as_decimal() {
                if n < min {
                    results.push(ValidationResult {
                        path: item.path.clone(),
                        severity: Severity::Error,
                        constraint_kind: ConstraintKind::Constraint,
                        code: ValidationCode::RangeUnderflow,
                        message: format!("{label} must be at least {min}"),
                        constraint: None,
                        source: Some(ValidationSource::External),
                        shape_id: None,
                        context: None,
                    });
                }
            }
        }

        // Maximum constraint (numeric values)
        if let Some(max) = constraint.maximum {
            if let Some(n) = val.as_decimal() {
                if n > max {
                    results.push(ValidationResult {
                        path: item.path.clone(),
                        severity: Severity::Error,
                        constraint_kind: ConstraintKind::Constraint,
                        code: ValidationCode::RangeOverflow,
                        message: format!("{label} must be at most {max}"),
                        constraint: None,
                        source: Some(ValidationSource::External),
                        shape_id: None,
                        context: None,
                    });
                }
            }
        }

        // Host custom constraint evaluators take precedence over built-in constraint handlers.
        let config = item.extension_configs.get(ext_name.as_str());
        let mut handled = false;
        for evaluator in supporting_evaluators {
            match evaluator.evaluate_constraint(ext_name, val, config, &item.path) {
                ExtensionConstraintOutcome::Unsupported => {}
                ExtensionConstraintOutcome::Pass => {
                    handled = true;
                    break;
                }
                ExtensionConstraintOutcome::Fail(message) => {
                    results.push(ValidationResult {
                        path: item.path.clone(),
                        severity: Severity::Error,
                        constraint_kind: ConstraintKind::Constraint,
                        code: ValidationCode::ConstraintFailed,
                        message: message.unwrap_or_else(|| format!("Must be a valid {label}")),
                        constraint: None,
                        source: Some(ValidationSource::External),
                        shape_id: None,
                        context: None,
                    });
                    handled = true;
                    break;
                }
                ExtensionConstraintOutcome::Error(err_message) => {
                    results.push(ValidationResult {
                        path: item.path.clone(),
                        severity: Severity::Error,
                        constraint_kind: ConstraintKind::Constraint,
                        code: ValidationCode::ConstraintFailed,
                        message: format!(
                            "Extension constraint '{ext_name}' evaluation failed: {err_message}"
                        ),
                        constraint: None,
                        source: Some(ValidationSource::External),
                        shape_id: None,
                        context: None,
                    });
                    diagnostics.push(EvalDiagnostic {
                        path: item.path.clone(),
                        expression: format!("extension:{ext_name}"),
                        shape_id: None,
                        code: Some("EXTENSION_CONSTRAINT_ERROR".to_owned()),
                        message: err_message,
                    });
                    handled = true;
                    break;
                }
            }
        }

        if !handled && builtin_supports {
            match evaluate_builtin_constraint(ext_name, val, label) {
                ExtensionConstraintOutcome::Pass => {
                    handled = true;
                }
                ExtensionConstraintOutcome::Fail(message) => {
                    results.push(ValidationResult {
                        path: item.path.clone(),
                        severity: Severity::Error,
                        constraint_kind: ConstraintKind::Constraint,
                        code: ValidationCode::ConstraintFailed,
                        message: message.unwrap_or_else(|| format!("Must be a valid {label}")),
                        constraint: None,
                        source: Some(ValidationSource::External),
                        shape_id: None,
                        context: None,
                    });
                    handled = true;
                }
                ExtensionConstraintOutcome::Error(err_message) => {
                    results.push(ValidationResult {
                        path: item.path.clone(),
                        severity: Severity::Error,
                        constraint_kind: ConstraintKind::Constraint,
                        code: ValidationCode::ConstraintFailed,
                        message: err_message,
                        constraint: None,
                        source: Some(ValidationSource::External),
                        shape_id: None,
                        context: None,
                    });
                    handled = true;
                }
                ExtensionConstraintOutcome::Unsupported => {}
            }
        }

        if !handled && constraint.category.as_deref() == Some("constraint") && !has_declarative {
            results.push(ValidationResult {
                path: item.path.clone(),
                severity: Severity::Error,
                constraint_kind: ConstraintKind::Constraint,
                code: ValidationCode::UnsupportedExtension,
                message: format!(
                    "Extension constraint '{ext_name}' has no host or built-in evaluator"
                ),
                constraint: None,
                source: Some(ValidationSource::External),
                shape_id: None,
                context: None,
            });
        }
    }
}
