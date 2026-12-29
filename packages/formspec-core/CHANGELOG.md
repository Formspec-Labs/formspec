# @formspec-org/core

## 3.0.2

### Patch Changes

- Updated dependencies [03bc0c0]
  - @formspec-org/engine@3.0.2
  - @formspec-org/app-graph@3.0.2

## 3.0.1

### Patch Changes

- 9dc252e: <!-- tier: foundation -->

  Replace the browser `RegExp` host bridge in runtime WASM with linear-time `regex-lite` across native and WebAssembly (ReDoS-safe, identical ASCII `\d`/`\w` semantics, +17.6 KiB gzip), rewrite the `x-formspec-ssn` registry pattern without lookahead, and remove the dead `fel-tools` dynamic import in `SurfaceSlot` so `@formspec-org/surface-react` and `@formspec-org/surface-react/core` bundles no longer emit the 4.66 MiB tools WASM.

- Updated dependencies [9dc252e]
  - @formspec-org/engine@3.0.1
  - @formspec-org/app-graph@3.0.1

## 3.0.0

### Minor Changes

- 307b20d: <!-- tier: foundation -->

  Breaking: native evaluation now rejects choice and multiChoice values outside named option sets and reports `prePopulate.editable: false` fields as readonly, including through FEL `readonly()`. FormEngine retains the authored Definition: `getDefinition()` and `engine.definition` no longer carry resolved `options` for `optionSet` fields; read them through `getOptions(path)` or `optionSignals`. FormEngine uses evaluator readonly results directly.

- 49c104a: <!-- tier: foundation -->

  Breaking: native, WASM, and Python evaluation omit `source` on `MIN_REPEAT` and `MAX_REPEAT` findings, matching the validation-result schema. Rust `ValidationResult.source` is now optional. FormEngine passes evaluator results through without rewriting cardinality findings.

- 2662067: <!-- tier: foundation -->

  Breaking: `getFELDependencies(expression)` returns a structured result. Use `.fields` for form field paths and `.instanceReads` for paths grouped by secondary instance. With the engine tools initialized, `getDefinitionInstanceReads(definition)` also includes creation-time reads from `seedFrom` and `prePopulate`.

  Definition lint reports unresolved FEL names, reads outside an instance's declared schema, malformed interpolations, duplicate Shape ids, and warning answer modes on non-warning Shapes.

- bfaae25: <!-- tier: foundation -->

  Breaking: `project.diagnose()` now lints every exported project document through `@formspec-org/app-graph` and the stack linter (`lintDocument`), returning `{ diagnostics: AppGraphDiagnostic[], counts }` instead of the four legacy buckets (`structural`, `expressions`, `extensions`, `consistency`), and throws when tools WASM is uninitialised. Removed `dependencyGraph()`, `DependencyGraph`, and `ProjectOptions.schemaValidator`. Severity changes: a stale mapping `sourcePath` is now lint error `E1110` (blocking merges and Studio publish) and a malformed component `when` expression is now lint error `E400`.

- 2cb3f74: <!-- tier: foundation -->

  Breaking: Rebuild rejects Definitions that traverse a repeatable group without a subscript. The `UNSUBSCRIPTED_REPEAT_REFERENCE` definition error names the authored expression, including when the repeat has zero rows. Use the sibling key for the current row or `[*]` for all rows.

- d02f0af: <!-- tier: foundation -->

  Breaking: Formspec lint reports E304 for field paths that continue through a repeatable group without a subscript. Use `$amount` or `@current.amount` for a sibling in the current row, `$rows[1].amount` for one explicit row, and `$rows[*].amount` for all rows.

- 9e50ff3: <!-- tier: foundation -->

  Breaking: Untouched fields are null in editing signals and absent from Response data. Validations comparing a field to `""` no longer fire on untouched fields. Use `responseData` to prefill a new Response and `savedResponseData` to resume. `loadResponseData` replaces current data. Resume applies no padding or creation values, and added repeat rows receive no relative prefill. Prefill and saved values retain their input types, so a string supplied for a numeric field reports `TYPE_MISMATCH`. Creation waits for URL-fetched sources before applying their `seedFrom` and `prePopulate` values.

- b0b7393: <!-- tier: foundation -->

  Breaking: FEL expressions at repeat sites use the same scope in evaluation and ad-hoc reads. A sibling key reads the current row, `[*]` reads the whole collection, and scoped variables evaluate per row. The engine removes `wasmPrepareFelExpression`. Pass authored FEL directly to the evaluator.

  `compileExpression` and `{{…}}` expressions in labels and hints now bind bare `$` to the item (Core §3.2.1).

- 624fafb: <!-- tier: foundation -->

  Breaking: FormEngine recomputes calculated values and drops answers that become non-relevant after other answers are pruned when preparing submit data. The submit report uses the final evaluator findings as-is and includes relevant external findings. APIs that request the submit profile can throw “Submit evaluation did not converge on stable Response data”.

- c991aab: <!-- tier: foundation -->

  Breaking changes to `valid()` follow Core §3.5.9. Each read uses the same evaluation's required, type, cardinality, constraint and Shape errors on the referenced item. Recalculate and Revalidate repeat until those reads settle. A field hidden through `valid()` produces no findings. An evaluation that cannot settle is refused with `CIRCULAR_DEPENDENCY`. External and explanation errors still block filing. The browser editing snapshot carries the settled paths in `invalidPaths`.

  Model item property queries require a `$path` field reference. Inside a repeat row, use `$x` to name the current row's field. Rebuild refuses other argument forms with `MIP_ARGUMENT_NOT_FIELD`. Host expressions report the argument error, and interpolation preserves the affected placeholder. The `previousValidations` evaluation context is removed.

### Patch Changes

- 6e3468f: <!-- tier: foundation -->

  Assemble Group `$ref` inclusions with a host-supplied resolver before evaluating
  or validating the Definition. An unassembled Group now produces an error at
  its authored reference.

- Updated dependencies [bc35e3d]
- Updated dependencies [e190c49]
- Updated dependencies [e190c49]
- Updated dependencies [7566f80]
- Updated dependencies [6e3468f]
- Updated dependencies [307b20d]
- Updated dependencies [49c104a]
- Updated dependencies [3f7c97d]
- Updated dependencies [2662067]
- Updated dependencies [fd6b019]
- Updated dependencies [a097e0d]
- Updated dependencies [a8e3230]
- Updated dependencies [7cd6df7]
- Updated dependencies [226b1d3]
- Updated dependencies [582f4b7]
- Updated dependencies [96331a0]
- Updated dependencies [37c2c94]
- Updated dependencies [77182ed]
- Updated dependencies [bfda53a]
- Updated dependencies [3a61bc2]
- Updated dependencies [c9ed6d8]
- Updated dependencies [ff94b5f]
- Updated dependencies [f945d75]
- Updated dependencies [eb9721c]
- Updated dependencies [e25db1a]
- Updated dependencies [b494889]
- Updated dependencies [b494889]
- Updated dependencies [6471622]
- Updated dependencies [7566f80]
- Updated dependencies [96331a0]
- Updated dependencies [2cb3f74]
- Updated dependencies [d02f0af]
- Updated dependencies [b8249fc]
- Updated dependencies [9e50ff3]
- Updated dependencies [b0b7393]
- Updated dependencies [2285933]
- Updated dependencies [9c44160]
- Updated dependencies [9c44160]
- Updated dependencies [f3aa11f]
- Updated dependencies [f3aa11f]
- Updated dependencies [492106c]
- Updated dependencies [624fafb]
- Updated dependencies [fbcd351]
- Updated dependencies [582f4b7]
- Updated dependencies [c991aab]
- Updated dependencies [ceb352e]
- Updated dependencies [ae6af9b]
- Updated dependencies [1cca148]
  - @formspec-org/engine@3.0.0
  - @formspec-org/types@0.3.0
  - @formspec-org/app-graph@3.0.0

## 2.1.0

### Minor Changes

- <!-- tier: foundation -->

  A repeatable group can declare `seedFrom` so a new Response opens with one row per JSON array element from a secondary instance; relative `prePopulate` fills those fields. Host data, including a present empty array, wins. `<formspec-render>` passes constructor `responseData` (hydrate-then-seed); a later saved tree uses `loadResponseData`.

### Patch Changes

- Updated dependencies
- Updated dependencies
  - @formspec-org/engine@2.1.0
  - @formspec-org/types@0.2.1

## 2.0.2

### Patch Changes

- @formspec-org/engine@2.0.2

## 2.0.1

### Patch Changes

- <!-- tier: foundation -->

  The registry refuses `2.0.0` for app-graph and surface — those numbers were used and
  unpublished once, and npm never lets an unpublished number back. The fixed group moves
  to 2.0.1 together so every package still carries one number.

- Updated dependencies
  - @formspec-org/engine@2.0.1

## 2.0.0

### Minor Changes

- 96f5f6d: <!-- tier: foundation -->

  Add production signed-bundle admission, complete vNext AppGraph validation,
  platform-under-tenant Theme layering, target-aware Locale handling, and
  runtime Surface data, action, form, and widget integrations. Add generic
  semantic controls, deterministic preview/test Definition Response delivery,
  and data-only outcome verification.

### Patch Changes

- Updated dependencies [96f5f6d]
- Updated dependencies [96f5f6d]
- Updated dependencies [aa22031]
- Updated dependencies [aa22031]
  - @formspec-org/types@0.2.0
  - @formspec-org/engine@2.0.0
