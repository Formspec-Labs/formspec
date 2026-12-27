# formspec-engine

Core form state engine for Formspec. Manages field values, relevance, required state, readonly state, validation results, and repeat group counts via a reactive signal graph.

Decimal responses serialize as exact JSON numbers. Use `parseJsonExact` to reload
them, `cloneJsonValue` to copy them, and `jsonNumberText` to display numeric values.
See [exact JSON numbers](../../docs/exact-json-numbers.md) for JavaScript, Python,
Rust, supported precision, and migration guidance.

**Where spec logic runs:** **Normative** FEL (parse, dependency lists, analysis, prepare, eval), validation, coercion, migrations, batch definition eval, etc. is implemented in **Rust** and exposed through **WASM** (`wasm-pkg-runtime` / `wasm-pkg-tools`). TypeScript is **orchestration**: Preact signals, `FormEngine`, and **thin** `src/fel/` modules (`fel-api-runtime.ts`, `fel-api-tools.ts`) that call the bridges — not a second in-tree FEL parser. See **`CLAUDE.md`** / **`AGENTS.md`** → **Architecture** → **Logic ownership (Rust / WASM first)**.

**Runtime dependencies:** `@preact/signals-core ^1.6.0`, `formspec-types` (workspace)
**Module format:** ESM (`dist/index.js`)
**Build:** `npm run build` (two `wasm-pack` outputs under `wasm-pkg-runtime/` / `wasm-pkg-tools/`, built in the pinned Docker image `docker/wasm-build` so every host and the publish workflow produce the same bytes; then `tsc` → `dist/`). Docker is required; the native commands are `build:wasm:runtime` / `build:wasm:tools`.

---

## Install

This package lives in the monorepo. Reference it from a sibling package:

```json
"dependencies": {
  "@formspec-org/engine": "*"
}
```

Build before use:

```bash
npm run build
```

## Declared-document signing

The tools-side exports `prepareDocumentAttestations`, `finalizeDocumentAttestations` and
`verifyDocumentAttestations` bind one completed Response snapshot to the declared
source/locale selections and signer-assented metadata. Initialize tools WASM first.
Preparation returns the unchanged `formspec-response-signing-v1` bytes; the host signs
those bytes with its provider. Finalization verifies the supplied COSE and expected
key before returning all selected document records atomically. Verification accepts
explicit retained witness snapshots and checks their committed document records.
Receipts are returned separately; caller-selected keys and signed identity claims do
not establish authentication, legal authority, display/readability or WOS admission.
New section-signing claims refuse. Keep each later gesture in its own immutable snapshot.
The legacy single-record attachment and `getResponse(authoredSignatures)` paths refuse
these new claims rather than discard their required root data.

The development workspace links the sibling `@formspec-org/integrity-canonical`
checkout. Build it before building the engine from source. The published engine
manifest uses a version range for Integrity Canonical and for
`@formspec-org/signature-port` and `@formspec-org/signature-cose`.

---

## Quick Usage

```typescript
import { FormEngine } from '@formspec-org/engine';

const definition = {
  url: 'my-form',
  version: '1.0',
  items: [
    { key: 'name',  type: 'field', dataType: 'string', label: 'Name' },
    { key: 'age',   type: 'field', dataType: 'integer', label: 'Age' },
    { key: 'total', type: 'field', dataType: 'decimal', label: 'Total',
      calculate: '$price * $qty' }
  ]
};

const engine = new FormEngine(definition);
// Optional: new FormEngine(definition, { runtimeContext: { now: '2026-01-15' } })

// Write values
engine.setValue('name', 'Alice');
engine.setValue('age', 30);

// Read current value
console.log(engine.signals['name'].value);   // 'Alice'

// Check validation
const report = engine.getValidationReport({ profile: 'on-submit' });
console.log(report.valid, report.counts);

// Collect response
const response = engine.getResponse();
console.log(response.data);
```

---

## API Surface

### `FormEngine`

```typescript
new FormEngine(
  definition: FormspecDefinition,
  options?: FormEngineOptions
)

// FormEngineOptions: { runtimeContext?, registryEntries?, reactiveRuntime? }
```

#### Reactive Signal Properties

All signals are `@preact/signals-core` primitives. Read `.value` directly, or read inside `computed()` / `effect()` to subscribe reactively.

| Property | Type | Description |
|---|---|---|
| `signals` | `Record<string, Signal<FormFieldValue>>` | Field values. Keys are dotted paths with 0-based brackets (`group[0].field`). Writable signals for plain fields; read-only computed signals for `calculate` binds. |
| `relevantSignals` | `Record<string, Signal<boolean>>` | Visibility per path. `true` by default; computed when a `relevant` FEL expression is set. |
| `requiredSignals` | `Record<string, Signal<boolean>>` | Required state per path. |
| `readonlySignals` | `Record<string, Signal<boolean>>` | Readonly state per path. |
| `errorSignals` | `Record<string, Signal<string\|null>>` | First error message (or `null`) per field. Derived from `validationResults`. |
| `validationResults` | `Record<string, Signal<ValidationResult[]>>` | Full bind-level results per path. |
| `shapeResults` | `Record<string, Signal<ValidationResult[]>>` | Results per shape ID for `continuous`-timing shapes. |
| `repeats` | `Record<string, Signal<number>>` | Instance count per repeatable group path. |
| `optionSignals` | `Record<string, Signal<FormspecOption[]>>` | Options per field (inline, optionSets, or remote). |
| `optionStateSignals` | `Record<string, Signal<RemoteOptionsState>>` | `{ loading, error }` for remote options. |
| `variableSignals` | `Record<string, Signal<FormFieldValue>>` | Computed variables keyed as `"scope:name"` (e.g. `"#:globalRate"`). |
| `dependencies` | `Record<string, string[]>` | Dependency graph: path → paths it reads. |
| `structureVersion` | `Signal<number>` | Increments on structural changes (add/remove repeat). FEL closures read this to re-evaluate after structure changes. |

#### Methods

**Value management**

```typescript
setValue(path: string, value: any): void
// Normalizes whitespace (trim/normalize/remove), coerces strings to numbers for
// numeric dataTypes, and applies precision rounding — per bind config.
```

**Response and validation**

```typescript
getResponse(meta?: { id?, author?, subject?, profile? }): object
// Returns { definitionUrl, definitionVersion, status, data, validationResults, authored }.
// status: 'completed' only when profile is 'on-submit' and the report is valid.
// Non-relevant fields handled per nonRelevantBehavior: remove (default) | empty | keep.
// subject: an unkeyed host entity, only when the Definition declares no subject. A subject
// enters through the responseSubject option; the engine derives its id (runtime WASM).

getValidationReport(options?: { profile?: 'live' | 'on-submit' | 'on-demand' | 'off' }): ValidationReport | null
// Collects validation results according to the Validation Mapping profile.
// valid = true iff counts.error === 0.

evaluateShape(shapeId: string): ValidationResult[]
// Evaluates a single shape by ID (for demand-timing shapes).
```

### Validation profile vocabulary

`getValidationReport()`, `getResponse()`, and `getDiagnosticsSnapshot()` accept the Validation Mapping `{ profile }` option:

| `profile` | Behavior |
|---|---|
| `live` | Continuous validation across non-demand-timing shapes. Default. |
| `on-submit` | Validation pass scoped to continuous and submit-timing shapes. |
| `on-demand` | Only demand-timing shape findings. |
| `off` | Returns `null` from `getValidationReport()`; response snapshots omit `validationResults`. |

Response snapshots only transition to `status: 'completed'` under `profile: 'on-submit'` with a valid report. `live`, `on-demand`, and `off` snapshots remain `in-progress`; they can expose validation state but are not completion gates.

The earlier engine-level `{ mode: 'continuous' | 'submit' }` option is removed. Calls with `mode` throw a runtime error pointing at this section.

**Repeat groups**

```typescript
addRepeatInstance(itemName: string): number | undefined
// Returns the new 0-based index and initializes its child signals. Returns undefined (no row added)
// when the path is not repeatable or the group already has maxRepeat rows (Core §4.2.2).

removeRepeatInstance(itemName: string, index: number): void
// Snapshots values, splices the index, rebuilds signals, restores values.
```

**Populating a form**

Pass `responseData` to the constructor as prefill for a new Response. Rust applies `minRepeat`, `seedFrom`, `prePopulate`, and `initialValue` to absent keys. Supplied values, including `null` fields and empty repeat arrays, win. Creation waits for pending sources before filling the values that depend on them. The Web Component and React `initialData` props use this path.

Pass `savedResponseData` to the constructor to resume a saved Response, or use `loadResponseData(data)` to resume in an existing engine. Loading replaces the editable answers and repeat counts. Rows outside their defined limits report `MAX_REPEAT` or `MIN_REPEAT`. Evaluation computes calculated fields from the loaded answers. Untouched fields have a null editing signal and are absent from Response data.

**Saving and resuming an editable draft**

Call `getDraftSnapshot()` to capture the Definition URL, Definition version, and editable data. The data includes hidden answers, zero-row repeat arrays, and empty repeat rows. Capture uses the engine's current data without running evaluation. Resume through `createFormEngine(definition, { draftSnapshot })` or call `loadDraftSnapshot(snapshot)` on an existing engine. Both check the Definition URL and version.

Store the snapshot as JSON text with `JSON.stringify` and read it with `parseJsonExact` from `@formspec-org/integrity-canonical` to preserve exact numeric values. The writer owns identity and capture metadata in its in-progress Response. Store that Response alongside the snapshot and use its filtered `data` for reads by sibling forms. Use `getResponse()` to assemble the Response for filing.

**FEL compilation**

```typescript
compileExpression(expression: string, currentItemName?: string): () => any
// Returns a reactive closure. Call inside computed() to auto-subscribe
// to all referenced field signals.
```

**Variables**

```typescript
getVariableValue(name: string, scopePath: string): any
// Walks from scopePath upward to global scope ('#'), returns first match.
```

**Screener**

```typescript
evaluateScreener(): { target: string; label?: string } | null
// Evaluates definition.screener.routes in order.
// Returns the first route with a truthy condition, or null.
```

**Diagnostics and replay**

```typescript
getDiagnosticsSnapshot(options?: { profile? }): FormEngineDiagnosticsSnapshot
// Full snapshot: all values, MIP states, dependencies, validation, runtime context.
// evaluationDiagnostics: EvalDiagnostic[] ({ path, expression, shapeId?, message }) — author-facing
// constraint/shape expression errors from the same evaluation as `validation`. Evaluation errors (type
// errors, division by zero; Core §3.10.2) pass as null and appear only here; an undefined function
// (§3.10.1 definition error) also fails its constraint. Do not show diagnostics to respondents.

applyReplayEvent(event: EngineReplayEvent): EngineReplayApplyResult
replay(events: EngineReplayEvent[], options?: { stopOnError? }): EngineReplayResult
```

**Runtime context**

```typescript
setRuntimeContext(context: FormEngineRuntimeContext): void
// context: { now?, locale?, timeZone?, seed? }
```

**Migration**

```typescript
migrateResponse(responseData: Record<string, any>, fromVersion: string): Record<string, any>
// Applies definition.migrations filtered by fromVersion, sorted ascending.
// Change types: rename, remove, add, transform (FEL expression).
```

**i18n**

```typescript
setLabelContext(context: string | null): void   // label context key, e.g. 'short', 'pdf' (a signal)
getLabel(item: FormspecItem): string             // labels[context] or item.label; no Locale, no {{}}
getItemLabelSignal(path: string): ReadonlyEngineSignal<string> | undefined
// Respondent-visible label of the field, display, or group Item at instance path (`jobs[0].note`,
// `jobs`, `jobs[0]`): Locale <key>.label@context -> <key>.label -> labels[context] -> label, with {{}}
// evaluated in the Item's scope. Field paths return FieldViewModel.label; undefined for unknown paths.
```

---

### Other Exports

**Definition assembly** — resolves `$ref` inclusions into a self-contained definition:

```typescript
import { assembleDefinition, assembleDefinitionSync } from 'formspec-engine';

const result = await assembleDefinition(definition, resolver);
// result: { definition: FormspecDefinition, assembledFrom: AssemblyProvenance[] }
```

The assembler prefixes keys, rewrites bind paths, rewrites shape targets, rewrites FEL expressions, imports variables, detects key/variable/shape-ID collisions, and records provenance.

**FEL analysis** — static analysis without a running engine:

```typescript
import { getFELDependencies, getDefinitionInstanceReads } from '@formspec-org/engine';

// After initFormspecEngine():
const deps = getFELDependencies("countWhere(@instance('catalog').rows, $.open = $wanted)");
deps.fields;        // ['wanted']
deps.instanceReads; // { catalog: ['rows', 'rows[*].open'] }

// Literal object keys containing brackets, dots, or quotes are JSON-quoted inside `[...]`
// so `instance('source', 'rows[1].code')` (`["rows[1]"].code`) never aliases
// `@instance('source').rows[1].code` (`rows[1].code`).

// After initFormspecEngineTools(), include creation-time seedFrom and prePopulate:
const reads = getDefinitionInstanceReads(definition);
```

**Extension validation** — checks `extensions` fields against loaded registry entries:

```typescript
import { validateExtensionUsage } from 'formspec-engine';
```

**Runtime mapping** — bidirectional data mapping independent of FormEngine:

```typescript
import { RuntimeMappingEngine } from 'formspec-engine';

const mapper = new RuntimeMappingEngine(mappingDocument);
const forward = mapper.forward(source);
const reverse = mapper.reverse(source);
```

**Schema validation** — validates Formspec documents against JSON schemas:

```typescript
import { createSchemaValidator } from 'formspec-engine';
```

**Path utilities:**

```typescript
import { itemAtPath, normalizeIndexedPath, splitNormalizedPath } from 'formspec-engine';
```

**FEL function catalog** — for editor tooling and docs generation:

```typescript
import { getBuiltinFELFunctionCatalog } from 'formspec-engine';
```

---

## Key Types

```typescript
interface FormspecDefinition {
  url: string;
  version: string;
  title?: string;
  items: FormspecItem[];
  binds?: FormspecBind[];
  shapes?: FormspecShape[];
  variables?: FormspecVariable[];
  instances?: FormspecInstance[];
  optionSets?: Record<string, FormspecOption[]>;
  migrations?: Migration[];
  screener?: Screener;
  formPresentation?: any;
}

interface FormspecItem {
  key: string;
  type: 'field' | 'group' | 'section' | string;
  dataType?: string;
  label?: string;
  options?: FormspecOption[];
  optionSet?: string;
  repeatable?: boolean;
  minRepeat?: number;
  maxRepeat?: number;
  pattern?: string;
  // Inline bind shorthand (merged with definition.binds):
  relevant?: string;
  required?: string | boolean;
  calculate?: string;
  readonly?: string | boolean;
  constraint?: string;
  constraintMessage?: string;
  default?: any;
  nonRelevantBehavior?: 'remove' | 'empty' | 'keep';
}

interface FormspecBind {
  path: string;           // supports [*] wildcards
  relevant?: string;
  required?: string | boolean;
  calculate?: string;
  readonly?: string | boolean;
  constraint?: string;
  constraintMessage?: string;
  default?: any;
  nonRelevantBehavior?: 'remove' | 'empty' | 'keep';
  whitespace?: 'trim' | 'normalize' | 'remove';
  precision?: number;
}

interface ValidationReport {
  valid: boolean;
  results: ValidationResult[];
  counts: { error: number; warning: number; info: number };
  timestamp: string;  // ISO 8601
}

interface ValidationResult {
  path: string;              // resolved instance path, 0-based indexes (Core §4.3.3)
  message: string;
  severity: 'error' | 'warning' | 'info';
  constraintKind: 'type' | 'required' | 'constraint' | 'minRepeat' | 'maxRepeat';
  code: string;              // TYPE_MISMATCH | REQUIRED | CONSTRAINT_FAILED | PATTERN_MISMATCH | MIN_REPEAT | MAX_REPEAT
  context?: Record<string, any>;
  constraintMessage?: string;
}

interface FormEngineRuntimeContext {
  now?: Date | string | number | (() => Date | string | number);
  locale?: string;
  timeZone?: string;
  seed?: string | number;
}
```

---

## Architecture

### Signal graph

The engine builds a reactive signal graph on construction. Three `@preact/signals-core` primitives:

- **`signal(value)`** — writable. Used for: plain field values, static MIP states, repeat counts, option lists, `structureVersion`.
- **`computed(fn)`** — read-only derived. Used for: `calculate` field values, FEL-based MIP states, validation results, error signals, variable signals.
- **`effect(fn)`** — side effect. Used for: applying `bind.default` values on relevance transitions.

Reactive FEL uses **`compileExpression()`** closures: each closure reads `structureVersion`, instance/evaluation version signals, and calls **`evaluate`** on the engine's WASM-resident `FelContext` handle (`wasmCreateFelContext`; schema and snapshot in `src/engine/fel-context.ts`), naming only the expression and Item path. The handle reloads its form-scope snapshot once per engine state, not per read. Preact captures signal reads when the closure runs inside a `computed`. **Dependency lists** for binds (e.g. `calculate`) come from **`wasmGetFelDependencies`** during definition setup — same Rust parser as eval, not a TypeScript CST walk.

### FEL surface in this package (`src/fel/`)

- **`fel-api-runtime.ts`** — WASM **runtime** only: `analyzeFEL`, `getFELDependencies`, `evaluateDefinition`, path helpers (`normalizeIndexedPath` → `wasmNormalizeIndexedPath`; `splitNormalizedPath` defers to WASM then splits). **`itemLocationAtPath`** walks the in-memory definition tree by key (host navigation). **`normalizePathSegment`** is a small exported string helper; full paths should use **`normalizeIndexedPath`** / **`splitNormalizedPath`** for Rust-aligned behavior.
- **`fel-api-tools.ts`** — lazy **tools** WASM: tokenize/print/catalog, **`tryLiftConditionGroup`** (FEL → Studio condition-group JSON), rewrites, lint-adjacent FEL helpers, etc.
- **`fel-api.ts`** — re-exports both for `import 'formspec-engine'`.

Grammar, stdlib, and evaluation semantics live in **`fel-core`** / **`formspec-core`** (Rust); see **`crates/fel-core`** and **`crates/formspec-wasm`**.

### Standard library (44+ functions)

| Category | Functions |
|---|---|
| Aggregates | `sum`, `count`, `avg`, `min`, `max`, `countWhere` |
| String | `upper`, `lower`, `trim`, `length`, `contains`, `startsWith`, `endsWith`, `substring`, `replace`, `matches`, `format` |
| Math | `abs`, `power`, `round`, `floor`, `ceil` |
| Date/time | `today`, `now`, `year`, `month`, `day`, `hours`, `minutes`, `seconds`, `dateAdd`, `dateDiff`, `time`, `timeDiff` |
| Logical | `coalesce`, `isNull`, `present`, `empty`, `if` |
| Type check | `isNumber`, `isString`, `isDate`, `typeOf` |
| Cast | `string`, `number`, `boolean`, `date` |
| Choice | `selected` |
| Money | `money`, `moneyAmount`, `moneyCurrency`, `moneyAdd`, `moneySum` |
| Navigation | `prev`, `next`, `parent` |
| MIP query | `valid`, `relevant`, `readonly`, `required` |
| Instance | `instance` |

### Validation

**Bind-level** — each field's `validationResults` signal evaluates in order: type check → required → constraint expression → pattern. Cardinality checks on repeatable groups produce `MIN_REPEAT` / `MAX_REPEAT` results.

**Shape rules** — cross-field constraints in `definition.shapes`. Each shape has a `target` path, `severity`, `timing` (`continuous` | `submit` | `demand`), optional `activeWhen` guard, and a composition operator: `constraint`, `and`, `or`, `not`, or `xone`. Continuous shapes run as computed signals; submit shapes run at report time; demand shapes run via `evaluateShape(id)`.

### Path resolution

- Simple: `fieldName`
- Dotted: `group.child.field`
- Indexed (signals, `ValidationResult.path`, `data-name`): `group[0].field` (0-based, Core §4.3.3)
- Indexed in FEL expressions only: `$group[1].field`, `@index` (1-based)
- Wildcard (binds/shapes): `items[*].field` — expanded via `resolveWildcardPath` using current repeat counts

### Definition assembly

Assemble Definitions that use Group `$ref` before linting or evaluation. The
host supplies a resolver for the shared Definitions. An unresolved inclusion
produces lint error `E313` and evaluation error
`UNASSEMBLED_DEFINITION_REFERENCE` at the authored `$ref` path.

`assembleDefinition` resolves `$ref` group items into a self-contained definition. For each `$ref` the assembler: fetches the referenced definition, selects the fragment, applies `keyPrefix`, rewrites bind paths and shape targets into the host scope, rewrites all `$`-prefixed FEL references, imports variables, detects collisions, records provenance, and recurses into nested `$ref` items.

### Rust / WASM (split artifacts)

`npm run build` compiles `crates/formspec-wasm` twice via `wasm-pack` and runs the same `wasm-opt` pass as before. The **runtime** build passes **`--no-default-features`**, which disables the **`full-wasm`** meta-feature: no **`formspec-lint`**, and no optional `wasm_bindgen` modules (document/plan, assembly, mapping, registry, changelog, FEL authoring helpers). Those exports exist only in the **tools** artifact. See **`crates/formspec-wasm` README** → Cargo features.

| Output directory | Glue module prefix | Used for |
|------------------|-------------------|----------|
| `wasm-pkg-runtime/` | `formspec_wasm_runtime*` | Default **`initFormspecEngine()`** path: `FormEngine`, batch eval, FEL eval, coercion, migrations, option-set inlining, path helpers |
| `wasm-pkg-tools/` | `formspec_wasm_tools*` | Lint (7-pass) + schema planning, registry document helpers, mapping execution, definition assembly in WASM, FEL authoring helpers (tokenize, print, **`tryLiftConditionGroup`**, rewrites, …) |

- Call **`await initFormspecEngine()`** before `FormEngine` or runtime WASM helpers.
- Call **`await initFormspecEngineTools()`** before sync tooling APIs (`lintDocument`, `tokenizeFEL`, `assembleDefinitionSync`, `RuntimeMappingEngine`, …). **`await assembleDefinition()`** loads tools lazily on first use.
- Paired artifacts expose **`formspecWasmSplitAbiVersion()`**; the JS bridge rejects mismatched runtime/tools builds.

**Runtime-only startup (smaller static graph):** `init-formspec-engine.ts` reaches only `wasm-bridge-runtime`. Tools init lives in `init-tools.ts` (exported from **`/fel-tools`** and the package root), because Vite emits a `.wasm` file for every module it reaches, even behind an unused `import()`: a form-only site must import from `/render` or `/init-formspec-engine`, or its build carries the 4.7 MB tools WASM. The **`FormEngine`** implementation imports **runtime bridge only** (not the compatibility barrel). The package root (`import 'formspec-engine'`) still **re-exports `fel-api`**, which composes **`fel-runtime`** + **`fel-tools`** (both bridges), so a full **`index`** load still parses tools glue. Use **`formspec-engine/fel-runtime`** (and **`/fel-tools`** only where needed) to avoid that — e.g. **`formspec-core`** does. For embedders that only need startup + runtime WASM, import the subpath:

```ts
import { initFormspecEngine, isFormspecEngineInitialized } from 'formspec-engine/init-formspec-engine';
```

**Render / `<formspec-render>` surface:** import **`formspec-engine/render`** for **`createFormEngine`**, **`FormEngine`**, **`IFormEngine`**, response helpers, and inits — same runtime WASM path as above, **without** the FEL tooling facade (`fel-api`) or static tools bridge. `formspec-webcomponent` uses this subpath.

(`package.json` **`exports`** exposes `./init-formspec-engine`, `./render`, **`./fel-runtime`** (path + `analyzeFEL` / `evaluateDefinition` / runtime WASM only), and **`./fel-tools`** (lint, registry, tokenize, rewrites, `initFormspecEngineTools`, etc.). **`formspec-core`** imports **`fel-runtime`** / **`fel-tools`** so handlers that only need path helpers do not pull tools glue through the main package entry.)

Run `npm run build` in this package (or the monorepo root) to produce `wasm-pkg-runtime/` and `wasm-pkg-tools/`.

**Size profiling:** After `npm run build:wasm`, run **`npm run profile:twiggy`** for **`twiggy`** on both `.wasm` files (`top`, `--retained`, **`diff`** runtime→tools, `monos`, `garbage`). Complements **`cargo bloat`** on `formspec-wasm` proxy bins (crate names on host vs real wasm mass). Monorepo root: **`npm run wasm:twiggy`**. See **`thoughts/reviews/2026-03-23-wasm-split-baseline.md`**.

**Git / npm publish:** these directories are **not** root-gitignored (so `npm pack` / `npm publish` can include them per `package.json` `files`). `wasm-pack` writes a pkg-local `.gitignore` containing `*`; the build scripts **delete** that file so npm does not skip the WASM tree. **Do not commit** `wasm-pkg-runtime/` or `wasm-pkg-tools/` — keep them untracked build outputs. `prepack` runs `npm run build` before pack.

---

## Tests

Run with Node.js built-in test runner:

```bash
npm test          # build + init-entry grep gate + unit tests + runtime/tools isolation checks
npm run test:unit # test only (requires prior build; initializes runtime + tools WASM)
npm run test:init-entry-runtime-only # grep dist/init-formspec-engine.js (no tools wasm path)
npm run test:render-entry-runtime-only # grep dist/engine-render-entry.js (no fel facade / tools bridge)
npm run test:fel-runtime-entry-only # grep dist/fel/fel-api-runtime.js (no tools bridge)
npm run test:wasm-runtime-isolation # runtime-only init (no global setup)
```

20 test files in `tests/` covering: bind behaviors, bind defaults and expression context, definition assembly (sync/async), FEL path rewriting, shape composition and timing, repeat lifecycle, response pruning, remote options, runtime diagnostics, replay, and runtime mapping.

### Response instance evidence

For Definitions that read other Responses, pass the host's available deliveries
to `FormEngine` as `responseInstanceResolutions`, keyed by instance name. The
engine evaluates with those values and includes their `resolvedInstances`
evidence in the signing snapshot. Missing, stale, or inconsistent deliveries
block signing. Draft saves can continue while a read is unavailable.

### Attach evidence after whole-Response signing

Call `getResponse({ id: stableResponseId, profile: 'on-submit' })` once, then confirm
`snapshot.status === 'completed'`. Retain that JSON snapshot while the signing provider
completes its ceremony. Then call
`attachAuthoredSignature(snapshot, evidence)` from `@formspec-org/engine` (also
available from `/render`). The public `AuthoredSignatureInput` type describes the
provider input; its `signedAt` must equal `signedPayload.signedAt`.

The helper returns independent nested objects, appends the normalized signature,
and preserves every other Response field, including `authored`, IDs, locale,
issuer, data and Definition pins. Existing signatures remain unchanged. It rejects
incomplete required evidence, refused consent, duplicate signature IDs, mismatched
pins/intent/time and section-signature input. Pass a valid completed JSON Response;
validate the resulting document against the Response schema when required.

This helper does not verify signature bytes, claimed digests, identity assurance
or receipts. The provider and receiving verifier own those checks. It does not
call `getResponse()` again or read a clock. Do not regenerate the signed snapshot.

### Static retained Response wording

`@formspec-org/engine/static-presentation` exports `createStaticResponseMetadataReader({ definition, response, locale })`. Supply host-qualified original parsed artifacts. The reader fits Surface's `ResponseFieldMetadataReader`; call the public Surface `captureResponseFieldMetadata` to capture present group/field paths and options. The entry imports no Engine, evaluator, WASM bridge or network loader.

The supported subset requires an exact recorded base-language Locale with matching target, version and optional URL, no fallback declaration, and context-independent Item wording. It reuses the same maintained label and option-label cascades as the live FieldViewModel. It refuses context alternatives, regional/fallback Locales, interpolation-looking selected strings, unresolved fragments, remote/dynamic options and missing named option sets. Named static option sets take precedence over Item options. Generic inline-only mode requires explicit `locale: null` and no `response.displayedLocale`; a consumer may require recorded Locale and refuse that mode.

Original byte/hash qualification, historical artifact association, case access and provenance remain host responsibilities. The reader snapshots supplied artifacts and creates no evidence receipt or authority. Previously captured original metadata is necessary for unsupported wording. A retained regional Locale cannot be replaced by another language to make this reader succeed.
