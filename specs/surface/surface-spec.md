---
title: Formspec Surface Specification
version: 0.4.0-draft.1
stable_rule_versions:
  rendering.semantic-output: 0.3.0-draft.1
  routing.current-route-state: 0.3.0-draft.1
date: 2026-10-09
depends_on:
  - specs/core/spec.md
  - specs/experience/experience-spec.md
  - specs/component/component-spec.md
  - specs/response-actions/response-actions-spec.md
  - specs/data-sources/data-sources-spec.md
  - specs/registry/extension-registry.md
---

# Formspec Surface Specification v0.4

**Version:** 0.4.0-draft.1
**Date:** 2026-10-09
**Editors:** Formspec Working Group
**Companion to:** Formspec v1.0 -- A JSON-Native Declarative Form Standard

---

## Status of This Document

This document is a draft specification for the ADR 0150 Surface composition
primitive. It defines the semantic rules that are not expressible in
`schemas/surface.schema.json`.

## 1. Introduction

A Surface document names routes inside an app and binds slots on those routes.
Slots compose Definition forms, Experience units, module widgets, static
content, native Screeners, form-status trackers, draft-start controls, and nested route references. Surface is inward composition: it
describes what can be rendered within an app after the app has been selected.
The companion [Surface Shell Specification](surface-shell-spec.md) defines how
a runtime composes, resolves, renders, and diagnoses published Surface
documents.

## 2. Surface Document and Authoring Draft

### Published Surface Document

A published Surface document is the schema-valid artifact with
`$formspecSurface`, `id`, `entry`, and `routes[]`. It is source truth for route
ids, URL-style route paths, slot bindings, embed-route edges, and transition
declarations. It is not source truth for Definition validation, Response Actions
execution, Data Sources, Component tree identity, or fine-grained
authorization.

App Manifest `surfaces[]` entries name published Surface documents by sibling
reference. A Surface document MUST NOT use local fixture paths, filenames, URL
suffix conventions, or implicit sibling discovery as identity.

Component 1.2 documents MAY declare `targetSurfaceRoutes[]` entries that point
at a Surface by URL/version, a route by `routes[].id`, and optionally a slot by
the slot's `id` within that route. Surface provides the route and slot namespace
those external Component claims resolve against. Surface does not list mounted
Components, does not own Component membership, and does not make Component
selection decisions. App Manifest `components[]` names Component documents, and
AppGraphValidator resolves Component route targets, duplicate route claims, and
graph-wide node identity.

### Authoring Surface Draft

A Surface draft is authoring state. It MAY be incomplete while an author adds
routes, slots, and transitions. Draft readers MAY expose route-less,
slot-less, unreachable, or otherwise non-publishable state when they also expose
diagnostics.

`readSurfaceDraft` returns an authoring projection plus `publishable` and
diagnostics. Consumers MUST NOT treat a `readSurfaceDraft` value as a published
Surface document unless `publishable` is true or `exportSurfaceDocument`
succeeds.

`exportSurfaceDocument` is the publication gate. It MUST fail closed while the
draft violates the Surface schema shape or Surface-local publishability rules:
missing entry route, empty route set, duplicate route ids, routes without slots,
duplicate slot ids, unresolved embed-route targets, or unreachable routes. The
exported value is a Surface document; the draft store is not bundled into the
App Manifest and does not become artifact identity.

Cross-artifact checks stay outside this local export gate. Definition,
Experience, Response Actions, module contribution, Component, Data Sources, and
authorization resolution are owned by App Manifest resolution and app-graph
validation.

## 3. Route Graph

### Route Graph Reachability

Every route declared in `routes[]` MUST be reachable from the document's
`entry` route. Processors determine reachability by walking:

- each reachable route's `transitions[].to` target, when the target names a
  route in the same Surface,
- each reachable `embed-route` slot's `binding.routeRef`, when the target names
  a route in the same Surface,
- from Surface 0.3, each reachable native `screener` slot's
  `binding.allowedTargets` entry using `surface:<route-id>`, when it names a
  route in the same Surface, and
- in Surface 0.4, each reachable `draft-start` binding's or `form-status` entry's `routeRef`.
  A band's links participate on every reachable route whose parameters supply
  the entry's `routeParam` references. This walk checks possible destinations. A
  repeated link also depends on an authorized roster delivery at runtime.

A route that is not reached by this walk is invalid and MUST be reported as
`E606` (`SURFACE-ROUTE-UNREACHABLE`). Producers SHOULD either add a transition
from a reachable route, embed the route via an `embed-route` slot, declare an
authored native Screener destination or form-status entry, or remove the unreachable route.

### Route Parameters

A route MAY declare required route parameters in `routes[].params[]`. These
parameters describe values needed to enter the route, not form fields,
authorization rules, or Data Sources payloads.

Each `routes[].params[]` entry has:

| Field | Required | Description |
|---|---|---|
| `name` | yes | Route parameter name. |
| `type` | yes | Closed v0.2 value type. Only `string` is admitted. |
| `description` | no | Human-readable explanation. |
| `example` | no | Example string value. |

When `params[]` is present, `path` MUST contain a simple URI Template marker for
each parameter using `{name}` syntax. Every `{name}` marker in `path` MUST have
a matching `params[]` declaration. Surface v0.2 uses only simple
single-variable markers; it does not admit URI Template operators, exploded
values, matrix parameters, query parameters, optional segments, regex captures,
or colon-prefixed framework syntax as normative parameter syntax. A `path` with
no `{name}` markers and no `params[]` remains an opaque non-empty route path.

Every Surface-local edge into a parameterized route MUST supply all target route
parameters:

- `transitions[].params` supplies parameters for `transitions[].to`;
- `embed-route.binding.params` supplies parameters for `binding.routeRef`.

Parameter-map keys name the target route's declared parameters. Values are
binding names supplied by the host/runtime context after the transition trigger
or embed decision has been admitted. Surface defines the required key
completeness; it does not define how hosts materialize those values, fetch Data
Sources payloads, or authorize access. Missing target parameters are invalid and
MUST be reported as `E610` (`SURFACE-ROUTE-PARAM-MISSING`).

Data Sources `route-params` sources may expose resolved route parameters to
consumers. They do not declare required route parameters and do not satisfy
Surface edge completeness.

### Route Class

A route MAY declare `routeClass`, a closed vocabulary naming **what the route
presents**. It is the Surface's answer to a question the route graph could not
previously express: a certificate route and a form route are otherwise
structurally identical documents.

| `routeClass` | The route presents | Distinguishing rule — why the value exists | Tenant chrome theming |
|---|---|---|---|
| `intake` | Respondent answer capture through a Definition or a native Screener. | The only value that admits tenant chrome theming: admitted here and only here. That sentence is now true of the whole vocabulary — before `operation` flipped to refusing, this spec said it while the enforced rule contradicted it. | **admits** |
| `proof` | An artifact the platform issued that a third party relies on as evidence — receipt, certificate, disclosure. | The artifact is issued by a substrate port and relied on off-platform; its rendered form is part of what is relied on. | refuses |
| `ceremony` | The act of signing or attesting, as it happens. | The signer's preimage **is** the thing signed: the rendering is the evidence, not a view of it. | refuses |
| `verification` | Independent checking of an artifact the platform issued. | Credibility depends on the surface being neither the issuer's nor the tenant's voice. | refuses |
| `attestation` | A claim the platform publishes about itself that a third party relies on — trust center, capability matrix, subprocessor list, data-flow disclosure, status. | The accountable party is the **publisher**, not a port. No port issues the artifact, which is exactly why `proof` cannot absorb it. | refuses |
| `authentication` | A credential exchange binding an actor to an external identity. | The chrome **is** the anti-phishing signal: the appearance is the security control, not a view of one. | refuses |
| `operation` | Operator-facing product UI — dashboards, admin, developer, authoring. | The only value that discharges a classification gate while attaching no claim — a **negative declaration**, "someone looked and found nothing to declare", which is different information from absence, "no one looked". | refuses |

**The vocabulary is closed and non-extensible, and exactly one value admits.**
Values are admitted only if they carry a rule no other value shares;
descriptive convenience is not admission, and this is not a taxonomy of product
areas. There is deliberately no Registry extension seam
([`extension-registry.md`](../registry/extension-registry.md)) on `routeClass`:
rules keyed on these values are stated by the platform, and in a white-label
deployment the host is the tenant — a constraint the constrained party can edit
is not a constraint. Where each value's refusal is pinned, and which pins are
still outstanding, is the pin register in
[ADR 0161](../../../thoughts/adr/0161-route-class-and-rendering-ring-boundary.md)
§5, whose §6.1 carries the closure evidence that corrected `operation` from
admitting to refusing and added `attestation` and `authentication`.

`routeClass` names the route's kind, not a permission. Permissions and other
rules **derive** from it; they are not restated on the route. A Surface author
knows what they just built; they cannot be assumed to know every policy keyed
off it, and a policy that changes must not require editing every document that
predates the change.

`routeClass` is deliberately orthogonal to two other route axes and MUST NOT
absorb them:

- **Access posture** — who may reach the route without authenticating. A `proof`
  route may be bearer-reachable while an `operation` route requires a session
  and a step-up; both are the same `routeClass` value in the other direction.
  Access is a floor, not a partition of routes.
- **Route lifecycle** — preview / stable / deprecated. Any `routeClass` may sit
  at any lifecycle stage.

**Unclassified routes.** `routeClass` is OPTIONAL and has **no default**. An
absent `routeClass` means *unclassified* — nobody has stated what this route is.
Unclassified is a distinct state from `operation`, which is a stated
classification: someone looked at the route and declared it operator-facing
product UI. Processors MUST NOT treat an absent `routeClass` as `operation`.

The two states have opposite **authoring-time refusal postures**, which is the
sharpest reason not to collapse them: `operation` fires `THEME-ROUTE-CLASS`
against a tenant Theme assignment, while an unclassified route cannot fire a
rule keyed on a class it does not state. The document therefore remains valid
and publishable. At runtime, the shell separately refuses tenant theming on an
unclassified route because silence does not grant theme authority
([surface-shell-spec](surface-shell-spec.md) §4.3). The distinction is also
load-bearing forward — because *stated* and *unstated* stay distinguishable, a
future conformance level, publication gate, or host policy can require
classification without a schema change. A schema `default` would have collapsed
the two states permanently.

A Surface whose routes are unclassified is publishable and conformance-coherent.
It is not *trust-classified*: a host that relies on a `routeClass`-keyed
guarantee SHOULD require the routes it depends on to state a class, because a
guarantee cannot be derived from silence.

**Rules keyed on route class are cross-artifact, and they live on the consuming
artifact's spec, not here.** Surface states what a route is; it does not carry
the rules. The first is theme authority — a tenant Theme token assignment MUST
NOT land on a widget bound to a route whose class is anything other than
`intake` ([`ui-graph-policy-spec.md`](../app-graph/ui-graph-policy-spec.md)
§5.7, `THEME-ROUTE-CLASS`). `routeClass` sits on Surface, which the platform
ships, rather than on UI Graph Policy, which in a white-label deployment the
tenant authors: a constraint the constrained party can edit is not a constraint.

### Route Navigation

A route MAY declare `navigation` to state whether and how it appears in shell
navigation. Navigation does not change addressability, route matching,
reachability, transitions, authorization, or entry selection.

- `visible: false` omits the route from navigation. The route remains
  addressable and may remain a transition target.
- `scope` names the route's navigation context. A binding shows only visible
  entries whose scope equals the matched active route's scope. Omitting
  `scope` assigns the semantic scope `default`; processors do not need to
  materialize that value in the document.
- `label` supplies the person-facing navigation label. When absent, a binding
  uses `route.title`, then `route.id`.
- `order` sorts visible routes within one Surface. Lower values appear first.
  Equal or absent values preserve route declaration order; routes with an
  explicit order precede routes without one.
- Omitting `navigation` preserves the v0.2 default: the route appears using its
  title or id in the `default` scope.

A binding MUST preserve Surface grouping and per-Surface route order after it
filters entries by the active scope. If that scope has no visible entries, the
binding MUST render no route-navigation landmark. When route resolution yields
no active route, the binding retains the legacy `default` navigation scope.

A binding MUST evaluate parameter completeness and collision refusal only for
routes it will expose in navigation. A hidden parameterized route with no
current parameter values is not a broken navigation item because no navigation
item exists.

### Strict rendered-Need trace profile

Surface's baseline schema permits generation metadata without requiring a
Needs document. A processor that activates the strict rendered-Need trace
profile MUST pair one or more Needs 1.0 documents and MUST reject every normal
product-rendering node without its own canonical
`x-generation.anchors[]` value in the form `need:<id>@<revision>`.

For Surface, the checked nodes are each route, authored `navigation` object,
slot, `static-content` binding, transition, named `dataBindings` entry, and
named `actionBindings` entry. The binding trace explains the literal heading,
text, image, alternative text, divider, runtime-data choice, or action mapping
independently of the slot container and title. A standard structured widget
additionally checks its panel root, every block, every authored field or table
column, and every action presentation. Every loaded Data Sources `sources[]`
entry is also one checked node. A form-status slot, its binding, each group, and each entry require direct anchors. Parent, slot, catalog, source, widget-config,
and Response Action metadata do not authorize a related untraced node.

Preview scenarios remain outside `AppGraphContext` because they are not App
Manifest members. When a caller pairs one with this strict profile, the
scenario root `x-generation` directly explains `initialPath` and
`defaultProfile`. If `routeParams` exists, the sibling
`routeParamsGeneration` directly explains the parameter map as one structured
node, not one node per key. Every profile source outcome and every default or
action-specific outcome is one separately checked node with its own
`x-generation` Need anchor. A source outcome is the semantic unit; validators
MUST NOT create additional trace nodes for rows, cells, or nested members of
its `value`. Optional profile `filings[]` and `drafts[]` fixture entries that
carry `x-generation` are likewise checked as one semantic node each without
inspecting nested answer values.

Each anchor MUST resolve unambiguously to a Need whose status is `adopted`, and
MUST pin that Need's current revision. Missing, unresolved, non-adopted, and
stale links are separate blocking findings.

Bindings SHOULD expose the validated anchors as inert DOM review metadata on
the element that renders the node. DOM metadata is evidence for inspection; it
does not replace graph validation and MUST NOT grant authorization.

**Normative rule `rendering.semantic-output`.** A renderer that exposes a
portable semantic-output observation MAY publish only a node it actually
rendered in its current commit. It MUST identify that node by its qualified
owning document, digest, render-instance identity, and stable review identity.
The Surface shell MUST assign each publisher the exact `routeId/slotId`
subject prefix it owns. The publisher MUST reject every declaration outside
that exact subject or its descendants.
The observation has `rendered: true` and MAY report operability or semantic
value only when the renderer produced that fact. Absence and ambiguous
publishers produce no observation; a renderer MUST NOT infer `rendered: false`
from configuration or missing output. An adapter MUST NOT derive the
observation from product-specific DOM selectors, visible copy, or document
position.

## 4. Slot Bindings

### Slot Binding Validity

An `embed-route` slot's `binding.routeRef` MUST name a route declared in the
same Surface document's `routes[]` array. A missing route target is invalid and
MUST be reported as `E607` (`SURFACE-SLOT-BINDING-UNRESOLVED`).
If the target route declares `params[]`, `binding.params` MUST supply every
declared target parameter per §3 Route Parameters.

Component `targetSurfaceRoutes[].slot`, when present, names a slot `id` on the
target route. That external target does not change the slot's `slotType`, typed
`binding`, renderer hint, or Surface-local E607 behavior.

Cross-document slot bindings, such as `definition-form.binding.definitionRef`
and `experience-unit.binding.unitRef`, are resolved by the app/bundle graph and
are outside this Surface-local rule.

### Experience-unit boundary and interactive workflow slots (v0.4)

An `experience-unit` slot links a route to Experience task intent and review
rationale. It MUST NOT synthesize controls, widgets, forms, or layout from
Experience `itemRefs`, `conceptRefs`, or `actionRefs`
([Experience §1.4.1](../experience/experience-spec.md#141-conformance-prohibitions)).

Surface 0.4 adds optional `role` and `implementedBy` fields on
`experience-unit.binding` so authors cannot leave an intended interactive
workflow as a silent null-rendered placeholder:

- `role`: OPTIONAL closed enum `"rationale" | "interactive-workflow"`.
  - `"rationale"` (or omitted when the referenced Experience unit carries no
    unbound `actionRefs`) marks the slot as passive authoring/review metadata.
    Customer renderers emit no DOM for it.
  - `"interactive-workflow"` marks the slot as anchoring an interactive
    workflow that MUST be rendered by one or more explicit sibling interactive
    slots on the same route.
- `implementedBy`: REQUIRED when `role` is `"interactive-workflow"` and
  FORBIDDEN otherwise. A non-empty, unique array of sibling `slots[].id` values
  on the same route. Every referenced slot MUST resolve to an interactive slot
  type (`module-widget`, `definition-form`, `draft-start`, `screener`,
  `form-status`, or an `embed-route` whose embedded route transitively contains
  at least one interactive slot) and MUST NOT name itself, another
  `experience-unit`, or `static-content`.

Surface 0.2 and 0.3 MUST refuse `role` and `implementedBy` on `experience-unit`
bindings.

App-graph validation MUST fail closed with
`APP-GRAPH-SURFACE-EXPERIENCE-UNIT-WORKFLOW-UNBOUND` when:

1. An `experience-unit` slot declares `role: "interactive-workflow"` and
   `implementedBy` is missing, empty, references a missing slot, or references
   a non-interactive slot (including an `embed-route` that resolves to no
   interactive slot).
2. An `experience-unit` slot (whether `role` is `"interactive-workflow"` or
   omitted) resolves to an Experience unit declaring `actionRefs[]` whose
   resolved Response Action id is not bound on that route. An action id counts
   as bound on the route when:
   - a `module-widget` slot (directly or transitively via `embed-route`) maps
     one of its `actionBindings[*].actionRef` entries to that exact action id;
     or
   - the action is response-scoped and a `definition-form` slot (directly or
     transitively via `embed-route`) mounts the action's exact
     `targetDefinition.url`.
   When `role` is `"interactive-workflow"`, every resolved `actionRef.id` on
   the unit MUST be bound by at least one slot named in `implementedBy`
   (directly or transitively via a referenced `embed-route`).

Authoring facades MUST refuse removing a route slot or changing its `slotType`
away from an interactive slot type while a surviving `experience-unit` slot's
`implementedBy` still references it. At runtime, if an unbound interactive
`experience-unit` slot reaches route planning, the Surface Shell MUST report
`EXPERIENCE-UNIT-WORKFLOW-UNBOUND` and render an explicit unavailable state
instead of silently returning `null` ([Surface Shell §3.2](surface-shell-spec.md#32-experience-unit)).

### Form-status binding

Surface 0.4 adds `form-status`. An optional `binding.placement: "band"` places
the tracker above the route content on every page of the declaring Surface.
Omission retains inline placement. Each band appears once, including on its
declaring route and pages that embed it. The declaring route MUST declare each
referenced `routeParam`. A band takes the value from the active route. If that
value is unavailable, the destination is unavailable. The closed binding contains ordered
`groups[]`. Each group has an `id` unique within the slot, a `label`, and
ordered `forms[]`. Each entry has `routeRef`, `slotRef`, and an optional
authored `hint`. Both references MUST resolve exactly once within this Surface,
and the slot MUST be a `definition-form`.

Without `subject` predicates, an entry's `params` MUST supply every parameter
name declared by the target route. Each source selects an explicit string in
`{value}` or a named parameter of the current route in `{routeParam}` (or
`{rowField}` inside a `repeat` group). When a target Definition-form slot binds
non-empty `subjectKeys` and the declaring route does not carry every target
subject key directly (for example a year-scoped overview `/years/{year}` linking
to a period plan `/plans/{start_year}/{end_year}`), an entry MAY declare
non-empty `subject[]` predicates `{key, op, from, offset?}` over keys declared
by the target Definition `subject`. Operators are the closed Core set
`eq | le | ge`; `le`, `ge`, and I-JSON safe-integer `offset` apply only to `integer`
subject keys, while `eq` preserves the declared key type (`string` or
`integer`). Each subject key not supplied in `params` MUST map through
`subjectKeys` to a distinct parameter on the target route, no key may be bound
in both `params` and `subject[]`, and `params` MUST still supply any remaining
non-subject parameters of the target route. An embedded tracker uses the
parameters admitted for its enclosing authored route. A group represents one
subject. Its subject-keyed forms MUST agree on the subject type and sources
or predicates of its typed keys. A preview group may consist entirely of forms without authored subjects.

A group MAY declare `repeat` with an exact Data Sources `catalogRef` and
`sourceRef`, a string `labelField`, and an authored `waitingLabel`. The
delivered value is an array of records, or an object whose `rowsField`
names that array. The source schema MUST declare the label and every consumed
field. In a repeated group a parameter MAY take a string or integer from
`{rowField}`. Every form MUST bind at least one row field through its
`subjectKeys`. Preserve delivery order. Each member MUST resolve to a
distinct subject and all its forms MUST resolve to that subject. The repeat
declaration requires its own direct Need anchor under strict trace validation.
For a direct draft delivery, resolve an empty-key producer as the scoped
singleton. A producer with named subject keys requires exactly one matching
Definition-form on the declaring route. Its existing `subjectKeys` supplies
the producer identity. A catalog selection may instead bind route parameters
through the Data Sources selection declaration.

Processors MUST refuse unresolved or ambiguous targets and duplicate resolved
route, slot, and parameter tuples within a tracker. Authoring tools MUST refuse
removing a referenced route or slot, or changing a referenced slot's type away
from `definition-form`, while a surviving entry still refers to it.

### Start a draft with store-assigned keys

In Surface 0.4, a `draft-start` slot declares a visible `label` and a
`routeRef` and `slotRef` naming exactly one local Definition-form slot.
The destination form's `subjectKeys` supplies the key-to-parameter mapping.
At least one declared key MUST be minted. Each minted key MUST have its own
destination parameter. The source route MUST supply every remaining destination
parameter by name, and MUST omit the minted parameters.

An explicit activation requests creation from the draft store under the supplied
parents. Rendering or visiting the source route MUST NOT create a draft. The
store applies Core §4.1 and §4.4.1, retains the initialized draft and its pins,
and returns the complete subject. Retrying one activation MUST reuse its attempt
identifier. The shell MUST verify the returned type and parents, fill only the
minted parameters and resolve the resulting URL back to the declared route
before navigating. On refusal it stays on the source route. A later visit to
the keyed route resumes the initialized draft and applies initial data until
an edited snapshot exists.

### Definition-form initial data

A `definition-form` binding MAY declare:

```json
{
  "definitionRef": "https://example.gov/definitions/profile",
  "initialData": {
    "catalogRef": "https://example.gov/data-sources/profiles",
    "sourceRef": "response:profile",
    "mappingRef": "profileRecord"
  }
}
```

`catalogRef` MUST exactly match one App Manifest `dataSources[].url`, and
`sourceRef` MUST exactly match one source id in that catalog. The source
identity is the pair `(catalogRef, sourceRef)`; catalog order, filenames,
Definition URLs, and unqualified source ids are not fallbacks.

`mappingRef` MUST be omitted when the delivered source value already has the
bound Definition's `Response.data` shape. It MAY be present only when that
value needs transformation, and then MUST exactly match one App Manifest
`mappings[].handle` whose Mapping document targets the bound Definition and
whose `definitionVersion` admits the bound Definition version, and admits
reverse execution. Mapping rules, field maps, and literal initial data MUST NOT
be inlined in the Surface binding. A direct `definition-response` binding
consumes the delivered data value defined in Data Sources §4.2. It MUST
produce one object shaped as the bound Definition's `Response.data` after any
Mapping. A successful empty selection supplies no prefill. Response read
evidence and revision metadata stay outside the form fields.

### Definition-form subject keys

A `definition-form` slot binds the subject with `subjectKeys`. Each
property names a key in the bound Definition's `subject.keys` and each value
names a parameter in the containing route's `params[]`. The example binds
two keys on the route `/periods/{period}/orgs/{orgId}`.

```json
{
  "definitionRef": "https://example.org/definitions/annual-report",
  "subjectKeys": { "period": "period", "orgId": "orgId" }
}
```

AppGraphValidator MUST check every loaded version of the bound Definition.
For each version, every declared subject key MUST have a binding, every
binding key MUST exist in the subject declaration, and every bound parameter
MUST be declared on the containing route. A nonempty key set requires
`subjectKeys`. A per-scope
singleton has an empty key set and may omit the map or declare `{}`. A
Definition without a subject declaration MUST omit `subjectKeys`.

Route parameter values remain strings. When the Definition declares a
`string` key, use the resolved parameter as-is. For an `integer` key, require
the canonical decimal spelling `0` or `-?[1-9][0-9]*` and use exact base-10
conversion. For example, reject `02026` and `+2026` so each subject has one
URL spelling for its integer keys. A missing or malformed value, or
an integer outside the Internet JSON (I-JSON) range ±(2^53−1), MUST make the
binding unavailable before draft lookup. Pass the typed keys to the server's
authorized find-or-create operation. The server determines the subject
identity and applies access policy. See [Core §2.1.6](../core/spec.md#subject-identity)
and [ADR 0172 §11 item 9](../../../thoughts/adr/0172-subject-keyed-response-selection.md#11-amendments).

A draft-review route MUST declare the same subject parameters as the form
route and resolve them for the same Definition using the target form slot's
`subjectKeys` and the typed conversion above. Missing or mismatched parameters
MUST make review unavailable before any draft read. The runtime MUST authorize
the resolved subject before reading its draft. An absent or denied draft MUST
make review unavailable. A denial MUST conceal existence and version information.
[ADR 0175 §4.4](../../../thoughts/adr/0175-surface-multi-form-status-and-workspace.md#44-one-runtime-draft-writer-and-two-adapters).

### Static-content image alternative text

A `static-content` binding with `kind: "image"` MUST carry `alt`. The value is
authored alternative text. An empty string explicitly marks the image as
decorative. Every other static-content kind MUST omit `alt`.

Processors MUST preserve `alt` exactly when they pass it to a rendering binding.
They MUST NOT replace or supplement it with `slot.title`, `binding.content`, a
URL segment, a filename, or host copy. Malformed runtime input that reaches a
processor without the required image `alt` makes the slot unavailable and
produces a diagnostic; it does not activate a fallback naming rule.

### Module-contributed Slot bindings (E603 admission rule)

When a slot binds via `slotType: "module-widget"`, the binding's `moduleId`
MUST appear in the enclosing document's `modules[]` declaration. Lint code
E603 (`MODULE-ENUM-UNRESOLVED`) walks the substrate for `^x-`-prefixed
values that resolve against module `contributes[]`.

The same rule applies to Experience documents using module-contributed
UnitKind values (e.g. `unit.kind: "x-formspec-presentation-gallery"`): the
declared module's `contributes[]` array MUST include the doc-level value
verbatim. **Convention:** module-contributed Registry entry names for
`^x-` doc-level values are EQUAL TO the doc-level value (no bucket infixes
like `-kind-`); this is the structural-correctness requirement for E603
admission. Bucket infixes (e.g. `-slot-type-`, `-widget-`) are only used
for Registry entry names that are NOT consumed as `^x-` doc-level values
(`slot-type` contributions are looked up by `slotShape.kindValue` not
entry-name; `widget` contributions are looked up by `widgetShape.widgetName`).

### Module-widget configuration, data, and actions

A module widget has three separate authored channels:

| Channel | Registry declaration | Surface binding | Purpose |
|---|---|---|---|
| Configuration | `widgetShape.props` | `binding.config` | Static authored configuration. |
| Runtime data | `widgetShape.dataInputs[]` | `binding.dataBindings` or `binding.draftReview` | Qualified Data Sources values or the committed draft inputs described below. |
| Action events | `widgetShape.actionOutputs[]` | `binding.actionBindings` | Named events delegated to Response Actions. |

Processors MUST NOT treat `config` as runtime data. A widget-name switch, inline
payload, query text, filename discovery, or catalog-order fallback is not a
conforming data binding.

Each `dataBindings` property name MUST exactly match one
`widgetShape.dataInputs[].name` on the resolved widget contribution. Its
`catalogRef` MUST exactly match one App Manifest `dataSources[].url`, and its
`sourceRef` MUST exactly match one `sources[].id` in that catalog. The source
identity is the pair `(catalogRef, sourceRef)`; processors MUST NOT perform
unqualified source lookup.

A `dataBindings` entry MAY declare a typed `producer` object
(`{ routeRef, definitionRef, actionRef, relation?, x-generation? }`) identifying
the upstream route in the same Surface, its mounted Definition URL, and the
response-scoped Response Action whose effect produces the delivered input. For
delivery contract `@formspec-org/surface-react/SigningCeremony@0.1`, the `draft`
data binding MUST declare `producer`. App-graph validation MUST resolve
`producer.routeRef` to exactly one route in the same Surface, prove that
`producer.definitionRef` resolves to a manifested, loaded Definition mounted on
that route (directly or via `embed-route`), resolve `producer.actionRef` to
exactly one loaded response-scoped Response Action targeting that Definition in
that route's context, and require that the Action's own referenced
`serviceRequest` effects declare exactly one signing operation, `prepare`
([Response Actions §6.6](../response-actions/response-actions-spec.md#66-service-requests)).
An unrelated `operation: "prepare"` request elsewhere in the catalog MUST NOT
satisfy the binding. When `producer.definitionRef` differs from the ceremony's
downstream signing Definition, `producer.relation` MUST declare
`{ kind: "mapping", mappingRef }` resolving to an App Manifest Mapping that
connects the upstream and downstream Definitions; otherwise validation fails
with `E612`. When Prepare succeeds, the host MUST relate its returned committed
draft identity (`draft_id`), committed unsigned revision (`draft_version`), and
committed canonical Response digest (`responseHash`) directly to the delivered
`draft` input (`{ id, version, responseHash }`) and preserve optimistic draft
revision fences across Sign and Submit.

App-graph validation MUST prove that the input is declared, the catalog is
manifested, the source exists, and the source's availability covers the exact
use. An availability selector at app, exact Surface, exact route, exact slot, or
matching module level may cover the widget. Definition-only availability does
not cover a module widget. Data Sources 1.0 remains authoritative for payload
schema, runtime authorization, delivery, failure, cache, stale-data, and
provenance rules.

In Surface 0.4, `draftReview` explicitly supplies the `definition`, `response`,
and `presentation` inputs of the `@formspec-org/surface-react/ResponseReview@0.1`
delivery contract. The binding names an exact Definition form slot in the same
Surface through `routeRef` and `slotRef`. The review route MUST declare and
address the same parameters used by the form slot's `subjectKeys`. An optional
`x-generation` records the binding's direct Need trace. This binding owns all
three inputs and is mutually exclusive with `dataBindings`. The [Surface
Shell](surface-shell-spec.md) defines how the shell reads the committed draft,
derives the presentation from the Definition and active Locale, and preserves
exact numeric, percentage, and monetary precision across review phases
(`draft-review`, `before-sign`, `before-submit`, and `accepted-record`).

A module widget that selects Responses by subject keys MUST use catalog
`from.routeParam` predicates with the active route parameters. The runtime
passes those parameters to the loader. A `definition-form` slot can also
supply its resolved consuming subject for `from.subject` predicates.

At runtime, the widget receives one read-only object keyed by declared input
name. An unbound optional input is absent. A required input that is unbound,
unauthorized, unavailable, failed, or payload-invalid makes the widget
unavailable and produces a diagnostic. The host MUST NOT synthesize a value.

Each `actionBindings` property name MUST exactly match one
`widgetShape.actionOutputs[].name` on the resolved widget contribution. Its
`actionRef` MUST exactly match one loaded Response Actions `actions[].id`. An
output name is an event the widget may emit; it is not an action id, route id,
Response Actions intent, or generic host command. App-graph validation MUST
reject an undeclared output, unresolved action, duplicate mapping, or ambiguous
transition target.

An app-scoped action binding MUST omit `responseInput`. A response-scoped action
binding MUST declare `responseInput`, naming exactly one required Registry data
input with an admitted qualified `dataBindings` source. That source MUST declare
`schema: {"$ref":"https://formspec.org/schemas/response/1.0"}` directly; aliases,
fragments, inline lookalikes and schema composition do not establish this subject.
The action's `targetDefinition` MUST resolve to exactly one loaded Definition
whose actual version satisfies the target's compatibility range.

After qualified authorization and loading, the shell MUST capture the entire
Response as detached immutable JSON before exposing data to the widget, validate
that captured Response and its exact Definition URL/version pins, and pass it
with the resolved Definition and qualified source identity separately to the
action executor. Widget-selected action input MUST NOT replace this subject.
The resolved action selects validation and persistence policy; a generic Response
input MAY carry a draft Response. The host MUST check current actor authority and
persisted revision before durable dispatch. Schema validity and source admission
alone do not prove those facts.

Coalescing and durable replay MUST include the qualified source, resolved
Definition/action context and the entire immutable Response snapshot in the
logical delivery identity. A changed Response MUST NOT reuse an earlier outcome
even when widget-selected input is unchanged. Retry preserves the admitted
snapshot and operation identity. Response-scoped completion retains the
Response Actions validation gate; completion alone is not signature verification.

A widget MAY require a second, explicit activation before emitting an action.
The confirmation UI MUST come from `binding.config`, validate against
`widgetShape.props`, appear in `renderedConfigNodes`, and carry its own Need
trace. Opening or canceling the confirmation MUST NOT emit the action. The
confirm control MUST emit the same admitted output and detached input at most
once per activation. When a widget contract defines confirmation fields and a
declared confirmation lacks any of them or its own Need trace, processors MUST
withhold the action and its semantic output rather than render the action
without confirmation. App-graph validation MUST report that case for every
widget contract whose confirmation fields it knows. Processors MUST NOT use
implicit browser dialogs or product-specific host logic as a substitute for
this structured state.

### Standard domain-neutral workflow widget contracts

To replace unbound `experience-unit` workflow placeholders without introducing
program-specific React components, the starter module-widget contract table
defines four domain-neutral multi-actor workflow delivery contracts (all
consuming qualified Data Sources inputs, static `binding.config`, and
`actionBindings` routed exclusively through `emitAction`):

| Delivery contract | Standard widget names | Required data inputs | Standard action outputs | Fail-closed safety contract |
|---|---|---|---|---|
| `@formspec-org/surface-react/ReviewQueue@0.1` | `ReviewQueue`, `x-review-queue` | `items` | `inspect`, `approve`, `return`, `reopen` | Renders only host-delivered rows; enforces per-action status allowlists, required rationale/comment text before emitting when configured, and structured two-step confirmation when declared. |
| `@formspec-org/surface-react/DesignationConfirmation@0.1` | `DesignationConfirmation`, `x-designation-confirmation` | `designation`, `actor` | `confirm`, `decline` | Displays the authored preimage statement and summary facts; refuses tenant chrome on non-`intake` routes; requires an explicit, initially unchecked attestation acknowledgement before `confirm` can emit; enforces required decline rationale when configured. |
| `@formspec-org/surface-react/EntityClosureGuard@0.1` | `EntityClosureGuard`, `x-entity-closure-guard` | `entity` | `close`, `remove` | Fails closed on missing or invalid `referenceCount`; withholds destructive `remove` whenever `referenceCount > 0` and explains active references; requires a valid ISO calendar `closedOn` date (`YYYY-MM-DD`) and structured two-step confirmation for safe `close`; requires structured two-step confirmation for `remove` only when `referenceCount === 0`. |
| `@formspec-org/surface-react/AuthorizedExport@0.1` | `AuthorizedExport`, `x-authorized-export` | `exportScope` | `export` | Fails closed and withholds export controls whenever `exportScope.authorized !== true`; intersects authored `formats` with host-delivered `availableFormats`; binds host-delivered `subjectId` without user override; refuses unsafe artifact download schemes (admitting only `https:` or `blob:` URLs). |

Hosts advertise shipped workflow widget contracts through `HostWidgetContracts`
(matching `deliveryContractId`, `registryEntryVersion`, and
`renderedConfigNodes`). Every rendered configuration node in each workflow
widget carries its own `x-generation` Need anchor under strict trace
validation.

### Transition trigger semantics

Per `schemas/surface.schema.json:$defs.Transition.trigger`, a transition's
`trigger` is either: (1) a Response Actions action ID resolved against the
bundle's response-actions document, or (2) a closed-core Response Actions intent
value (`submit`, `save-draft`, `autosave`, `review`, `request-evidence` per
`x-formspec-core-actions`).

Surface only declares the navigation trigger. Response Actions remains the sole
executor for preconditions, validation tuple selection, effects, idempotency,
replay, retry, blocking, and terminal state. A router MAY advance a Surface
transition only after the referenced action or closed-core intent has completed
successfully under Response Actions authority.

App-graph validation MUST reject a transition trigger that is neither a loaded
Response Actions `actions[*].id` nor a closed-core Response Actions intent
declared by exactly one loaded Response Actions action. Direct `x-` extension
intent triggers are invalid unless they are also action ids; extension intent
semantics stay inside the Response Actions document. This is a
source-conformance check over the loaded graph; it does not introduce or require
a Runtime Plan artifact, schema, or validator phase.

If `when` is present, it is an FEL boolean expression evaluated against current
bundle state. The transition fires only when `when` evaluates true. Producers
and authoring facades MAY reject `when` until they can validate the expression
against bundle-state bindings instead of guessing at renderer-local state.

If the target route declares `params[]`, `transitions[].params` MUST supply every
declared target parameter per §3 Route Parameters. Surface does not execute the
trigger or resolve the parameter values; Response Actions remains the trigger's
executor when the trigger references an action or closed-core intent.

### Widget action invocation and retry

A widget receives only `emitAction(outputName, input?)` for action delivery.
`input`, when present, is a detached frozen finite-JSON object and participates
in invocation and replay identity. The shell rejects unsafe or non-JSON input
before execution. The widget receives neither a route table nor a navigation
function and MUST NOT navigate directly. For each user emission, the host MUST:

1. allocate one stable invocation id;
2. coalesce duplicate in-flight delivery for the same route/session generation,
   slot, output, deterministic structured input, and invocation id;
3. resolve the output through its exact `actionBindings[outputName].actionRef`;
4. delegate preconditions, effects, `retry-once`, frozen idempotency keys, and
   durable replay to Response Actions;
5. ignore completion from an obsolete route or session generation; and
6. after a successful current-generation terminal result, follow at most one
   eligible Surface transition and follow it only once.

Retry preserves the invocation id and immutable Response snapshot. It does not
emit a second logical action. A previously recorded durable outcome is replayed
instead of repeated. Zero eligible transitions leaves the current route in
place and reports the action result. More than one eligible transition is an
authoring or app-graph validation failure; runtime MUST NOT choose by declaration
order. Surface remains the transition planner, and Response Actions remains the
action executor.

## 5. Closed slot-type taxonomy (v0.2)

[ADR 0150 §6.2](../../../thoughts/adr/0150-formspec-as-layered-ui-substrate.md#62-closed-slot-type-taxonomy)
closes the v0.2 slot-type list at five values:

| slotType | Binding shape | Renders |
|---|---|---|
| `definition-form` | `{ definitionRef: string, presentation?: string, initialData?: DefinitionFormInitialDataBinding, subjectKeys?: Record<string, string> }` | The bound Definition form. |
| `experience-unit` | `{ experienceRef?: string, unitRef: string, role?: 'rationale'\|'interactive-workflow', implementedBy?: string[] }` (`role` and `implementedBy` require v0.4) | Review-only Experience reasoning when passive (`rationale`) or bound (`implementedBy` resolved). Unbound interactive workflow slots fail closed at validation and runtime instead of silently rendering `null`. |
| `module-widget`   | `{ moduleId: string, widgetName: string, config?: object, dataBindings?: Record<inputName, {catalogRef, sourceRef, producer?}>, actionBindings?: Record<outputName, {actionRef}> }` | A widget supplied by a declared module. |
| `static-content`  | `{ kind: heading\|text\|image\|divider, content: string, alt?: string, level?: 1..6 }`, with `alt` required exactly for `image` | Inline literal content or an authored image reference. |
| `embed-route`     | `{ routeRef: string, mode?: string, params?: RouteParamMap }` | Another route from this Surface (modal/panel/dialog). |

`definition-form.binding.definitionRef` is URL-based in v0.2. In bundled
app-graph validation it resolves against App Manifest `definitions[].url` and
the loaded Definition `url`; it is not a Definition `name`, local handle, file
stem, or `identity.id` alias. Any future alias or explicit graph-binding
contract requires a Surface spec/schema revision.

Each binding shape is enforced by `schemas/surface.schema.json` via an
`allOf [if/then]` gate discriminating on `slotType`. The taxonomy is closed at
v0.2. Native slot additions require a deliberate Surface schema revision;
module contributions remain subject to Registry admission per ADR §4.2.

### 5.1 Runtime Route State Ownership

Surface owns the route graph contract: Surface URL/version, route ids, route
paths, required route params, slot ids, transition declarations, and embed-route
edges. A runtime router owns the current route state for a respondent session:
the active Surface route, resolved route params, and any host-local navigation
history. That runtime route state MUST be keyed by Surface identity plus
`routes[].id`; it MUST NOT be keyed only by Definition URL, Component handle, or
renderer-local DOM state.

**Normative rule `routing.current-route-state`.** A host/router observation of
the current route MUST identify the exact Surface reference and digest,
`routes[].id`, and committed render-instance identity. A click, configured
transition, Response status, or rendered node cannot substitute for that
authoritative current-route state.

Surface route state is separate from session, Response, and Response Actions
state. A Surface route may contain zero, one, or more `definition-form` slots,
but each live form instance is still a Response instance owned by the Core
Response contract. A Surface transition may name a Response Action trigger, but
the transition does not execute that action or own its invocation state. A
router MAY advance after the referenced action completes successfully under
Response Actions authority; it MUST NOT infer success from a click, a rendered
button, or a validation summary.

When a route contains multiple `definition-form` slots or a parameterized
route-specific form instance, production hosts MUST keep the route binding,
session actor state, Response instance, and action invocation state explicit.
Until a host can make those bindings explicit, ambiguous submit/navigation
behavior is invalid rather than resolved by Definition-url convention.

### 5.2 Native Screener slots (v0.3)

Surface 0.3 adds `slotType: "screener"` with the closed binding
`{ screenerRef: string, allowedTargets: string[] }`. The distinct schema URI is
`https://formspec.org/schemas/surface/0.3`. The unchanged 0.2 schema remains
available as `schemas/surface-v0.2.schema.json` at its historical URI. A 0.2
Surface MUST NOT contain a Screener slot.

The reference MUST resolve to exactly one App Manifest `screeners[]` membership
with an exact version and a loaded Screener carrying the same URL/version.
Every unique allowed target MUST be authored by that Screener and resolve to
one loaded Surface route through the `surface:<route-id>` scheme. Surface-local
reachability MUST count allowed targets within the same Surface as potential
edges without evaluating eligibility rules; AppGraph checks cross-artifact
membership. Direct Screener destinations, including routes also used by
`embed-route`, MUST receive each required parameter from the source route. Embedded Screeners use the actual outer host
parameters, so their own route declarations cannot prove parameter supply.
The binding
MUST NOT contain eligibility predicates, answer mappings, or fixed completed
Response Action destinations. Screener owns evaluation; Surface owns navigation.

A renderer MUST refuse unsupported item or bind presentation rather than
approximate it. The maintained bounded presenter supports flat scalar fields
and static single-choice options; requiredness supports canonical literal FEL
strings `true` and `false`. Every presented item requires an explicit answered
input before native completion. A boolean false MUST be a deliberate answer,
with an unanswered control state distinct from Yes and No.

Native completion MUST check the full Determination before leaving answering
state: exact Screener and evaluation version, completed status, the current
invocation time, unexpired authored validity, exact typed answered inputs, no
warnings or unsupported strategy, and every matched target. Unknown or
unauthorized matches refuse; different destinations refuse; repeated matches
of one destination may deduplicate. Refusal MUST preserve answers and visible
controls with a named finding. It MUST NOT run legacy route or skip completion.
Before navigation the shell MUST check the live mounted composition and route
visit, unique destination, path collisions, and required route parameters.

The default bounded slot is stateless and claims no retained-session or
availability continuity. A host MAY explicitly require awaited completion
through a runtime capability. In that mode, missing host acceptance MUST refuse
navigation. The renderer MUST pass an exact snapshot of answers, full native
Determination, selected Screener and navigation context, invocation time, opaque
host selection key, stable act identity, and abort signal. Browser observations
MUST NOT establish host actor, publication, clock or storage authority.

Host-required completion MUST await host acceptance before navigating, then
recheck result validity and the live route visit. Pending completion MUST prevent
duplicate submission. Refusal MUST preserve answers. Answer, document, selection,
route-visit or session replacement MUST retire pending work; callback replacement
MUST retire the pending port without clearing answers. Locale changes MUST
preserve answers. Same-act retries MUST preserve the native invocation and act
identity. Abort does not imply rollback of host storage; durable idempotency and
reconciliation remain host responsibilities. A host accepting durable completion
MUST independently qualify its selected native result and confirm the exact
attempted destination; it MUST NOT substitute a different destination.

The slot inherits the route Theme grant. Definition Components and Locale 2.0
Definition/App targets MUST NOT be redirected to a Screener. Locale 2.1 may target
the selected Screener. No task, draft, provider, signing or agency verification
authority follows from a successful Screener destination.

### 5.3 Form-status and interactive workflow slots (v0.4)

The canonical schema URI is `https://formspec.org/schemas/surface/0.4`.
The 0.3 schema remains at its published URI.
Surface 0.4 retains the native Screener slot and adds form-status slots,
draft-start slots, draft review bindings, and explicit `experience-unit`
interactive workflow bindings (`role`, `implementedBy`) as defined in §4.
Surface 0.2 and 0.3 MUST refuse all four additions.
Outcome Verification retains the revisions pinned in this document.

## 6. The `surface:<route-id>` URI scheme

[ADR 0150 §7](../../../thoughts/adr/0150-formspec-as-layered-ui-substrate.md#7-surface-and-screener-are-orthogonal)
registers a URI scheme so a Screener terminal-hop target can land inside
Surface composition without merging Surface and Screener identities.

```
surface:<route-id>
```

Where `<route-id>` matches the Surface route id regex
(`^[a-zA-Z][a-zA-Z0-9_-]*$`) and resolves to a `routes[].id` in the bundle's
Surface document. `screener.schema.json:Route.target` documents this scheme as
the fourth target category alongside Definition references (`url|version`),
external URIs (`https://...`), and named outcomes (`outcome:name`).

For App Manifest v2.3 graphs, the scheme is resolved only for Screeners
explicitly associated by `screeners[]`. AppGraphValidator resolves the bare
`surface:<route-id>` across the loaded Surface documents in that app graph.
The target MUST resolve to exactly one loaded Surface `routes[].id`; missing or
ambiguous matches are cross-artifact validation errors. This exact-one rule is
the v0.2/v2.3 graph conformance boundary for freestanding Screener terminal
hops. Surface 0.3 adds the native mounted completion requirements in §5.2;
production host activation remains a separate qualification.

The Screener spec retains its freestanding posture per
[`screener-spec.md`](../screener/screener-spec.md) §2.3: no target binding
inside the Screener document itself; the Screener emits a destination URI
string. Surface picks the URI up by scheme inspection at the renderer or
gateway layer.

AppGraphValidator resolution of Screener `surface:<route-id>` targets applies
only when a Screener is explicitly associated with the app graph by App
Manifest v2.3 `screeners[]`. Processors MUST NOT infer that association from
filenames, loaded Definitions, TraceIndex, Runtime Plan, embedded Definition
screeners, Surface route names, or ad hoc `hostEvidence`.

## 7. Conformance

A Surface document is conformance-coherent when:

1. Schema validation against `schemas/surface.schema.json` passes.
2. Local publish/export diagnostics report no draft-only conditions such as
   missing entry route, empty route set, duplicate route ids, routes without
   slots, or duplicate slot ids.
3. E606 reports no unreachable routes (every `routes[].id` reachable from
   `entry` through the local edges listed in §3).
4. E607 reports no unresolved embed-route bindings (every
   `binding.routeRef` resolves to a `routes[].id` in this Surface).
5. Cross-bundle bindings resolve via the existing bundle-graph passes —
   `definition-form.definitionRef` and `experience-unit.unitRef` /
   `experienceRef` against the bundle manifest;
   `module-widget.moduleId` against the document's `modules[]`
   declaration (E603); `module-widget.config` against the contributing
   module's `widgetShape.props` (E604); every `module-widget.dataBindings`
   input through its exact `(catalogRef, sourceRef)` and allowed availability;
   every `module-widget.actionBindings` output through its exact loaded
   Response Actions action id; and each `definition-form.binding.subjectKeys`
   map against the bound Definition and containing route.
6. Component `targetSurfaceRoutes[]` claims resolve against Surface route and
   slot ids in app-graph validation. Surface-local conformance does not require
   or synthesize Component membership.
7. Every image carries an authored `alt`, every non-image omits `alt`, and
   processors preserve meaningful and empty values without synthesis.
8. Widget input and output names resolve against Registry 1.1; required-input
   failure makes the widget unavailable; action invocation uses one stable id,
   Response Actions retry/replay semantics, obsolete-completion refusal, and
   at-most-once transition navigation.
9. Form-status entries resolve under §4 and satisfy the strict Need trace profile when active.
10. Every `experience-unit` slot declaring `role: "interactive-workflow"` resolves `implementedBy` to sibling interactive route slots, and every resolved `actionRefs[].id` on a mounted Experience unit is bound on that route rather than silently rendering `null`.

A non-form app (a bundle with `definitions: []` and a `surfaces: [...]`
declaring routes with `experience-unit` / `module-widget` /
`static-content` slots) is a valid Formspec app — Surface is the
substrate-identity proof case per ADR §11.1.
