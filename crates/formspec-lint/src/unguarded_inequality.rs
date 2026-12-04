//! Pass 4: Unguarded inequality check (`W406`) for activation and requirement expressions.
// Rust guideline compliant 2026-02-21
//!
//! In FEL, comparing a blank (`null`) field against a non-null literal with `!=`
//! evaluates to `true`. In a Shape `activeWhen` or Bind `required` expression,
//! `$field != 'value'` without an explicit presence guard activates the rule on
//! an untouched blank form.

use std::collections::HashSet;
use std::fmt::Write as _;

use fel_core::ast::{BinaryOp, Expr, PathSegment, UnaryOp};

use crate::expressions::{BindProperty, BindSlot, CompiledExpression};
use crate::generated::LintCode;
use crate::metadata::with_metadata;
use crate::types::LintDiagnostic;

/// Emit `W406` warnings for unguarded `$field != <literal>` comparisons in
/// Shape `activeWhen` and Bind `required` expressions.
pub(crate) fn check_unguarded_inequality(
    expression: &CompiledExpression,
    diagnostics: &mut Vec<LintDiagnostic>,
) {
    if !is_guarded_activation_slot(expression) {
        return;
    }

    let mut guards = HashSet::new();
    let mut emitted = HashSet::new();
    visit_expr(
        &expression.parsed,
        &mut guards,
        false,
        &expression.expression_path,
        &mut emitted,
        diagnostics,
    );
}

/// Returns `true` when `expression` controls Shape activation (`activeWhen`)
/// or Bind requirement (`required`).
fn is_guarded_activation_slot(expression: &CompiledExpression) -> bool {
    let is_shape_active_when = expression.shape_index.is_some()
        && expression.expression_path.ends_with(".activeWhen");
    let is_bind_required = matches!(
        expression.bind,
        Some(BindSlot {
            property: BindProperty::Required,
            ..
        })
    );
    is_shape_active_when || is_bind_required
}

/// Recursively inspects `expr` for unguarded `$field != <non-empty literal>`
/// comparisons under positive polarity.
fn visit_expr(
    expr: &Expr,
    guards: &mut HashSet<String>,
    negated: bool,
    expression_path: &str,
    emitted: &mut HashSet<String>,
    diagnostics: &mut Vec<LintDiagnostic>,
) {
    match expr {
        Expr::BinaryOp {
            op: BinaryOp::And, ..
        } => {
            let mut conjuncts = Vec::new();
            collect_and_conjuncts(expr, &mut conjuncts);
            let mut next_guards = guards.clone();
            for conjunct in &conjuncts {
                collect_presence_guards(conjunct, &mut next_guards);
            }
            for conjunct in conjuncts {
                visit_expr(
                    conjunct,
                    &mut next_guards,
                    negated,
                    expression_path,
                    emitted,
                    diagnostics,
                );
            }
        }
        Expr::BinaryOp {
            op: BinaryOp::NotEq,
            left,
            right,
        } => {
            if !negated
                && let Some(field_ref) = unguarded_literal_inequality_field(left, right)
                && !guards.contains(&field_ref)
                && emitted.insert(field_ref.clone())
            {
                diagnostics.push(with_metadata(LintDiagnostic::warning(
                    LintCode::W406,
                    4,
                    expression_path,
                    format!(
                        "Unguarded inequality on `{field_ref}` evaluates to `true` when `{field_ref}` is blank/null; guard with `present({field_ref})`"
                    ),
                )));
            }
            visit_expr(left, guards, negated, expression_path, emitted, diagnostics);
            visit_expr(right, guards, negated, expression_path, emitted, diagnostics);
        }
        Expr::BinaryOp { left, right, .. } => {
            visit_expr(left, guards, negated, expression_path, emitted, diagnostics);
            visit_expr(right, guards, negated, expression_path, emitted, diagnostics);
        }
        Expr::UnaryOp {
            op: UnaryOp::Not,
            operand,
            ..
        } => {
            visit_expr(
                operand,
                guards,
                !negated,
                expression_path,
                emitted,
                diagnostics,
            );
        }
        Expr::UnaryOp { operand, .. } => {
            visit_expr(
                operand,
                guards,
                negated,
                expression_path,
                emitted,
                diagnostics,
            );
        }
        Expr::Ternary {
            condition,
            then_branch,
            else_branch,
        }
        | Expr::IfThenElse {
            condition,
            then_branch,
            else_branch,
        } => {
            visit_expr(
                condition,
                guards,
                negated,
                expression_path,
                emitted,
                diagnostics,
            );
            let mut then_guards = guards.clone();
            collect_presence_guards(condition, &mut then_guards);
            visit_expr(
                then_branch,
                &mut then_guards,
                negated,
                expression_path,
                emitted,
                diagnostics,
            );
            visit_expr(
                else_branch,
                guards,
                negated,
                expression_path,
                emitted,
                diagnostics,
            );
        }
        Expr::FunctionCall { name, args } if name == "not" && args.len() == 1 => {
            visit_expr(
                &args[0],
                guards,
                !negated,
                expression_path,
                emitted,
                diagnostics,
            );
        }
        Expr::FunctionCall { name, args }
            if is_collection_higher_order_fn(name) && args.len() >= 2 =>
        {
            visit_expr(
                &args[0],
                guards,
                negated,
                expression_path,
                emitted,
                diagnostics,
            );
            let mut element_guards = guards.clone();
            element_guards.insert(String::from("$"));
            for arg in &args[1..] {
                visit_expr(
                    arg,
                    &mut element_guards,
                    negated,
                    expression_path,
                    emitted,
                    diagnostics,
                );
            }
        }
        Expr::FunctionCall { args, .. } => {
            for arg in args {
                visit_expr(arg, guards, negated, expression_path, emitted, diagnostics);
            }
        }
        Expr::LetBinding { value, body, .. } => {
            visit_expr(value, guards, negated, expression_path, emitted, diagnostics);
            visit_expr(body, guards, negated, expression_path, emitted, diagnostics);
        }
        Expr::Array(items) => {
            for item in items {
                visit_expr(item, guards, negated, expression_path, emitted, diagnostics);
            }
        }
        Expr::Object(entries) => {
            for (_, value) in entries {
                visit_expr(value, guards, negated, expression_path, emitted, diagnostics);
            }
        }
        Expr::Membership {
            value, container, ..
        } => {
            visit_expr(value, guards, negated, expression_path, emitted, diagnostics);
            visit_expr(
                container,
                guards,
                negated,
                expression_path,
                emitted,
                diagnostics,
            );
        }
        Expr::NullCoalesce { left, right } => {
            visit_expr(left, guards, negated, expression_path, emitted, diagnostics);
            visit_expr(right, guards, negated, expression_path, emitted, diagnostics);
        }
        Expr::PostfixAccess { expr: inner, .. } => {
            visit_expr(inner, guards, negated, expression_path, emitted, diagnostics);
        }
        Expr::RowLookup { source, key, .. } => {
            visit_expr(source, guards, negated, expression_path, emitted, diagnostics);
            visit_expr(key, guards, negated, expression_path, emitted, diagnostics);
        }
        Expr::Null
        | Expr::Boolean(_)
        | Expr::Number(_)
        | Expr::String(_)
        | Expr::DateLiteral(_)
        | Expr::DateTimeLiteral(_)
        | Expr::FieldRef { .. }
        | Expr::VarRef { .. }
        | Expr::ContextRef { .. } => {}
    }
}

/// Returns `true` for higher-order collection functions whose predicate/mapper
/// arguments bind bare `$` to each present element of the collection.
fn is_collection_higher_order_fn(name: &str) -> bool {
    matches!(
        name,
        "countWhere"
            | "filter"
            | "some"
            | "every"
            | "map"
            | "find"
            | "sumWhere"
            | "avgWhere"
            | "minWhere"
            | "maxWhere"
    )
}

/// Flattens a tree of `and` expressions into its leaf conjuncts.
fn collect_and_conjuncts<'a>(expr: &'a Expr, out: &mut Vec<&'a Expr>) {
    if let Expr::BinaryOp {
        op: BinaryOp::And,
        left,
        right,
    } = expr
    {
        collect_and_conjuncts(left, out);
        collect_and_conjuncts(right, out);
    } else {
        out.push(expr);
    }
}

/// Records canonical `$field` references proven present/non-null when `expr`
/// holds as a boolean condition.
fn collect_presence_guards(expr: &Expr, guards: &mut HashSet<String>) {
    match expr {
        Expr::BinaryOp {
            op: BinaryOp::And,
            left,
            right,
        } => {
            collect_presence_guards(left, guards);
            collect_presence_guards(right, guards);
        }
        Expr::FunctionCall { name, args } if name == "present" && args.len() == 1 => {
            if let Some(field) = field_ref_key(&args[0]) {
                guards.insert(field);
            }
        }
        Expr::FunctionCall { name, args } if name == "selected" && !args.is_empty() => {
            if let Some(field) = field_ref_key(&args[0]) {
                guards.insert(field);
            }
        }
        Expr::FunctionCall { name, args } if name == "not" && args.len() == 1 => {
            collect_negated_absence_guards(&args[0], guards);
        }
        Expr::UnaryOp {
            op: UnaryOp::Not,
            operand,
            ..
        } => {
            collect_negated_absence_guards(operand, guards);
        }
        Expr::BinaryOp {
            op: BinaryOp::NotEq,
            left,
            right,
        } => {
            if let Some(field) = field_compared_with_null_or_empty(left, right) {
                guards.insert(field);
            }
        }
        Expr::BinaryOp {
            op: BinaryOp::Eq,
            left,
            right,
        } => {
            if let Some(field) = field_compared_with_non_null_literal(left, right) {
                guards.insert(field);
            }
        }
        Expr::Membership {
            value,
            negated: false,
            ..
        } => {
            if let Some(field) = field_ref_key(value) {
                guards.insert(field);
            }
        }
        _ => {}
    }
}

/// Records fields proven non-null when `not(inner)` / `!inner` holds.
fn collect_negated_absence_guards(inner: &Expr, guards: &mut HashSet<String>) {
    match inner {
        Expr::FunctionCall { name, args }
            if (name == "empty" || name == "isNull") && args.len() == 1 =>
        {
            if let Some(field) = field_ref_key(&args[0]) {
                guards.insert(field);
            }
        }
        Expr::BinaryOp {
            op: BinaryOp::Eq,
            left,
            right,
        } => {
            if let Some(field) = field_compared_with_null_or_empty(left, right) {
                guards.insert(field);
            }
        }
        _ => {}
    }
}

/// Returns the canonical `$field` key if one side is a `FieldRef` and the other
/// is a non-null, non-empty literal.
fn unguarded_literal_inequality_field(left: &Expr, right: &Expr) -> Option<String> {
    if let Some(field) = field_ref_key(left)
        && is_non_null_non_empty_literal(right)
    {
        return Some(field);
    }
    if let Some(field) = field_ref_key(right)
        && is_non_null_non_empty_literal(left)
    {
        return Some(field);
    }
    None
}

/// Returns the canonical `$field` key if one side is a `FieldRef` and the other
/// is `null` or `""`.
fn field_compared_with_null_or_empty(left: &Expr, right: &Expr) -> Option<String> {
    if let Some(field) = field_ref_key(left)
        && is_null_or_empty_literal(right)
    {
        return Some(field);
    }
    if let Some(field) = field_ref_key(right)
        && is_null_or_empty_literal(left)
    {
        return Some(field);
    }
    None
}

/// Returns the canonical `$field` key if one side is a `FieldRef` and the other
/// is any non-null literal.
fn field_compared_with_non_null_literal(left: &Expr, right: &Expr) -> Option<String> {
    if let Some(field) = field_ref_key(left)
        && is_non_null_literal(right)
    {
        return Some(field);
    }
    if let Some(field) = field_ref_key(right)
        && is_non_null_literal(left)
    {
        return Some(field);
    }
    None
}

/// Returns `true` for `null` or `""`.
fn is_null_or_empty_literal(expr: &Expr) -> bool {
    matches!(expr, Expr::Null) || matches!(expr, Expr::String(value) if value.is_empty())
}

/// Returns `true` for any scalar literal other than `null`.
fn is_non_null_literal(expr: &Expr) -> bool {
    matches!(
        expr,
        Expr::Boolean(_)
            | Expr::Number(_)
            | Expr::String(_)
            | Expr::DateLiteral(_)
            | Expr::DateTimeLiteral(_)
    )
}

/// Returns `true` for any scalar literal other than `null` and `""`.
fn is_non_null_non_empty_literal(expr: &Expr) -> bool {
    match expr {
        Expr::String(value) => !value.is_empty(),
        Expr::Boolean(_)
        | Expr::Number(_)
        | Expr::DateLiteral(_)
        | Expr::DateTimeLiteral(_) => true,
        _ => false,
    }
}

/// Renders a `FieldRef` into its canonical `$...` display key.
fn field_ref_key(expr: &Expr) -> Option<String> {
    let Expr::FieldRef { name, path } = expr else {
        return None;
    };
    let mut out = String::from("$");
    if let Some(root) = name {
        out.push_str(root);
    }
    for segment in path {
        match segment {
            PathSegment::Dot(segment_name) => {
                out.push('.');
                out.push_str(segment_name);
            }
            PathSegment::Index(index) => {
                let _ = write!(out, "[{index}]");
            }
            PathSegment::Wildcard => out.push_str("[*]"),
        }
    }
    Some(out)
}
