//! WASM bindings for Formspec — exposes FEL, evaluation, assembly, mapping, and (with `lint`) linting to TS.
//!
//! All exported functions accept and return JSON strings (or simple scalars) for complex types.
//! The binding layer performs conversion only; behavior lives in `fel-core`, `formspec-core`,
//! `formspec-eval`, and (feature `lint`) `formspec-lint`.
//!
//! ## Layout
//! - `fel` — eval + analysis + path utils always; `fel-authoring`: tokenize/parse/print/rewrites/catalog
//! - `fel_context` — `FelContext`: one form's FEL state resident across ad-hoc reads (no per-call context JSON)
//! - `evaluate` — batch definition evaluation, screener (always in runtime WASM)
//! - `candidate` — signing candidate assembly (always in runtime WASM)
//! - `extensions` — `FelExtensionHost`: JS-backed FEL extension functions (Core §3.12)
//! - `definition` — option sets and migrations. Tools add `assembleDefinition` and
//!   `checkResponseProjection` through `definition-assembly` and `document-api`.
//! - `value_coerce` — `coerceFieldValue` (always)
//! - `changeset` — `changeset-api`: changeset dependency analysis (key extraction, connected components)
//! - `document` — `document-api`: detect type, schema plan; `lint`: `lintDocument*`
//! - `mapping` — `executeMappingRules`, `executeMappingDocument` (always in runtime WASM; `sourceSchema` validation uses `lint` in tools WASM)
//! - `response_selection` — `selectResponsesJson` / `isValidResponseAuthored` (always in runtime WASM so preview apps never need tools)
//! - `subject` — `subjectIdJson`: subject identity (always, so respondents never need tools)
//! - `registry` — `resolveVocabulary` always in runtime WASM; authoring helpers behind `registry-api`
//! - `ontology` — `ontology-api`: `deriveJsonLdContext` (Ontology §6.2)
//! - `changelog` — `changelog-api`
//! - `split_abi` — lockstep ABI version marker between runtime/tools artifacts
//! - `json_host` — internal JSON parse/stringify helpers
//! - `wasm_tests` — native `cargo nextest run` coverage (`#[cfg(test)]` only)

mod candidate;
#[cfg(feature = "changelog-api")]
mod changelog;
#[cfg(feature = "changeset-api")]
mod changeset;
mod definition;
#[cfg(feature = "document-api")]
mod document;
mod evaluate;
mod extensions;
mod fel;
mod fel_context;
mod json_host;
mod mapping;
#[cfg(feature = "ontology-api")]
mod ontology;
mod registry;
mod response_selection;
mod split_abi;
mod subject;
mod value_coerce;

#[cfg(test)]
mod wasm_tests;
