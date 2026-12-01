//! Mapping-backed catalog projection checks using `formspec-lint`'s rule analyzer and JSON Schema validator.
// Rust guideline compliant 2026-02-21

use std::collections::{BTreeMap, BTreeSet};

use formspec_core::get_fel_dependencies;
use formspec_core::path_utils::{Path, PathSegment, json_definition_item_at_path};
use formspec_core::runtime_mapping::{
    ArrayMode, CoerceType, MappingDirection, MappingDocument, MappingRule, TransformType,
    UnmappedStrategy, parse_mapping_document_from_value,
};
use formspec_core::{
    InstanceProjectionCode, InstanceProjectionDiagnostic, ProjectionConsumer,
    check_instance_projection_with_mapped_checker,
};
use jsonschema::Validator;
use serde::Deserialize;
use serde_json::{Map, Value, json};

use crate::pass_mapping::{MappingRuleAnalysis, TransformClass, analyze_mapping};
use crate::schema_validation::{compile_schema, validate_schema};
use crate::{DocumentType, LintCode, LintSeverity};

/// A resolved Mapping document keyed by its canonical URL.
#[derive(Debug, Clone, Deserialize)]
pub struct ResolvedMappingInput {
    /// Canonical Mapping URL matched against `responseSelection.mapping`.
    pub url: String,
    /// Parsed Mapping JSON document.
    pub document: Value,
}

/// Validates a mapped catalog projection against resolved Mapping documents.
///
/// Direct response instances, unmapped catalogs, and catalogs referencing missing mappings still
/// follow [`formspec_core::check_instance_projection`] rules and fail closed when unprovable.
///
/// # Examples
///
/// ```
/// use formspec_lint::check_response_projection;
/// use serde_json::json;
///
/// let instance = json!({"data": {"rate": 5}});
/// assert!(check_response_projection(&instance, None, &[], &[]).is_empty());
/// ```
pub fn check_response_projection(
    instance: &Value,
    consumer: Option<&ProjectionConsumer>,
    upstream_definitions: &[Value],
    mappings: &[ResolvedMappingInput],
) -> Vec<InstanceProjectionDiagnostic> {
    check_instance_projection_with_mapped_checker(
        instance,
        consumer,
        upstream_definitions,
        Some(&|source, selection, eligible_versions, consumer, diagnostics| {
            check_mapped_catalog(
                source,
                selection,
                eligible_versions,
                consumer,
                mappings,
                diagnostics,
            );
        }),
    )
}

/// Extracted single-record analysis and runtime presence metadata for one Mapping rule.
struct PreparedRule<'a> {
    /// Parsed runtime rule for target shape, transform, default, and inner array synthesis.
    rule: &'a MappingRule,
    /// Single-record static analysis for this outer rule from `pass_mapping`.
    analysis: Option<MappingRuleAnalysis>,
    /// Direct `each` inner-rule analyses paired 1-to-1 with `rule.array.inner_rules`.
    inner_analyses: Vec<Option<MappingRuleAnalysis>>,
    /// Normalized upstream Definition item path when reading an upstream field directly.
    clean_source_path: Option<String>,
    /// True when the source position is guaranteed to exist (non-empty `[0]` or single-record).
    source_slot_guaranteed: bool,
    /// True when the rule reads each element of a `latest-per-subject` winner array via `each`.
    is_root_each_list: bool,
}

/// Validates a mapped catalog `definition-response` Data Source against every eligible upstream Definition.
fn check_mapped_catalog(
    source: &Value,
    selection: &Value,
    eligible_versions: &[(&str, &Value)],
    consumer: Option<&ProjectionConsumer>,
    mappings: &[ResolvedMappingInput],
    diagnostics: &mut Vec<InstanceProjectionDiagnostic>,
) {
    use InstanceProjectionCode as Code;

    let Some(mapping_url) = selection
        .get("mapping")
        .and_then(Value::as_str)
        .filter(|url| !url.is_empty())
    else {
        diagnostics.push(InstanceProjectionDiagnostic::new(
            Code::SchemaUnsupported,
            "/responseSelection/mapping",
            None,
            "Mapped catalog source requires a non-empty responseSelection.mapping URL.".to_owned(),
        ));
        return;
    };

    let matches: Vec<_> = mappings
        .iter()
        .filter(|entry| entry.url == mapping_url)
        .collect();
    let mapping_doc = match matches.as_slice() {
        [] => {
            diagnostics.push(InstanceProjectionDiagnostic::new(
                Code::SchemaUnsupported,
                "/responseSelection/mapping",
                None,
                format!("Mapped catalog source requires the resolved Mapping document '{mapping_url}'."),
            ));
            return;
        }
        [single] => &single.document,
        _ => {
            diagnostics.push(InstanceProjectionDiagnostic::new(
                Code::SchemaUnsupported,
                "/responseSelection/mapping",
                None,
                format!("More than one Mapping document was supplied for '{mapping_url}'."),
            ));
            return;
        }
    };

    let schema_errors: Vec<_> = validate_schema(mapping_doc, DocumentType::Mapping)
        .into_iter()
        .filter(|diag| diag.severity == LintSeverity::Error)
        .collect();
    if let Some(first) = schema_errors.first() {
        diagnostics.push(InstanceProjectionDiagnostic::new(
            Code::SchemaUnsupported,
            "/responseSelection/mapping",
            None,
            format!("Mapped catalog Mapping '{mapping_url}' failed schema validation: {}", first.message),
        ));
        return;
    }

    let parsed = match parse_mapping_document_from_value(mapping_doc) {
        Ok(doc) => doc,
        Err(err) => {
            diagnostics.push(InstanceProjectionDiagnostic::new(
                Code::SchemaUnsupported,
                "/responseSelection/mapping",
                None,
                format!("Mapped catalog Mapping '{mapping_url}' is invalid: {err}"),
            ));
            return;
        }
    };
    if parsed.auto_map || mapping_doc.get("autoMap") == Some(&Value::Bool(true)) {
        diagnostics.push(InstanceProjectionDiagnostic::new(
            Code::SchemaUnsupported,
            "/responseSelection/mapping",
            None,
            "Mapped catalog sources cannot enable autoMap because upstream reads and outputs must be statically bounded.".to_owned(),
        ));
        return;
    }
    if parsed.source_schema.is_some() || mapping_doc.get("sourceSchema").is_some() {
        diagnostics.push(InstanceProjectionDiagnostic::new(
            Code::SchemaUnsupported,
            "/responseSelection/mapping",
            None,
            "Mapped catalog Mappings cannot use sourceSchema because they read upstream Formspec Responses.".to_owned(),
        ));
        return;
    }
    if parsed.direction_restriction == Some(MappingDirection::Reverse) {
        diagnostics.push(InstanceProjectionDiagnostic::new(
            Code::SchemaUnsupported,
            "/responseSelection/mapping",
            None,
            "Mapped catalog Mappings cannot restrict execution to reverse-only direction.".to_owned(),
        ));
        return;
    }

    let Some(output_schema) = source.get("schema").filter(|value| value.is_object()) else {
        diagnostics.push(InstanceProjectionDiagnostic::new(
            Code::SchemaUnsupported,
            "/schema",
            None,
            "A mapped definition-response source requires a JSON Schema object.".to_owned(),
        ));
        return;
    };
    let compiled_schema = match compile_schema(output_schema) {
        Ok(validator) => validator,
        Err(err) => {
            diagnostics.push(InstanceProjectionDiagnostic::new(
                Code::SchemaUnsupported,
                "/schema",
                None,
                format!("Catalog output schema is invalid: {err}"),
            ));
            return;
        }
    };

    let is_list = selection.get("cardinality").and_then(Value::as_str) == Some("latest-per-subject");

    for &(version, upstream_def) in eligible_versions {
        check_version(
            mapping_doc,
            &parsed,
            output_schema,
            &compiled_schema,
            is_list,
            version,
            upstream_def,
            consumer,
            diagnostics,
        );
    }
}

/// Validates a resolved Mapping against one eligible upstream Definition version and output schema.
#[expect(
    clippy::too_many_arguments,
    reason = "Version check coordinates parsed mapping, compiled schema, and consumer context"
)]
fn check_version(
    mapping_doc: &Value,
    parsed: &MappingDocument,
    output_schema: &Value,
    compiled_schema: &Validator,
    is_list: bool,
    version: &str,
    upstream_def: &Value,
    consumer: Option<&ProjectionConsumer>,
    diagnostics: &mut Vec<InstanceProjectionDiagnostic>,
) {
    use InstanceProjectionCode as Code;

    let Some((normalized_doc, rule_meta, filtered_rules)) =
        normalize_mapping_for_version(mapping_doc, parsed, is_list, version, diagnostics)
    else {
        return;
    };

    let analysis = analyze_mapping(&normalized_doc, Some(upstream_def));
    let mut read_failed = false;
    for diag in &analysis.diagnostics {
        if diag.severity != LintSeverity::Error {
            continue;
        }
        let code = match diag.code {
            LintCode::E1110 | LintCode::E1111 => Code::PathMissing,
            _ => Code::SchemaUnsupported,
        };
        if matches!(code, Code::PathMissing) {
            read_failed = true;
        }
        diagnostics.push(InstanceProjectionDiagnostic::new(
            code,
            "/responseSelection/mapping",
            Some(version),
            diag.message.clone(),
        ));
    }

    let mut root_each_analyses: BTreeMap<usize, Vec<Option<MappingRuleAnalysis>>> = BTreeMap::new();
    let mut root_each_blocked = false;
    for (orig_idx, root_each_mapping, outer_rule) in
        extract_root_each_submappings(mapping_doc, parsed, is_list)
    {
        if let Some(cond) = outer_rule.condition.as_deref()
            && verify_fel_expression_reads(
                cond,
                "condition",
                None,
                None,
                upstream_def,
                true,
                version,
                diagnostics,
            )
        {
            root_each_blocked = true;
        }
        let each_analysis = analyze_mapping(&root_each_mapping, Some(upstream_def));
        for diag in &each_analysis.diagnostics {
            if diag.severity != LintSeverity::Error {
                continue;
            }
            let code = match diag.code {
                LintCode::E1110 | LintCode::E1111 => Code::PathMissing,
                _ => Code::SchemaUnsupported,
            };
            if matches!(code, Code::PathMissing) {
                read_failed = true;
            }
            diagnostics.push(InstanceProjectionDiagnostic::new(
                code,
                "/responseSelection/mapping",
                Some(version),
                diag.message.clone(),
            ));
        }
        let lifted_refs: Vec<&MappingRule> = outer_rule
            .array
            .as_ref()
            .map(|a| a.inner_rules.iter().collect())
            .unwrap_or_default();
        let lifted_clean: Vec<Option<String>> = lifted_refs
            .iter()
            .map(|r| r.source_path.clone())
            .collect();
        if check_rule_statics(
            &each_analysis.rules,
            &lifted_refs,
            &lifted_clean,
            None,
            upstream_def,
            false,
            version,
            diagnostics,
        ) {
            root_each_blocked = true;
        }
        let each_grouped = group_analyses_by_rule_index(&each_analysis.rules);
        let mut inner_vec = Vec::with_capacity(lifted_refs.len());
        for (inner_idx, inner_rule) in lifted_refs.iter().enumerate() {
            let mut cursor = each_grouped
                .get(&inner_idx)
                .map(Vec::as_slice)
                .unwrap_or(&[]);
            let (own, _) = take_analysis_node(&mut cursor, inner_rule);
            inner_vec.push(own);
        }
        root_each_analyses.insert(orig_idx, inner_vec);
    }

    let mut norm_clean_paths: Vec<Option<String>> = vec![None; filtered_rules.len()];
    for m in &rule_meta {
        if let Some(norm_idx) = m.normalized_rule_index {
            norm_clean_paths[norm_idx] = m.clean_source_path.clone();
        }
    }
    let main_blocked = check_rule_statics(
        &analysis.rules,
        &filtered_rules,
        &norm_clean_paths,
        None,
        upstream_def,
        is_list,
        version,
        diagnostics,
    );
    if main_blocked || root_each_blocked || read_failed {
        return;
    }

    let prepared = build_prepared_rules(
        parsed,
        &rule_meta,
        &analysis.rules,
        &root_each_analyses,
        is_list,
    );
    validate_output_samples(
        &prepared,
        parsed,
        upstream_def,
        output_schema,
        compiled_schema,
        version,
        diagnostics,
    );
    check_choice_carry(&prepared, upstream_def, consumer, version, diagnostics);
}

/// Per-rule metadata recorded while normalizing a Mapping for single-record analysis.
struct NormalizedRuleMeta {
    /// Clean single-record source path (with leading list index stripped when `is_list`).
    clean_source_path: Option<String>,
    /// Whether the winner slot at index `[N]` is guaranteed non-empty (`!is_list` or `N == 0`).
    source_slot_guaranteed: bool,
    /// True when the rule iterates `latest-per-subject` root elements via `array.mode == "each"`.
    is_root_each_list: bool,
    /// Index of this rule inside the normalized document sent to `analyze_mapping`, if kept.
    normalized_rule_index: Option<usize>,
}

/// Produces a normalized Mapping clone targeting one upstream record plus aligned parsed rule references.
fn normalize_mapping_for_version<'a>(
    mapping_doc: &Value,
    parsed: &'a MappingDocument,
    is_list: bool,
    version: &str,
    diagnostics: &mut Vec<InstanceProjectionDiagnostic>,
) -> Option<(Value, Vec<NormalizedRuleMeta>, Vec<&'a MappingRule>)> {
    let mut normalized = mapping_doc.clone();
    let Some(rules_json) = normalized.get_mut("rules").and_then(Value::as_array_mut) else {
        return Some((normalized, Vec::new(), Vec::new()));
    };

    let mut filtered_rules = Vec::with_capacity(parsed.rules.len());
    let mut filtered_parsed = Vec::with_capacity(parsed.rules.len());
    let mut meta = Vec::with_capacity(parsed.rules.len());
    let mut kept_index = 0usize;
    for (idx, rule) in parsed.rules.iter().enumerate() {
        let needs_source = rule_requires_source_read(rule);
        if !is_list {
            filtered_rules.push(rules_json[idx].clone());
            filtered_parsed.push(rule);
            meta.push(NormalizedRuleMeta {
                clean_source_path: rule.source_path.clone(),
                source_slot_guaranteed: true,
                is_root_each_list: false,
                normalized_rule_index: Some(kept_index),
            });
            kept_index += 1;
            continue;
        }

        if let Some(sp) = rule.source_path.as_deref() {
            let has_nonempty_each = rule
                .array
                .as_ref()
                .is_some_and(|a| a.mode == ArrayMode::Each && !a.inner_rules.is_empty());
            if let Some((slot_guaranteed, rest, root_each)) =
                strip_list_prefix(sp, has_nonempty_each)
            {
                let norm_idx = if root_each {
                    // Root array iteration is analyzed independently via `extract_root_each_submappings`.
                    None
                } else {
                    let mut cloned = rules_json[idx].clone();
                    if let Some(rule_obj) = cloned.as_object_mut() {
                        if let Some(clean) = &rest {
                            rule_obj.insert("sourcePath".to_owned(), json!(clean));
                        } else {
                            rule_obj.remove("sourcePath");
                        }
                    }
                    filtered_rules.push(cloned);
                    filtered_parsed.push(rule);
                    let assigned = kept_index;
                    kept_index += 1;
                    Some(assigned)
                };
                meta.push(NormalizedRuleMeta {
                    clean_source_path: rest,
                    source_slot_guaranteed: slot_guaranteed,
                    is_root_each_list: root_each,
                    normalized_rule_index: norm_idx,
                });
            } else if needs_source || rule.array.as_ref().is_some_and(|a| a.mode == ArrayMode::Each)
            {
                diagnostics.push(InstanceProjectionDiagnostic::new(
                    InstanceProjectionCode::PathMissing,
                    "/responseSelection/mapping",
                    Some(version),
                    format!(
                        "Latest-per-subject Mapping rule sourcePath '{sp}' must index a field (`[0].field`) or iterate root elements (`[*]` with non-empty `each.innerRules`)."
                    ),
                ));
                return None;
            } else {
                filtered_rules.push(rules_json[idx].clone());
                filtered_parsed.push(rule);
                meta.push(NormalizedRuleMeta {
                    clean_source_path: None,
                    source_slot_guaranteed: true,
                    is_root_each_list: false,
                    normalized_rule_index: Some(kept_index),
                });
                kept_index += 1;
            }
        } else if needs_source {
            diagnostics.push(InstanceProjectionDiagnostic::new(
                InstanceProjectionCode::PathMissing,
                "/responseSelection/mapping",
                Some(version),
                "Latest-per-subject Mapping rule must declare sourcePath indexing a winner record.".to_owned(),
            ));
            return None;
        } else {
            filtered_rules.push(rules_json[idx].clone());
            filtered_parsed.push(rule);
            meta.push(NormalizedRuleMeta {
                clean_source_path: None,
                source_slot_guaranteed: true,
                is_root_each_list: false,
                normalized_rule_index: Some(kept_index),
            });
            kept_index += 1;
        }
    }
    *rules_json = filtered_rules;

    Some((normalized, meta, filtered_parsed))
}

/// Builds one synthetic single-record Mapping JSON per `latest-per-subject` root-`each` rule.
fn extract_root_each_submappings<'a>(
    mapping_doc: &Value,
    parsed: &'a MappingDocument,
    is_list: bool,
) -> Vec<(usize, Value, &'a MappingRule)> {
    if !is_list {
        return Vec::new();
    }
    let Some(rules_json) = mapping_doc.get("rules").and_then(Value::as_array) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for (idx, rule) in parsed.rules.iter().enumerate() {
        let Some(arr) = &rule.array else { continue };
        if arr.mode != ArrayMode::Each || arr.inner_rules.is_empty() {
            continue;
        }
        let is_root_list = rule
            .source_path
            .as_deref()
            .is_some_and(|sp| sp.trim() == "[*]");
        if !is_root_list {
            continue;
        }
        if let Some(inner) = rules_json
            .get(idx)
            .and_then(|r| r.get("array"))
            .and_then(|a| a.get("innerRules"))
            .and_then(Value::as_array)
            && inner.len() == arr.inner_rules.len()
        {
            let mut sub = mapping_doc.clone();
            if let Some(obj) = sub.as_object_mut() {
                obj.insert("rules".to_owned(), Value::Array(inner.clone()));
            }
            out.push((idx, sub, rule));
        }
    }
    out
}

/// Groups `pass_mapping` rule analyses by outer `rule_index` in pre-order traversal sequence.
fn group_analyses_by_rule_index(
    analyses: &[MappingRuleAnalysis],
) -> BTreeMap<usize, Vec<&MappingRuleAnalysis>> {
    let mut grouped: BTreeMap<usize, Vec<&MappingRuleAnalysis>> = BTreeMap::new();
    for entry in analyses {
        grouped.entry(entry.rule_index).or_default().push(entry);
    }
    grouped
}

/// Pops one rule's own `MappingRuleAnalysis` and its direct `inner_rules` from a pre-order slice cursor.
fn take_analysis_node(
    cursor: &mut &[&MappingRuleAnalysis],
    rule: &MappingRule,
) -> (Option<MappingRuleAnalysis>, Vec<Option<MappingRuleAnalysis>>) {
    let own = cursor.first().copied().cloned();
    if !cursor.is_empty() {
        *cursor = &cursor[1..];
    }
    let mut direct_children = Vec::new();
    if let Some(arr) = &rule.array {
        for inner in &arr.inner_rules {
            let (child_own, _grandchildren) = take_analysis_node(cursor, inner);
            direct_children.push(child_own);
        }
    }
    (own, direct_children)
}

/// Strips `[N].<rest>` or accepts `[*] + each` from a `latest-per-subject` `sourcePath`.
fn strip_list_prefix(sp: &str, has_nonempty_each: bool) -> Option<(bool, Option<String>, bool)> {
    let trimmed = sp.trim();
    if trimmed == "[*]" && has_nonempty_each {
        return Some((true, None, true));
    }
    if trimmed.starts_with('[')
        && let Some(end) = trimmed.find(']')
    {
        let index_str = &trimmed[1..end];
        if let Ok(idx) = index_str.parse::<usize>() {
            let tail = &trimmed[end + 1..];
            if let Some(rest) = tail.strip_prefix('.') {
                let rest_trimmed = rest.trim();
                if !rest_trimmed.is_empty() {
                    return Some((idx == 0, Some(rest_trimmed.to_owned()), false));
                }
            }
        }
    }
    None
}

/// Returns true if a parsed rule reads `sourcePath` at runtime.
fn rule_requires_source_read(rule: &MappingRule) -> bool {
    !matches!(
        rule.transform,
        TransformType::Constant(_) | TransformType::Drop
    )
}

/// Ensures non-static rules declare type/enum hints and all FEL upstream reads resolve in `upstream_def`.
#[expect(
    clippy::too_many_arguments,
    reason = "Static rule validator pairs grouped analyses, normalized paths, element scope, and diagnostics"
)]
fn check_rule_statics(
    analyses: &[MappingRuleAnalysis],
    rules_slice: &[&MappingRule],
    clean_source_paths: &[Option<String>],
    elem_scope: Option<&str>,
    upstream_def: &Value,
    is_root_list: bool,
    version: &str,
    diagnostics: &mut Vec<InstanceProjectionDiagnostic>,
) -> bool {
    let grouped = group_analyses_by_rule_index(analyses);
    let mut blocked = false;
    for (rule_idx, &rule) in rules_slice.iter().enumerate() {
        let mut cursor = grouped.get(&rule_idx).map(Vec::as_slice).unwrap_or(&[]);
        let clean = clean_source_paths.get(rule_idx).and_then(Option::as_deref);
        if check_rule_node_statics(
            rule,
            &mut cursor,
            clean,
            elem_scope,
            upstream_def,
            is_root_list,
            version,
            diagnostics,
        ) {
            blocked = true;
        }
    }
    blocked
}

/// Validates one rule node and recursively checks any `array.inner_rules` via pre-order analysis cursor.
#[expect(
    clippy::too_many_arguments,
    reason = "Recursive rule node check threads analysis cursor, dollar source path, element scope, and diagnostics"
)]
fn check_rule_node_statics(
    rule: &MappingRule,
    cursor: &mut &[&MappingRuleAnalysis],
    dollar_source_path: Option<&str>,
    elem_scope: Option<&str>,
    upstream_def: &Value,
    is_root_list: bool,
    version: &str,
    diagnostics: &mut Vec<InstanceProjectionDiagnostic>,
) -> bool {
    let own_analysis = cursor.first().copied();
    if !cursor.is_empty() {
        *cursor = &cursor[1..];
    }

    let mut blocked = false;
    let expressions: [Option<(&str, &str)>; 2] = [
        rule.condition.as_deref().map(|expr| ("condition", expr)),
        match &rule.transform {
            TransformType::Expression(expr) => Some(("expression", expr.as_str())),
            TransformType::Concat(expr) => Some(("concat", expr.as_str())),
            TransformType::Split(expr) => Some(("split", expr.as_str())),
            _ => None,
        },
    ];
    for (kind, expr) in expressions.into_iter().flatten() {
        if verify_fel_expression_reads(
            expr,
            kind,
            dollar_source_path,
            elem_scope,
            upstream_def,
            is_root_list,
            version,
            diagnostics,
        ) {
            blocked = true;
        }
    }

    if let Some(rule_analysis) = own_analysis
        && rule_analysis.transform_class == TransformClass::NonStatic
    {
        let is_known_builtin = matches!(
            rule.transform,
            TransformType::Flatten { .. }
                | TransformType::Nest { .. }
                | TransformType::Concat(_)
                | TransformType::Split(_)
        );
        if !is_known_builtin
            && rule_analysis.projected_target_type.is_none()
            && rule_analysis.projected_target_enum.is_empty()
        {
            blocked = true;
            diagnostics.push(InstanceProjectionDiagnostic::new(
                InstanceProjectionCode::SchemaUnsupported,
                "/responseSelection/mapping",
                Some(version),
                format!(
                    "Mapping rule '{}' uses a non-static expression without projection.targetType or projection.targetEnum.",
                    rule_analysis.target_path.as_deref().unwrap_or("<unnamed>"),
                ),
            ));
        }
    }

    if let Some(arr) = &rule.array {
        let next_elem_scope = if arr.mode == ArrayMode::Each {
            dollar_source_path.or(elem_scope)
        } else {
            elem_scope
        };
        for inner in &arr.inner_rules {
            let scoped_clean = match (inner.source_path.as_deref().filter(|sp| !sp.is_empty()), next_elem_scope) {
                (Some(sp), Some(prefix)) => Some(format!("{prefix}.{sp}")),
                (Some(sp), None) => Some(sp.to_owned()),
                (None, Some(prefix)) => Some(prefix.to_owned()),
                (None, None) => None,
            };
            if check_rule_node_statics(
                inner,
                cursor,
                scoped_clean.as_deref(),
                next_elem_scope,
                upstream_def,
                false,
                version,
                diagnostics,
            ) {
                blocked = true;
            }
        }
    }

    blocked
}

/// Checks a single Mapping FEL expression string so unprojected/undeclared upstream reads fail closed.
#[expect(
    clippy::too_many_arguments,
    reason = "Expression dependency check needs dollar source path, element scope, root-list flag, and diagnostics"
)]
fn verify_fel_expression_reads(
    expr: &str,
    kind: &str,
    dollar_source_path: Option<&str>,
    elem_scope: Option<&str>,
    upstream_def: &Value,
    is_root_list: bool,
    version: &str,
    diagnostics: &mut Vec<InstanceProjectionDiagnostic>,
) -> bool {
    use InstanceProjectionCode as Code;

    let mut blocked = false;
    if fel_core::parse(expr).is_err() {
        diagnostics.push(InstanceProjectionDiagnostic::new(
            Code::SchemaUnsupported,
            "/responseSelection/mapping",
            Some(version),
            format!("Mapping {kind} FEL expression failed to parse cleanly."),
        ));
        return true;
    }

    let deps = get_fel_dependencies(expr);
    if deps.has_dynamic_instance || !deps.instance_reads.is_empty() {
        blocked = true;
        diagnostics.push(InstanceProjectionDiagnostic::new(
            Code::PathMissing,
            "/responseSelection/mapping",
            Some(version),
            format!("Mapping {kind} expression cannot read @instance sources."),
        ));
    }

    let items = items_slice(upstream_def);
    let check_elem_field = |raw_path: &str, label: &str| -> Option<InstanceProjectionDiagnostic> {
        let full = match elem_scope {
            Some(scope) => format!("{scope}.{raw_path}"),
            None => raw_path.to_owned(),
        };
        json_definition_item_at_path(items, &full).is_none().then(|| {
            InstanceProjectionDiagnostic::new(
                Code::PathMissing,
                "/responseSelection/mapping",
                Some(version),
                format!("Mapping {kind} {label} reads missing upstream path '{full}'."),
            )
        })
    };

    for ctx in &deps.context_refs {
        if ctx == "@target" || ctx.starts_with("@target.") || ctx.starts_with("@target[") {
            continue;
        }
        if let Some(tail) = ctx.strip_prefix("@source") {
            if tail.is_empty() {
                blocked = true;
                diagnostics.push(InstanceProjectionDiagnostic::new(
                    Code::PathMissing,
                    "/responseSelection/mapping",
                    Some(version),
                    format!("Mapping {kind} cannot read bare @source without an explicit upstream field path."),
                ));
                continue;
            }
            if is_root_list {
                blocked = true;
                diagnostics.push(InstanceProjectionDiagnostic::new(
                    Code::PathMissing,
                    "/responseSelection/mapping",
                    Some(version),
                    format!("Latest-per-subject Mapping {kind} cannot read unindexed root @source reference '{ctx}'; move element reads inside array.mode = \"each\"."),
                ));
            } else if let Some(inner_path) = tail.strip_prefix('.').filter(|p| !p.is_empty()) {
                if let Some(diag) = check_elem_field(inner_path, "@source") {
                    blocked = true;
                    diagnostics.push(diag);
                }
            } else {
                blocked = true;
                diagnostics.push(InstanceProjectionDiagnostic::new(
                    Code::PathMissing,
                    "/responseSelection/mapping",
                    Some(version),
                    format!("Mapping {kind} @source reference '{ctx}' must name a specific upstream field."),
                ));
            }
        } else {
            blocked = true;
            diagnostics.push(InstanceProjectionDiagnostic::new(
                Code::PathMissing,
                "/responseSelection/mapping",
                Some(version),
                format!("Mapping {kind} uses unsupported context reference '{ctx}'."),
            ));
        }
    }

    for field in &deps.fields {
        if field == "target" || field.starts_with("target.") {
            continue;
        }
        if field == "source" {
            blocked = true;
            diagnostics.push(InstanceProjectionDiagnostic::new(
                Code::PathMissing,
                "/responseSelection/mapping",
                Some(version),
                format!("Mapping {kind} cannot read bare $source without an explicit upstream field path."),
            ));
            continue;
        }
        if let Some(rest) = field.strip_prefix("source.") {
            if is_root_list {
                blocked = true;
                diagnostics.push(InstanceProjectionDiagnostic::new(
                    Code::PathMissing,
                    "/responseSelection/mapping",
                    Some(version),
                    format!("Latest-per-subject Mapping {kind} cannot read root '$source.{rest}'; move element reads inside array.mode = \"each\"."),
                ));
            } else if let Some(diag) = check_elem_field(rest, "$source") {
                blocked = true;
                diagnostics.push(diag);
            }
            continue;
        }
        if is_root_list {
            blocked = true;
            diagnostics.push(InstanceProjectionDiagnostic::new(
                Code::PathMissing,
                "/responseSelection/mapping",
                Some(version),
                format!("Latest-per-subject Mapping {kind} cannot read unindexed field '${field}' from the root array; bind a [0].field sourcePath or use array.mode = \"each\"."),
            ));
            continue;
        }
        if let Some(diag) = check_elem_field(field, "field reference") {
            blocked = true;
            diagnostics.push(diag);
        }
    }

    for self_read in &deps.self_reads {
        let sub = self_read.to_canonical_string();
        if sub.is_empty() {
            if dollar_source_path.is_none() {
                blocked = true;
                diagnostics.push(InstanceProjectionDiagnostic::new(
                    Code::PathMissing,
                    "/responseSelection/mapping",
                    Some(version),
                    format!("Mapping {kind} uses bare `$` without an upstream sourcePath."),
                ));
            }
            continue;
        }
        if let Some(prefix) = dollar_source_path {
            let full = format!("{prefix}.{sub}");
            if json_definition_item_at_path(items, &full).is_none() {
                blocked = true;
                diagnostics.push(InstanceProjectionDiagnostic::new(
                    Code::PathMissing,
                    "/responseSelection/mapping",
                    Some(version),
                    format!("Mapping {kind} relative `$` read reads missing upstream path '{full}'."),
                ));
            }
        } else if let Some(diag) = check_elem_field(&sub, "relative `$` read") {
            blocked = true;
            diagnostics.push(diag);
        }
    }

    blocked
}

/// Combines parsed runtime rules with normalized metadata and `pass_mapping` analysis.
fn build_prepared_rules<'a>(
    parsed: &'a MappingDocument,
    meta: &[NormalizedRuleMeta],
    analyses: &[MappingRuleAnalysis],
    root_each_analyses: &BTreeMap<usize, Vec<Option<MappingRuleAnalysis>>>,
    is_list: bool,
) -> Vec<PreparedRule<'a>> {
    let grouped = group_analyses_by_rule_index(analyses);
    parsed
        .rules
        .iter()
        .enumerate()
        .map(|(idx, rule)| {
            let rule_meta = meta.get(idx);
            let (analysis, inner_analyses) = if let Some(norm_idx) =
                rule_meta.and_then(|m| m.normalized_rule_index)
            {
                let mut cursor = grouped.get(&norm_idx).map(Vec::as_slice).unwrap_or(&[]);
                take_analysis_node(&mut cursor, rule)
            } else if let Some(each_inner) = root_each_analyses.get(&idx) {
                (None, each_inner.clone())
            } else {
                (None, Vec::new())
            };
            PreparedRule {
                rule,
                analysis,
                inner_analyses,
                clean_source_path: rule_meta
                    .and_then(|m| m.clean_source_path.clone())
                    .or_else(|| (!is_list).then(|| rule.source_path.clone()).flatten()),
                source_slot_guaranteed: rule_meta.is_none_or(|m| m.source_slot_guaranteed),
                is_root_each_list: rule_meta.is_some_and(|m| m.is_root_each_list),
            }
        })
        .collect()
}

/// Synthesizes maximal, minimal, and variant sample Mapping outputs and validates against `compiled_schema`.
fn validate_output_samples(
    prepared: &[PreparedRule<'_>],
    parsed: &MappingDocument,
    upstream_def: &Value,
    output_schema: &Value,
    compiled_schema: &Validator,
    version: &str,
    diagnostics: &mut Vec<InstanceProjectionDiagnostic>,
) {
    let mut maximal = Value::Object(Map::new());
    let mut minimal = Value::Object(Map::new());
    let mut variant_samples: Vec<(String, Vec<Value>)> = Vec::new();

    for entry in sort_rules_forward(prepared) {
        let rule = entry.rule;
        if matches!(rule.transform, TransformType::Drop) || rule.target_path.is_empty() {
            continue;
        }
        let samples = synthesize_rule_samples(entry, upstream_def, &entry.inner_analyses);
        if let Some(first) = samples.first() {
            set_target_value(&mut maximal, &rule.target_path, first.clone());
            if samples.len() > 1 {
                variant_samples.push((rule.target_path.clone(), samples.clone()));
            }
        }

        let guaranteed = is_rule_guaranteed_non_null(entry);
        if guaranteed {
            if let Some(guaranteed_val) =
                synthesize_guaranteed_value(entry, upstream_def, &entry.inner_analyses)
            {
                set_target_value(&mut minimal, &rule.target_path, guaranteed_val);
            }
        } else if rule.condition.is_none()
            && matches!(rule.transform, TransformType::Expression(_))
            && rule.default.is_none()
        {
            // Runtime writes explicit `null` when an Expression rule's source path is absent without default.
            set_target_value(&mut minimal, &rule.target_path, Value::Null);
        }
    }

    if let Some(defaults) = &parsed.defaults {
        for (target, val) in defaults {
            apply_default_if_missing(&mut maximal, target, val.clone());
            apply_default_if_missing(&mut minimal, target, val.clone());
        }
    }

    let mut seen: BTreeSet<(String, String)> = BTreeSet::new();
    let mut collect_errors = |sample: &Value| {
        for err in compiled_schema.iter_errors(sample) {
            let pointer = schema_pointer_for_error(output_schema, &err);
            let message = err.to_string();
            if seen.insert((pointer.clone(), message.clone())) {
                diagnostics.push(InstanceProjectionDiagnostic::new(
                    InstanceProjectionCode::FieldTypeMismatch,
                    pointer,
                    Some(version),
                    message,
                ));
            }
        }
    };

    collect_errors(&minimal);
    collect_errors(&maximal);
    for (target_path, vals) in variant_samples {
        for val in vals.into_iter().skip(1) {
            let mut variant = maximal.clone();
            set_target_value(&mut variant, &target_path, val);
            collect_errors(&variant);
        }
    }
}

/// Applies `defaults` entry if `target` is absent or null, matching `execute_mapping_doc`.
fn apply_default_if_missing(output: &mut Value, target: &str, value: Value) {
    let existing = lookup_target_value(output, target);
    if existing.is_none_or(Value::is_null) {
        set_target_value(output, target, value);
    }
}

/// Sorts prepared rules by forward priority descending with stable declaration tie-breaking.
fn sort_rules_forward<'a>(rules: &'a [PreparedRule<'a>]) -> Vec<&'a PreparedRule<'a>> {
    let mut indices: Vec<usize> = (0..rules.len()).collect();
    indices.sort_by(|&a, &b| {
        rules[b]
            .rule
            .priority
            .cmp(&rules[a].rule.priority)
            .then_with(|| a.cmp(&b))
    });
    indices.into_iter().map(|i| &rules[i]).collect()
}

/// Returns true if a rule guarantees a present, non-null output at `targetPath` on every run.
fn is_rule_guaranteed_non_null(entry: &PreparedRule<'_>) -> bool {
    let rule = entry.rule;
    if rule.condition.is_some() || matches!(rule.transform, TransformType::Drop) {
        return false;
    }
    if let TransformType::Constant(val) = &rule.transform {
        return !val.is_null();
    }
    if rule.array.as_ref().is_some_and(|a| a.mode == ArrayMode::Each) {
        return entry.is_root_each_list
            || (entry.source_slot_guaranteed && entry.analysis.as_ref().is_some_and(|a| a.derived_required == Some(true)));
    }
    if let TransformType::ValueMap { unmapped, .. } = &rule.transform {
        return match unmapped {
            UnmappedStrategy::Default => rule.default.as_ref().is_some_and(|v| !v.is_null()),
            UnmappedStrategy::PassThrough => {
                rule.default.as_ref().is_some_and(|v| !v.is_null())
                    || (entry.source_slot_guaranteed
                        && entry
                            .analysis
                            .as_ref()
                            .is_some_and(|a| a.derived_required == Some(true)))
            }
            UnmappedStrategy::Drop | UnmappedStrategy::Error => false,
        };
    }
    if rule.default.as_ref().is_some_and(|val| !val.is_null()) {
        return true;
    }
    entry.source_slot_guaranteed
        && entry
            .analysis
            .as_ref()
            .is_some_and(|a| a.derived_required == Some(true))
}

/// Builds the guaranteed minimal value for a rule whose top-level presence is guaranteed.
fn synthesize_guaranteed_value(
    entry: &PreparedRule<'_>,
    upstream_def: &Value,
    each_analyses: &[Option<MappingRuleAnalysis>],
) -> Option<Value> {
    let rule = entry.rule;
    if let TransformType::Constant(val) = &rule.transform {
        return Some(val.clone());
    }
    if rule.array.as_ref().is_some_and(|arr| arr.mode == ArrayMode::Each) {
        let arr = rule.array.as_ref()?;
        if entry.is_root_each_list {
            let elem =
                synthesize_minimal_inner_object(&arr.inner_rules, each_analyses, upstream_def, None);
            return Some(Value::Array(vec![elem]));
        }
        let group_min_repeat = entry
            .clean_source_path
            .as_deref()
            .and_then(|path| json_definition_item_at_path(items_slice(upstream_def), path))
            .and_then(|item| item.get("minRepeat").and_then(Value::as_u64))
            .unwrap_or(0);
        if group_min_repeat == 0 {
            return Some(Value::Array(Vec::new()));
        }
        let elem = synthesize_minimal_inner_object(
            &arr.inner_rules,
            each_analyses,
            upstream_def,
            entry.clean_source_path.as_deref(),
        );
        return Some(Value::Array(vec![elem]));
    }
    synthesize_rule_samples(entry, upstream_def, each_analyses)
        .into_iter()
        .next()
}

/// Synthesizes representative JSON value(s) produced at runtime by a rule.
fn synthesize_rule_samples(
    entry: &PreparedRule<'_>,
    upstream_def: &Value,
    each_analyses: &[Option<MappingRuleAnalysis>],
) -> Vec<Value> {
    let rule = entry.rule;
    if let Some(arr) = &rule.array
        && arr.mode == ArrayMode::Each
    {
        let scope_prefix = if entry.is_root_each_list {
            None
        } else {
            entry.clean_source_path.as_deref()
        };
        return synthesize_each_element_samples(
            &arr.inner_rules,
            each_analyses,
            upstream_def,
            scope_prefix,
        )
        .into_iter()
        .map(|elem| Value::Array(vec![elem]))
        .collect();
    }

    if let Some(analysis) = &entry.analysis
        && !analysis.projected_target_enum.is_empty()
    {
        return analysis
            .projected_target_enum
            .iter()
            .cloned()
            .map(Value::String)
            .collect();
    }

    match &rule.transform {
        TransformType::Constant(val) => vec![val.clone()],
        TransformType::Drop => Vec::new(),
        TransformType::Coerce(coerce) => {
            let mut out = vec![sample_for_coerce(*coerce)];
            if let Some(default) = rule.default.as_ref().filter(|v| !v.is_null()) {
                out.push(default.clone());
            }
            out
        }
        TransformType::Concat(_) => vec![json!("sample")],
        TransformType::Flatten { separator } => {
            if separator.is_empty() {
                vec![json!("sample")]
            } else {
                vec![json!("a,b")]
            }
        }
        TransformType::Nest { .. } => vec![json!({})],
        TransformType::Split(_) => {
            if entry
                .analysis
                .as_ref()
                .and_then(|a| a.projected_target_type.as_deref())
                == Some("object")
            {
                vec![json!({})]
            } else {
                vec![json!(["sample"])]
            }
        }
        TransformType::ValueMap {
            forward, unmapped, ..
        } => {
            let mut out: Vec<Value> = forward.iter().map(|(_, v)| v.clone()).collect();
            if *unmapped == UnmappedStrategy::Default
                && let Some(default) = &rule.default
            {
                out.push(default.clone());
            } else if *unmapped == UnmappedStrategy::PassThrough
                && let Some(src_path) = entry.clean_source_path.as_deref()
            {
                out.extend(samples_for_upstream_path(upstream_def, src_path));
            }
            if out.is_empty() {
                out.push(json!("sample"));
            }
            out
        }
        TransformType::Expression(_) => {
            if let Some(ty) = entry
                .analysis
                .as_ref()
                .and_then(|a| a.projected_target_type.as_deref())
            {
                vec![sample_for_json_type(ty)]
            } else {
                vec![Value::Null]
            }
        }
        TransformType::Preserve => {
            let mut out = if let Some(ty) = entry
                .analysis
                .as_ref()
                .and_then(|a| a.projected_target_type.as_deref())
            {
                vec![sample_for_json_type(ty)]
            } else {
                match entry.clean_source_path.as_deref() {
                    Some(path) => samples_for_upstream_path(upstream_def, path),
                    None => vec![json!({})],
                }
            };
            if let Some(default) = rule.default.as_ref().filter(|v| !v.is_null()) {
                out.push(default.clone());
            }
            out
        }
    }
}

/// Builds maximal and variant sample element objects for `array.mode == "each"` inner rules.
fn synthesize_each_element_samples(
    inner_rules: &[MappingRule],
    each_analyses: &[Option<MappingRuleAnalysis>],
    upstream_def: &Value,
    group_prefix: Option<&str>,
) -> Vec<Value> {
    let mut base = Value::Object(Map::new());
    let mut variants: Vec<(String, Vec<Value>)> = Vec::new();
    for (idx, inner) in inner_rules.iter().enumerate() {
        if matches!(inner.transform, TransformType::Drop) || inner.target_path.is_empty() {
            continue;
        }
        let scoped = match (&inner.source_path, group_prefix) {
            (Some(sp), Some(prefix)) if !sp.is_empty() => Some(format!("{prefix}.{sp}")),
            (Some(sp), None) if !sp.is_empty() => Some(sp.clone()),
            _ => None,
        };
        let analysis = each_analyses.get(idx).and_then(|a| a.as_ref()).cloned();
        let stub = PreparedRule {
            rule: inner,
            analysis,
            inner_analyses: Vec::new(),
            clean_source_path: scoped,
            source_slot_guaranteed: true,
            is_root_each_list: false,
        };
        let samples = synthesize_rule_samples(&stub, upstream_def, &[]);
        if let Some(first) = samples.first() {
            set_target_value(&mut base, &inner.target_path, first.clone());
            if samples.len() > 1 {
                variants.push((inner.target_path.clone(), samples));
            }
        }
    }
    let mut out = vec![base.clone()];
    for (path, vals) in variants {
        for val in vals.into_iter().skip(1) {
            let mut copy = base.clone();
            set_target_value(&mut copy, &path, val);
            out.push(copy);
        }
    }
    out
}

/// Builds a minimal object containing only guaranteed inner-rule outputs inside an `each` array.
fn synthesize_minimal_inner_object(
    inner_rules: &[MappingRule],
    each_analyses: &[Option<MappingRuleAnalysis>],
    upstream_def: &Value,
    group_prefix: Option<&str>,
) -> Value {
    let mut out = Value::Object(Map::new());
    for (idx, inner) in inner_rules.iter().enumerate() {
        if inner.condition.is_some()
            || matches!(inner.transform, TransformType::Drop)
            || inner.target_path.is_empty()
        {
            continue;
        }
        let has_non_null_default = inner.default.as_ref().is_some_and(|v| !v.is_null());
        let is_const = matches!(inner.transform, TransformType::Constant(ref v) if !v.is_null());
        let scoped = match (&inner.source_path, group_prefix) {
            (Some(sp), Some(prefix)) if !sp.is_empty() => Some(format!("{prefix}.{sp}")),
            (Some(sp), None) if !sp.is_empty() => Some(sp.clone()),
            _ => None,
        };
        let analysis = each_analyses.get(idx).and_then(|a| a.as_ref()).cloned();
        let upstream_req = scoped
            .as_deref()
            .is_some_and(|path| definition_path_has_static_required(upstream_def, path))
            || analysis.as_ref().is_some_and(|a| a.derived_required == Some(true));
        let guaranteed = match &inner.transform {
            TransformType::Constant(_) => is_const,
            TransformType::ValueMap { unmapped, .. } => match unmapped {
                UnmappedStrategy::Default => has_non_null_default,
                UnmappedStrategy::PassThrough => has_non_null_default || upstream_req,
                UnmappedStrategy::Drop | UnmappedStrategy::Error => false,
            },
            _ => is_const || has_non_null_default || upstream_req,
        };
        if guaranteed {
            let stub = PreparedRule {
                rule: inner,
                analysis,
                inner_analyses: Vec::new(),
                clean_source_path: scoped,
                source_slot_guaranteed: true,
                is_root_each_list: false,
            };
            if let Some(first) = synthesize_rule_samples(&stub, upstream_def, &[])
                .into_iter()
                .next()
            {
                set_target_value(&mut out, &inner.target_path, first);
            }
        } else if matches!(inner.transform, TransformType::Expression(_)) && inner.default.is_none()
        {
            set_target_value(&mut out, &inner.target_path, Value::Null);
        }
    }
    out
}

/// Checks whether a path is declared statically required (`binds[*].required == true/"true"`).
fn definition_path_has_static_required(definition: &Value, path: &str) -> bool {
    let normalized = Path::parse(path).to_wildcard_string();
    definition
        .get("binds")
        .and_then(Value::as_array)
        .is_some_and(|binds| {
            binds.iter().any(|bind| {
                bind.get("path")
                    .and_then(Value::as_str)
                    .is_some_and(|bp| Path::parse(bp).to_wildcard_string() == normalized)
                    && (bind.get("required") == Some(&Value::Bool(true))
                        || bind.get("required").and_then(Value::as_str) == Some("true"))
            })
        })
}

/// Returns sample JSON value(s) derived from an upstream Definition item's `dataType` and static options.
fn samples_for_upstream_path(upstream_def: &Value, source_path: &str) -> Vec<Value> {
    let Some(item) = json_definition_item_at_path(items_slice(upstream_def), source_path) else {
        return vec![json!("sample")];
    };
    if let Some(options) = static_option_values(upstream_def, item)
        && !options.is_empty()
    {
        if item.get("dataType").and_then(Value::as_str) == Some("multiChoice") {
            return options.into_iter().map(|opt| json!([opt])).collect();
        }
        return options.into_iter().map(Value::String).collect();
    }
    match item.get("dataType").and_then(Value::as_str) {
        Some("integer") => vec![json!(1)],
        Some("number" | "decimal") => vec![json!(1.5)],
        Some("money") => {
            let cur = item
                .get("currency")
                .and_then(Value::as_str)
                .or_else(|| {
                    upstream_def
                        .pointer("/formPresentation/defaultCurrency")
                        .and_then(Value::as_str)
                })
                .unwrap_or("USD");
            vec![json!({"amount": "1.50", "currency": cur})]
        }
        Some("attachment") => {
            vec![json!({"id": "file-1", "name": "document.pdf", "contentType": "application/pdf", "size": 1024})]
        }
        Some("boolean") => vec![json!(true)],
        Some("date") => vec![json!("2025-01-01")],
        Some("dateTime") => vec![json!("2025-01-01T00:00:00Z")],
        Some("multiChoice") => vec![json!(["sample"])],
        Some("object") | None if item.get("type").and_then(Value::as_str) == Some("group") => {
            if item.get("repeatable") == Some(&Value::Bool(true)) {
                vec![json!([{}])]
            } else {
                vec![json!({})]
            }
        }
        Some("signature") => vec![json!({"signedAt": "2025-01-01T00:00:00Z"})],
        _ => vec![json!("sample")],
    }
}

/// Returns representative JSON sample for a `CoerceType`.
fn sample_for_coerce(coerce: CoerceType) -> Value {
    match coerce {
        CoerceType::String => json!("sample"),
        CoerceType::Number => json!(1.5),
        CoerceType::Integer => json!(1),
        CoerceType::Boolean => json!(true),
        CoerceType::Date => json!("2025-01-01"),
        CoerceType::DateTime => json!("2025-01-01T00:00:00Z"),
        CoerceType::Array => json!(["sample"]),
    }
}

/// Returns representative JSON sample for a JSON Schema type string.
fn sample_for_json_type(ty: &str) -> Value {
    match ty {
        "integer" => json!(1),
        "number" => json!(1.5),
        "boolean" => json!(true),
        "array" => json!([]),
        "object" => json!({}),
        "null" => Value::Null,
        _ => json!("sample"),
    }
}

/// Returns static choice option values for a Definition item, or `None` if remote/dynamic.
fn static_option_values(definition: &Value, item: &Value) -> Option<Vec<String>> {
    let options = if let Some(set_name) = item.get("optionSet").and_then(Value::as_str) {
        let entry = definition.get("optionSets")?.get(set_name)?;
        if entry.get("source").is_some() {
            return None;
        }
        entry.get("options").unwrap_or(entry)
    } else {
        item.get("options")?
    };
    let arr = options.as_array()?;
    let mut vals = Vec::with_capacity(arr.len());
    for opt in arr {
        vals.push(opt.get("value")?.as_str()?.to_owned());
    }
    Some(vals)
}

/// Returns `&definition["items"]` slice safely.
fn items_slice(definition: &Value) -> &[Value] {
    definition
        .get("items")
        .and_then(Value::as_array)
        .map_or(&[], Vec::as_slice)
}

/// Checks option value compatibility when a prefill consumer reads preserved choice values from a mapped catalog.
fn check_choice_carry(
    prepared: &[PreparedRule<'_>],
    upstream_def: &Value,
    consumer: Option<&ProjectionConsumer>,
    version: &str,
    diagnostics: &mut Vec<InstanceProjectionDiagnostic>,
) {
    let Some(ProjectionConsumer::Prefill {
        mapped: false,
        definition: consumer_def,
    }) = consumer
    else {
        return;
    };

    for entry in prepared {
        if !matches!(entry.rule.transform, TransformType::Preserve)
            || entry.rule.target_path.is_empty()
        {
            continue;
        }
        let Some(src_path) = entry.clean_source_path.as_deref() else {
            continue;
        };
        let Some(upstream_item) = json_definition_item_at_path(items_slice(upstream_def), src_path)
        else {
            continue;
        };
        let Some(consumer_item) =
            json_definition_item_at_path(items_slice(consumer_def), &entry.rule.target_path)
        else {
            continue;
        };
        let Some(upstream_opts) = static_option_values(upstream_def, upstream_item) else {
            continue;
        };
        let Some(consumer_opts) = static_option_values(consumer_def, consumer_item) else {
            continue;
        };
        let u_set: BTreeSet<_> = upstream_opts.into_iter().collect();
        let c_set: BTreeSet<_> = consumer_opts.into_iter().collect();
        if u_set != c_set {
            let escaped = entry.rule.target_path.replace('~', "~0").replace('/', "~1");
            diagnostics.push(InstanceProjectionDiagnostic::new(
                InstanceProjectionCode::OptionValuesMismatch,
                format!("/schema/properties/{escaped}"),
                Some(version),
                format!(
                    "Consumer field '{}' stores {:?}, but upstream mapped field '{}' stores {:?}.",
                    entry.rule.target_path, c_set, src_path, u_set
                ),
            ));
        }
    }
}

/// Maps a JSON Schema validation error on the synthesized output back to a pointer under `/schema`.
fn schema_pointer_for_error(schema: &Value, err: &jsonschema::ValidationError<'_>) -> String {
    let instance_ptr = err.instance_path().as_str();
    if instance_ptr.is_empty() {
        let msg = err.to_string();
        for quote in ['"', '\''] {
            if let Some(start) = msg.find(quote)
                && let Some(rest) = msg.get(start + 1..)
                && let Some(end) = rest.find(quote)
            {
                let prop = &rest[..end];
                if schema
                    .get("properties")
                    .and_then(Value::as_object)
                    .is_some_and(|props| props.contains_key(prop))
                {
                    return format!("/schema/properties/{}", escape_pointer(prop));
                }
            }
        }
        return "/schema".to_owned();
    }
    let mut ptr = String::from("/schema");
    let mut cur_schema = schema;
    for raw_seg in instance_ptr.trim_start_matches('/').split('/') {
        if raw_seg.chars().all(|c| c.is_ascii_digit()) {
            ptr.push_str("/items");
            cur_schema = cur_schema.get("items").unwrap_or(&Value::Null);
        } else {
            let unescaped = raw_seg.replace("~1", "/").replace("~0", "~");
            if cur_schema
                .get("properties")
                .and_then(Value::as_object)
                .is_some_and(|props| props.contains_key(&unescaped))
            {
                ptr.push_str("/properties/");
                ptr.push_str(&escape_pointer(&unescaped));
                cur_schema = &cur_schema["properties"][&unescaped];
            } else {
                ptr.push('/');
                ptr.push_str(&escape_pointer(&unescaped));
            }
        }
    }
    ptr
}

/// Escapes one JSON Pointer segment per RFC 6901.
fn escape_pointer(token: &str) -> String {
    token.replace('~', "~0").replace('/', "~1")
}

/// Sets a dotted/`[*]`/`[0]` path in a synthesized JSON value cleanly.
fn set_target_value(root: &mut Value, path: &str, value: Value) {
    let parsed = Path::parse(path);
    if parsed.segments.is_empty() {
        match value {
            Value::Object(src) => {
                if let Value::Object(dst) = root {
                    dst.extend(src);
                } else {
                    *root = Value::Object(src);
                }
            }
            other => *root = other,
        }
        return;
    }
    set_segments(root, &parsed.segments, value);
}

/// Recursively populates synthesized target objects/arrays along parsed segments.
fn set_segments(current: &mut Value, segments: &[PathSegment], value: Value) {
    let Some((first, tail)) = segments.split_first() else {
        *current = value;
        return;
    };
    match first {
        PathSegment::Exact(key) => {
            if !current.is_object() {
                *current = Value::Object(Map::new());
            }
            if let Some(obj) = current.as_object_mut() {
                if tail.is_empty() {
                    obj.insert(key.clone(), value);
                } else {
                    let next_default = if matches!(tail[0], PathSegment::Wildcard | PathSegment::Indexed(_)) {
                        Value::Array(Vec::new())
                    } else {
                        Value::Object(Map::new())
                    };
                    let child = obj.entry(key.clone()).or_insert(next_default);
                    set_segments(child, tail, value);
                }
            }
        }
        PathSegment::Wildcard => {
            if !current.is_array() {
                *current = Value::Array(Vec::new());
            }
            if let Some(arr) = current.as_array_mut() {
                if arr.is_empty() {
                    arr.push(Value::Object(Map::new()));
                }
                if tail.is_empty() {
                    arr[0] = value;
                } else {
                    set_segments(&mut arr[0], tail, value);
                }
            }
        }
        PathSegment::Indexed(idx) => {
            if !current.is_array() {
                *current = Value::Array(Vec::new());
            }
            if let Some(arr) = current.as_array_mut() {
                while arr.len() <= *idx {
                    arr.push(Value::Object(Map::new()));
                }
                if tail.is_empty() {
                    arr[*idx] = value;
                } else {
                    set_segments(&mut arr[*idx], tail, value);
                }
            }
        }
        _ => {}
    }
}

/// Looks up a dotted path in a synthesized output value to implement root `defaults`.
fn lookup_target_value<'a>(root: &'a Value, path: &str) -> Option<&'a Value> {
    let parsed = Path::parse(path);
    let mut cur = root;
    for seg in &parsed.segments {
        cur = match seg {
            PathSegment::Exact(key) => cur.as_object()?.get(key)?,
            PathSegment::Indexed(idx) => cur.as_array()?.get(*idx)?,
            PathSegment::Wildcard => cur.as_array()?.first()?,
            _ => return None,
        };
    }
    Some(cur)
}
