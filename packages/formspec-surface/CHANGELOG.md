# @formspec-org/surface

## 3.0.2

### Patch Changes

- Updated dependencies [03bc0c0]
  - @formspec-org/engine@3.0.2
  - @formspec-org/app-graph@3.0.2
  - @formspec-org/layout@3.0.2

## 3.0.1

### Patch Changes

- Updated dependencies [9dc252e]
  - @formspec-org/engine@3.0.1
  - @formspec-org/app-graph@3.0.1
  - @formspec-org/layout@3.0.1

## 3.0.0

### Minor Changes

- 3a61bc2: <!-- tier: foundation -->

  Place a filing tracker on every Surface route, and count paired warning follow-ups once. Validate each roster against the subject keys of its target forms. Show each authorized roster member’s form progress and name the members with a confirmed outstanding filing.

- f3aa11f: <!-- tier: foundation -->

  Start a new filing unit from an authored route and resume it at its own address.

- ceb352e: <!-- tier: foundation -->

  Breaking: submit-profile validation now requires current answers for warning
  Shapes authored with confirm, explain or acknowledge mode. The engine exposes
  the current findings and pending edits. Accepted-record review displays the
  explanations retained in the filing.

- 492106c: <!-- tier: foundation -->

  **Breaking**

  - Layout `summarizeFormProgress` requires its explanation-state argument (`ExplanationStateLike | null`), and `ExplanationStateLike` requires `instances` and `groups`, with each group's `shapeIds` and `paths`. Omitting it used to count an answered follow-up again as its warnings.
  - An owed warning explanation or group acknowledgement (Core §5.3.1) is counted once under `toCheck` in every validation profile, and in the new `followUps` count. It is listed in the new summary `followUps`, not in `findings`, and it keeps `form.ready` false; `pageProgressIssue` still reports such a page as `invalid`. A Submit report's explanation errors no longer count under `toFix`.
  - A current group acknowledgement explains only the firings it covers (its code, Shape and path), not every warning that shares its code.

  **Added**

  - Layout `declaresWarningFollowUps`, `readFormProgressFollowUpRows` and `warningAcknowledgementLegend`.
  - React `acknowledgementLink` workspace prop: the Findings margin lists each owed follow-up once and links a group to the control that accepts it.
  - Surface plans a form slot's `draftReviewHref` from the one review route whose binding resolves to it, and reports `SLOT-BINDING-INCOMPLETE` (`draft-review-ambiguous`) when two or more review it. Surface React links Findings to that route, `?acknowledge=<code>`, whose arrival moves focus from the route heading to the group's enabled Accept button.
  - React shows a Submit-timing warning's explanation control beside its field before Submit once the explanation state names it, and a Findings row for an owed explanation lands in that control. The form reads the explanation state once edits pause, and at once for an answer or a Submit; before Submit and while no live warning fires, typing therefore costs no Submit evaluation.
  - Assist reports an owed follow-up: `getProgress().ready` is false, and `formspec.form.nextIncomplete` returns reason `follow-up` (a group acknowledgement belongs to no page).

### Patch Changes

- 2509341: <!-- tier: foundation -->

  Section IDs and titles now follow the authored page or the Heading that names a loose run. Loose content without a section ID stays in authored order within a neighboring section. Flat forms render continuously. Unknown section links open the first section. Authored titles retain their translations and responsive overrides. Theme Items outside page regions share a trailing section with a link based on the first available Item key. If every candidate key is in use, the Items stay at the end of the final Theme page.

  Use `resolvePageSequence` directly for section ownership and progress. The plan now includes the attachments previously applied by `workspaceSections`.

- eb9721c: <!-- tier: foundation -->

  Authoring validation can check module widgets against what the deployment host ships, so a bundle that passes it no longer fails publication's widget resolver.

  - `@formspec-org/app-graph` owns the delivery-contract comparison (`widgetContractMismatchReasons`, `WidgetRuntimeContract`) and adds `hostWidgetContracts` to the validation request. When a caller supplies it, `validateHostWidgetContracts` reports `WIDGET-UNIMPLEMENTED` for a binding the host does not supply and `WIDGET-DELIVERY-CONTRACT-MISMATCH` (with the resolver's reasons, e.g. `registry-entry-version-mismatch`, `rendered-config-inventory-mismatch`, `runtime-contract-missing`) for a Registry entry no shipped variant matches. A widget listed with an empty variant list is shipped without a delivery contract and resolves exactly as the runtime resolver does. `hostWidgetContractSet(modules)` builds the data from a host's widget module variants (widget names plus contracts); `selectHostWidgetContract` and `hostWidgetContractVariants` let a host select from it.
  - `@formspec-org/surface`'s `createWidgetRegistry` now calls that comparison, so runtime and authoring refuse with the same reasons; `WidgetRuntimeContract` types are re-exported from app-graph.
  - `@formspec-org/surface-react` publishes its starter delivery contracts React-free from `./widget-metadata`: `starterWidgetContracts(options)`, `STRUCTURED_PANEL_REGISTRY_ENTRY_VERSIONS`, `ACCEPTED_RESPONSE_REVIEW_REGISTRY_ENTRY_VERSIONS`, and the delivery ids and rendered-config inventories. `starterWidgetModule` delivers exactly that table. `StarterWidgetModuleOptions` is now exported from the package root.

- 7566f80: <!-- tier: foundation -->

  Publication gates lint bundle documents against their loaded companions and prove the rendered-Need trace ran.

  - Add `documentLintValidator`, `AppGraphDocumentLintContext`, and `DOCUMENT_LINT_ORIGIN`. These replace unreleased Locale-only names; they are additions for npm users. `documentLintDiagnostics(lint, handle, context)` supplies the shared mapping for authoring and publication. It preserves all severities, source locations, `suggestedFix`, and `specRef` under origin `x-formspec-lint`.
  - `documentLintValidator(lint)` lints every loaded Definition, Theme, Component, Locale, Screener, Response Actions, Mapping, Ontology, References, and Registry document. It pairs companions by target URL, includes peer Locales for fallback checks, and lints unresolved targets without a paired Definition. Surface and Experience remain excluded until their duplicate rules are reconciled. `bundleComponentDocuments` is never passed; app-graph keeps ownership of bundle Component identity checks.
  - Hosts can pass `resolveMappingSourceContext` to `documentLintValidator` for Mappings that read host metadata alongside Definition data. The engine's `lintDocument` accepts the returned `mappingSourceContext` with its JSON Schema and dotted `dataPath` and checks the original Mapping rules.
  - Breaking: remove `validateThemeTokenRegistry` (released in 2.1.0). The validator and report producers no longer report the unregistered Theme-token warning by default. Hosts receive it only by injecting `documentLintValidator(lintDocument)` into `crossArtifactValidators`. It now arrives as W708 (`THEME-TOKEN-UNREGISTERED`) under origin `x-formspec-lint`, with canonical lint metadata instead of `details.token`, `details.brandToken`, and `details.reason`.
  - `renderedNeedTrace: { mode: 'required' | 'when-declared', digest }` on the validation and producer requests runs the strict rendered-Need trace (Needs spec §10.3) and writes `report.renderedNeedTrace` (`completed` or `not-applicable`). Each covered Definition is bound to its content: url, version, and canonical digest (the injected `digest`, JCS + SHA-256 as Source hashes a Definition), plus the digests of the Locales and Components targeting it. The trace now walks Screener items, options, and binds like a Definition's. Source checks that record for a Need-traced Definition instead of re-running the rule. `runRenderedNeedTrace` exposes the same run.
  - App Manifest 2.5 (`bundleManifest/2.5`) adds the optional `needs` member; each 2.x minor is additive, so every 2.4 rule holds in 2.5 (`appManifestVersionAtLeast`, `APP_MANIFEST_VERSIONS`; the resolver, app-entry, Locale association, and `@formspec-org/surface` entry selection use it). The bundle-export producer pairs the `needs` member's document as Needs evidence and refuses a declared document the bundle does not carry (`APP-GRAPH-NEEDS-REF`).
  - The rendered-Need trace resolves inherited traces within Definitions and Screeners. Trace roots still require direct traces. The validator reports each missing root and each bad anchor once. A direct anchor that repeats the inherited pins produces a `REDUNDANT` warning. The report schema also admits `hostEvidence.needsDocuments[n]` evidence slots.
  - Breaking: `RenderedNeedTraceNode.source` requires `jsonPointer`, and each node requires `effective` with the Need IDs and the sources that supply them. Both `renderedNeedTrace.nodes` and `collectRenderedNeedTraceNodes` expose the effective trace. A `MISSING` diagnostic's `relatedSources` lists the dependent nodes that inherit from the missing root.
  - Add `definitionPublicationReports` to publish each Definition with its own rendered-Need trace from the admitted bundle. The full report remains available for bundle review.

- Updated dependencies [bc35e3d]
- Updated dependencies [e190c49]
- Updated dependencies [e190c49]
- Updated dependencies [7566f80]
- Updated dependencies [6e3468f]
- Updated dependencies [307b20d]
- Updated dependencies [e4cac2a]
- Updated dependencies [49c104a]
- Updated dependencies [3f7c97d]
- Updated dependencies [7a3307c]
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
- Updated dependencies [2509341]
- Updated dependencies [f945d75]
- Updated dependencies [eb9721c]
- Updated dependencies [e25db1a]
- Updated dependencies [b494889]
- Updated dependencies [b494889]
- Updated dependencies [6471622]
- Updated dependencies [1639f33]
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
- Updated dependencies [0974c9f]
- Updated dependencies [dafa76f]
- Updated dependencies [f3aa11f]
- Updated dependencies [f3aa11f]
- Updated dependencies [492106c]
- Updated dependencies [624fafb]
- Updated dependencies [fbcd351]
- Updated dependencies [582f4b7]
- Updated dependencies [c991aab]
- Updated dependencies [ceb352e]
- Updated dependencies [492106c]
- Updated dependencies [ae6af9b]
- Updated dependencies [1cca148]
- Updated dependencies [1cca148]
  - @formspec-org/engine@3.0.0
  - @formspec-org/types@0.3.0
  - @formspec-org/app-graph@3.0.0
  - @formspec-org/layout@3.0.0

## 2.1.0

### Patch Changes

- Updated dependencies
  - @formspec-org/types@0.2.1
  - @formspec-org/app-graph@2.1.0
  - @formspec-org/layout@2.1.0

## 2.0.2

### Patch Changes

- @formspec-org/app-graph@2.0.2
- @formspec-org/layout@2.0.2

## 2.0.1

### Patch Changes

- <!-- tier: foundation -->

  The registry refuses `2.0.0` for app-graph and surface — those numbers were used and
  unpublished once, and npm never lets an unpublished number back. The fixed group moves
  to 2.0.1 together so every package still carries one number.

- Updated dependencies
  - @formspec-org/app-graph@2.0.1
  - @formspec-org/layout@2.0.1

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
  - @formspec-org/app-graph@2.0.0
  - @formspec-org/layout@2.0.0
