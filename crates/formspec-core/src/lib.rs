//! Formspec core processing — FEL, paths, schemas, assembly, mappings, extensions.
//!
//! Depends on the `fel_core` crate and holds the non-reactive processing layer used by WASM,
//! Python, and batch evaluators. Human overview: crate `README.md`. Markdown API export:
//! `docs/rustdoc-md/API.md` (regenerate with `npm run docs:formspec-core`).
// Rust guideline compliant 2026-02-21
#![warn(missing_docs)]
// Enforced via `cargo clippy -p formspec-core`; rustc ignores `clippy::` lints.
#![warn(clippy::missing_docs_in_private_items)]

pub mod assembler;
pub mod assembly_fel_rewrite;
pub mod bind_targets;
pub mod changelog;
mod compatible_versions;
pub mod component_tree;
pub mod definition_expressions;
pub mod definition_instance_reads;
pub mod definition_items;
pub mod definition_shapes;
pub mod dependency_order;
pub mod dependency_reads;
pub mod extension_analysis;
pub mod fel_analysis;
pub mod fel_condition_group_lift;
pub mod fel_rewrite_exact;
pub mod instance_projection;
pub mod instance_resolution;
pub mod json_artifacts;
pub mod json_util;
pub mod jsonld_context;
pub mod option_sets;
pub mod parser_recovery;
pub mod path_utils;
pub mod registry_client;
pub mod repeat_references;
pub mod response_migration;
pub mod row_references;
#[cfg(feature = "response-selection")]
pub mod response_selection;
pub mod runtime_mapping;
pub mod schema_validator;
pub mod seed_predicate;
pub mod subject_key;
pub mod validation_report;
pub mod value_coerce;
pub mod wire_keys;

// Re-export key types
pub use assembler::{
    AssemblyError, AssemblyProvenance, AssemblyResult, MapResolver, RefResolver,
    assemble_definition, assembly_result_to_json_value,
};
pub use assembly_fel_rewrite::{
    AssemblyFelRewriteMap, assembly_fel_rewrite_map_from_value, rewrite_fel_for_assembly,
};
pub use bind_targets::{BindEntry, BindTargets};
#[doc(inline)]
pub use compatible_versions::compatible_version_satisfied;
pub use component_tree::visit_component_subtree;
pub use definition_items::{
    DefinitionItemKeyPolicy, DefinitionItemVisitCtx, coerce_definition_item_key_segment,
    definition_item_dotted_path, definition_item_key_segment,
    extension_item_diagnostic_path_from_dotted, visit_definition_items_from_document,
    visit_definition_items_json, visit_definition_items_json_shallow,
    visit_definition_items_json_with_policy,
};
#[doc(inline)]
pub use definition_shapes::{
    DEFAULT_SHAPE_CODE, JsonShapeFields, effective_explanation_mode, shape_result_code,
    shape_severity,
};
pub use extension_analysis::{
    ExtensionErrorCode, ExtensionItem, ExtensionSeverity, ExtensionUsageIssue, JsonDefinitionItem,
    MapRegistry, RegistryEntryInfo, RegistryEntryStatus, RegistryLookup,
    json_definition_items_tree_from_value, map_registry_from_extension_entry_map,
    validate_extension_usage,
};
pub use fel_analysis::{
    FelAnalysis, FelRewriteTargets, NavigationTarget, RewriteOptions, analyze_fel,
    analyze_fel_with_field_types, fel_analysis_to_json_value, fel_rewrite_targets_to_json_value,
    get_fel_dependencies, rewrite_options_from_camel_case_json,
};
pub use fel_condition_group_lift::try_lift_condition_group;
pub use fel_rewrite_exact::{
    collect_fel_rewrite_targets, rewrite_fel_source_references, rewrite_message_template,
};
#[doc(inline)]
pub use instance_projection::{
    InstanceProjectionCode, InstanceProjectionDiagnostic, MappedCatalogCheck, ProjectionConsumer,
    check_instance_projection, check_instance_projection_with_mapped_checker,
};
pub use json_artifacts::{changelog_to_json_value, extension_usage_issues_to_json_value};
pub use json_util::json_object_to_string_map;
pub use jsonld_context::{
    JsonLdDerivation, JsonLdDiagnostic, JsonLdDiagnosticKind, derive_json_ld_context,
    json_ld_derivation_to_json_value,
};
pub use option_sets::{effective_item_options, resolve_option_sets_on_definition};
pub use parser_recovery::{
    JsonParseDiagnostic, JsonRecoveryError, ParsedJsonResult, parse_json_with_recovery,
};
pub use path_utils::{
    ItemLocation, TreeItem, definition_item_location_to_json_value, item_at_path,
    item_location_at_path, json_definition_item_at_path, json_definition_item_location_at_path,
    leaf_key, normalize_indexed_path, normalize_path_segment, parent_path, split_normalized_path,
};
pub use response_migration::apply_migrations_to_response_data;
#[doc(inline)]
pub use row_references::{
    RowReferenceDecl, RowReferenceRule, collect_referenced_keys, extract_row_reference_rules,
    extract_row_references, missing_referenced_row_keys,
};
pub use runtime_mapping::{
    ArrayDescriptor, ArrayMode, CoerceType, MappingDiagnostic, MappingDirection, MappingDocument,
    MappingErrorCode, MappingResult, MappingRule, MappingSourceSchema, ReverseOverride,
    TransformType, UnmappedStrategy, execute_mapping, execute_mapping_doc,
    execute_mapping_doc_with_validation, mapping_direction_wire, mapping_result_to_json_value,
    parse_coerce_type, parse_mapping_direction_field, parse_mapping_direction_wire,
    parse_mapping_document_from_value, parse_mapping_rules_from_value,
};
pub use schema_validator::{
    ComponentValidationTarget, DocumentType, JsonSchemaValidator, SchemaValidationError,
    SchemaValidationPlan, SchemaValidationResult, detect_document_type, json_pointer_to_jsonpath,
    schema_validation_plan, validate_document,
};
pub use value_coerce::{
    canonicalize_response_data, coerce_field_value, noncanonical_response_values,
};
pub use wire_keys::JsonWireStyle;

#[doc(inline)]
pub use validation_report::{
    ValidationReportAssemblyError, build_validation_report, format_diagnostic_report,
};
