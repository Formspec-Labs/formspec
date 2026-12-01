# formspec-eval — generated API (Markdown)

> Do not edit by hand; regenerate via npm script / cargo doc-md + this bundler.

Bundled from [cargo-doc-md](https://github.com/Crazytieguy/cargo-doc-md). Nested module paths are preserved in headings. Relative links may not resolve; search by heading.

---

## doc-md index

# Documentation Index

Generated markdown documentation for this project.

## Dependencies (1)

- [`formspec-eval`](formspec_eval/index.md)

---

Generated with [cargo-doc-md](https://github.com/Crazytieguy/cargo-doc-md)

---

## Source: formspec_eval/index.md

# formspec_eval

Formspec Definition Evaluator — 4-phase batch processor.

## Layout
The main path is [`pipeline::evaluate`] with [`EvalOptions`]:
1. [`mod@rebuild`] — definition → item tree and repeat expansion for existing rows
2. [`mod@recalculate`] — relevance, required, readonly, variables, calculate ([`recalculate()`])
3. [`mod@revalidate`] — required/type/constraint, extensions, shapes ([`revalidate()`])
4. [`mod@nrb`] — output shaping for non-relevant fields

Cross-cutting: [`mod@convert`] (path resolution), private `fel_json` (money-aware JSON→`Value` for env fields),
private `runtime_context` (inline instances and previous non-relevant paths).
[`mod@screener_eval`] evaluates standalone screener documents. The optional `create`
feature provides separate entry points for new Responses and repeat rows.
[`HostFelContext`] holds one form's FEL state so a host evaluates ad-hoc expressions by Item path without
re-serializing the form per call.

## Documentation

- Human overview: crate `README.md` (phases, API map, context).
- API reference: `cargo doc -p formspec-eval --no-deps --open`.
- Markdown API export: `docs/rustdoc-md/API.md` (regenerate with `npm run docs:formspec-eval`).

## Modules

### [`formspec_eval`](formspec_eval.md)

*1 constant, 11 modules*

### [`assemble_candidate`](assemble_candidate.md)

*1 enum, 2 functions*

### [`convert`](convert.md)

*1 function*

### [`eval_json`](eval_json.md)

*1 struct, 7 functions*

### [`eval_options`](eval_options.md)

*1 function, 1 struct*

### [`explanations`](explanations.md)

*1 enum, 1 struct, 2 constants, 5 functions*

### [`host_context`](host_context.md)

*1 struct*

### [`interpolation`](interpolation.md)

*2 structs, 3 functions*

### [`nrb`](nrb.md)

*4 functions*

### [`output_data`](output_data.md)

*1 function*

### [`pipeline`](pipeline.md)

*2 functions, 2 structs*

### [`rebuild::item_tree`](rebuild/item_tree.md)

*2 functions*

### [`rebuild::repeat_data`](rebuild/repeat_data.md)

*1 function*

### [`rebuild::repeat_expand`](rebuild/repeat_expand.md)

*1 function*

### [`recalculate`](recalculate.md)

*1 function, 1 module*

### [`recalculate::dependency_scope`](recalculate/dependency_scope.md)

*1 enum, 1 function, 1 struct*

### [`registry_constraints`](registry_constraints.md)

*1 enum, 2 functions*

### [`resolved_options`](resolved_options.md)

*1 struct*

### [`revalidate`](revalidate.md)

*1 function*

### [`screener_eval`](screener_eval.md)

*1 function*

### [`screener_qualification`](screener_qualification.md)

*2 enums, 2 functions*

### [`types`](types.md)

*1 module*

### [`types::definition`](types/definition.md)

*1 struct*

### [`types::determination`](types/determination.md)

*1 function, 5 enums, 8 structs*

### [`types::evaluation`](types/evaluation.md)

*1 enum, 7 structs*

### [`types::extensions`](types/extensions.md)

*1 struct*

### [`types::item_tree`](types/item_tree.md)

*1 enum, 2 structs*

### [`types::modes`](types/modes.md)

*3 enums*

### [`types::taxonomy`](types/taxonomy.md)

*4 enums*

---

## Source: formspec_eval/formspec_eval.md

**formspec_eval**

# Module: formspec_eval

## Contents

**Modules**

- [`convert`](#convert) - Value resolution helpers for dotted paths and nested objects.
- [`explanations`](#explanations) - Warning answers checked against the resolved reads of submit-profile Shape firings.
- [`host_context`](#host_context) - Host-resident FEL context for ad-hoc reads: `compileExpression`, Locale `{{}}`, derivation traces.
- [`interpolation`](#interpolation) - `{{expression}}` interpolation (Locale §3.3.1) for Item text, Locale strings, and Shape messages.
- [`nrb`](#nrb) - Phase 4: NRB (Non-Relevant Behavior) application.
- [`rebuild`](#rebuild) - Phase 1: Rebuild — build the item tree from a definition JSON.
- [`recalculate`](#recalculate) - Phase 2: Recalculate — evaluate computed values and bind expressions.
- [`revalidate`](#revalidate) - Phase 3: Revalidate — validate all constraints and shapes.
- [`screener_eval`](#screener_eval) - Standalone Screener Document evaluation — full pipeline per screener-spec.md §10.
- [`screener_qualification`](#screener_qualification) - Qualify a native Screener result before selecting a bounded Surface destination.
- [`types`](#types) - Core types for the Formspec evaluator.

**Constants**

- [`CREATION_COMPILED`](#creation_compiled) - Whether new-Response creation is available in this build.

---

## formspec_eval::CREATION_COMPILED

*Constant*: `bool`

Whether new-Response creation is available in this build.



## Module: convert

Value resolution helpers for dotted paths and nested objects.



## Module: explanations

Warning answers checked against the resolved reads of submit-profile Shape firings.



## Module: host_context

Host-resident FEL context for ad-hoc reads: `compileExpression`, Locale `{{}}`, derivation traces.

The host loads one snapshot after evaluation and reuses it for reads at any Item.



## Module: interpolation

`{{expression}}` interpolation (Locale §3.3.1) for Item text, Locale strings, and Shape messages.

One implementation owns the template rules for every host:

1. `{{{{` renders a literal `{{`.
2. An expression that fails to parse, or whose evaluation records an error
   diagnostic, renders as its literal `{{expression}}` and adds a warning; the
   rest of the string still resolves.
3. A `null` result renders as `""`, unless (rule 3a) the parsed expression reads no
   instance data — no `$field`, no `@context`, no `prev`/`next`/`parent`/`instance`
   call — and is not an interpolation static literal, in which case it fails like
   rule 2.
4. Other results coerce to display strings.
5. Replacement text is not re-scanned.

[`interpolate_template`] scans a template and asks a resolver for each expression;
[`interpolation_text`] applies rules 2–4 to one evaluated expression, so a host that
evaluates elsewhere (a JavaScript callback) keeps the same rules.
[`interpolate_fel_template`] does both against a FEL environment.



## Module: nrb

Phase 4: NRB (Non-Relevant Behavior) application.



## Module: rebuild

Phase 1: Rebuild — build the item tree from a definition JSON.



## Module: recalculate

Phase 2: Recalculate — evaluate computed values and bind expressions.

Submodules follow data flow: `json_fel` (coercion) → `variables` / `repeats` →
`bind_pass` (input normalization, relevance, required, readonly) → ordered calculates.



## Module: revalidate

Phase 3: Revalidate — validate all constraints and shapes.



## Module: screener_eval

Standalone Screener Document evaluation — full pipeline per screener-spec.md §10.

Replaces the embedded-screener first-match-only `evaluate_screener` with a
multi-phase, multi-strategy pipeline that produces a Determination Record.



## Module: screener_qualification

Qualify a native Screener result before selecting a bounded Surface destination.

Evaluation, host authority, persistence, and navigation remain separate. This
module checks the native result against the exact invocation and supported
flat presentation. It does not evaluate expressions or modify the result.



## Module: types

Core types for the Formspec evaluator.

---

## Source: formspec_eval/assemble_candidate.md

**formspec_eval > assemble_candidate**

# Module: assemble_candidate

## Contents

**Enums**

- [`CandidateAssemblyError`](#candidateassemblyerror) - Why a candidate's Response instance evidence could not be assembled.

**Functions**

- [`assemble_candidate`](#assemble_candidate) - Set the evidence for the Response instance values used in evaluation.
- [`assemble_candidate_json`](#assemble_candidate_json) - Assemble a candidate from exact JSON text for bindings and storage adapters.

---

## formspec_eval::assemble_candidate::CandidateAssemblyError

*Enum*

Why a candidate's Response instance evidence could not be assembled.

**Variants:**
- `InvalidResponse` - The Response must be a JSON object.
- `Unavailable(String)` - The host did not deliver a required instance.
- `PinMismatch(String)` - The host's pinned flag differs from the declared pin policy.
- `UnexpectedMapping(String)` - The host supplied Mapping evidence for an empty match or an unmapped instance.
- `MissingMapping(String)` - The host omitted the declared Mapping.
- `MappingUrlMismatch(String)` - The host supplied a different Mapping URL.
- `MissingResponseHash(String)` - An instance selecting completed filings received a record without a hash.
- `TooManyRecords(String)` - A latest-only instance received multiple records.
- `UnexpectedEmptyMatch(String)` - The declared empty-match policy does not permit a fallback delivery.
- `InconsistentEmptyMatch(String)` - The host's empty-match flag disagrees with the presence of records.
- `InvalidExplanations(String)` - The evaluation report's candidate explanations could not be assembled.
- `Serialize(serde_json::Error)` - The evidence could not be serialized.

**Trait Implementations:**

- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Display**
  - `fn fmt(self: &Self, __formatter: & mut ::core::fmt::Formatter) -> ::core::fmt::Result`
- **Error**
  - `fn source(self: &Self) -> ::core::option::Option<&dyn std::error::Error>`
- **From**
  - `fn from(source: serde_json::Error) -> Self`



## formspec_eval::assemble_candidate::assemble_candidate

*Function*

Set the evidence for the Response instance values used in evaluation.

Supply the selector's available deliveries by Definition instance name. Each
delivery already contains the exact projected value's digest and the selected
records' host identities. Entries are emitted in instance name order, and
selected records retain selection order. The evaluation report is reserved
for explanation assembly (ADR 0173).

# Errors

Returns an error if the Response is not an object or a required delivery
is missing or disagrees with its declaration.

```rust
fn assemble_candidate(definition: &fel_core::exact_json::Value, response: fel_core::exact_json::Value, evaluation: &fel_core::exact_json::Value, resolution: &std::collections::BTreeMap<String, formspec_core::instance_resolution::DeliveredSelection>) -> Result<fel_core::exact_json::Value, CandidateAssemblyError>
```



## formspec_eval::assemble_candidate::assemble_candidate_json

*Function*

Assemble a candidate from exact JSON text for bindings and storage adapters.

# Errors

Returns an error if inputs cannot be decoded or candidate assembly fails.

```rust
fn assemble_candidate_json(definition_json: &str, response_json: &str, evaluation_json: &str, resolution_json: &str) -> Result<String, String>
```

---

## Source: formspec_eval/convert.md

**formspec_eval > convert**

# Module: convert

## Contents

**Functions**

- [`resolve_value_by_path`](#resolve_value_by_path) - Resolve a value from a flat HashMap by dotted path, walking nested objects if needed.

---

## formspec_eval::convert::resolve_value_by_path

*Function*

Resolve a value from a flat HashMap by dotted path, walking nested objects if needed.
Returns an owned Value because the result may not exist in the HashMap.

```rust
fn resolve_value_by_path(values: &std::collections::HashMap<String, fel_core::exact_json::Value>, path: &str) -> fel_core::exact_json::Value
```

---

## Source: formspec_eval/eval_json.md

**formspec_eval > eval_json**

# Module: eval_json

## Contents

**Structs**

- [`EvalHostContextBundle`](#evalhostcontextbundle) - Parsed WASM / JSON evaluation context bundle.

**Functions**

- [`eval_context_from_json_object`](#eval_context_from_json_object) - Parses [`EvalContext`] fields from a host JSON object (clock, prior validations, …).
- [`eval_host_context_from_json_map`](#eval_host_context_from_json_map) - Parse the optional JSON context object passed to `evaluateDefinition` from JavaScript.
- [`evaluation_result_to_host_snapshot_json_value`](#evaluation_result_to_host_snapshot_json_value) - Serialize the browser's editing snapshot alongside the camelCase evaluation report.
- [`evaluation_result_to_json_value`](#evaluation_result_to_json_value) - Serialize the batch evaluation report with camelCase keys.
- [`evaluation_result_to_json_value_styled`](#evaluation_result_to_json_value_styled) - Serialize the batch evaluation report in the requested wire style.
- [`item_text_request_from_json_object`](#item_text_request_from_json_object) - The Item text request in a host context object: `itemText: { localeStrings? }` (Core §4.2.1).
- [`resolved_option_lists_from_json_object`](#resolved_option_lists_from_json_object) - Parse optional `resolvedOptions` / `resolved_options` from a host context JSON object.

---

## formspec_eval::eval_json::EvalHostContextBundle

*Struct*

Parsed WASM / JSON evaluation context bundle.

**Fields:**
- `context: crate::types::EvalContext` - Clock, explanations, subject, and prior non-relevant paths.
- `trigger: crate::types::EvalTrigger` - Shape-rule timing for this batch (`submit` / `continuous` / …).
- `instances: std::collections::HashMap<String, fel_core::exact_json::Value>` - Named instance payloads merged into the FEL environment.
- `constraints: Vec<crate::types::ExtensionConstraint>` - Extension constraints derived from optional registry documents in the context object.
- `resolved_option_lists: crate::resolved_options::ResolvedOptionLists` - Host-supplied resolved option lists for remote `optionSets` and URI-string `Item.options`.
- `item_text: Option<crate::types::ItemTextRequest>` - Item text request from `itemText: { localeStrings? }`, when present.



## formspec_eval::eval_json::eval_context_from_json_object

*Function*

Parses [`EvalContext`] fields from a host JSON object (clock, prior validations, …).

Trigger, `instances`, and registry documents are not read; use [`eval_host_context_from_json_map`] for the full bundle.

```rust
fn eval_context_from_json_object(ctx_obj: &fel_core::exact_json::Map<String, fel_core::exact_json::Value>) -> Result<crate::types::EvalContext, String>
```



## formspec_eval::eval_json::eval_host_context_from_json_map

*Function*

Parse the optional JSON context object passed to `evaluateDefinition` from JavaScript.

```rust
fn eval_host_context_from_json_map(ctx_obj: &fel_core::exact_json::Map<String, fel_core::exact_json::Value>) -> Result<EvalHostContextBundle, String>
```



## formspec_eval::eval_json::evaluation_result_to_host_snapshot_json_value

*Function*

Serialize the browser's editing snapshot alongside the camelCase evaluation report.

The snapshot can contain draft answers excluded from the filed Response.

```rust
fn evaluation_result_to_host_snapshot_json_value(result: &crate::types::EvaluationResult) -> fel_core::exact_json::Value
```



## formspec_eval::eval_json::evaluation_result_to_json_value

*Function*

Serialize the batch evaluation report with camelCase keys.

```rust
fn evaluation_result_to_json_value(result: &crate::types::EvaluationResult) -> fel_core::exact_json::Value
```



## formspec_eval::eval_json::evaluation_result_to_json_value_styled

*Function*

Serialize the batch evaluation report in the requested wire style.

```rust
fn evaluation_result_to_json_value_styled(result: &crate::types::EvaluationResult, style: formspec_core::JsonWireStyle) -> fel_core::exact_json::Value
```



## formspec_eval::eval_json::item_text_request_from_json_object

*Function*

The Item text request in a host context object: `itemText: { localeStrings? }` (Core §4.2.1).

`None` when the object has no `itemText` key — the evaluation skips the text pass.

```rust
fn item_text_request_from_json_object(ctx_obj: &fel_core::exact_json::Map<String, fel_core::exact_json::Value>) -> Option<crate::types::ItemTextRequest>
```



## formspec_eval::eval_json::resolved_option_lists_from_json_object

*Function*

Parse optional `resolvedOptions` / `resolved_options` from a host context JSON object.

Returns an empty [`ResolvedOptionLists`] when the key is omitted or null.

# Errors

Returns an error if the value is present and malformed.

```rust
fn resolved_option_lists_from_json_object(ctx_obj: &fel_core::exact_json::Map<String, fel_core::exact_json::Value>) -> Result<crate::resolved_options::ResolvedOptionLists, String>
```

---

## Source: formspec_eval/eval_options.md

**formspec_eval > eval_options**

# Module: eval_options

## Contents

**Structs**

- [`EvalOptions`](#evaloptions) - Options for a single definition evaluation ([`crate::pipeline::evaluate`]).

**Functions**

- [`recheck_eval_options`](#recheck_eval_options) - Build canonical recheck [`EvalOptions`] from trigger, clock, instances, pinned registry

---

## formspec_eval::eval_options::EvalOptions

*Struct*

Options for a single definition evaluation ([`crate::pipeline::evaluate`]).

**Generic Parameters:**
- 'a

**Fields:**
- `trigger: crate::types::EvalTrigger` - When to evaluate shape rules.
- `extension_constraints: Vec<crate::types::ExtensionConstraint>` - Extension constraints resolved from registry documents.
- `instances: std::collections::HashMap<String, fel_core::exact_json::Value>` - Named instance payloads for `@instance()`.
- `context: crate::types::EvalContext` - Runtime context (clock and prior processing state).
- `resolved_option_lists: crate::resolved_options::ResolvedOptionLists` - Host-supplied resolved option lists for remote `optionSets` and URI-string `Item.options`.
- `extensions: Option<&'a dyn ExtensionFunctions>` - Host extension functions (Core §3.12) for every Definition expression.
- `item_text: Option<crate::types::ItemTextRequest>` - Resolve Item text too ([`crate::EvaluationResult::item_text`]); `None` skips the text pass.

**Methods:**

- `fn new() -> Self` - Create options with defaults (continuous trigger, empty instances/constraints).
- `fn for_recheck(trigger: EvalTrigger, clock_iso: Option<String>, instances: HashMap<String, Value>, registry_documents: &[Value], resolved_option_lists: ResolvedOptionLists) -> Result<Self, RegistryConstraintsError>` - Build canonical recheck options from trigger, clock, instances, pinned registry documents,
- `fn trigger(self: Self, trigger: EvalTrigger) -> Self` - Set shape evaluation timing.
- `fn extension_constraints(self: Self, constraints: Vec<ExtensionConstraint>) -> Self` - Replace extension constraints from registries.
- `fn instances(self: Self, instances: HashMap<String, Value>) -> Self` - Set named instance payloads.
- `fn context(self: Self, context: EvalContext) -> Self` - Set runtime evaluation context.
- `fn resolved_option_lists(self: Self, lists: ResolvedOptionLists) -> Self` - Set host-supplied resolved option lists for remote `optionSets` and URI-string `Item.options`.
- `fn with_subject(self: Self, subject: Option<EvalSubject>) -> Self` - Set the Response subject on `context` while keeping the clock and other fields intact.
- `fn with_explanations(self: Self, explanations: Vec<Value>) -> Self` - Set stored warning explanations on `context` while keeping the clock and other fields intact.
- `fn item_text(self: Self, request: ItemTextRequest) -> Self` - Resolve Item text for every Item instance alongside evaluation (Core §4.2.1).
- `fn extensions(self: Self, extensions: &'a dyn ExtensionFunctions) -> Self` - Resolve extension function calls through the host's `extensions` (Core §3.12).

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> EvalOptions<'a>`
- **Debug**
  - `fn fmt(self: &Self, f: & mut fmt::Formatter) -> fmt::Result`
- **Default**
  - `fn default() -> Self`



## formspec_eval::eval_options::recheck_eval_options

*Function*

Build canonical recheck [`EvalOptions`] from trigger, clock, instances, pinned registry
documents, and resolved remote option lists (`fs-20e3`, `fs-oxsy`).

Validates the supplied registry documents once via
[`validated_extension_constraints_from_registry_documents`], rejecting duplicate extension
names and unsupported or malformed constraints before evaluation starts. Callers that also
carry a stored Response `subject` or `explanations` can chain [`EvalOptions::with_subject`]
and [`EvalOptions::with_explanations`] on the returned options.

# Errors

Returns [`RegistryConstraintsError`] when any registry document is malformed, declares a
duplicate extension name, or contains an unsupported or invalid constraint.

```rust
fn recheck_eval_options(trigger: crate::types::EvalTrigger, clock_iso: Option<String>, instances: std::collections::HashMap<String, fel_core::exact_json::Value>, registry_documents: &[fel_core::exact_json::Value], resolved_option_lists: crate::resolved_options::ResolvedOptionLists) -> Result<EvalOptions<'static>, crate::registry_constraints::RegistryConstraintsError>
```

---

## Source: formspec_eval/explanations.md

**formspec_eval > explanations**

# Module: explanations

## Contents

**Structs**

- [`ExplanationFinding`](#explanationfinding) - One explainable warning in the settled submit evaluation.

**Enums**

- [`ExplanationMode`](#explanationmode) - The authored action for a warning requiring an answer.

**Functions**

- [`candidate_entries`](#candidate_entries) - Select current and stale entries in saved order, dropping unused entries even at hidden paths.
- [`group_basis`](#group_basis) - Stamp a group's covered firings in wire order.
- [`hidden_answer_findings`](#hidden_answer_findings) - Build grouped acknowledgement findings for non-relevant held answers removed under `remove`.
- [`instance_basis`](#instance_basis) - Stamp the basis for one concrete warning.
- [`reference_digest`](#reference_digest) - Digest one resolved FEL reference without rounding JSON numbers.

**Constants**

- [`HIDDEN_ANSWERS_CODE`](#hidden_answers_code) - Built-in grouped acknowledgement code for non-relevant held answers excluded at Submit (`fs-2cbq`).
- [`HIDDEN_ANSWERS_SHAPE_ID`](#hidden_answers_shape_id) - Synthetic shape identifier used in the group basis preimage for [`HIDDEN_ANSWERS_CODE`].

---

## formspec_eval::explanations::ExplanationFinding

*Struct*

One explainable warning in the settled submit evaluation.

**Fields:**
- `shape_id: String` - Authored Shape id.
- `path: String` - Resolved target, including zero-based repeat indexes.
- `code: String` - Machine-readable finding code.
- `mode: ExplanationMode` - Effective action after the Shape override.
- `inputs: std::collections::BTreeMap<String, String>` - Resolved reference keys and exact value digests.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ExplanationFinding`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::explanations::ExplanationMode

*Enum*

The authored action for a warning requiring an answer.

**Variants:**
- `Confirm` - Per-firing acknowledgement, with optional text.
- `Explain` - Per-firing explanation with required text.
- `Acknowledge` - Acknowledgement of the firings sharing a code.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ExplanationMode`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &ExplanationMode) -> bool`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::explanations::HIDDEN_ANSWERS_CODE

*Constant*: `&str`

Built-in grouped acknowledgement code for non-relevant held answers excluded at Submit (`fs-2cbq`).



## formspec_eval::explanations::HIDDEN_ANSWERS_SHAPE_ID

*Constant*: `&str`

Synthetic shape identifier used in the group basis preimage for [`HIDDEN_ANSWERS_CODE`].



## formspec_eval::explanations::candidate_entries

*Function*

Select current and stale entries in saved order, dropping unused entries even at hidden paths.

```rust
fn candidate_entries(entries: &[fel_core::exact_json::Value], firings: &[ExplanationFinding]) -> Vec<fel_core::exact_json::Value>
```



## formspec_eval::explanations::group_basis

*Function*

Stamp a group's covered firings in wire order.

# Errors
Returns an error if any firing belongs to another code or mode, or canonicalization fails.

```rust
fn group_basis<'a, impl IntoIterator<Item = &'a ExplanationFinding>>(code: &str, firings: impl Trait) -> Result<String, String>
```



## formspec_eval::explanations::hidden_answer_findings

*Function*

Build grouped acknowledgement findings for non-relevant held answers removed under `remove`.

Each held path contributes one [`ExplanationMode::Acknowledge`] finding under
[`HIDDEN_ANSWERS_CODE`] and [`HIDDEN_ANSWERS_SHAPE_ID`] whose sole basis input is
`path -> reference_digest(value)`.

# Errors
Returns the canonicalizer's refusal if any held value cannot be digested.

```rust
fn hidden_answer_findings(held: &std::collections::BTreeMap<String, fel_core::exact_json::Value>) -> Result<Vec<ExplanationFinding>, String>
```



## formspec_eval::explanations::instance_basis

*Function*

Stamp the basis for one concrete warning.

# Errors
Returns the canonicalizer's refusal for an invalid preimage.

```rust
fn instance_basis(shape_id: &str, path: &str, inputs: &std::collections::BTreeMap<String, String>) -> Result<String, String>
```



## formspec_eval::explanations::reference_digest

*Function*

Digest one resolved FEL reference without rounding JSON numbers.

# Errors
Returns the canonicalizer's refusal for an invalid value.

```rust
fn reference_digest(value: &fel_core::exact_json::Value) -> Result<String, String>
```

---

## Source: formspec_eval/host_context.md

**formspec_eval > host_context**

# Module: host_context

## Contents

**Structs**

- [`HostFelContext`](#hostfelcontext) - Form-scope FEL state a host loads once per evaluation and reads many times.

---

## formspec_eval::host_context::HostFelContext

*Struct*

Form-scope FEL state a host loads once per evaluation and reads many times.

**Methods:**

- `fn new(data_types: HashMap<String, String>, excluded_null: HashSet<String>) -> Self` - Context for a Definition: leaf typing and `excludedValue: "null"` binds, both by un-indexed path.
- `fn from_schema_json(schema: &Map<String, JsonValue>) -> Self` - [`HostFelContext::new`] from `{ dataTypes: { path: dataType }, excludedValueNull: [path] }`.
- `fn load(self: & mut Self, snapshot: &Map<String, JsonValue>) -> Result<(), String>` - Replaces the form-scope state from one evaluation.
- `fn from_evaluation(definition: &JsonValue, result: &EvaluationResult, options: &EvalOptions) -> Self` - Build an ad-hoc context from a native Definition evaluation.
- `fn evaluate(self: &Self, expression: &str, current_item_path: &str, replace_self_ref: bool, now_iso: Option<&str>, extensions: Option<&dyn ExtensionFunctions>) -> Result<EvalResult, String>` - Evaluates `expression` in the binding scope of `current_item_path`.
- `fn evaluate_traced(self: &Self, expression: &str, current_item_path: &str, replace_self_ref: bool, now_iso: Option<&str>, extensions: Option<&dyn ExtensionFunctions>) -> Result<(EvalResult, Trace), String>` - [`HostFelContext::evaluate`] recording every evaluation step.
- `fn interpolate(self: &Self, template: &str, current_item_path: &str, replace_self_ref: bool, now_iso: Option<&str>, extensions: Option<&dyn ExtensionFunctions>) -> Interpolated` - Resolves every `{{expression}}` in `template` in the scope of `current_item_path` (Locale §3.3.1).

**Trait Implementations:**

- **Debug**
  - `fn fmt(self: &Self, f: & mut std::fmt::Formatter) -> std::fmt::Result`
- **Default**
  - `fn default() -> HostFelContext`

---

## Source: formspec_eval/interpolation.md

**formspec_eval > interpolation**

# Module: interpolation

## Contents

**Structs**

- [`Interpolated`](#interpolated) - Resolved template text plus a warning per expression left literal.
- [`InterpolationWarning`](#interpolationwarning) - An `{{expression}}` that failed and stayed literal.

**Functions**

- [`interpolate_fel_template`](#interpolate_fel_template) - Interpolates `template` against `env`, resolving host `extensions` (Core §3.12).
- [`interpolate_template`](#interpolate_template) - Resolves every `{{expression}}` in `template` through `resolve`.
- [`interpolation_text`](#interpolation_text) - Display text for one evaluated `expression` (Locale §3.3.1 rules 2–4).

---

## formspec_eval::interpolation::Interpolated

*Struct*

Resolved template text plus a warning per expression left literal.

**Fields:**
- `text: String` - Text with every resolvable `{{expression}}` replaced.
- `warnings: Vec<InterpolationWarning>` - One entry per expression rendered literally (Locale §3.3.1 rules 2 and 3a).

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> Interpolated`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Default**
  - `fn default() -> Interpolated`
- **PartialEq**
  - `fn eq(self: &Self, other: &Interpolated) -> bool`



## formspec_eval::interpolation::InterpolationWarning

*Struct*

An `{{expression}}` that failed and stayed literal.

**Fields:**
- `expression: String` - Expression source between the braces, untrimmed.
- `message: String` - Why it failed.

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> InterpolationWarning`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &InterpolationWarning) -> bool`



## formspec_eval::interpolation::interpolate_fel_template

*Function*

Interpolates `template` against `env`, resolving host `extensions` (Core §3.12).

```rust
fn interpolate_fel_template(template: &str, env: &fel_core::FormspecEnvironment, extensions: Option<&dyn ExtensionFunctions>) -> Interpolated
```



## formspec_eval::interpolation::interpolate_template

*Function*

Resolves every `{{expression}}` in `template` through `resolve`.

`resolve` returns the display text, or an error message to keep the expression
literal and record a warning. Escapes, unclosed braces, and non-recursion are
handled here.

```rust
fn interpolate_template<impl FnMut(&str) -> Result<String, String>>(template: &str, resolve: impl Trait) -> Interpolated
```



## formspec_eval::interpolation::interpolation_text

*Function*

Display text for one evaluated `expression` (Locale §3.3.1 rules 2–4).

# Errors

A warning message when the expression must stay literal: `has_error_diagnostics`
(rule 2), or a `null` result from an expression that reads no instance data and is
not an interpolation static literal (rule 3a).

```rust
fn interpolation_text(expression: &str, value: &fel_core::Value, has_error_diagnostics: bool) -> Result<String, String>
```

---

## Source: formspec_eval/nrb.md

**formspec_eval > nrb**

# Module: nrb

## Contents

**Functions**

- [`apply_nrb`](#apply_nrb) - Apply NRB to non-relevant fields.
- [`collect_held_non_relevant_values`](#collect_held_non_relevant_values) - Collect every non-display, non-calculated leaf field path whose effective NRB mode is
- [`is_empty_held_value`](#is_empty_held_value) - Whether a held value is considered empty and therefore does not require hidden-answer
- [`resolve_nrb`](#resolve_nrb) - Get the NRB mode for a given path using the lookup precedence:

---

## formspec_eval::nrb::apply_nrb

*Function*

Apply NRB to non-relevant fields.

A node's mode is its own Bind's `nonRelevantBehavior`, else its nearest ancestor's, else the
Definition's: a group bound `empty` nulls its descendants, as the TypeScript engine's
`getResponse` does and as [`resolve_nrb`] resolves a path.

```rust
fn apply_nrb(values: & mut std::collections::HashMap<String, fel_core::exact_json::Value>, items: &[crate::types::ItemInfo], definition_default: &str)
```



## formspec_eval::nrb::collect_held_non_relevant_values

*Function*

Collect every non-display, non-calculated leaf field path whose effective NRB mode is
[`NrbMode::Remove`] and whose pre-NRB settled value is non-empty, sorted in UTF-8 byte order.

```rust
fn collect_held_non_relevant_values(values: &std::collections::HashMap<String, fel_core::exact_json::Value>, items: &[crate::types::ItemInfo], definition_default: &str, calculated_paths: &[String]) -> std::collections::BTreeMap<String, fel_core::exact_json::Value>
```



## formspec_eval::nrb::is_empty_held_value

*Function*

Whether a held value is considered empty and therefore does not require hidden-answer
acknowledgement (`null`, `""`, `[]`, `{}`). Boolean `false` and numeric `0` are non-empty.

```rust
fn is_empty_held_value(value: &fel_core::exact_json::Value) -> bool
```



## formspec_eval::nrb::resolve_nrb

*Function*

Get the NRB mode for a given path using the lookup precedence:
exact path -> wildcard -> stripped indices -> parent -> definition default.

```rust
fn resolve_nrb(path: &str, items: &[crate::types::ItemInfo], definition_default: &str) -> crate::types::NrbMode
```

---

## Source: formspec_eval/output_data.md

**formspec_eval > output_data**

# Module: output_data

## Contents

**Functions**

- [`filed_response_data_matches`](#filed_response_data_matches) - Checks whether a filed Response's data matches its evaluation.

---

## formspec_eval::output_data::filed_response_data_matches

*Function*

Checks whether a filed Response's data matches its evaluation.

Pass the Definition used to produce `evaluated` (the evaluation's `data` field).
The evaluation may add `[]` for an omitted declared repeat and non-repeatable
group objects that contain only those additions. All filed values, including
calculated fields, and the number and order of repeat rows must match. Callers
handle validation findings separately.

```rust
fn filed_response_data_matches(definition: &fel_core::exact_json::Value, filed: &fel_core::exact_json::Value, evaluated: &fel_core::exact_json::Value) -> bool
```

---

## Source: formspec_eval/pipeline.md

**formspec_eval > pipeline**

# Module: pipeline

## Contents

**Structs**

- [`EvaluateFiledError`](#evaluatefilederror) - Submission data kept changing during evaluation.
- [`PreparedDefinition`](#prepareddefinition) - Definition work shared across evaluations of different Response data.

**Functions**

- [`evaluate`](#evaluate) - Evaluate a definition through the full four-phase pipeline.
- [`evaluate_filed`](#evaluate_filed) - Prepare the data and verdict for filing a Response.

---

## formspec_eval::pipeline::EvaluateFiledError

*Struct*

Submission data kept changing during evaluation.

**Unit Struct**

**Traits:** Error

**Trait Implementations:**

- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Display**
  - `fn fmt(self: &Self, f: & mut std::fmt::Formatter) -> std::fmt::Result`



## formspec_eval::pipeline::PreparedDefinition

*Struct*

Definition work shared across evaluations of different Response data.

**Methods:**

- `fn new(definition: Value) -> Self` - Resolve authored items and check Definition references and authored expressions once.
- `fn evaluate(self: &Self, data: &HashMap<String, Value>, options: &EvalOptions) -> EvaluationResult` - Evaluate Response data against this prepared Definition.

**Trait Implementations:**

- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`



## formspec_eval::pipeline::evaluate

*Function*

Evaluate a definition through the full four-phase pipeline.

```rust
fn evaluate(definition: &fel_core::exact_json::Value, data: &std::collections::HashMap<String, fel_core::exact_json::Value>, options: &crate::eval_options::EvalOptions) -> crate::types::EvaluationResult
```



## formspec_eval::pipeline::evaluate_filed

*Function*

Prepare the data and verdict for filing a Response.

Runs in submit mode and uses the supplied clock throughout. Editing state
can affect the initial pass only. The returned successful evaluation runs
on its own output data with no editing state. An input refusal retains its
findings and empty data.

# Errors

Returns [`EvaluateFiledError`] if the data do not settle within the pass limit.

```rust
fn evaluate_filed(definition: &fel_core::exact_json::Value, data: &std::collections::HashMap<String, fel_core::exact_json::Value>, options: &crate::eval_options::EvalOptions) -> Result<crate::types::EvaluationResult, EvaluateFiledError>
```

---

## Source: formspec_eval/rebuild/item_tree.md

**formspec_eval > rebuild > item_tree**

# Module: rebuild::item_tree

## Contents

**Functions**

- [`parse_variables`](#parse_variables) - Parse variables from definition JSON.
- [`rebuild_item_tree`](#rebuild_item_tree) - Build the item tree from a definition JSON.

---

## formspec_eval::rebuild::item_tree::parse_variables

*Function*

Parse variables from definition JSON.

```rust
fn parse_variables(definition: &fel_core::exact_json::Value) -> Vec<crate::types::VariableDef>
```



## formspec_eval::rebuild::item_tree::rebuild_item_tree

*Function*

Build the item tree from a definition JSON.

```rust
fn rebuild_item_tree(definition: &fel_core::exact_json::Value) -> Vec<crate::types::ItemInfo>
```

---

## Source: formspec_eval/rebuild/repeat_data.md

**formspec_eval > rebuild > repeat_data**

# Module: rebuild::repeat_data

## Contents

**Functions**

- [`expand_wildcard_path`](#expand_wildcard_path) - Expand wildcard paths against actual repeat data.

---

## formspec_eval::rebuild::repeat_data::expand_wildcard_path

*Function*

Expand wildcard paths against actual repeat data.
For example, `items[*].total` with 3 items returns:
`["items[0].total", "items[1].total", "items[2].total"]`

```rust
fn expand_wildcard_path(pattern: &str, data: &std::collections::HashMap<String, fel_core::exact_json::Value>) -> Vec<String>
```

---

## Source: formspec_eval/rebuild/repeat_expand.md

**formspec_eval > rebuild > repeat_expand**

# Module: rebuild::repeat_expand

## Contents

**Functions**

- [`expand_repeat_instances`](#expand_repeat_instances) - Expand repeatable groups into concrete indexed instances based on data.

---

## formspec_eval::rebuild::repeat_expand::expand_repeat_instances

*Function*

Expand repeatable groups into concrete indexed instances based on data.

For each repeatable group, counts instances in data and clones the
template children N times with indexed paths: `group[0].child`, `group[1].child`.

```rust
fn expand_repeat_instances(items: & mut [crate::types::ItemInfo], data: &std::collections::HashMap<String, fel_core::exact_json::Value>)
```

---

## Source: formspec_eval/recalculate.md

**formspec_eval > recalculate**

# Module: recalculate

## Contents

**Modules**

- [`dependency_scope`](#dependency_scope) - Conservative scoped read-dependency analysis for Definition rule-mutation selection.

**Functions**

- [`recalculate`](#recalculate) - Recalculate all computed values with full processing model.

---

## Module: dependency_scope

Conservative scoped read-dependency analysis for Definition rule-mutation selection.

Reuses the evaluator's [`ScopeIndex`], [`Reads`], [`shape_members`], and [`CalculateOrder`]
cycle check to compute, for each bounded conformance case query, the set of authored item
template paths, Shapes, variables, and option sets that can influence its outcome.



## formspec_eval::recalculate::recalculate

*Function*

Recalculate all computed values with full processing model.

`valid()` reads every path as valid; `options` supplies the clock (`context.now_iso`)
and named instances.

Returns response values, variable values, and a variable cycle error. Variables
stay FEL values so a `date`-valued variable reads as a date downstream (Core §4.5).

```rust
fn recalculate(items: & mut [crate::types::ItemInfo], data: &std::collections::HashMap<String, fel_core::exact_json::Value>, definition: &fel_core::exact_json::Value, options: &crate::eval_options::EvalOptions) -> (std::collections::HashMap<String, fel_core::exact_json::Value>, std::collections::HashMap<String, fel_core::Value>, Option<String>)
```

---

## Source: formspec_eval/recalculate/dependency_scope.md

**formspec_eval > recalculate > dependency_scope**

# Module: recalculate::dependency_scope

## Contents

**Structs**

- [`ReadScope`](#readscope) - Conservative set of authored Definition rules that can influence one bounded case.

**Enums**

- [`DependencyQuery`](#dependencyquery) - A conformance case's observation boundary against a single Definition.

**Functions**

- [`definition_dependency_scopes`](#definition_dependency_scopes) - Compute conservative read scopes for each query against `definition`.

---

## formspec_eval::recalculate::dependency_scope::DependencyQuery

*Enum*

A conformance case's observation boundary against a single Definition.

**Variants:**
- `Fel{ expression: String, site: String, origin_new: bool }` - A single FEL expression evaluated at a concrete `site` (empty string for form root).
- `Targets{ data_paths: Vec<String>, state_paths: Vec<String>, validation_paths: Vec<String>, validation_prefixes: Vec<String>, origin_new: bool }` - A processing/report case whose assertions only inspect explicit data, state, or validation targets.
- `Unbounded` - Whole-form or opaque observation that must run against every mutant.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> DependencyQuery`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`



## formspec_eval::recalculate::dependency_scope::ReadScope

*Struct*

Conservative set of authored Definition rules that can influence one bounded case.

**Fields:**
- `item_paths: std::collections::BTreeSet<String>` - Template Item paths (repeat indices stripped, e.g. `"section.rows.amount"`).
- `shapes: std::collections::BTreeSet<usize>` - Zero-based indices into `definition.shapes`.
- `option_sets: std::collections::BTreeSet<String>` - `definition.optionSets` keys referenced by items in `item_paths`.
- `variables: std::collections::BTreeSet<String>` - Scoped variable identifiers (`"<scope>:<name>"`) read transitively.
- `include_nrb: bool` - Whether top-level `definition.nonRelevantBehavior` can influence the query.

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ReadScope`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &ReadScope) -> bool`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::recalculate::dependency_scope::definition_dependency_scopes

*Function*

Compute conservative read scopes for each query against `definition`.

Returns `None` for any query whose dependencies are whole-form, cyclic, dynamic, or unresolvable.

```rust
fn definition_dependency_scopes(definition: &fel_core::exact_json::Value, queries: &[DependencyQuery]) -> Vec<Option<ReadScope>>
```

---

## Source: formspec_eval/registry_constraints.md

**formspec_eval > registry_constraints**

# Module: registry_constraints

## Contents

**Enums**

- [`RegistryConstraintsError`](#registryconstraintserror) - Why a set of Extension Registry documents could not be qualified for evaluation.

**Functions**

- [`extension_constraints_from_registry_documents`](#extension_constraints_from_registry_documents) - Extract extension constraint payloads from raw registry documents (`entries` arrays) without
- [`validated_extension_constraints_from_registry_documents`](#validated_extension_constraints_from_registry_documents) - Qualify registry documents once and extract exact [`ExtensionConstraint`] payloads.

---

## formspec_eval::registry_constraints::RegistryConstraintsError

*Enum*

Why a set of Extension Registry documents could not be qualified for evaluation.

**Variants:**
- `InvalidDocument{ document_index: usize, reason: String }` - A registry document was not a JSON object or lacked an `entries` array.
- `InvalidEntry{ document_index: usize, entry_index: usize, reason: String }` - A registry entry was malformed or omitted a non-empty extension name.
- `DuplicateExtension{ name: String }` - Two registry entries declared the same extension name across the supplied documents.
- `UnsupportedConstraint{ extension: String, key: String }` - A registry entry declared a constraint key not enforced by `formspec-eval`.
- `InvalidConstraintValue{ extension: String, key: String, reason: String }` - A supported registry constraint had an invalid type, regex, or range bound.

**Traits:** Eq, Error

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> RegistryConstraintsError`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Display**
  - `fn fmt(self: &Self, __formatter: & mut ::core::fmt::Formatter) -> ::core::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &RegistryConstraintsError) -> bool`



## formspec_eval::registry_constraints::extension_constraints_from_registry_documents

*Function*

Extract extension constraint payloads from raw registry documents (`entries` arrays) without
rejecting duplicate entries or unsupported constraint keys.

Prefer [`validated_extension_constraints_from_registry_documents`] or
[`crate::recheck_eval_options`] for authoritative rechecks.

```rust
fn extension_constraints_from_registry_documents(docs: &[fel_core::exact_json::Value]) -> Vec<crate::ExtensionConstraint>
```



## formspec_eval::registry_constraints::validated_extension_constraints_from_registry_documents

*Function*

Qualify registry documents once and extract exact [`ExtensionConstraint`] payloads.

Rejects malformed documents/entries, duplicate extension names across all supplied documents,
unsupported `constraints` keys outside `{pattern, maxLength, minimum, maximum}`, invalid regex
patterns, non-integer or negative `maxLength`, non-decimal `minimum`/`maximum` bounds, and
inverted `minimum > maximum` ranges. Numeric limits are preserved as exact decimals.

# Errors

Returns [`RegistryConstraintsError`] on the first qualification failure encountered.

```rust
fn validated_extension_constraints_from_registry_documents(docs: &[fel_core::exact_json::Value]) -> Result<Vec<crate::ExtensionConstraint>, RegistryConstraintsError>
```

---

## Source: formspec_eval/resolved_options.md

**formspec_eval > resolved_options**

# Module: resolved_options

## Contents

**Structs**

- [`ResolvedOptionLists`](#resolvedoptionlists) - Host-supplied resolved option lists for remote `optionSets` and URI-string `Item.options`

---

## formspec_eval::resolved_options::ResolvedOptionLists

*Struct*

Host-supplied resolved option lists for remote `optionSets` and URI-string `Item.options`
(Core §4.6, §4.2.3).

Values are stored in deterministic sorted sets (`BTreeMap<String, BTreeSet<String>>`) so a
filing host can retain a trusted snapshot alongside evaluation context, compute its canonical
digest, and forward the exact same snapshot to every server recheck.

**Fields:**
- `option_sets: std::collections::BTreeMap<String, std::collections::BTreeSet<String>>` - Allowed option values keyed by Definition `optionSets` name.
- `uris: std::collections::BTreeMap<String, std::collections::BTreeSet<String>>` - Allowed option values keyed by remote option-list URI (`Item.options` string or

**Methods:**

- `fn new() -> Self` - Create an empty resolved option list snapshot.
- `fn is_empty(self: &Self) -> bool` - Return `true` when neither `option_sets` nor `uris` contains an entry.
- `fn with_option_set<I, S, impl Into<String>>(self: Self, name: impl Trait, values: I) -> Self` - Insert or replace the allowed values for a named `optionSets` entry (builder form).
- `fn with_uri<I, S, impl Into<String>>(self: Self, uri: impl Trait, values: I) -> Self` - Insert or replace the allowed values for a remote URI (builder form).
- `fn insert_option_set<I, S, impl Into<String>>(self: & mut Self, name: impl Trait, values: I)` - Insert or replace the allowed values for a named `optionSets` entry.
- `fn insert_uri<I, S, impl Into<String>>(self: & mut Self, uri: impl Trait, values: I)` - Insert or replace the allowed values for a remote URI.
- `fn resolve_option_set(self: &Self, name: &str, source_uri: Option<&str>) -> Option<&BTreeSet<String>>` - Resolve a URL-backed named `optionSet`, checking `option_sets[name]` first and then
- `fn resolve_uri(self: &Self, uri: &str) -> Option<&BTreeSet<String>>` - Resolve a URI-string `Item.options` reference.
- `fn from_json_value(value: &Value) -> Result<Self, String>` - Parse a host JSON object `{ optionSets?: Record<string, (string | { value: string })[]>, uris?: ... }`.
- `fn snapshot_digest(self: &Self) -> Result<String, String>` - Compute a canonical domain-framed SHA-256 digest (`sha256:...`) over this snapshot.

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ResolvedOptionLists`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Default**
  - `fn default() -> ResolvedOptionLists`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **PartialEq**
  - `fn eq(self: &Self, other: &ResolvedOptionLists) -> bool`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`

---

## Source: formspec_eval/revalidate.md

**formspec_eval > revalidate**

# Module: revalidate

## Contents

**Functions**

- [`revalidate`](#revalidate) - Validate all constraints and shapes.

---

## formspec_eval::revalidate::revalidate

*Function*

Validate all constraints and shapes.

Shapes and the `$formspec` version come from `definition`; `options` supplies
the trigger, registry extension constraints, clock, repeat counts, and instances.
`valid()` reads every path as valid.

Returns validation results and, separately, author diagnostics for
constraint and shape expressions that hit evaluation errors (Core §3.10.2).
Those expressions evaluate to `null` and pass (§3.8.1), so they never
appear among the validation results.

```rust
fn revalidate(items: &[crate::types::ItemInfo], values: &std::collections::HashMap<String, fel_core::exact_json::Value>, variables: &std::collections::HashMap<String, fel_core::Value>, definition: &fel_core::exact_json::Value, options: &crate::eval_options::EvalOptions) -> (Vec<crate::types::ValidationResult>, Vec<crate::types::EvalDiagnostic>)
```

---

## Source: formspec_eval/screener_eval.md

**formspec_eval > screener_eval**

# Module: screener_eval

## Contents

**Functions**

- [`evaluate_screener_document`](#evaluate_screener_document) - Evaluate a standalone Screener Document against respondent inputs.

---

## formspec_eval::screener_eval::evaluate_screener_document

*Function*

Evaluate a standalone Screener Document against respondent inputs.

Implements the full pipeline from screener-spec.md §10:
1. Availability check
2. Build FEL environment from answers
3. Hoist and evaluate override routes
4. Evaluate phases by strategy
5. Assemble Determination Record

`extensions` resolves host extension functions (Core §3.12) in every route `condition`,
`score`, and phase `activeWhen`. Without them such a call is a definition error
(Core §3.10.1): the route is eliminated for an expression error and the phase warns.
# Errors
Refuses numeric inputs outside the evaluator's decimal precision or range.

```rust
fn evaluate_screener_document(screener: &fel_core::exact_json::Value, answers: &std::collections::HashMap<String, crate::types::determination::AnswerInput>, now_iso: Option<&str>, extensions: Option<&dyn ExtensionFunctions>) -> Result<crate::types::determination::DeterminationRecord, String>
```

---

## Source: formspec_eval/screener_qualification.md

**formspec_eval > screener_qualification**

# Module: screener_qualification

## Contents

**Enums**

- [`ScreenerDeterminationQualification`](#screenerdeterminationqualification) - A qualified destination or an explicit non-actionable finding.
- [`ScreenerQualificationRefusal`](#screenerqualificationrefusal) - A bounded qualification finding, using the JavaScript qualifier's wire names.

**Functions**

- [`admit_screener_qualification_profile`](#admit_screener_qualification_profile) - Admit the supported flat Screener profile before enabling a host run service.
- [`qualify_screener_determination`](#qualify_screener_determination) - Qualify a native result against its exact invocation and allowed destinations.

---

## formspec_eval::screener_qualification::ScreenerDeterminationQualification

*Enum*

A qualified destination or an explicit non-actionable finding.

**Variants:**
- `Ready{ target: String }` - Exactly one authored, allowed target was selected.
- `Refused{ reason: ScreenerQualificationRefusal }` - The caller must not navigate from this result.

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ScreenerDeterminationQualification`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &ScreenerDeterminationQualification) -> bool`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::screener_qualification::ScreenerQualificationRefusal

*Enum*

A bounded qualification finding, using the JavaScript qualifier's wire names.

**Variants:**
- `ScreenerPinInvalid` - The document marker, URL, or semantic version is invalid.
- `ItemsEmpty` - No presented items were declared.
- `ItemUnsupported` - An item needs unsupported presentation semantics.
- `OptionsUnsupported` - Static single-choice options are missing or ambiguous.
- `BindUnsupported` - A bind needs unsupported presentation semantics.
- `DeterminationPinMismatch` - Result and selected document pins differ.
- `DeterminationNotCompleted` - Native evaluation did not complete.
- `DeterminationTimeInvalid` - Invocation or acceptance time does not match this result.
- `DeterminationValidityMissing` - Authored result validity is absent from the record.
- `DeterminationExpired` - Result validity is malformed or has expired.
- `DeterminationInputCoverage` - Expected inputs are missing or extra inputs are present.
- `DeterminationInputMismatch` - Input keys, types, or values contradict the supplied answers.
- `DeterminationInputUnanswered` - A supplied or retained input was declined or not presented.
- `DeterminationRequiredAnswer` - A required string answer is empty.
- `DeterminationDiagnostics` - Native phase diagnostics or strategy prevent qualification.
- `AllowedTargetInvalid` - Allowed destinations are empty, repeated, or unauthored.
- `DeterminationTargetDisallowed` - A result matched a destination outside the allowed set.
- `DeterminationTargetNotUnique` - The result does not select exactly one distinct destination.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ScreenerQualificationRefusal`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &ScreenerQualificationRefusal) -> bool`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::screener_qualification::admit_screener_qualification_profile

*Function*

Admit the supported flat Screener profile before enabling a host run service.

This pure check reuses qualification's item, bind, static-choice, phase and
route shape checks. It performs no evaluation and needs no fabricated answers.
Hosts still own document schema validation, size limits and selection authority.

# Errors
Returns the same typed unsupported-profile finding used by qualification.

```rust
fn admit_screener_qualification_profile(document: &fel_core::exact_json::Value) -> Result<(), ScreenerQualificationRefusal>
```



## formspec_eval::screener_qualification::qualify_screener_determination

*Function*

Qualify a native result against its exact invocation and allowed destinations.

`document`, `determination`, and typed `answers` must come from the caller's
admitted selection and evaluation. `evaluation_time` identifies that invocation;
`now_iso` is a fresh host-supplied acceptance time. RFC3339 instants compare at
JavaScript millisecond precision. `allowed_targets` supplies the exact authored
Surface destinations. This bounded API supports flat primitive/static-choice
items and literal required binds, matching the maintained JavaScript presenter.

A Ready result establishes these semantic checks only. It grants no actor,
publication, persistence, draft, or signing authority. The host must retain
and qualify those authorities separately. Inputs and the native result are
borrowed and remain unchanged. Incomplete native runs can be retained by the
host as pending evidence; their findings never authorize navigation.

```rust
fn qualify_screener_determination(document: &fel_core::exact_json::Value, determination: &crate::types::determination::DeterminationRecord, answers: &std::collections::HashMap<String, crate::types::determination::AnswerInput>, evaluation_time: &str, now_iso: &str, allowed_targets: &[String]) -> ScreenerDeterminationQualification
```

---

## Source: formspec_eval/types.md

**formspec_eval > types**

# Module: types

## Contents

**Modules**

- [`determination`](#determination) - Determination Record types — structured output of screener evaluation.

---

## Module: determination

Determination Record types — structured output of screener evaluation.

Maps directly to `schemas/determination.schema.json`. All types derive
`Serialize` for JSON output and strict `Deserialize` for retained-result replay.

---

## Source: formspec_eval/types/definition.md

**formspec_eval > types > definition**

# Module: types::definition

## Contents

**Structs**

- [`VariableDef`](#variabledef) - A definition variable with optional scope.

---

## formspec_eval::types::definition::VariableDef

*Struct*

A definition variable with optional scope.

**Fields:**
- `name: String` - Variable name as declared in `variables`.
- `expression: String` - FEL expression body (after optional `=` prefix stripped upstream).
- `scope: Option<String>` - Optional dotted path limiting where the variable is visible.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> VariableDef`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`

---

## Source: formspec_eval/types/determination.md

**formspec_eval > types > determination**

# Module: types::determination

## Contents

**Structs**

- [`AnswerInput`](#answerinput) - Input for a single screener item — value + answer state.
- [`DeterminationRecord`](#determinationrecord) - The complete evaluation output of a Screener Document.
- [`InputEntry`](#inputentry) - A screener item's value and answer state at evaluation time.
- [`OverrideBlock`](#overrideblock) - Override evaluation results.
- [`PhaseResult`](#phaseresult) - Result of evaluating a single phase.
- [`RouteResult`](#routeresult) - A single route's evaluation outcome.
- [`ScreenerRef`](#screenerref) - Reference to the screener that produced a Determination Record.
- [`ValidityBlock`](#validityblock) - Expiration metadata derived from `resultValidity`.

**Enums**

- [`AnswerState`](#answerstate) - Answer state for a screener item input.
- [`DeterminationStatus`](#determinationstatus) - Top-level determination status on the wire.
- [`EliminationReason`](#eliminationreason) - Why an eliminated route did not match.
- [`PhaseStatus`](#phasestatus) - Per-phase evaluation status on the wire.
- [`PhaseStrategy`](#phasestrategy) - Phase evaluation strategy (built-ins + screener-declared extensions).

**Functions**

- [`parse_answer_state`](#parse_answer_state) - Parse a wire string into an [`AnswerState`]. Unknown values fall back to

---

## formspec_eval::types::determination::AnswerInput

*Struct*

Input for a single screener item — value + answer state.

**Fields:**
- `value: fel_core::exact_json::Value` - The item's value (any JSON value).
- `state: AnswerState` - Answer state.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> AnswerInput`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`



## formspec_eval::types::determination::AnswerState

*Enum*

Answer state for a screener item input.

**Variants:**
- `Answered` - Respondent provided a value.
- `Declined` - Item presented but respondent declined to answer.
- `NotPresented` - Item not shown (e.g. relevance was false).

**Methods:**

- `fn as_str(self: &Self) -> &'static str` - Convert to the schema string representation.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> AnswerState`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **PartialEq**
  - `fn eq(self: &Self, other: &AnswerState) -> bool`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::types::determination::DeterminationRecord

*Struct*

The complete evaluation output of a Screener Document.

**Fields:**
- `marker: String` - Marker field. Always `"1.0"`.
- `screener: ScreenerRef` - Reference to the screener that produced this record.
- `timestamp: String` - ISO 8601 datetime when evaluation completed.
- `evaluation_version: String` - Version of evaluation logic applied (reflects evaluationBinding).
- `status: DeterminationStatus` - `completed`, `partial`, `expired`, or `unavailable`.
- `overrides: OverrideBlock` - Override route evaluation results.
- `phases: Vec<PhaseResult>` - Per-phase evaluation results. Empty if overrides halted.
- `inputs: std::collections::HashMap<String, InputEntry>` - Item path → input entry for every screener item.
- `validity: Option<ValidityBlock>` - Present when screener declares `resultValidity`.
- `extensions: Option<fel_core::exact_json::Value>` - Extension data.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> DeterminationRecord`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::types::determination::DeterminationStatus

*Enum*

Top-level determination status on the wire.

**Variants:**
- `Completed` - All phases evaluated; record is actionable.
- `Partial` - Pipeline stopped before all phases (e.g. override halt).
- `Expired` - Past `validUntil` from `resultValidity`.
- `Unavailable` - Required inputs missing or screener could not run.

**Methods:**

- `fn as_wire_str(self: Self) -> &'static str` - Serialize to the determination schema string.
- `fn parse_wire(s: &str) -> Option<Self>` - Parse a determination schema status string.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> DeterminationStatus`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<D>(deserializer: D) -> Result<Self, <D as >::Error>`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &&str) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &DeterminationStatus) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &str) -> bool`
- **Serialize**
  - `fn serialize<S>(self: &Self, serializer: S) -> Result<<S as >::Ok, <S as >::Error>`



## formspec_eval::types::determination::EliminationReason

*Enum*

Why an eliminated route did not match.

**Variants:**
- `ConditionFalse` - Route condition evaluated to false.
- `BelowThreshold` - Score below the phase threshold.
- `MaxExceeded` - Fan-out cap exceeded.
- `NullScore` - Score expression yielded null.
- `ExpressionError` - Condition or score FEL evaluation failed.

**Methods:**

- `fn as_wire_str(self: Self) -> &'static str` - Serialize to the determination schema elimination reason string.
- `fn parse_wire(s: &str) -> Option<Self>` - Parse a determination schema elimination reason string.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> EliminationReason`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<D>(deserializer: D) -> Result<Self, <D as >::Error>`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &&str) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &EliminationReason) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &str) -> bool`
- **Serialize**
  - `fn serialize<S>(self: &Self, serializer: S) -> Result<<S as >::Ok, <S as >::Error>`



## formspec_eval::types::determination::InputEntry

*Struct*

A screener item's value and answer state at evaluation time.

**Fields:**
- `value: fel_core::exact_json::Value` - The item's value (any JSON type, null when declined/not-presented).
- `state: AnswerState` - Answer state at evaluation time.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> InputEntry`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::types::determination::OverrideBlock

*Struct*

Override evaluation results.

**Fields:**
- `matched: Vec<RouteResult>` - Override routes that fired.
- `halted: bool` - `true` if a terminal override halted the pipeline.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> OverrideBlock`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::types::determination::PhaseResult

*Struct*

Result of evaluating a single phase.

**Fields:**
- `id: String` - Phase identifier.
- `status: PhaseStatus` - `evaluated`, `skipped`, or `unsupported-strategy`.
- `strategy: PhaseStrategy` - Strategy used.
- `matched: Vec<RouteResult>` - Routes that matched.
- `eliminated: Vec<RouteResult>` - Routes that did not match.
- `warnings: Vec<String>` - Phase-level warnings (e.g. `"below-minimum"`). Always present (empty array when none).

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> PhaseResult`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::types::determination::PhaseStatus

*Enum*

Per-phase evaluation status on the wire.

**Variants:**
- `Evaluated` - Phase ran with the declared strategy.
- `Skipped` - Phase omitted (e.g. prior override halt).
- `UnsupportedStrategy` - Strategy id is not implemented in this evaluator.

**Methods:**

- `fn as_wire_str(self: Self) -> &'static str` - Serialize to the determination schema phase status string.
- `fn parse_wire(s: &str) -> Option<Self>` - Parse a determination schema phase status string.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> PhaseStatus`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<D>(deserializer: D) -> Result<Self, <D as >::Error>`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &&str) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &PhaseStatus) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &str) -> bool`
- **Serialize**
  - `fn serialize<S>(self: &Self, serializer: S) -> Result<<S as >::Ok, <S as >::Error>`



## formspec_eval::types::determination::PhaseStrategy

*Enum*

Phase evaluation strategy (built-ins + screener-declared extensions).

**Variants:**
- `FirstMatch` - First matching route wins.
- `FanOut` - All matching routes are retained.
- `ScoreThreshold` - Routes ranked by score against a threshold.
- `Other(String)` - Any other strategy id from the screener document (including `x-*`).

**Methods:**

- `fn from_wire<impl Into<String>>(s: impl Trait) -> Self` - Parse built-in strategy ids; unknown ids become [`PhaseStrategy::Other`].
- `fn as_wire_str(self: &Self) -> Cow<str>` - Serialize to the screener/determination strategy id string.

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> PhaseStrategy`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<D>(deserializer: D) -> Result<Self, <D as >::Error>`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &&str) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &PhaseStrategy) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &str) -> bool`
- **Serialize**
  - `fn serialize<S>(self: &Self, serializer: S) -> Result<<S as >::Ok, <S as >::Error>`



## formspec_eval::types::determination::RouteResult

*Struct*

A single route's evaluation outcome.

**Fields:**
- `target: String` - Route target URI.
- `label: Option<String>` - Human-readable label.
- `message: Option<String>` - Respondent-facing message.
- `score: Option<f64>` - Computed score (score-threshold only).
- `reason: Option<EliminationReason>` - Elimination reason (eliminated routes only).
- `metadata: Option<fel_core::exact_json::Value>` - Arbitrary metadata from the route.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> RouteResult`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::types::determination::ScreenerRef

*Struct*

Reference to the screener that produced a Determination Record.

**Fields:**
- `url: String` - Canonical URI of the screener.
- `version: String` - Semantic version of the screener.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ScreenerRef`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::types::determination::ValidityBlock

*Struct*

Expiration metadata derived from `resultValidity`.

**Fields:**
- `valid_until: String` - When this record expires (timestamp + resultValidity).
- `result_validity: String` - The original ISO 8601 duration from the screener.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ValidityBlock`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<__D>(__deserializer: __D) -> _serde::__private228::Result<Self, <__D as >::Error>`
- **Serialize**
  - `fn serialize<__S>(self: &Self, __serializer: __S) -> _serde::__private228::Result<<__S as >::Ok, <__S as >::Error>`



## formspec_eval::types::determination::parse_answer_state

*Function*

Parse a wire string into an [`AnswerState`]. Unknown values fall back to
[`AnswerState::Answered`] — shared by the WASM and Python bindings so the
two surfaces cannot silently disagree on screener answer-state semantics.

```rust
fn parse_answer_state(s: &str) -> AnswerState
```

---

## Source: formspec_eval/types/evaluation.md

**formspec_eval > types > evaluation**

# Module: types::evaluation

## Contents

**Structs**

- [`EvalContext`](#evalcontext) - Optional runtime context injected into a single evaluation cycle.
- [`EvalDiagnostic`](#evaldiagnostic) - Evaluation error from a Definition expression (Core §3.10.2).
- [`EvalSubject`](#evalsubject) - The parts of `Response.subject` that the evaluator checks and reads.
- [`EvaluationResult`](#evaluationresult) - Result of the full evaluation cycle.
- [`ItemText`](#itemtext) - Display text for one Item instance, `{{expression}}` resolved in its scope.
- [`ItemTextRequest`](#itemtextrequest) - Request to resolve Item text in the same evaluation (Core §4.2.1 text interpolation).
- [`ValidationResult`](#validationresult) - Validation result for a single field.

**Enums**

- [`EvalTrigger`](#evaltrigger) - When to evaluate shape rules.

---

## formspec_eval::types::evaluation::EvalContext

*Struct*

Optional runtime context injected into a single evaluation cycle.

**Fields:**
- `explanations: Vec<fel_core::exact_json::Value>` - Stored warning answers to compare on Submit.
- `subject: Option<EvalSubject>` - Current Response identity supplied by the host.
- `now_iso: Option<String>` - Wall-clock instant for FEL `now()` / date helpers (ISO-8601 string).
- `previous_non_relevant: Option<Vec<String>>` - Paths that were non-relevant in the prior evaluation cycle.
- `referenced_row_keys: std::collections::BTreeMap<String, std::collections::BTreeMap<String, std::collections::BTreeSet<String>>>` - Referenced row keys per `(groupPath, keyField)` enforced against removal on Submit (Core §4.2.2.2).

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> EvalContext`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Default**
  - `fn default() -> EvalContext`



## formspec_eval::types::evaluation::EvalDiagnostic

*Struct*

Evaluation error from a Definition expression (Core §3.10.2).

The expression evaluated to `null`; in constraint position that passes (§3.8.1).
The diagnostic is for Definition authors (debug consoles, previews) and MUST NOT
be shown to end users as a validation error, so it never enters
[`EvaluationResult::validations`].

**Fields:**
- `path: String` - Concrete path of the expression target or variable scope (`#` at form level).
- `expression: String` - FEL expression that raised the error, as evaluated.
- `shape_id: Option<String>` - Shape ID when a shape expression raised the error.
- `code: Option<String>` - fel-core diagnostic code, such as `FEL_AMBIGUOUS_ROW_LOOKUP`, when it has one.
- `message: String` - fel-core diagnostic message.

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> EvalDiagnostic`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &EvalDiagnostic) -> bool`



## formspec_eval::types::evaluation::EvalSubject

*Struct*

The parts of `Response.subject` that the evaluator checks and reads.

Integer keys must be within ±(2^53−1), inclusive, per RFC 7493 §2.2.
Use string keys for larger identifiers.

**Fields:**
- `subject_type: Option<String>` - Subject type from the Response.
- `keys: Option<std::collections::HashMap<String, fel_core::Value>>` - Keys from the Response. An empty map is an explicit singleton key set.

**Methods:**

- `fn for_response(definition: &Value, subject: Option<&Value>) -> Option<Self>` - Bind a stored Response's subject for a Definition recheck.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> EvalSubject`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Default**
  - `fn default() -> EvalSubject`



## formspec_eval::types::evaluation::EvalTrigger

*Enum*

When to evaluate shape rules.

**Variants:**
- `Continuous` - Evaluate only shapes with timing "continuous" (or no timing).
- `Submit` - Evaluate shapes with timing "continuous" or "submit" (skip "demand").
- `Demand` - Evaluate only shapes with timing "demand".
- `Disabled` - Skip all shape evaluation.

**Methods:**

- `fn from_python_eval_def_option(trigger: Option<&str>) -> Self` - Python `evaluate_def` trigger strings (`submit` / `disabled` / default → continuous).

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> EvalTrigger`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &EvalTrigger) -> bool`



## formspec_eval::types::evaluation::EvaluationResult

*Struct*

Result of the full evaluation cycle.

**Fields:**
- `refused: bool` - Evaluation stopped before Recalculate because the Definition or input was refused.
- `explanation_actions: Vec<fel_core::exact_json::Value>` - Explainable Shape firings from this submit evaluation.
- `candidate_explanations: Option<Vec<fel_core::exact_json::Value>>` - Entries selected for assembly by the submit evaluation.
- `values: std::collections::HashMap<String, fel_core::exact_json::Value>` - All field values after recalculation (post-NRB): flat state keyed by path
- `data: fel_core::exact_json::Value` - The Response projection of [`Self::values`]: groups are nested objects and repeats arrays of
- `undeclared_data_paths: Vec<String>` - Sorted Response `data` instance paths present in the input that no Definition Item declares.
- `validations: Vec<ValidationResult>` - Validation results.
- `invalid_paths: Vec<String>` - Sorted paths that `valid()` reads as invalid in the settled state (Core §3.5.9).
- `diagnostics: Vec<EvalDiagnostic>` - Author-facing errors raised while evaluating Definition expressions.
- `non_relevant: Vec<String>` - Fields marked non-relevant.
- `held_non_relevant_values: std::collections::BTreeMap<String, fel_core::exact_json::Value>` - Non-display, non-calculated leaf field paths holding non-empty pre-NRB values that are
- `variables: std::collections::HashMap<String, fel_core::exact_json::Value>` - Evaluated variable values.
- `scoped_variables: std::collections::HashMap<String, std::collections::HashMap<String, fel_core::Value>>` - Variables by concrete scope and name, with FEL types.
- `row_counts: std::collections::HashMap<String, u64>` - Materialized row count by concrete repeat group.
- `required: std::collections::HashMap<String, bool>` - Required state by path.
- `readonly: std::collections::HashMap<String, bool>` - Readonly state by path.
- `item_text: Option<std::collections::HashMap<String, ItemText>>` - Item text by instance path; `Some` only when [`crate::EvalOptions::item_text`] asked for it.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> EvaluationResult`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`



## formspec_eval::types::evaluation::ItemText

*Struct*

Display text for one Item instance, `{{expression}}` resolved in its scope.

Each property follows the Locale cascade (§3.1.1–§3.1.2) for a display context `c`: Locale
`<key>.<property>@c`, then Locale `<key>.<property>`, then — for `label` only — the Definition's
`labels[c]`, then the inline property; interpolated under Locale §3.3.1. The context-less
resolution is [`ItemText::label`] / `description` / `hint`; per-context results live in
[`ItemText::labels`] / `descriptions` / `hints`.

**Fields:**
- `label: String` - Primary label (`""` when neither Locale nor Definition has one).
- `labels: std::collections::HashMap<String, String>` - Context labels by context name: every Definition `labels` context and Locale `label@context` key.
- `description: Option<String>` - Help text, when the Locale or Definition has it.
- `hint: Option<String>` - Instructional hint, when the Locale or Definition has it.
- `descriptions: std::collections::HashMap<String, String>` - Context descriptions by context name, for every Locale `description@context` key.
- `hints: std::collections::HashMap<String, String>` - Context hints by context name, for every Locale `hint@context` key ([`ItemText::descriptions`]).

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ItemText`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Default**
  - `fn default() -> ItemText`
- **PartialEq**
  - `fn eq(self: &Self, other: &ItemText) -> bool`



## formspec_eval::types::evaluation::ItemTextRequest

*Struct*

Request to resolve Item text in the same evaluation (Core §4.2.1 text interpolation).

**Fields:**
- `locale_strings: std::collections::HashMap<String, String>` - Active Locale strings by key (`<itemKey>.label`, `<itemKey>.label@short`, …).

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ItemTextRequest`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Default**
  - `fn default() -> ItemTextRequest`



## formspec_eval::types::evaluation::ValidationResult

*Struct*

Validation result for a single field.

**Fields:**
- `path: String` - Path to the field.
- `severity: super::taxonomy::Severity` - Severity: error, warning, info.
- `constraint_kind: super::taxonomy::ConstraintKind` - Constraint kind: required, constraint, type, cardinality, shape.
- `code: super::taxonomy::ValidationCode` - Validation code: REQUIRED, CONSTRAINT_FAILED, TYPE_MISMATCH, etc.
- `message: String` - Human-readable message.
- `constraint: Option<String>` - Original constraint expression when available.
- `source: Option<super::taxonomy::ValidationSource>` - Origin category, absent for Item cardinality checks (validation-result.schema.json `source`).
- `shape_id: Option<String>` - Shape ID (for shape validations only).
- `context: Option<std::collections::HashMap<String, fel_core::exact_json::Value>>` - Evaluated shape failure context values.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ValidationResult`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &ValidationResult) -> bool`

---

## Source: formspec_eval/types/extensions.md

**formspec_eval > types > extensions**

# Module: types::extensions

## Contents

**Structs**

- [`ExtensionConstraint`](#extensionconstraint) - Pre-parsed extension constraint data from a registry entry.

---

## formspec_eval::types::extensions::ExtensionConstraint

*Struct*

Pre-parsed extension constraint data from a registry entry.
Passed into the evaluator from the PyO3 layer — no registry parsing here.

**Fields:**
- `name: String` - Extension name (e.g. "x-formspec-email").
- `display_name: Option<String>` - Display name for human-readable messages (e.g. "Email address").
- `pattern: Option<String>` - Regex pattern constraint (anchored).
- `max_length: Option<u64>` - Maximum string length.
- `minimum: Option<rust_decimal::Decimal>` - Minimum numeric value.
- `maximum: Option<rust_decimal::Decimal>` - Maximum numeric value.
- `base_type: Option<String>` - Base data type this extension expects (e.g. "string", "decimal").
- `status: String` - Lifecycle status: "stable", "deprecated", "retired", "draft".
- `deprecation_notice: Option<String>` - Deprecation notice text (when status is "deprecated").
- `compatibility_version: Option<String>` - Formspec version compatibility range (e.g. ">=1.0.0 <2.0.0").

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ExtensionConstraint`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`

---

## Source: formspec_eval/types/item_tree.md

**formspec_eval > types > item_tree**

# Module: types::item_tree

## Contents

**Structs**

- [`ItemInfo`](#iteminfo) - A node in the evaluation item tree.
- [`MipState`](#mipstate) - Relevance, requirement, and readonly evaluation state (MIP).

**Enums**

- [`RemoteOptionSource`](#remoteoptionsource) - Remote option list reference for a `choice` or `multiChoice` field (Core §4.2.3, §4.6).

---

## formspec_eval::types::item_tree::ItemInfo

*Struct*

A node in the evaluation item tree.

**Fields:**
- `key: String` - Item key (leaf name, not full path).
- `path: String` - Full dotted path from root (e.g. "address.city").
- `item_type: String` - Normalized item type ("field", "group", "display", etc.).
- `data_type: Option<String>` - Data type (string, number, boolean, date, etc.).
- `currency: Option<String>` - Fixed currency for money fields, or the definition default currency.
- `value: fel_core::exact_json::Value` - Current value.
- `mip: MipState` - MIP state (relevance, requirement, readonly, previous relevance).
- `calculate: Option<String>` - Calculated expression (if any).
- `precision: Option<u32>` - Numeric precision for calculated values.
- `constraint: Option<String>` - Constraint expression (if any).
- `constraint_message: Option<String>` - Author-provided constraint failure message (if any).
- `relevance: Option<String>` - Relevance expression (if any).
- `required_expr: Option<String>` - Required expression (if any).
- `readonly_expr: Option<String>` - Readonly expression (if any).
- `whitespace: Option<super::modes::WhitespaceMode>` - Whitespace normalization mode (if any).
- `letter_case: Option<formspec_core::value_coerce::LetterCase>` - Letter-case conversion on input, when enabled for a text field.
- `nrb: Option<super::modes::NrbMode>` - Non-relevant behavior override for this bind.
- `excluded_value: Option<super::modes::ExcludedValueMode>` - Excluded value behavior when non-relevant.
- `default_value: Option<fel_core::exact_json::Value>` - Default value to apply on non-relevant → relevant transition when field is empty.
- `default_expression: Option<String>` - FEL expression default (without `=` prefix) for relevance transitions.
- `initial_value: Option<fel_core::exact_json::Value>` - Initial value for field seeding (literal or "=expr").
- `parent_path: Option<String>` - Parent path (None for top-level items).
- `repeatable: bool` - Whether this group is repeatable.
- `repeat_min: Option<u64>` - Minimum repeat count (for repeatable groups).
- `repeat_max: Option<u64>` - Maximum repeat count (for repeatable groups).
- `option_values: std::sync::Arc<std::collections::HashSet<String>>` - Valid inline option values for choice/multiChoice fields.
- `option_source: Option<RemoteOptionSource>` - Remote option source when a choice/multiChoice field references a URL-backed optionSet or URI options.
- `accept_types: Vec<String>` - Accepted MIME types for attachment fields (e.g. ["image/*", "application/pdf"]).
- `extensions: Vec<String>` - Extension names declared on this item (only enabled ones, value=true).
- `pre_populate_instance: Option<String>` - Pre-populate instance name (e.g. "userProfile").
- `pre_populate_path: Option<String>` - Pre-populate path within the instance (e.g. "contactEmail").
- `pre_populate_locked: bool` - Whether `prePopulate.editable: false` locks this field.
- `children: Vec<ItemInfo>` - Child items.

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ItemInfo`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Default**
  - `fn default() -> Self`



## formspec_eval::types::item_tree::MipState

*Struct*

Relevance, requirement, and readonly evaluation state (MIP).

**Fields:**
- `relevant: bool` - Whether the item is relevant (visible).
- `required: bool` - Whether the item is required.
- `readonly: bool` - Whether the item is readonly.
- `prev_relevant: bool` - Previous relevance state (for tracking transitions).

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> MipState`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Default**
  - `fn default() -> Self`
- **PartialEq**
  - `fn eq(self: &Self, other: &MipState) -> bool`



## formspec_eval::types::item_tree::RemoteOptionSource

*Enum*

Remote option list reference for a `choice` or `multiChoice` field (Core §4.2.3, §4.6).

**Variants:**
- `OptionSet{ name: String, source: String }` - Named `optionSets` entry backed by an external `source` URI.
- `Uri(String)` - External URI supplied directly in `Item.options`.

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> RemoteOptionSource`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &RemoteOptionSource) -> bool`

---

## Source: formspec_eval/types/modes.md

**formspec_eval > types > modes**

# Module: types::modes

## Contents

**Enums**

- [`ExcludedValueMode`](#excludedvaluemode) - Excluded-value behavior when a field is non-relevant.
- [`NrbMode`](#nrbmode) - NRB (Non-Relevant Behavior) mode.
- [`WhitespaceMode`](#whitespacemode) - Whitespace normalization mode.

---

## formspec_eval::types::modes::ExcludedValueMode

*Enum*

Excluded-value behavior when a field is non-relevant.

**Variants:**
- `Null` - Hide from shapes / env as null.
- `Keep` - Keep current value visible to cross-field rules.

**Methods:**

- `fn parse_wire(s: &str) -> Option<Self>` - Parse definition/bind wire value; unknown strings are rejected.
- `fn as_wire_str(self: Self) -> &'static str` - Serialize to the definition `excludedValue` wire string.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ExcludedValueMode`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &ExcludedValueMode) -> bool`



## formspec_eval::types::modes::NrbMode

*Enum*

NRB (Non-Relevant Behavior) mode.

**Variants:**
- `Remove` - Remove the field from output data.
- `Empty` - Set the field to null.
- `Keep` - Leave the field value unchanged.

**Traits:** Copy

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> NrbMode`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &NrbMode) -> bool`



## formspec_eval::types::modes::WhitespaceMode

*Enum*

Whitespace normalization mode.

**Variants:**
- `Trim` - Strip leading and trailing Unicode whitespace.
- `Normalize` - Collapse internal runs of whitespace to a single ASCII space.
- `Remove` - Remove all Unicode whitespace characters.
- `Preserve` - Leave string values unchanged.

**Traits:** Copy

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> WhitespaceMode`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **PartialEq**
  - `fn eq(self: &Self, other: &WhitespaceMode) -> bool`

---

## Source: formspec_eval/types/taxonomy.md

**formspec_eval > types > taxonomy**

# Module: types::taxonomy

## Contents

**Enums**

- [`ConstraintKind`](#constraintkind) - What kind of rule produced the validation.
- [`Severity`](#severity) - Validation severity on the wire (`error` / `warning` / `info`).
- [`ValidationCode`](#validationcode) - Machine validation code (known codes + definition-authored shape codes).
- [`ValidationSource`](#validationsource) - Origin layer for a validation result.

---

## formspec_eval::types::taxonomy::ConstraintKind

*Enum*

What kind of rule produced the validation.

**Variants:**
- `Required` - Missing required value.
- `Constraint` - Bind `constraint` expression failed.
- `Type` - Value type does not match field type.
- `Cardinality` - Repeat min/max violation.
- `Explanation` - Derived answer to a warning Shape.
- `Shape` - Cross-field shape rule.
- `Definition` - Definition-level structural rule.

**Methods:**

- `fn as_wire_str(self: Self) -> &'static str` - Serialize to the validation report `constraintKind` string.
- `fn parse_wire(s: &str) -> Option<Self>` - Parse a validation report `constraintKind` string.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ConstraintKind`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<D>(deserializer: D) -> Result<Self, <D as >::Error>`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &&str) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &ConstraintKind) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &str) -> bool`
- **Serialize**
  - `fn serialize<S>(self: &Self, serializer: S) -> Result<<S as >::Ok, <S as >::Error>`



## formspec_eval::types::taxonomy::Severity

*Enum*

Validation severity on the wire (`error` / `warning` / `info`).

**Variants:**
- `Error` - Blocks submit / completion.
- `Warning` - Advisory; does not block submit.
- `Info` - Informational diagnostic only.

**Methods:**

- `fn as_wire_str(self: Self) -> &'static str` - Serialize to the validation report severity string.
- `fn parse_wire(s: &str) -> Option<Self>` - Parse a validation report severity string.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> Severity`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<D>(deserializer: D) -> Result<Self, <D as >::Error>`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &&str) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &Severity) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &str) -> bool`
- **Serialize**
  - `fn serialize<S>(self: &Self, serializer: S) -> Result<<S as >::Ok, <S as >::Error>`



## formspec_eval::types::taxonomy::ValidationCode

*Enum*

Machine validation code (known codes + definition-authored shape codes).

**Variants:**
- `Required` - Required field has no value.
- `TypeMismatch` - Value type does not match field definition.
- `OptionsUnavailable` - Remote option list for a `choice` or `multiChoice` field was not supplied by the host.
- `ConstraintFailed` - Constraint expression evaluated to false.
- `ReferencedRowRemoved` - A repeatable row referenced by another form's filed Response was removed before Submit.
- `UndefinedFunction` - An authored FEL expression calls an undefined function (Core §3.10.1).
- `SyntaxError` - An authored FEL expression does not conform to the grammar (Core §3.10.1).
- `ArityMismatch` - A function is called with the wrong number of arguments (Core §3.10.1).
- `SeedPredicateScope` - A seed predicate reads an input outside its creation scope.
- `UnsubscriptedRepeatReference` - A field reference traverses a repeatable group without a subscript.
- `MipArgumentNotField` - A MIP query takes an argument other than a `$path` field reference (Core §3.5.9).
- `UnassembledDefinitionReference` - A Group inclusion needs assembly before evaluation.
- `CalculateTargetConflict` - Multiple calculate Binds can write the same Item.
- `MinRepeat` - Repeat count below minimum.
- `MaxRepeat` - Repeat count above maximum.
- `UnresolvedExtension` - Extension URI not in registry.
- `ExtensionRetired` - Extension is retired.
- `ExtensionDeprecated` - Extension is deprecated for this context.
- `ExtensionCompatibilityMismatch` - Extension compatibility matrix mismatch.
- `PatternMismatch` - String does not match `pattern`.
- `MaxLengthExceeded` - String exceeds `maxLength`.
- `RangeUnderflow` - Number below `minimum`.
- `RangeOverflow` - Number above `maximum`.
- `CircularDependency` - Calculate/bind dependency cycle detected.
- `Shape(String)` - Shape rule `code` from the definition (e.g. `SHAPE_FAILED`).

**Methods:**

- `fn from_wire(s: &str) -> Self` - Parse a validation report `code`; unknown codes become [`ValidationCode::Shape`].
- `fn as_wire_str(self: &Self) -> Cow<str>` - Serialize to the validation report `code` string.

**Traits:** Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ValidationCode`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<D>(deserializer: D) -> Result<Self, <D as >::Error>`
- **Display**
  - `fn fmt(self: &Self, f: & mut fmt::Formatter) -> fmt::Result`
- **FromStr**
  - `fn from_str(s: &str) -> Result<Self, <Self as >::Err>`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &&str) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &ValidationCode) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &str) -> bool`
- **Serialize**
  - `fn serialize<S>(self: &Self, serializer: S) -> Result<<S as >::Ok, <S as >::Error>`



## formspec_eval::types::taxonomy::ValidationSource

*Enum*

Origin layer for a validation result.

**Variants:**
- `Bind` - Field bind rule (required, constraint, etc.).
- `Shape` - Definition shape rule.
- `Definition` - Definition document constraint.
- `External` - Extension registry constraint (not a bind or shape rule).

**Methods:**

- `fn as_wire_str(self: Self) -> &'static str` - Serialize to the validation report `source` string.
- `fn parse_wire(s: &str) -> Option<Self>` - Parse a validation report `source` string.

**Traits:** Copy, Eq

**Trait Implementations:**

- **Clone**
  - `fn clone(self: &Self) -> ValidationSource`
- **Debug**
  - `fn fmt(self: &Self, f: & mut $crate::fmt::Formatter) -> $crate::fmt::Result`
- **Deserialize**
  - `fn deserialize<D>(deserializer: D) -> Result<Self, <D as >::Error>`
- **Hash**
  - `fn hash<__H>(self: &Self, state: & mut __H)`
- **PartialEq**
  - `fn eq(self: &Self, other: &&str) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &ValidationSource) -> bool`
- **PartialEq**
  - `fn eq(self: &Self, other: &str) -> bool`
- **Serialize**
  - `fn serialize<S>(self: &Self, serializer: S) -> Result<<S as >::Ok, <S as >::Error>`

---
