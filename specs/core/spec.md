---
title: Formspec Core Specification
version: 1.0.0-draft.1
date: 2026-05-26
depends_on:
  - specs/component/component-spec.md
  - specs/theme/theme-spec.md
  - specs/core/validation-mapping.md
  - specs/core/references-spec.md
  - specs/experience/experience-spec.md
  - specs/surface/surface-spec.md
  - specs/response-actions/response-actions-spec.md
---

# FORMSPEC v1.0 — A JSON-Native Declarative Form Standard

**Version:** 1.0.0-draft.1  
**Date:** 2025-07-10  
**Editors:** Formspec Working Group  

***

## Abstract

Formspec is a format-agnostic, JSON-native standard for declarative form
definition and validation. It specifies how to describe form fields, computed
values, validation rules, conditional logic, repeatable sections, versioning,
and structured validation results — independent of any rendering technology,
programming language, or data transport mechanism. A Formspec definition is a
self-contained JSON document that completely describes the structure, behavior,
and constraints of a data-collection instrument without prescribing how that
instrument is presented to a user. The standard draws on two decades of
prior art — W3C XForms for its model/view/instance separation and reactive
processing model, W3C SHACL for its composable validation shapes and structured
result vocabulary, and HL7 FHIR R5 Questionnaire for its pragmatic approach to
form hierarchy and response capture — and synthesizes these ideas into a
coherent, JSON-first specification suitable for web, mobile, server-side, and
offline implementations.

## Status of This Document

This document is a **draft specification**. It has not been submitted to any
standards body. The interfaces described herein are subject to change without
notice. Implementors are encouraged to experiment with this specification and
provide feedback, but MUST NOT treat it as stable for production use until a
1.0.0 release is published.

## Conventions and Terminology

The key words "MUST", "MUST NOT", "REQUIRED", "SHALL", "SHALL NOT", "SHOULD",
"SHOULD NOT", "RECOMMENDED", "NOT RECOMMENDED", "MAY", and "OPTIONAL" in this
document are to be interpreted as described in [BCP 14][rfc2119] [RFC 2119]
[RFC 8174] when, and only when, they appear in ALL CAPITALS, as shown here.

JSON syntax and data types are as defined in [RFC 8259]. JSON Pointer syntax is
as defined in [RFC 6901]. URI syntax is as defined in [RFC 3986].

The following terms are used throughout this specification:

- **Conformant processor** — Any software that reads, writes, evaluates, or
  validates Formspec documents in accordance with this specification.
- **Definition document** — A JSON document conforming to the Formspec
  Definition schema.
- **Normative** — Text that forms part of the specification's requirements.
- **Informative** — Text provided for explanation only; it does not impose
  requirements.

[rfc2119]: https://www.rfc-editor.org/rfc/rfc2119

***

## 1. Introduction

### 1.1 Motivation

In 2003, the W3C published XForms 1.0, a declarative form standard that cleanly
separated data model, validation logic, and presentation. XForms introduced
concepts that remain unsurpassed in rigor: a reactive dependency graph for
computed values, model-level validation independent of UI, the
rebuild/recalculate/revalidate/refresh processing model, and the ability to
define a form’s complete behavior in markup rather than imperative code.

XForms solved the right problems. But it solved them in XML, for XML, using
XPath, within XHTML — a technology stack that the mainstream web ecosystem has
largely moved away from. Today, JSON is the dominant data interchange format for
web APIs, mobile applications, and cloud services. The form libraries that serve
this ecosystem — JSON Schema-based generators, React form builders, low-code
platform engines — each reinvent fragments of what XForms provided, but none
offer a coherent, transport-independent, renderer-agnostic standard.

The result is a fragmented landscape:

- **JSON Schema** describes data shape but not computed fields, conditional
  visibility, or repeatable-section semantics.
- **React Hook Form, Formik, and similar libraries** bind validation to a
  specific JavaScript framework and runtime.
- **Low-code platform schemas** (Typeform, JotForm, Google Forms) are
  proprietary and tightly coupled to their rendering engines.
- **FHIR Questionnaire** provides a health-care-domain form model but lacks a
  general-purpose expression language and composable validation.
- **ODK XForms** extends XForms for mobile data collection but remains
  XML/XPath-dependent.

No existing specification provides "XForms for JSON" — a single, open,
JSON-native standard that covers form structure, reactive behavior, composable
validation, and structured results, while remaining independent of rendering
technology and programming language.

Formspec fills this gap.

### 1.2 Design Principles

The following principles guided every design decision in this specification.
They are listed in priority order; when principles conflict, higher-numbered
principles yield to lower-numbered ones.

| ID | Principle | Rationale |
|----|-----------|----------|
| **AD-01** | **Schema is data, not code.** A Formspec definition is a JSON document. It can be stored, versioned, diffed, transmitted, and validated using standard JSON tooling. No Turing-complete language is required to interpret the structure. | Enables tooling, auditing, and cross-platform portability. |
| **AD-02** | **Separate structure from behavior from presentation.** What data is collected (Items), how it behaves (Binds, Shapes), and how it is displayed (renderer) are three independent concerns. This specification defines structure and behavior normatively. It provides OPTIONAL, advisory presentation hints (§4.2.5) that guide renderers without constraining them. Rendering engines, layout toolkits, and visual style remain out of scope. | Allows one Definition to carry rendering guidance while still driving web, mobile, PDF, voice, and API interfaces without modification. |
| **AD-03** | **JSON-native, not JSON-ported.** Formspec is not an XML specification transliterated into JSON. Data types, paths, expressions, and idioms are designed for JSON’s type system and structure from the ground up. | Avoids impedance mismatch (e.g., XML attributes vs. elements, mixed content, namespace prefixes). |
| **AD-04** | **Evaluable in any language.** The Formspec Expression Language (FEL) is a small, deterministic language with no host-language dependency. A conformant processor MAY be implemented in JavaScript, Python, Java, C#, Rust, Go, Swift, or any other general-purpose language. | Prevents vendor lock-in and enables server-side, client-side, and offline evaluation. |
| **AD-05** | **Layered complexity.** A form with five text fields and no conditional logic requires no expressions, no binds, and no validation shapes. A form with cross-field validation, computed totals, and conditional repeatable sections has access to the full power of the specification. Complexity is opt-in, never mandatory. | Lowers the barrier to entry; simple forms remain simple. |
| **AD-06** | **Extensible without forking.** Domain-specific field types, custom FEL functions, and additional validation rules are accommodated through defined extension points. Extensions MUST NOT alter the semantics of the core specification. | Enables healthcare, finance, government, and survey domains to extend the standard without fragmentation. |
| **AD-07** | **Validation is structured, not boolean.** Validation produces a machine-readable result document with per-field findings at specified severities — not merely a pass/fail flag. | Supports progressive disclosure of errors, multi-level review workflows, and accessibility. |

### 1.3 Scope

This specification defines:

- The JSON schema for Definition documents (form definitions).
- The JSON schema for Response documents (form responses).
- The JSON schema for Intake Handoff documents (response-to-workflow
  boundary records).
- The Formspec Expression Language (FEL) grammar, type system, and built-in
  function library.
- The processing model (rebuild, recalculate, revalidate, notify).
- The validation result structure.
- Extension point contracts.

This specification does **not** define:

- Rendering, layout, widget selection, or visual style.
- Transport protocols (HTTP, WebSocket, message queue).
- Authentication or authorization.
- Storage or persistence mechanisms.
- A canonical serialization for non-JSON formats (YAML, CBOR, MessagePack),
  although such serializations MAY be defined in companion specifications.

### 1.4 Conformance

Formspec defines two conformance tiers.

#### 1.4.1 Formspec Core

A conformant **Core** processor MUST:

1. Parse and validate any FormDefinition document that conforms to the
   Formspec JSON schema without error.
2. Support all core data types (§4.2.3), including `money`.
3. Implement all five Bind MIPs: `calculate`, `relevant`, `required`,
   `readonly`, `constraint`.
4. Implement the full FEL expression language (§3), including all built-in
   functions.
5. Implement validation shapes with severity levels and ValidationReport
   generation (§5).
6. Implement the four-phase processing model (§2.4).
7. Implement canonical identity, versioning, and response pinning (§6).
8. Support named option sets (§4.6).
9. Reject Definition documents containing circular dependencies with a
   diagnostic message identifying at least one cycle.

A Core processor MAY support a subset of FEL built-in functions, provided
it signals an unsupported-function error when encountering a function it does
not implement, rather than silently ignoring the call.

#### 1.4.2 Formspec Extended

A conformant **Extended** processor MUST support Formspec Core plus:

1. Extension properties (§8).
2. Screener routing (see [Screener Specification](../screener/screener-spec.md)).
3. Modular composition and assembly (§6.6).
4. Version migration maps (§6.7).
5. Pre-population declarations (§4.2.3, `prePopulate` and repeatable-group `seedFrom`).

A processor claiming Extended conformance implicitly claims Core conformance.

#### 1.4.3 Conformance Prohibitions

A conformant Formspec processor (Core or Extended) MUST NOT:

1. **Silently substitute definition versions.** When validating a Response
   pinned to version X, the processor MUST use version X. If version X is
   unavailable, the processor MUST report an error.
2. **Produce validation results for non-relevant fields.** Non-relevant
   fields are exempt from all validation (§5.6 rule 1).
3. **Block data persistence based on validation state.** Validation and
   persistence are independent operations (§5.5).

***

## 2. Conceptual Model

### 2.1 Core Abstractions

Formspec is organized around six core abstractions. Each abstraction has a
precise role; understanding these roles is a prerequisite for reading the rest
of this specification.

#### 2.1.1 Definition

A **Definition** is the complete, versioned specification of a form. It is a
JSON document that contains:

- **Identity** — a canonical URL and a semantic version string that together
  form a globally unique, immutable reference.
- **Items** — the structural tree of fields, groups, and display nodes (§2.1.3).
- **Binds** — behavioral declarations that attach reactive expressions to data
  nodes (§2.1.4).
- **Data Sources** — declarations of secondary instances and external lookup
  tables (§2.1.2).
- **Validation Shapes** — composable constraint rule sets (§2.1.5).
- **Attestable Documents** — optional declarations of exact document bytes
  and localized variants that Fields can reference through `attests` (§4.1.3).
- **Metadata** — human-readable title, description, authoring timestamps,
  and status.

A Definition is analogous to an XForms `<model>` combined with an XForms
`<body>` structure declaration, or to a FHIR R5 `Questionnaire` resource.

A Definition MUST include a `url` (canonical URL) and a `version` (semantic
version). The tuple `(url, version)` uniquely identifies a Definition across
all systems. A conformant processor MUST treat two Definitions with the same
`(url, version)` as identical.

> **Example.** A minimal Definition:
>
> ```json
> {
>   "formspec": "1.0",
>   "url": "https://example.org/forms/intake",
>   "version": "2.1.0",
>   "title": "Patient Intake Form",
>   "status": "active",
>   "items": [
>     { "key": "firstName", "type": "field", "dataType": "string" },
>     { "key": "lastName",  "type": "field", "dataType": "string" }
>   ]
> }
> ```

#### 2.1.2 Instance

An **Instance** is a JSON object whose structure mirrors the Definition’s item
tree. It contains the current values for all fields. An Instance is the
data substrate on which Binds operate, Shapes validate, and Responses persist.

Formspec supports **multiple named instances**:

| Instance kind | Name | Description |
|---|---|---|
| **Primary instance** | `"$primary"` (implicit) | The form data being collected. This is the default target for all field references that do not specify an instance name. |
| **Secondary instance** | Any user-defined string | Reference data supplied at form-load time: lookup tables, prior-year data, configuration values, code lists. Expressions read secondary instances; no Bind writes one (§4.3.3). A secondary instance is read-only during form completion unless it declares `readonly: false` (§4.4.1), in which case only the host writes it. |

A conformant processor MUST maintain the primary instance. It SHOULD support at
least one secondary instance. It MAY support an arbitrary number.

An Instance mirrors the Item tree according to these rules:

- A `field` Item with key `k` corresponds to a JSON property `k` whose value
  is of the field’s declared `dataType` (or `null` if absent).
- A `group` Item with key `k` that is not repeatable corresponds to a JSON
  object under property `k`.
- A `group` Item with key `k` that is repeatable (`repeat: true`) corresponds
  to a JSON array under property `k`, where each element is a JSON object.
- A `display` Item has no representation in the Instance.

> **Example.** Given this Item tree:
>
> ```json
> [
>   { "key": "name", "type": "field", "dataType": "string" },
>   { "key": "addresses", "type": "group", "repeatable": true, "children": [
>       { "key": "street", "type": "field", "dataType": "string" },
>       { "key": "city",   "type": "field", "dataType": "string" }
>   ]}
> ]
> ```
>
> A valid Instance would be:
>
> ```json
> {
>   "name": "Ada Lovelace",
>   "addresses": [
>     { "street": "123 Analytical Engine Ln", "city": "London" },
>     { "street": "456 Difference Row",       "city": "Bath" }
>   ]
> }
> ```

#### 2.1.3 Item

An **Item** is a node in the Definition’s structural tree. Every Item MUST have
a `key` property — a stable, machine-readable identifier that is unique across
the entire Definition, not merely among its siblings (§4.2.1). The `key` is used
in Instance paths, Bind targets, Shape targets, FEL field references, and
Locale string keys. A `key` MUST match the regular expression
`^[a-zA-Z][a-zA-Z0-9_]*$`.

An Item MUST have a `type` property with one of three values:

| Type | Description | Has value? | Has children? |
|------|-------------|-----------|---------------|
| `"field"` | Captures a single data value from the user or from a calculation. The `dataType` property declares the value’s type. | Yes | No |
| `"group"` | A structural container. Groups organize related fields and may be **repeatable** (`"repeatable": true`), meaning the user can add zero or more instances of the group’s child structure. | No (contains children) | Yes |
| `"display"` | Read-only presentational content: instructions, headings, separators, help text. Display items carry no data and appear in neither the Instance nor the Response data. | No | No |

Field items MUST declare a `dataType` from the following set:

| `dataType` | JSON representation | FEL type | Notes |
|------------|-------------------|----------|-------|
| `"string"` | JSON string | `string` | Short-form text. |
| `"text"` | JSON string | `string` | Long-form text. May span multiple lines. |
| `"integer"` | JSON number (no fraction) | `number` | Processors MUST reject fractional values. |
| `"decimal"` | JSON number | `number` | Fractional numeric input; `precision` MAY constrain stored scale. |
| `"boolean"` | JSON `true` / `false` | `boolean` | |
| `"date"` | JSON string, ISO 8601 date (`YYYY-MM-DD`) | `date` | |
| `"dateTime"` | JSON string, ISO 8601 date-time | `date` | |
| `"time"` | JSON string, ISO 8601 time (`HH:MM:SS`) | `string` | Supports time extraction and construction via `hours()`, `minutes()`, `seconds()`, and `time()` functions (§3.5). |
| `"uri"` | JSON string | `string` | Syntactically valid URI per RFC 3986. |
| `"attachment"` | JSON object `{ "url": "...", "contentType": "...", "size": ... }` | N/A | Binary content is out-of-band; the Instance stores a reference. |
| `"choice"` | JSON string (selected option key) | `string` | Valid values constrained by an `options` array or data source reference. |
| `"multiChoice"` | JSON array of strings | `array` | |
| `"money"` | JSON object `{ "amount": "...", "currency": "..." }` | `money` | Amount is a string to preserve decimal precision. |

Additional data type semantics MAY be layered onto core `dataType` values via the item-level `extensions` object (§7, §8.1).

> **Example.** A group with mixed item types:
>
> ```json
> {
>   "key": "demographics",
>   "type": "group",
>   "label": "Demographics",
>   "children": [
>     { "key": "heading", "type": "display", "label": "Demographics" },
>     { "key": "dob",     "type": "field",   "dataType": "date",
>       "label": "Date of Birth" },
>     { "key": "sex",     "type": "field",   "dataType": "choice",
>       "label": "Sex at Birth",
>       "options": [
>         { "value": "M", "label": "Male" },
>         { "value": "F", "label": "Female" },
>         { "value": "O", "label": "Other" }
>       ]
>     }
>   ]
> }
> ```

#### 2.1.4 Bind

A **Bind** is a behavioral declaration attached to one or more data nodes by
path. Binds are the bridge between the structural layer (Items) and the
behavioral layer (reactive expressions). A Bind is not a visual concept; it
exists purely in the data/logic domain.

Each Bind MUST specify a `path` — a path expression (using dot-separated
`key` notation) that identifies the data node(s) to which the Bind applies. A
Bind MAY specify one or more of the following properties, each containing a
FEL expression:

| Property | FEL return type | Semantics |
|----------|---------------|----------|
| `calculate` | Same as target field’s `dataType` | The field’s value is computed from this expression. A field with a `calculate` Bind is implicitly `readonly`. The processor MUST evaluate this expression and write the result to the Instance whenever a dependency changes. |
| `relevant` | `boolean` | If the expression evaluates to `false`, the target node (and all its descendants, if a group) is **not relevant**: it is hidden from the user, excluded from validation, and its value in the Instance is preserved but marked as non-relevant. A non-relevant field’s value MUST NOT appear in validation results. |
| `required` | `boolean` | If `true`, the target field MUST have a non-empty value for the Instance to be valid. A value is "empty" if it is `null`, an empty string `""`, or an empty array `[]`. This is evaluated dynamically — a field may be required only when other conditions hold. |
| `readonly` | `boolean` | If `true`, the field’s value MUST NOT be modified by user input. It MAY still be modified by a `calculate` expression. |
| `constraint` | `boolean` | A per-field validation expression. If it evaluates to `false`, the field is invalid. The Bind SHOULD include a `constraintMessage` string for human-readable feedback. |
| `default` | Same as target field’s `dataType` | The value assigned when a previously non-relevant field becomes relevant again. This is distinct from Item `initialValue` and `prePopulate`, which apply at response or repeat-instance creation time. `default` is not reactive like `calculate`; it applies on each non-relevant → relevant transition. |

Binds are evaluated **reactively**. When a value in the Instance changes, the
processor MUST re-evaluate all Binds whose expressions reference the changed
value, directly or transitively, following the processing model (§2.4).

> **Example.** Binds for a tax form:
>
> ```json
> {
>   "binds": [
>     {
>       "path": "totalIncome",
>       "calculate": "$wages + $interest + $dividends"
>     },
>     {
>       "path": "spouseInfo",
>       "relevant": "$filingStatus = 'married'"
>     },
>     {
>       "path": "ssn",
>       "required": "true",
>       "constraint": "matches($ssn, '^[0-9]{3}-[0-9]{2}-[0-9]{4}$')",
>       "constraintMessage": "SSN must be in the format 000-00-0000."
>     },
>     {
>       "path": "filingDate",
>       "default": "today()"
>     }
>   ]
> }
> ```

#### 2.1.5 Validation Shape

A **Validation Shape** is a named, composable validation rule set. The concept
is borrowed from W3C SHACL (Shapes Constraint Language) and adapted for
Formspec’s JSON-native context.

Each Shape MUST have:

- An `id` — a unique identifier within the Definition.
- A `target` — a data path, or the special root path `"#"`, to which the Shape applies.
- A `message` — a human-readable description of the violation.
- Either a `constraint` expression (FEL, returning `boolean`) or a composition over other Shapes.
- Optional `severity`, `code`, `activeWhen`, and `timing` properties controlling how and when the Shape fires.

Shapes MAY compose with other Shapes using the following logical operators:

| Operator | Semantics |
|----------|----------|
| `and` | All referenced Shapes MUST pass for this Shape to pass. |
| `or` | At least one referenced Shape MUST pass. |
| `not` | The referenced Shape MUST fail for this Shape to pass. |
| `xone` | Exactly one of the referenced Shapes MUST pass. |

Shapes produce **ValidationResult** entries. A ValidationResult is a structured
JSON object, not a boolean flag. Each result entry includes the Shape `id`,
target path, severity, message, code, and the evaluated expression. This
structured output supports accessibility tooling, multi-level review workflows,
and machine-to-machine validation pipelines.

> **Example.** A composable validation shape:
>
> ```json
> {
>   "shapes": [
>     {
>       "id": "dateRangeValid",
>       "target": "endDate",
>       "severity": "error",
>       "constraint": "$endDate >= $startDate",
>       "message": "End date must not precede start date.",
>       "code": "DATE_RANGE_001"
>     },
>     {
>       "id": "dateRangeReasonable",
>       "target": "endDate",
>       "severity": "warning",
>       "constraint": "dateDiff($endDate, $startDate, 'days') <= 365",
>       "message": "Date range exceeds one year. Please verify.",
>       "code": "DATE_RANGE_002"
>     },
>     {
>       "id": "dateRangeComplete",
>       "target": "endDate",
>       "message": "Date range validation failed.",
>       "and": ["dateRangeValid", "dateRangeReasonable"]
>     }
>   ]
> }
> ```

#### 2.1.6 Response

A **Response** is a completed or in-progress Instance pinned to a specific
Definition version. It is the unit of data capture — the filled-in form.

The canonical structural contract for Response properties is generated from
`schemas/response.schema.json`:

<!-- schema-ref:start id=core-response-top-level schema=schemas/response.schema.json pointers=# -->
<!-- generated:schema-ref id=core-response-top-level -->
| Pointer | Field | Type | Required | Notes | Description |
|---|---|---|---|---|---|
| `#/properties/$formspecResponse` | `$formspecResponse` | <code>string</code> | yes | const: <code>"1.0"</code>; critical | Response specification version. MUST be '1.0'. |
| `#/properties/author` | `author` | <code>&#36;ref</code> | no | <code>&#36;ref</code>: <code>#/&#36;defs/Author</code> | Person or system that authored the Response. A human author's id typically identifies a user account. An automated author's id identifies the service or integration. |
| `#/properties/authored` | `authored` | <code>string</code> | yes | critical | When the Response was last modified (ISO 8601 date-time with timezone). Updated on every save, not just on status transitions. Used for conflict detection, audit trails, and ordering Responses chronologically. |
| `#/properties/authoredSignatures` | `authoredSignatures` | <code>array</code> | no | — | Canonical authored-signature evidence records attached to this Response. Each entry binds one signer/document act under its named whole-response or section signing profile through signedPayload.digest. These records are distinct from respondent-ledger attestations: they are authored evidence produced at signing time, not later audit-history observations. |
| `#/properties/data` | `data` | <code>object</code> | yes | critical | The primary Instance — the form data. Structure mirrors the Definition's item tree: field Items produce scalar properties, non-repeatable group Items produce nested objects, repeatable group Items produce arrays of objects, display Items have no representation. Non-relevant fields are handled per the Definition's nonRelevantBehavior setting: 'remove' (default) omits them entirely, 'empty' retains the key with null value, 'keep' retains the last value. Calculated fields (those with a 'calculate' Bind) are included with their computed values. Additional properties not declared by any non-display Definition Item (including a saved property sharing a display Item's key) are permitted, preserved in place during evaluation, and reported in EvaluationResult.undeclaredDataPaths; refusing them is host policy at submit. Evaluation validates values as given without canonicalizing stored bytes; input/import canonicalization uses the exported canonicalizer. |
| `#/properties/definitionUrl` | `definitionUrl` | <code>string</code> | yes | critical | The canonical URL of the Definition this Response was created against. This is the stable logical-form identifier shared across all versions of the same form. Combined with definitionVersion to form the immutable identity reference. MUST match the 'url' property of a known Definition. |
| `#/properties/definitionVersion` | `definitionVersion` | <code>string</code> | yes | critical | The exact version of the Definition against which this Response was created. Interpretation of the version string is governed by the Definition's versionAlgorithm (default: semver). A Response is always validated against this specific version, never against a newer version — even if one exists (Pinning Rule VP-01). Once set, this value MUST NOT change for the lifetime of the Response. |
| `#/properties/displayedIssuer` | `displayedIssuer` | <code>object</code> | no | critical | Submit-time pin of the resolved Issuer (post-cascade). Inside the whole-response formspec-response-signing-v1 preimage by the authoredSignatures-only omission rule (specs/core/spec.md §Signed Response Payload). Per-event Issuer pinning is a v1 non-goal. |
| `#/properties/displayedLocale` | `displayedLocale` | <code>object</code> | no | critical | Submit-time pin of the Locale document whose strings the respondent saw: its normalized locale tag and version — the document's identity within the pinned Definition (Locale §identity is target + locale) — and its url when it declares one. Omitted only when no Locale document was loaded: the Definition's inline wording was shown instead. Inside the whole-response formspec-response-signing-v1 preimage by the authoredSignatures-only omission rule (specs/core/spec.md §Signed Response Payload). |
| `#/properties/explanations` | `explanations` | <code>array</code> | no | — | Respondent explanations, confirmations and grouped acknowledgements of warning Shapes. Completion carries exactly the current entries for the submit-profile findings. Whole-Response signatures and the handoff responseHash cover these entries. See Core §2.1.6 and §5.3.1. |
| `#/properties/extensions` | `extensions` | <code>object</code> | no | — | Implementor-specific extension data. All keys MUST be prefixed with 'x-'. Processors MUST ignore unrecognized extensions and MUST preserve them during round-tripping. Extensions MUST NOT alter core semantics (validation, calculation, relevance, required state). |
| `#/properties/id` | `id` | <code>string</code> | no | — | A globally unique identifier for this Response (e.g., UUID v4). While optional in the schema, implementations SHOULD generate an id for every Response to support cross-system correlation, audit trails, amendment chains, and deduplication. When authoredSignatures are present, id becomes REQUIRED so each authored signature can bind through signedPayload.responseId. |
| `#/properties/metadata` | `metadata` | <code>&#36;ref</code> | no | <code>&#36;ref</code>: <code>#/&#36;defs/ResponseMetadata</code> | Optional response metadata envelope for per-field provenance, derivation traces, and disclosures shown. |
| `#/properties/resolvedDocuments` | `resolvedDocuments` | <code>array</code> | no | — | Exact document variants resolved from the pinned Definition. Duplicate document/locale identities refuse. Passive selections alone do not establish assent, fetching, viewing or reading; declared-document assent uses the typed signed root commitment. |
| `#/properties/resolvedInstances` | `resolvedInstances` | <code>array</code> | no | — | What was read from response instances. assemble_candidate is the only writer; browser assembles before Sign and server re-runs at Sign and Submit, refusing differences. Evidence is inside the signed Response. |
| `#/properties/status` | `status` | <code>&#36;ref</code> | yes | <code>&#36;ref</code>: <code>#/&#36;defs/ResponseStatus</code>; critical | The current lifecycle status of this Response. 'in-progress': actively being edited, MAY contain validation errors. 'completed': all error-severity validation results resolved, form submitted — a Response with one or more error-severity results MUST NOT be marked completed. 'amended': previously completed, reopened for modification. 'stopped': abandoned before completion, data preserved for audit. Saving data MUST never be blocked by validation status (VE-05) — only the transition to 'completed' requires zero error-level results. |
| `#/properties/subject` | `subject` | <code>object</code> | no | — | The entity this Response concerns, distinct from its author. For a subject-declaring Definition this is the subject: type and typed keys are required and id is derived canonically from (type, keys). An implicit respondent identity is server-only and is never serialized here. |
| `#/properties/validationResults` | `validationResults` | <code>array</code> | no | — | The most recent set of ValidationResult entries for this Response. Includes results from all sources: bind constraints, validation shapes, required checks, type checks, and external validation. Only error-severity results block the transition to 'completed' status. Warning and info results are advisory. Non-relevant fields MUST NOT produce results. When persisted alongside the Response, this array represents a snapshot — it may be stale if the data has changed since the last validation run. |
<!-- schema-ref:end -->

The generated table above defines required and optional properties. In this
spec section, prose requirements describe semantics that the schema alone
cannot express.

A Response references exactly one Definition by the tuple
`(definitionUrl, definitionVersion)`. A conformant processor MUST reject a
Response whose `definitionVersion` does not match any known Definition at the
given `definitionUrl`.

Response `data` permits additional properties that no non-display Item in the
pinned Definition declares (including a saved property whose key collides with
a `display` Item, which has no `data` representation). Evaluation MUST keep
undeclared properties at the container scope where they arrived without
relocating or splitting literal keys, and MUST report their sorted instance
paths in `EvaluationResult.undeclaredDataPaths` (non-blocking); refusing
undeclared keys is host policy at submit. Evaluation MUST validate Response
`data` values exactly as given without rewriting stored bytes; value
canonicalization (whitespace modes, `letterCase`, numeric strings, money, and
precision) belongs at typing and import through the exported canonicalizer.

##### Subject Identity

When the Definition declares `subject` (§4.1), each Response MUST carry
`subject: {id, type, keys}`. `type` MUST equal the declaration's type, and
`keys` MUST contain exactly the declared keys with values of their declared
`string` or `integer` data types. Keys identify the subject independently of editable
answers and of the person completing the form. For such a Definition,
`subject.id` MUST be the lowercase hexadecimal SHA-256 of
`{"type": T, "keys": K}`, encoded with `integrity-canonical-json-v1` using the
integrity-stack domain-separated canonical bytes: the UTF-8 domain tag
`formspec.subject.id.v1`, one NUL byte, then the canonical JSON bytes.
The identifier is exactly 64 hex characters, with no prefix. Equal typed keys
and type identify the same subject regardless of JSON property order. This is a
meaning change from a host entity identifier to a subject identifier.
`Response.id` still identifies the individual Response; multiple Definitions
and Responses MAY concern the same subject.

Integer subject key values MUST be in the interoperable Internet JSON
(I-JSON) range from −(2^53−1) to 2^53−1 inclusive. Processors MUST refuse an
out-of-range integer. Identifiers that can exceed the range or carry leading
zeros MUST use string keys. See [RFC 7493 §2.2](https://www.rfc-editor.org/rfc/rfc7493#section-2.2)
and [ADR 0172 §11 item 9](../../../thoughts/adr/0172-subject-keyed-response-selection.md#11-amendments).

The identifier is unique only together with its storage scope. Every index
and authorization key MUST pair the identifier with that scope. A per-scope
singleton MUST declare a subject with an empty key set (`keys: {}`); its id
uses `K = {}`, and its relations attach through the scope parent.

The storage scope MUST NOT be a subject key, and Response selection MUST NOT
cross that scope. Declared authorization parents are derived from stored keys
and the scope for each authorization check; parent relationships MUST NOT be
stored as a second copy of those facts. A draft's keys MAY be corrected only by
an authorized re-key operation that refuses a collision with another unit.
Completed Responses MUST NOT be re-keyed. A minted subject key (§4.1)
MUST retain its assigned value across a re-key or a new period for the same
unit. Find-or-create MAY accept that value only when the same scope assigned
it under the same authorization parents. A selection MAY match that value
for equality and apply an offset to a separate integer period key.

A Definition without a subject declaration uses the server's implicit
"this respondent" identity for draft ownership. That implicit identity MUST
NOT be written into `Response.subject`. An explicit subject on a Definition
without the declaration retains its host-entity meaning.

##### Response Selection

`response.schema.json#/$defs/ResponseSelection` defines the shared selection
used by Definition response instances (§4.4.1) and app-level Data Sources.
It is a closed object with the following properties:

| Property | Required | Meaning |
|---|---|---|
| `definition` | yes | Common `TargetDefinition`: canonical upstream `url` and optional `compatibleVersions` range. |
| `subject` | yes | Array of predicates `{key, op, from, offset?}`; an empty array imposes no key predicates. |
| `status` | yes | `completed` selects filed, immutable Responses; `current` selects each unit's open draft, or its latest completed Response when no draft exists. This differs from a catalog's `delivery: "draft"`, which reads the session's own draft. |
| `disposition` | no | URI naming a review outcome, resolved through `DispositionAuthority` by `{responseId, responseHash}`. It is not a Response status; an amendment does not inherit acceptance. |
| `whenNone` | no | `unavailable` (default) or `empty`. `empty` delivers the fallback and records that nothing matched. |
| `cardinality` | yes | `latest` selects one record; `latest-per-subject` selects the latest record for each distinct subject. |
| `pin` | yes | `none` or `at-open`. |
| `mapping` | no | URL of a Mapping applied forward to selected data. |

Each predicate's `op` MUST be `eq`, `le`, or `ge`, comparing the upstream key
to the value named by `from`. `from` MUST contain exactly one of `subject`
(a key of the consuming Response) or `routeParam` (a catalog's route parameter).
Definition instances MUST use `from.subject`; `routeParam` is allowed only in
catalog sources. An integer `offset`, when present, is added to the referenced
value before comparison and MUST be used only with integer keys.
`le` and `ge` apply to integer keys only; `eq` preserves the declared key type.
A route parameter for an integer key MUST match `^-?[0-9]+$` and be converted
as an exact base-10 integer before comparison or offset. Whitespace, a fraction,
an exponent, and a plus sign MUST be rejected; implementations MUST NOT round
through a floating-point value. A malformed integer or one outside the I-JSON
range makes the selection unavailable. String keys use the route parameter
string unchanged.

Authorization MUST precede the query. A reader needs `read` on the subject
space named by the predicates, or on the whole scope for a list. List records
MUST be checked in a batch. Authorization refusal MUST produce one
undifferentiated `unavailable` result, even with `whenNone: "empty"`, without
revealing whether any record exists. Authorized candidates MUST be in the same
scope, match the Definition URL and compatible versions, match the upstream
subject type and predicates, and satisfy status and disposition. Ordering is
fixed: `authored` instant descending, then Response id ascending in unsigned
UTF-8 byte order; cardinality is applied after that ordering.

An unavailable response instance MUST block Sign and Submit and MUST NOT block
Save (VE-05). A successful query with no match follows `whenNone`; an empty
match MUST remain distinguishable from unavailability.

##### Resolved Response Instances

`Response.resolvedInstances[]` records what a form read from other Responses.
Each entry has the shape
`{instance, records: [{responseId, definitionVersion, responseHash?}], valueDigest, none, pinned, mapping?: {url, digest}}`.
`instance` names the Definition instance; there MUST be at most one entry per
instance. `records` identifies the selected records in selection order.
`none: true` means a successful empty match and requires an empty `records`
array; `none: false` requires selected records. `pinned` records whether the
selection was pinned at open. When a Mapping is used, its URL and digest MUST
be retained in `mapping`.

`assemble_candidate(definition, response, evaluation, resolution) → Response`
is the only writer of `resolvedInstances`. It belongs to `formspec-eval`,
outside the `create` feature fence; `evaluate` stays read-only and receives
subject keys and instance values as inputs. FormEngine MUST call
`assemble_candidate` before Sign. The server MUST re-run it at Sign and Submit
and refuse on any difference from the submitted candidate. The assembled
evidence is inside the signed Response and MUST NOT be edited after Sign.

`valueDigest` is the SHA-256 digest of the delivered value: the `Response.data`
projection actually read, after any Mapping, encoded by
`integrity-canonical-json-v1` under domain tag `formspec.instance.value.v1`.
Digest strings use `sha256:` followed by lowercase hexadecimal SHA-256.
Sign and Submit MUST compare this digest; upstream changes outside the
projection MUST NOT cause refusal.

For `latest`, the delivered value is the selected record's projected
`Response.data`, after any Mapping. For `latest-per-subject`, it is an array
of each selected record's projection in selection order; a Mapping, when
declared, runs once on that whole array. With `none: true`, the delivered
value is the instance's `data` fallback, or `null` when no fallback is declared,
for either cardinality. The fallback is already in the delivered shape and
MUST NOT pass through the Mapping. `valueDigest` hashes that exact final value,
including the ordered array, fallback or `null` as applicable.

`responseHash` MUST be present for completed records and MUST be absent for
current drafts. It is `ResponseJson::handoff_hash()` from `integrity-canonical`:
the `formspec.response.handoff.v1` hash of the complete Response, including
authored signatures. It equals the record's `IntakeHandoff.responseHash`
because completed stored bytes MUST remain unchanged after handoff. It is not
a task-transition digest or a signer-assented-payload digest. A `current`
selection that falls back to a completed record includes that record's hash.
A current draft's read value is cited by `valueDigest` and retained under that
digest in the server evaluation receipt; no draft revision history is required.

##### Warning Explanations

`Response.explanations[]` records the respondent's answers to warning Shapes
under §5.2.1. `response.schema.json` defines two forms of `Explanation`.

| Entry | Fields | Identity |
|---|---|---|
| Instance (`confirm`, `explain`) | `shapeId`, `path`, `basis`, optional `text`, `author`, `recorded` | `(shapeId, path)` |
| Group (`acknowledge`) | `code`, `group: true`, `paths`, `basis`, `author`, `recorded`, `partyRef` for multi-party Definitions | `code`, or `(code, partyRef)` for multi-party Definitions |

`path` is the finding's resolved path (§4.3.3), with concrete zero-based
repeat indexes or `#` for the Response root. Group `paths` MUST be the
nonempty, unique set of these paths for the covered firings, sorted by UTF-8
byte order. A group MAY cover several Shapes with the same `code`, including
multiple firings at the same path. Group entries carry no `text`. `confirm`
allows optional text and `explain` requires a nonempty string.

At draft save, the server MUST stamp each new or replaced entry's `author`
with the authenticated actor (`id` and optional `name`) and `recorded` with
the server's date-time. An entry is retained when its identity, `basis`,
`text` and `paths` match the saved entry, as applicable. An entry with the
same identity that changes any of those values is replaced. The server MUST
preserve the stamps of retained entries and refuse duplicate entry identities.
For multi-party Definitions, the server MUST check the authenticated actor's
authority to write the instance entry's target or every target in the group.
The group's `partyRef` MUST be the stable host reference to the bound party
the actor is authorized to act for. Definitions without `parties` omit `partyRef`.

Drafts retain unused and stale entries (VE-05, §5.5). For a completed Response,
`assemble_candidate` MUST write exactly the current entries matching the
submit-profile findings (§2.4, §5.3.1). It drops unused entries and preserves
the order of the retained entries. A missing or stale required entry prevents
completion. Before Sign, the client assembles the candidate. At Sign and Submit
the server MUST evaluate the candidate's Response data against the saved draft's
explanation entries and re-assemble from those entries. It MUST refuse if there
is any difference in the candidate entries, including identity, `basis`, `text`,
`paths`, `author` and `recorded` as applicable, or if an explanation error
remains. The checked entries are inside the whole-Response signature and
`IntakeHandoff.responseHash` (§2.1.6.1).

##### Explanation Basis

The `basis` binds an entry to what the warning read in the `on-submit`
evaluation of the Response data (§2.4). The entry is stamped with that basis
when the respondent acts. Evaluation compares the supplied entry and MUST
leave it unchanged.

The reference set comes from §3.6.1 extraction over the firing Shape's
`constraint`, `activeWhen` and composition expressions, including recursively
composed Shapes (§5.2.2). Resolve each read in its expression's evaluation
scope. Use one `[ref, refDigest]` pair per distinct resolved reference, and sort
the `inputs` array by `ref` in UTF-8 byte order. All concrete repeat indexes
in basis keys are zero-based, regardless of FEL's one-based indexes.

| Read | `ref` |
|---|---|
| Primary data, including `$` and `@current` in row scope | `$` followed by the resolved data path, for example `$lines[2].amount`. Use `$` alone for a root read. A wildcard stays `[*]` and its value is the ordered result array. A bare repeat collection such as `$rows` uses its equivalent wildcard key `$rows[*]` (§3.2.2). |
| Repeat navigation with `prev()`, `next()` or `parent()` (§3.5.10) | The primary data key for the path the read resolves to. In `lines[2]`, `prev().total` uses `$lines[1].total`. At a top-level repeat, a bare `parent()` uses `$`. A missing neighbouring row contributes no pair. |
| Definition variable | `variable:` followed by the variable name and any resolved path suffix. |
| Secondary instance | `@instance("name")` followed by any resolved path suffix. The argument is the canonical JSON string of the resolved instance name. |
| `subject()` | `subject("key")`, with the resolved subject key encoded as a canonical JSON string. |

Bind each `refDigest` to the resolved value in its JSON representation
(§3.4), using `null` for a read that resolves to null. Preserve exact decimal
values. Local variables bound within FEL contribute the references in the
expressions that define them. Clock, locale, `runtimeMeta`, model item
property state (`valid`, `relevant`, `readonly`, `required`), `message` and
`context` are excluded. References in function arguments, such as `$x` in
`valid($x)`, are included.

Hash the bytes `UTF-8(domain) || 0x00 || integrity-canonical-json-v1(value)`
with SHA-256. Each digest string is `sha256:` followed by 64 lowercase
hexadecimal characters. Use the following domains and values.

| Digest | Domain | Value |
|---|---|---|
| `refDigest` | `formspec.explanation.ref.v1` | The resolved reference value. |
| Instance `basis` | `formspec.explanation.basis.v1` | `{shapeId, path, inputs}`. |
| Group `basis` | `formspec.explanation.group-basis.v1` | `{code, firings}`. Each firing is `[shapeId, path, inputs]`. Include every current firing with that `code` at the entry's stored `paths`, ordered by `(shapeId, path)` in UTF-8 byte order. |

For each `acknowledge` code, the union of the group entries' stored `paths`
MUST equal the set of current firing paths. Each entry's `basis` MUST match
the firings at its own `paths`.

##### Hidden-Answer Omission Acknowledgement (`HIDDEN_ANSWERS_OMITTED`)

When a respondent edits a draft so that a field holding a non-empty user answer
becomes non-relevant under `remove` non-relevant behavior (§5.6), the editable
draft snapshot MUST preserve the held value through save, reload, and later
re-relevance (unhiding), while the assembled filed Response MUST omit all
non-relevant held values.

At `on-submit` evaluation (§2.4, §5.3.1), every non-display, non-calculated leaf
field path that carries a non-empty held value (any value other than `null`,
`""`, `[]`, or `{}`; boolean `false` and numeric `0` are non-empty) and is
removed by `remove` non-relevant behavior produces a built-in grouped
acknowledgement finding with:

- `code`: `"HIDDEN_ANSWERS_OMITTED"`
- synthetic `shapeId`: `"formspec:hidden-answers"`
- effective mode: `"acknowledge"`
- `inputs`: `[[path, refDigest(heldValue)]]` using `formspec.explanation.ref.v1`
  over the exact held value (with `path` in resolved dot/index notation, no `$`
  prefix)

All such held paths form a single grouped acknowledgement entry whose `paths`
are sorted in UTF-8 byte order and whose `basis` is computed by the standard
group basis hash (`formspec.explanation.group-basis.v1`) over
`{code: "HIDDEN_ANSWERS_OMITTED", firings}`. Adding, removing, or changing any
held path or value changes `paths` or `basis` and invalidates any earlier
acknowledgement (`EXPLANATION_STALE`), requiring a fresh grouped acknowledgement
before Submit or Sign succeeds.

[`basis-vectors.json`](../../tests/conformance/fixtures/explanations/basis-vectors.json)
pins the encoded bytes and digests for both forms.

##### Response Instance Ownership

A live Response instance is owned by the Core Response contract. It is
identified by its Response id when present, and is always pinned to exactly one
Definition tuple `(definitionUrl, definitionVersion)`. Runtime hosts MAY bind a
Response instance to a Surface route, a route parameter value, or a respondent
session, but those bindings do not replace the Response identity and MUST NOT
rewrite the pinned Definition tuple.

Response data, `status`, authored timestamp, validation snapshot, and metadata
belong to the Response instance. Route position, route params, and navigation
history belong to Surface runtime route state. Actor/session authentication,
anonymous-session tokens, and collaborator presence belong to session state.
Response Actions invocation/effect traces belong to the Response Actions
runtime. A draft store MAY persist an in-progress Response snapshot for a
session, but draft persistence is not route state and MUST NOT be used as the
only identity for the Response instance.

**Normative rule `response.snapshot-status`.** A processor that reports a
Response observation MUST identify the complete Response snapshot by its
Response id and pinned Definition tuple and MUST report the `status` stored in
that snapshot. It MUST NOT infer Response status from route position, visible
success copy, an Action terminal state, or a receipt.

A hidden or collapsed route-local Definition slot does not mutate the Response
instance by itself. Runtime policy MAY reject draft creation or action
invocation for hidden state only when a production runtime/consumer has
explicitly consumed schema-valid UI graph policy evidence; graph policy
validation alone is not a Response status transition.

A Response MAY carry a `metadata` envelope. The envelope is keyed by Definition
item path and has three core maps:

- `metadata.provenance[path]` records where a value came from, when it was
  captured, and who attested it. The `class` field uses the shared value-class
  vocabulary also used by respondent-ledger `ChangeSetEntry.valueClass`.
- `metadata.derivations[path]` records the FEL expression, input paths, result,
  and trace steps used to derive a calculated value. This is the receipt-bound
  form of "show the math."
- `metadata.disclosuresShown[path]` records that a purpose, consequence,
  consent, or citation disclosure was shown to the respondent.

Metadata keys MUST be non-empty Definition item paths, using dot notation with
repeat wildcards or JSON Pointer form. Each item-key segment MUST use the
Definition item key syntax (`^[a-zA-Z][a-zA-Z0-9_]*$`). JSON Pointer form MUST
start with a Definition item key; later pointer segments are limited to
Definition item keys, numeric repeat indices, or `*` repeat wildcards. UI labels,
translated strings, root index or wildcard pointers, leading-underscore names,
hyphenated names, and space-bearing display text are not path keys. Metadata
keys MUST NOT name explanatory root objects such as `fees.lineItems[]` unless
the value is also represented by an actual Definition item path in the item tree.

When assistant-suggested values are confirmed by the respondent,
`metadata.provenance[path].sourceRef` SHOULD carry `assistant-suggested` or a
transport-qualified value such as `assistant-suggested:webmcp`; the value still
requires respondent attestation. Processors MUST NOT compute or expose an
aggregate "AI score" from per-field provenance.

A Response MAY carry one or more `authoredSignatures` records. Each record
binds one signer/document act to the payload selected by
`signedPayload.canonicalization`, not merely to a widget control in `data`.

An `authoredSignatures` record is for authored evidence produced at signing
time. It is distinct from respondent-ledger `attestation.captured` events,
which are audit-history observations about a signing act. Implementations MUST
keep these concerns separate.

When `authoredSignatures` is present:

- the top-level `id` MUST be present,
- each record MUST carry `signatureId`, `signingIntent`, and `signedPayload`,
- each `authoredSignatures[*].signedPayload.responseId` MUST equal that
  top-level `id`,
- each `authoredSignatures[*].signedPayload.definitionUrl` and
  `signedPayload.definitionVersion` MUST equal the top-level Response pins,
- each `authoredSignatures[*].signedPayload.digest` MUST verify against the
  payload selected by
  `signedPayload.canonicalization` and the v1-required
  `signedPayload.digestAlgorithm` value `sha-256`,
- each record MAY separately bind the signing act to a `documentHash` and
  `documentHashAlgorithm` for the document, rendered view, certification page,
  or signing surface shown to the signer, and
- each record MUST carry explicit consent evidence
  (`consentAccepted`, `consentTextRef`, `consentVersion`, `affirmationText`).

For `formspec-response-signing-v1`, the Formspec Signed Response Payload is the Response object after normal
response emission, with `authoredSignatures` omitted. All other emitted Response
fields remain in scope unless this section explicitly marks a field as
unsigned. This omission rule avoids self-reference and allows later
co-signatures to be appended without invalidating earlier signatures.

The `formspec-response-signing-v1` canonicalization profile uses UTF-8 encoded
canonical JSON, deterministic object member ordering, no insignificant
whitespace, stable representation of numbers, strings, arrays, booleans, and
null, explicit handling for absent optional fields, and rejection of non-finite
numbers or duplicate object member names. It is the Formspec profile shape
visible in `authoredSignatures[*].signedPayload.canonicalization`; it consumes
the shared `integrity-canonical-json-v1` canonical-byte primitive but does not
rename the wire-visible Formspec profile. Formspec owns the projection rule
that omits `authoredSignatures` and the domain separation string
`formspec.response.signed-payload.v1`.

Whole-response authored-signature byte production under
`formspec-response-signing-v1` is the normative composition of two
substrate primitives: `integrity-canonical-json-v1` (RFC 8785 JCS bytes with
exact decimal numbers, framed as `domain || NUL || canonical-json`, source of truth
`integrity-stack/crates/integrity-canonical/`) and `integrity-cose` (the
RFC 9052 COSE_Sign1 envelope and `Sig_structure`, with the Formspec
authored-signature method dispatched by protected-header label `-65540`
(`method_uri`) carrying a URI from the `urn:formspec:sig-method:*` subspace
of `formspec/specs/registry/signature-method-registry.md`, per ADR 0109).
The composition order is fixed:
(1) project the Response by omitting `authoredSignatures`; (2) canonicalize
under `formspec-response-signing-v1` to obtain `integrity-canonical-json-v1`
bytes (`formspec.response.signed-payload.v1 || NUL || JCS(payload)`);
(3) digest those bytes with SHA-256, the only `signedPayload.digestAlgorithm`
value admitted by the v1 Response schema, and bind the
result into `signedPayload.digest`; (4) construct the COSE_Sign1
`Sig_structure` over the protected headers, including protected-header
label `-65540` (`method_uri`) with a value from the
`urn:formspec:sig-method:*` subspace (e.g.
`urn:formspec:sig-method:ed25519-cose-sign1@1`), and the canonical payload
bytes; (5) produce `signatureValue` by signing the `Sig_structure` under the
signer's key. Verifiers reverse the composition: parse the COSE_Sign1
envelope via `integrity-cose`, confirm the `method_uri` protected-header
dispatch value matches the `urn:formspec:sig-method:*` prefix and resolves
to a registered method, reconstruct the canonical bytes via
`integrity-canonical-json-v1`, and re-derive the digest. Neither primitive
is redefined here; both crates are the byte-level source of truth.
Expanding `signedPayload.digestAlgorithm` beyond `sha-256` is a coordinated
profile change that must update the Response schema, substrate algorithm
admission, examples, and fixtures together; implementations MUST NOT treat the
field as an open algorithm registry in `formspec-response-signing-v1`.

##### Authored-Signature Domain Separation and Preimage

For `formspec-response-signing-v1`, the byte preimage for
`authoredSignatures[*].signedPayload.digest` is exactly:

```text
payload_preimage =
  UTF8("formspec.response.signed-payload.v1") ||
  0x00 ||
  JCS(response_without_authoredSignatures)
```

The domain string is 35 UTF-8 bytes, with hex encoding
`666f726d737065632e726573706f6e73652e7369676e65642d7061796c6f61642e7631`.
The separator is exactly one NUL byte (`0x00`). There is no length prefix,
delimiter string, trailing NUL, `method_uri`, receipt-domain tag, or outer
event type in this payload-preimage layer. `response_without_authoredSignatures`
is the top-level Response object after deleting the `authoredSignatures` member
entirely; all other emitted Response fields remain in scope. `JCS(...)` means
RFC 8785 JSON Canonicalization Scheme bytes with one change to RFC 8785
§3.2.2.3. A number is serialized from its exact decimal value, not from the
nearest IEEE 754 double: its significant digits, with leading and trailing
zeros removed, and its decimal exponent, laid out by ECMAScript
`Number::toString` (ECMA-262 §6.1.6.1.20) as RFC 8785 lays out a double's
digits. The bytes equal RFC 8785 exactly when the number's text is the
shortest decimal that round-trips to its nearest double, which is how
ECMAScript prints every number. Longer text differs: a decimal beyond a
double's precision keeps every digit, and `1152921504606846976` (2^60 written
in full) stays as written where RFC 8785 writes `1152921504606847000`. A
`number` therefore keeps all of its significant digits (§3.4.1). A nonzero
number whose magnitude IEEE 754 binary64 round-to-nearest-even takes to ±0
(magnitude ≤ 2^−1075) or to ±∞ (magnitude ≥ 2^1024 − 2^970) is out of range
and MUST be refused, as RFC 8785 refuses non-finite values; zero is in range
with any exponent. Implementations MUST decide range from the decimal digits
and exponent rather than a platform float parser, and MUST compute these bytes
from the Response JSON text or from a number representation that keeps every
digit. Shared vectors live in integrity-stack `tests/fixtures/canonical-numbers/`.

The bytes consumed by the cryptographic signing primitive are the RFC 9052
`Sig_structure`, not the SHA-256 digest string. The authored-signature
`Sig_structure` MUST be serialized as:

```text
sig_structure =
  0x84 ||
  tstr("Signature1") ||
  bstr(protected) ||
  0x40 ||
  bstr(payload_preimage)
```

`tstr("Signature1")` is the CBOR text string bytes
`6a5369676e617475726531`. `0x40` is the zero-length external AAD byte string;
authored signatures MUST NOT place the method URI, receipt domain, or any
domain tag in external AAD. `protected` is the COSE protected-header bstr
content. Formspec-authored producers MUST emit `protected` as the deterministic
consumer detached-signature map produced by
`formspec-signature-cose::protected_header_bytes`:

```text
protected =
  0xa3 ||
  0x01 || cbor_int(alg) ||
  0x04 || cbor_bstr(kid) ||
  0x3a00010003 || cbor_tstr(method_uri)
```

The final protected-header label above is COSE label `-65540`
(`method_uri`). The `method_uri` value MUST be a UTF-8 text string in the
`urn:formspec:sig-method:*` subspace, MUST resolve to a registered
Formspec signature method, and MUST NOT exceed 512 UTF-8 bytes. The registered
Ed25519 response-signing method
`urn:formspec:sig-method:ed25519-cose-sign1@1` is 44 UTF-8 bytes. The
companion `urn:formspec:receipt-method:*` subspace and the receipt payload
domain `formspec.verification.receipt.v1` are different domains and MUST NOT
be accepted for authored Response signatures.

The `signatureValue` COSE_Sign1 body for authored signatures is detached:
the payload slot is CBOR `null` (`0xf6`) and the signed bytes are supplied as
`payload_preimage` when verifying. A verifier MUST reconstruct the
`Sig_structure` from the protected-header bstr carried in the COSE envelope;
it MUST NOT reserialize, reorder, or otherwise normalize the protected map
before signature verification.

Current conformance anchors:

- Positive vector: `tests/fixtures/cross-stack/001-standalone-formspec-verified/formspec-response.json`
  pins the signed-payload digest
  `de16829bf9271c3910c4d23cdf5fc5624074516080351ef90fc410cef15d2189`
  and is exercised by
  `crates/formspec-cross-stack-fixture-harness/tests/bundle_manifest_tests.rs::test_bundle_001_bytes_verify_with_ring_adapter`
  and
  `crates/formspec-cross-stack-fixture-harness/src/canonicalization_vectors.rs::vector_c_bundle_001`.
- Negative vectors:
  `tests/fixtures/signature-method-uri-fail-closed/receipt-on-response.json`
  and `tests/fixtures/signature-method-uri-fail-closed/sig-on-receipt.json`
  pin cross-domain `method_uri` rejection; they are exercised by
  `tests/conformance/fuzzing/test_signature_method_uri_fail_closed.py` and
  `crates/formspec-signature-cose/src/lib.rs::method_uri_rejection_fixtures_decode_with_expected_reason`.
  `tests/fixtures/cross-stack/004-tampered-signature-failed/formspec-response.json`
  pins primitive verification failure for a byte-mutated `signatureValue` over
  the same authored-signature preimage shape and is exercised by
  `crates/formspec-cross-stack-fixture-harness/tests/bundle_manifest_tests.rs::test_bundle_004_tampered_signature_admission_failed`.

**ADR 0109 surface-split.** Authored-signature envelopes follow the
consumer detached-signature shape (MAP_3 with `{alg, kid, method_uri}` at
COSE label `-65540`). The retired protected-header `profile_id` label
(`-65539`) is permanently tombstoned per ADR 0109 Bound pre-decision #2;
verifiers MUST reject envelopes presenting it with a named "retired
profile_id present" error. The companion `urn:formspec:receipt-method:*`
subspace covers receipt signing per ADR 0111 and MUST NOT overlap with
the response-signing subspace at the URI prefix level.

A drawn signature image, typed name, or provider callback alone is not
sufficient signing intent. A conforming implementation MUST NOT claim authored
signature semantics from `signatureValue` alone without the consent and
signed-payload evidence above. `documentHash` is useful corroborating evidence
for the viewed signing surface, but it is not the normative response-byte
assent binding; `signedPayload.digest` carries that commitment.

Formspec authored-signature verification produces a structured result rather
than only a boolean. At minimum, implementations MUST distinguish these result
codes when reporting verification failure or success:

- `valid`
- `schema-invalid`
- `payload-digest-mismatch`
- `response-pin-mismatch`
- `consent-missing`
- `identity-binding-insufficient`
- `provider-verification-failed`
- `unsupported-signature-method`
- `clock-policy-failed`

For `formspec-response-signing-v1`, verification proceeds by validating the Response schema, checking the Response
pins in `signedPayload`, constructing the Formspec Signed Response Payload by
omitting `authoredSignatures`, canonicalizing with
`formspec-response-signing-v1`, hashing with the v1-required SHA-256
`signedPayload.digestAlgorithm`, comparing the computed digest to
`signedPayload.digest`, checking consent and
signing-intent evidence, and applying method/provider-specific verification
where the signature method requires an external verifier.

> **Example.** A completed Response (this object includes every required
> top-level property in `schemas/response.schema.json` and omits optional
> fields such as `id` and `validationResults` for brevity):
>
> ```json
> {
>   "$formspecResponse": "1.0",
>   "definitionUrl": "https://example.org/forms/intake",
>   "definitionVersion": "2.1.0",
>   "status": "completed",
>   "data": {
>     "firstName": "Ada",
>     "lastName": "Lovelace"
>   },
>   "authored": "2025-07-10T14:30:00Z"
> }
> ```

> **Example.** A completed Response with authored-signature evidence:
>
> ```json
> {
>   "$formspecResponse": "1.0",
>   "definitionUrl": "https://example.org/forms/signature-attestation",
>   "definitionVersion": "1.0.0",
>   "id": "resp-2026-0001",
>   "status": "completed",
>   "data": {
>     "signerName": "Ada Lovelace",
>     "consentAccepted": true,
>     "signatureCapture": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
>     "identityProofRef": "urn:agency.gov:identity-proof:case-2026-0042"
>   },
>   "authored": "2026-04-22T12:00:00Z",
>   "authoredSignatures": [
>     {
>       "signatureId": "sig-2026-0001",
>       "documentId": "benefitsApplication",
>       "signingIntent": "urn:agency.gov:signing-intent:benefits-application-certification:v1",
>       "signatureValue": "0oRWoQExiQEFQnNpZ25lZA==",
>       "signerId": "applicant",
>       "signerName": "Ada Lovelace",
>       "consentAccepted": true,
>       "consentTextRef": "urn:agency.gov:consent:esign-benefits:v1",
>       "consentVersion": "1.0.0",
>       "affirmationText": "I certify under penalty of perjury that this submission is true and complete.",
>       "signedPayload": {
>         "canonicalization": "formspec-response-signing-v1",
>         "digestAlgorithm": "sha-256",
>         "digest": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
>         "responseId": "resp-2026-0001",
>         "definitionUrl": "https://example.org/forms/signature-attestation",
>         "definitionVersion": "1.0.0",
>         "signedAt": "2026-04-22T12:00:00Z",
>         "signingIntent": "urn:agency.gov:signing-intent:benefits-application-certification:v1"
>       },
>       "documentHash": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
>       "documentHashAlgorithm": "sha-256",
>       "identityProofRef": "urn:agency.gov:identity-proof:case-2026-0042",
>       "identityBinding": {
>         "method": "email-otp",
>         "assuranceLevel": "standard",
>         "providerRef": "urn:agency.gov:identity:providers:email-otp"
>       },
>       "signatureProvider": "urn:agency.gov:signature:providers:formspec",
>       "ceremonyId": "ceremony-2026-0001"
>     }
>   ]
> }
> ```

###### Stability Contract

The whole-response `formspec-response-signing-v1` preimage and its enclosing `Sig_structure` together constitute a stability contract. The byte-authority source of truth for the preimage construction is `integrity-stack/crates/integrity-canonical/src/lib.rs` — `CANONICALIZATION_PROFILE` (line 20), `DOMAIN_SEPARATION` (line 23), and `DOMAIN_SEPARATOR_BYTE` (line 35) are the Rust constants from which every conformant runtime derives identical bytes. Any change to the following invariants is a new canonicalization profile (`formspec-response-signing-v2` or higher) requiring a new domain-tag string with a new version segment:

1. **Domain-tag string** — currently `formspec.response.signed-payload.v1`.
2. **`0x00` separator byte** between the domain tag and the canonical payload bytes.
3. **`response_without_authoredSignatures` stripping rule** — strip the `authoredSignatures` array before canonicalization; all other top-level fields (including `id`, `definitionUrl`, `definitionVersion`, `data`, `authored`, `displayedIssuer`, `displayedLocale`, `validationResults`) are part of the canonical payload.
4. **Canonicalization identifier** — currently `formspec-response-signing-v1`; this names the JCS-based canonicalization profile pinned in this section.
5. **Digest algorithm pin** — `signedPayload.digestAlgorithm` is `sha-256` under the v1 profile. A profile that kept items 1-4 unchanged but moved to a different hash algorithm would produce a different `signedPayload.digest` for the same canonical bytes and is therefore a new profile.
6. **COSE `Sig_structure` outer layer** — the cryptographic signing primitive consumes the RFC 9052 `Sig_structure` (`0x84 || tstr("Signature1") || bstr(protected) || 0x40 || bstr(payload_preimage)`), not the raw preimage or its digest string. Changing what wraps the preimage (external AAD, alternate structure tag, alternate protected-header serialization) is a new profile.

Byte-identical enforcement of invariants 1–3 lives in Rust at `integrity-stack/crates/integrity-canonical/src/lib.rs` per ADR 0004. Python and TypeScript implementations check wire-shape only; consult the Rust source for the authoritative byte sequence.

Items 1-5 are versioned by the `canonicalization` identifier in `signedPayload`; item 6 is versioned implicitly through the protected-header `method_uri` registration governed by ADR 0109 — distinct `Sig_structure` shapes ship under distinct `method_uri` values, never under the same one with a behavior fork.

Conformant verifiers MUST reject any authored signature whose protected-header `method_uri` resolves to a profile not present in the verifier's registered profile set; method dispatch is closed-enum at the verifier (see ADR 0109). Profile additions require coordinated preimage definitions, fixture vectors and compatible method dispatch before cryptographic production or verification is enabled. The section profile below defines schema and scope first; it MUST NOT be treated as byte-level conformance until shared integrity-stack vectors and implementation are available. The canonicalization profile and protected-header method URI remain distinct selectors.

#### Declared-Document Attestations

`resolvedDocuments` MAY retain document variants selected from the Definition's
[`documents` declarations](#413-attestable-documents). Each entry records
`documentId`, `locale`, `source`, `mediaType`, `documentHash` and `pinnedAt`.
The Response's exact Definition pin MUST resolve to a valid Definition; source,
media type and source-byte hash MUST match its selected variant. Document IDs
are case-sensitive and locale identity is case-insensitive. Duplicate
document/locale identities MUST be rejected, including case-equivalent locales.
Semantic validation without the pinned Definition MUST refuse these claims;
schema-only validation checks their shape without resolving the Definition.
URL validation MUST NOT fetch content or imply that content was viewed.

`documentHash` is lowercase SHA-256 hex of exact source bytes, using the
Definition's existing inline decoding and hash rules. An optional
`presentationHash` retains the existing `trellis-presentation-artifact-v1`
SHA-256 commitment over bytes selected by the declared P12 presentation adapter;
the default adapter selects exact source bytes. Its maintained Integrity owner
frames the UTF-8 tag and selected bytes with their respective unsigned
32-bit big-endian lengths. This is distinct from plain source-byte hashing and
the Response profile's NUL framing. Formspec binds the supplied value without
introducing another renderer or hashing implementation. Its presence is not
proof of display or reading; absence makes no presentation-byte claim.

Declared-document assent MUST use the typed root extension
`extensions["x-formspec-document-attestations"]`, version `1.0`. One completed
Response snapshot with a stable `id` represents one signing gesture. The
extension commits `signingActId`, `fieldPath`, signer identity claims, signing
time and intent, consent and affirmation text references, provider, ceremony,
and the exact `attestations` selections. These are ordinary root data and
therefore enter the **unchanged** `formspec-response-signing-v1` preimage.
The separate `x-formspec-signing-content` ceremony assertions retain their
existing meaning; they neither replace nor imply this document commitment.

`fieldPath` MUST be a concrete resolved Field path in the pinned Definition and
Response data, including valid repeat containers and indexes when applicable.
Group, display and wildcard paths MUST be rejected. The selected document-ID
set MUST equal that Field's `attests` set. Several actually selected locales of
one document MAY be attested; other resolved documents MAY remain unattested.
A Field value, a resolved entry or a prepared commitment without attached
authored records is not evidence of assent.

Each selection requires a unique `signatureId`, a closed
`documentRef: {documentId, locale}` and an explicit nullable
`witnessedSignatureRef`. Each selection MUST resolve to exactly one retained
document variant; duplicate selection identities MUST be rejected.
`consentAccepted` MUST be `true`. The optional shared `signerEvidence`,
`identityProofRef` and `identityBinding` are signed claims, not independent
proof that a host authenticated those claims.

Finalization MUST emit all selected `authoredSignatures` records atomically.
Every record MUST carry the committed `signingActId`, `documentRef`,
`witnessedSignatureRef` and `signerId`; its `documentId` MUST equal the selected
document ID. `documentHash` and optional `presentationHash` MUST mirror the
resolved entry, including optional-field presence, with `documentHashAlgorithm`
equal to `sha-256`. Shared signer, intent, consent, affirmation, provider and
ceremony metadata MUST exactly mirror the root commitment, including absence
versus presence of optional claims. The existing `signedPayload.signedAt` MUST
equal the committed signing time; no additional outer signing-time field is
introduced. Both existing intent copies and the Response/Definition pins MUST
agree with their committed sources.

All records for that gesture MUST contain the same genuine COSE signature and
whole-Response digest. Their record IDs and selections MUST exactly match the
committed list: missing, extra or duplicate records MUST be rejected. New
document claims without their typed root commitment MUST be rejected.
Declared-document production and verification MUST refuse the section-signing
profile; this extension does not establish section-byte coverage.

A producer or verifier MUST capture its supplied Response, Definition,
selections, metadata, signature bytes and expected-key inputs before yielding
to asynchronous work. It MUST derive checks and emitted records from that same
captured snapshot. Preparing a snapshot does not complete
the signing act. Finalization MUST reconstruct the maintained canonical bytes
and digest and obtain a genuine verified result through the maintained
method registry and verifier before attaching records. Unsupported, unavailable
and failed verification remain distinct outcomes; none emits successful records.
A later verification receipt remains separate from signer assent.

A non-null `witnessedSignatureRef` is the intrinsic Formspec tuple
`{responseId, signatureId, signedPayloadDigest}`, with a lowercase SHA-256
digest. It MUST identify exactly one genuinely verified **declared-document**
record in explicitly supplied, separately retained Response snapshots with
their pinned Definitions and expected keys. Generic legacy primitive signature
success does not prove that its outer document and signer metadata were
committed. Missing, ambiguous, digest-mismatched or unverified targets MUST be
rejected. Verification is finite over supplied artifacts; it MUST NOT fetch
external witnesses or infer workflow authority. Structural/native lint alone
does not establish an external witness's cryptographic validity.

Each later gesture produces a separately retained immutable snapshot. Changing
root claims invalidates earlier signatures on the changed snapshot; an unchanged
earlier snapshot remains independently verifiable. Implementations MUST NOT
paste earlier signatures into changed roots or relax Response-pin equality.
Legacy authored records without these additions retain their existing behavior
and acquire no declared-document assertion. Legacy emit/attach operations that
cannot carry the committed root MUST reject new claims rather than drop them.

Formspec authored evidence remains distinct from WOS-governed provenance.
WOS resolves the intrinsic witness tuple through an accepted principal's
`sourceResponseRef`, `sourceSignatureId` and `signedPayloadDigest`, with its
existing Definition, document, intent and identity policy checks. Its
`witnessedSignatureRef` then names that principal's existing outer provenance
record `id`. Formspec does not invent a WOS affirmation identifier or claim that
this schema addition implements downstream admission or Trellis verification.

#### Section-Signature Scope

`formspec-response-section-signing-v1` is a separate authored-signature
profile. It preserves the whole-response profile unchanged. A section signature
MUST carry `partyRole` and `coveredPaths` on that `AuthoredSignature` record;
these fields MUST NOT be interpreted as a partial scope for
`formspec-response-signing-v1`. The whole-response profile does not admit these
section-scope fields.

`partyRole` MUST resolve to a `parties[*].roleId` in the pinned Definition.
`coveredPaths` MUST be a nonempty set of unique, canonical resolved Field paths
relative to `Response.data`, using Core §4.3.3 dot notation and concrete
zero-based repeat indexes, for example `parents[0].income`. Wildcards, JSON
Pointer aliases, leading-zero indexes, FEL selectors, group shorthand and
metadata paths are not covered-path representations. Array order carries no
scope meaning. Each path MUST resolve to a Field in the pinned Definition and
the signed Response revision. An attachment is covered as its complete field
value, not as individual file-reference properties. Schema validation checks
syntax; role existence, resolution, signer authority and effective `signedBy`
coverage require Definition-aware semantic validation.

The section payload MUST bind the signature's `partyRole`, complete
`coveredPaths` set and the owner's attested values at those paths, together
with `signedPayload.responseId`, `definitionUrl`, `definitionVersion`,
`signedAt` and `signingIntent`. The role and coverage are signed inputs even
though they are stored beside `signedPayload`, not inside it. Party-scoped
consent, identity and ceremony evidence MUST describe what that party saw and
affirmed. An independently entered shared answer MUST retain its party
attribution; one party's edit MUST NOT silently replace another party's
attested value.

Whole-Response signatures cover `explanations`. The decision on whether an
instance entry joins a section when its `path` lies in `coveredPaths`, or a
group entry joins when every stored path lies there, is deferred to the next
section signature profile revision.

A change to a covered value, role or covered-path set makes that signature
insufficient for the revised section and requires its owner to sign again.
Changes outside that section MUST NOT invalidate an unchanged section
signature. Hosts MUST retain earlier signed revisions and explicit references
to their replacements; `authoredSignatures` remains the signature authority,
not a separate signing-state array. Concrete repeat indexes identify positions
within the signed revision: insertion, deletion or reorder MUST NOT silently
retarget an earlier signature. A report certifier's section MAY cover the
entire report the certifier attests to, not only the certifier's identity
fields. A separate certification Response remains a separate signed Response.

The assembled current Response is complete only when all required parties
have current signatures satisfying the effective policy. Acceptance MUST
check the current Response and signatures atomically, including role,
coverage and section digests. Retry MUST NOT create another intake or case.
These are semantic requirements; this schema addition does not implement
engine enforcement or change Intake Handoff party activation.

Formspec owns these schema names, path representation and scope semantics.
The canonical signed-section byte encoding, domain separation and shared
positive/negative vectors are owned by integrity-stack. This section does not
reuse the whole-response preimage for a section or prescribe a speculative
encoding. A processor lacking registered section-byte support MUST reject
section cryptographic production/verification as unsupported, even when the
Response is schema-valid. Shape fixtures use illustrative digests and are
not signed-byte vectors. Section byte support and independent re-signing
require those shared vectors before runtime conformance can be claimed.

`IntakeHandoff.responseHash` commits the complete transferred Response,
including every current `authoredSignatures` entry, under the handoff's
existing hash rules. It is distinct from each section's
`signedPayload.digest`. Initial intake MUST preserve the whole Response,
including identity/version pins, captured data, emitted metadata, displayed
language and issuer, and authored signatures. It MUST NOT flatten the Response
to answers or replace the whole handoff hash with a section digest.

#### Issuer Binding

A Definition MAY declare `issuer`. The property binds the Definition to the
respondent-facing Issuer identity described in
[`specs/issuer/issuer-spec.md`](../issuer/issuer-spec.md). The binding accepts
either a full inline Issuer document or exactly `{ "url": "..." }`; the URL-ref
branch is deliberately strict (`additionalProperties: false`) so processors can
distinguish an embedded Issuer from a fetchable Issuer reference without
heuristics.

Renderers resolve Issuer identity with this cascade:

1. host override,
2. Definition declaration,
3. unbranded fallback.

The host override is a full Issuer document or a URL to one. It is not a partial
overlay. If no host override and no Definition declaration exists, the renderer
MUST render the Definition without Issuer chrome rather than inventing identity.

Two host-override transports are normative. The embed-time config object is the
trusted programmatic transport supplied by the deployment host. The
`?_issuer=<url-encoded-issuer-document-url>` query parameter is
respondent-controllable; renderers MUST apply it only when the override URL's
origin is in a deploy-time allowlist, MUST ignore it when no allowlist is
configured, and MUST display a visible indicator when query-supplied Issuer
branding is applied. When both transports are present, embed-time config wins.

When a host override is active, the renderer walks only the host-injected
Issuer's `parentOrganization` chain. It MUST NOT fetch, render, or merge the
Definition-declared Issuer chain. This two-chain rule keeps template authorship
and deployment-host branding auditable without producing a blended authority
story.

Theme remains presentation tier. Theme MAY define how issuer chrome is laid out,
colored, or sized. Theme MUST NOT define who the Issuer is. Issuer identity data,
including name, parent chain, logo URL, contact point, jurisdiction, and document
identity, lives in the Issuer document.

Response `displayedIssuer` records the resolved primary Issuer at submit time.
Under `formspec-response-signing-v1`, the only top-level
field omitted from the JCS preimage is `authoredSignatures`; `displayedIssuer`
therefore remains inside `response_without_authoredSignatures` and inside the
signed-payload digest. No canonicalization-profile change is required for
Issuer pinning.

Response `displayedLocale` records the Locale document whose strings the
respondent saw at submit time — its normalized `locale` tag and `version`, the
document's identity within the pinned Definition (Locale spec: target plus
locale), and its `url` when it declares one — mirroring `displayedIssuer`. It is
absent only when no Locale document was loaded, meaning the Definition's inline
wording was shown. The pin matters
because what the respondent certified to is the wording they were shown, not
the Definition's inline text a later reader might assume: pinning only
`definitionUrl`/`definitionVersion` leaves the actual on-screen language
unrecorded whenever a Locale document translated it. Under the whole-response profile, by the same
`authoredSignatures`-only omission rule, `displayedLocale` remains inside
`response_without_authoredSignatures` and inside the signed-payload digest. No
canonicalization-profile change is required for Locale pinning.

#### 2.1.6.1 Intake Handoff

An **Intake Handoff** is the boundary record emitted when a Formspec intake
session is ready to be accepted by a workflow, case-management, or orchestration
system. It binds the validated, canonical Response to its ValidationReport and
respondent-ledger head, but it does not create, own, or advance a governed case.
Any host-created intake record or case-acknowledgment record is outside
Formspec.

The canonical structural contract for Intake Handoff properties is generated
from `schemas/intake-handoff.schema.json`:

<!-- schema-ref:start id=core-intake-handoff-top-level schema=schemas/intake-handoff.schema.json pointers=# -->
<!-- generated:schema-ref id=core-intake-handoff-top-level -->
| Pointer | Field | Type | Required | Notes | Description |
|---|---|---|---|---|---|
| `#/properties/$formspecIntakeHandoff` | `$formspecIntakeHandoff` | <code>string</code> | yes | const: <code>"1.0"</code>; critical | Intake Handoff specification version. MUST be '1.0'. |
| `#/properties/actorRef` | `actorRef` | <code>composite</code> | no | — | Optional reference to the actor who submitted or caused the handoff. |
| `#/properties/caseRef` | `caseRef` | <code>composite</code> | no | critical | Reference to the governed case identity when one already exists, as emitted on the handoff. Required for workflowInitiated handoffs and absent or null for publicIntake handoffs. The host MAY map this value to a canonical governed-case id for storage; adapter finalization that compares the handoff to an accepted attach disposition MUST use this handoff string (or host-defined equivalence), not only a post-resolution canonical id absent from the handoff. |
| `#/properties/definitionRef` | `definitionRef` | <code>&#36;ref</code> | yes | <code>&#36;ref</code>: <code>#/&#36;defs/DefinitionRef</code>; critical | Pinned Formspec Definition identity used to interpret responseRef. This carries the same pinning semantics as Response.definitionUrl plus Response.definitionVersion, but as a nested object. |
| `#/properties/extensions` | `extensions` | <code>&#36;ref</code> | no | <code>&#36;ref</code>: <code>#/&#36;defs/Extensions</code> | — |
| `#/properties/handoffId` | `handoffId` | <code>string</code> | yes | critical | Stable identifier for this handoff object. It should be idempotent for the same submitted intake session. |
| `#/properties/initiationMode` | `initiationMode` | <code>string</code> | yes | enum: <code>"workflowInitiated"</code>, <code>"publicIntake"</code>; critical | Case initiation topology. 'workflowInitiated' means an existing workflow task or case requested this intake and caseRef is required; binding checks that tie acceptance to this handoff MUST use the same caseRef string as carried in the document (unless a host profile defines explicit equivalence). 'publicIntake' means a respondent began from an open form and no governed caseRef exists on the handoff; governed case identity after acceptance is host-owned outside this document. |
| `#/properties/intakeSessionId` | `intakeSessionId` | <code>string</code> | yes | critical | Identifier for the intake session that produced the response and ledger evidence. |
| `#/properties/ledgerHeadRef` | `ledgerHeadRef` | <code>&#36;ref</code> | yes | <code>&#36;ref</code>: <code>#/&#36;defs/Ref</code>; critical | Reference to the respondent-ledger head event or checkpoint at handoff time. |
| `#/properties/occurredAt` | `occurredAt` | <code>string</code> | yes | critical | RFC 3339 timestamp when the handoff was produced. |
| `#/properties/responseHash` | `responseHash` | <code>&#36;ref</code> | yes | <code>&#36;ref</code>: <code>#/&#36;defs/HashString</code>; critical | Digest of the canonical Response envelope referenced by responseRef, including the current authoredSignatures array when signatures are present. This handoff digest is distinct from authoredSignatures[*].signedPayload.digest, which hashes the signer-assented payload selected by signedPayload.canonicalization: the whole Response with authoredSignatures omitted, or that signature's bound section. responseHash always covers the complete transferred Response, never just a section. |
| `#/properties/responseRef` | `responseRef` | <code>&#36;ref</code> | yes | <code>&#36;ref</code>: <code>#/&#36;defs/Ref</code>; critical | Reference to the persisted canonical Formspec Response produced by the intake session. |
| `#/properties/subjectRef` | `subjectRef` | <code>composite</code> | no | — | Optional reference to the person, organization, asset, or matter that the intake concerns. |
| `#/properties/validationReportRef` | `validationReportRef` | <code>&#36;ref</code> | yes | <code>&#36;ref</code>: <code>#/&#36;defs/Ref</code>; critical | Reference to the immutable ValidationReport snapshot evaluated before handoff. |
<!-- schema-ref:end -->

The generated table above defines required and optional properties. Prose
requirements in this section describe semantics that the schema alone cannot
express.

An Intake Handoff has two first-class initiation modes:

- `workflowInitiated` means a workflow task, governed case, or host process
  requested the intake. The handoff MUST include `caseRef`.
- `publicIntake` means a respondent began from an open intake surface. The
  handoff MUST NOT include a non-null `caseRef`; the accepting workflow host MAY
  create a governed case after accepting the handoff.

**Handoff `caseRef` string vs host canonical case id (normative).** For
`workflowInitiated`, the handoff's `caseRef` is the authoritative
handoff-carried governed-case handle as emitted with the document. A conforming
host or adapter that finalizes acceptance against this handoff MUST compare an
accepted attach disposition to that same `caseRef` string (after any
Unicode-whitespace normalization defined solely by the host profile), unless the
host profile defines explicit string-equivalence rules (for example alias tables).
The host MAY resolve `caseRef` to exactly one governed case and then use a
canonical minted identifier for durable records, provenance outputs, and queue
routing; those identifiers MUST NOT be substituted into the handoff JSON in
place of the emitted `caseRef`. For `publicIntake`, governed case identity after
acceptance is entirely outside the handoff; it is established by host policy
and bounded acceptance metadata, not by `caseRef` on this object.

Formspec owns the intake session, canonical Response, ValidationReport
snapshot, and respondent-ledger evidence. The workflow host owns governed case
identity, case lifecycle policy, task assignment, and the `case.created` event
or equivalent domain event.

The `definitionRef` tuple pins the Definition used to interpret `responseRef`.
A conforming acceptor MUST NOT replace that tuple with a newer Definition
version while accepting the handoff. This is the same version-pinning rule used
for Response processing (Core S6.4, VP-01), but Intake Handoff carries the
tuple as `definitionRef.url` and `definitionRef.version` instead of top-level
`definitionUrl` and `definitionVersion`.

The `responseHash` binds the handoff to the canonical Response envelope
referenced by `responseRef`. When that envelope carries `authoredSignatures`,
`responseHash` covers the current signature array. For the `sha256` algorithm
it is `sha256:` followed by the lowercase hexadecimal SHA-256 of

```text
handoff_preimage =
  UTF8("formspec.response.handoff.v1") ||
  0x00 ||
  JCS(response)
```

where `response` is the complete Response object, including
`authoredSignatures`, and `JCS(...)` is as defined for the Signed Response
Payload preimage. The domain string differs from the signed-payload domain so
that the two preimages can never coincide. This handoff digest is not
the signer-assent digest: `authoredSignatures[*].signedPayload.digest` hashes
the Formspec Signed Response Payload with `authoredSignatures` omitted. A
conforming acceptor SHOULD verify `responseHash` before creating or updating
any governed case state and MAY separately require authored-signature
verification before accepting signed intake.

The `ledgerHeadRef` identifies the respondent-side material history available
at handoff time. Systems such as Trellis MAY anchor this evidence, but they
MUST treat the handoff as evidence about intake completion, not as the case
creation authority.

`intakeSessionId` identifies the intake run that produced `responseRef`,
`validationReportRef`, and `ledgerHeadRef`. `occurredAt` records the RFC 3339
time when that validated evidence crossed the boundary into workflow-host
acceptance.

Reference resolution policy, stale-ledger policy, and host-specific acceptance
checks beyond Formspec structural validity are out of scope for Formspec Core
unless a host profile defines stricter rules.

> **Example.** A public intake handoff with no governed case identity yet:
>
> ```json
> {
>   "$formspecIntakeHandoff": "1.0",
>   "handoffId": "handoff-public-2026-0001",
>   "initiationMode": "publicIntake",
>   "definitionRef": {
>     "url": "https://example.gov/forms/benefits-intake",
>     "version": "1.0.0"
>   },
>   "responseRef": "urn:formspec:response:resp-2026-0001",
>   "responseHash": "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
>   "validationReportRef": "urn:formspec:validation-report:vr-2026-0001",
>   "intakeSessionId": "session-2026-0001",
>   "ledgerHeadRef": "urn:formspec:respondent-ledger-event:evt-2026-0003",
>   "occurredAt": "2026-04-22T17:15:00Z"
> }
> ```

> **Example.** A workflow-initiated handoff tied to an existing case:
>
> ```json
> {
>   "$formspecIntakeHandoff": "1.0",
>   "handoffId": "handoff-workflow-2026-0001",
>   "initiationMode": "workflowInitiated",
>   "caseRef": "urn:wos:case:case-2026-0042",
>   "definitionRef": {
>     "url": "https://example.gov/forms/benefits-intake",
>     "version": "1.0.0"
>   },
>   "responseRef": "urn:formspec:response:resp-2026-0001",
>   "responseHash": "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
>   "validationReportRef": "urn:formspec:validation-report:vr-2026-0001",
>   "intakeSessionId": "session-2026-0001",
>   "actorRef": "urn:iam:actor:user-123",
>   "subjectRef": "urn:party:person:applicant-456",
>   "ledgerHeadRef": "urn:formspec:respondent-ledger-event:evt-2026-0003",
>   "occurredAt": "2026-04-22T17:15:00Z"
> }
> ```

##### 2.1.6.1.1 formspecSealFence — caller-asserted identity of the sealed response

A conforming Formspec receipt-payload emitter MUST include a `formspecSealFence`
map carrying the caller-asserted identity of the sealed Formspec response. The
fence is the value a downstream verifier compares against the corresponding
field in the verified export-event payload; mismatch is a structural
verification failure. Responsibility for the fence's hash fields matching the
canonical Response bytes rests upstream at receipt emission — the shipping
verifier checks fence equality, not hash recomputation.

The receipt-payload top-level sibling keys (`responseId`, `formVersionId`,
`responseHash`, `signedPayloadDigest`) are camelCase and produced by the
receipt-emission point (`formspec-server/crates/formspec-server/src/services/receipts.rs:949-958`).
The `formspecSealFence` value carries the same identity in snake_case keys
because the Rust authority struct `FormspecResponseFence`
(`formspec-server/crates/formspec-server-ports/src/lib.rs:1601-1608`) does not
carry `#[serde(rename_all = "camelCase")]`. Both surfaces are normative as
shipped; verifiers MUST read the snake_case form when projecting the fence.

Wire shape of `formspecSealFence`:

| Field | Type | Description |
|---|---|---|
| `response_id` | `string` | Globally unique response identifier (TypeId form). MUST equal the receipt-payload sibling `responseId`. |
| `form_version_id` | `string` | Form version the response was submitted against. MUST equal the receipt-payload sibling `formVersionId`. |
| `response_hash` | HashString (`^[A-Za-z0-9._:+-]+:.+$`) | Algorithm-prefixed canonical digest of the Response envelope (see §2.1.6 `responseHash` and the `HashString` definition in `schemas/intake-handoff.schema.json`). The prefix names the hash function used. |
| `signed_payload_digest` | object \| null | `null` when no signed-payload digest exists for the response; present (object) otherwise. When non-null, the object carries `algorithm` (string naming the hash function) and `digest_hex` (BARE hex, not algorithm-prefixed). |

The `signed_payload_digest` shape mirrors `ResponseSignedPayloadDigest`
(`formspec-server/crates/formspec-server-ports/src/lib.rs:475-479`). The
algorithm prefix is encoded structurally in `algorithm`, NOT inline in
`digest_hex`, in contrast to `response_hash` which uses the algorithm-prefixed
HashString form.

Example receipt-payload fragment showing the camelCase top-level / snake_case
fence boundary:

```json
{
  "responseId": "resp_01jc7v9q3a8m6w2k4r6t8y0b1c",
  "formVersionId": "fv_01jc7v8h2p9k4m6r8t0w2y4z6a",
  "responseHash": "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "signedPayloadDigest": {
    "algorithm": "sha256",
    "digest_hex": "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"
  },
  "formspecSealFence": {
    "response_id": "resp_01jc7v9q3a8m6w2k4r6t8y0b1c",
    "form_version_id": "fv_01jc7v8h2p9k4m6r8t0w2y4z6a",
    "response_hash": "sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "signed_payload_digest": {
      "algorithm": "sha256",
      "digest_hex": "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"
    }
  }
}
```

Verifier obligations (shipping behavior — see
`formspec-server/crates/formspec-server-verifier-integrity/src/lib.rs:223-335`):

- Locate the `formspec.response.submitted` export event whose payload names
  the expected `response_id` (matched against `aggregateId`, or
  `payload.responseId`, or `payload.formspecSealFence.response_id`); if no
  such event exists in the verified bundle, emit
  `formspec_response_fence_missing`.
- On the candidate event payload, require `aggregateType == "response"` and
  `aggregateId`, `payload.responseId`, `payload.formVersionId`,
  `payload.responseHash` to equal the corresponding caller-supplied fence
  fields as strings.
- Compare `payload.signedPayloadDigest` to the caller-supplied
  `signed_payload_digest` (serialized to JSON, `null` when absent) by
  structural JSON equality.
- Compare `payload.formspecSealFence` to the caller-supplied fence (the full
  `FormspecResponseFence`, snake_case keys) by structural JSON equality.
- Any failed comparison emits `formspec_response_fence_mismatch` against the
  event's canonical event hash. The fence is verdict-bound — there is no
  partial-credit path that admits the bundle while one of these checks
  fails.

#### 2.1.7 Data Source

A Definition-local **Data Source** is an entry in the top-level `instances`
object that makes external or supplemental data available to FEL expressions at
runtime. Definition-local Data Sources are the mechanism by which secondary
instances (§2.1.2) are populated.

The property name in `instances` is the source name. It is the identifier used
in `@instance('name')` references and MUST match
`^[a-zA-Z_][a-zA-Z0-9_]*$`.

The peer [Data Sources companion specification](../data-sources/data-sources-spec.md)
defines app-level source catalogs for consumers such as Surface prefill and
widget inputs. Only Definition-local `instances` supply FEL `@instance()` values.

Each Data Source MUST also declare its content via one of the following
mechanisms:

| Mechanism | Property | Description |
|-----------|----------|-------------|
| **Inline** | `data` (JSON object or array) | The data is embedded directly in the Definition document. Suitable for small, static lookup tables (e.g., country codes, status enums). |
| **URL** | `source` (string, URI) | The data is fetched from an external endpoint at form-load time. The response MUST be a JSON document. The processor MAY complete the first Rebuild before the fetch returns. On success it MUST install the payload and apply any still-pending creation-time `seedFrom` / `prePopulate` (§4.2.2.1). On failure, authored `data` remains the fallback (§4.4); without a fallback, `@instance()` is null and `seedFrom` uses `N = 0`, and the processor SHOULD emit a diagnostic — not a blocking load error. Later refresh MUST NOT restomp person edits (FH-064). |
| **Filed Response** | `response` (`ResponseSelection`) | Selects authorized Responses by Definition and subject keys in the same scope, including a current draft when requested. Requires a path-keyed `schema` and delivers the selected `Response.data` projection (§4.4.1). |
| **Host function** | `source` (string, `formspec-fn:` URI) | The data is supplied by the host environment via a named callback. The URI scheme `formspec-fn:` identifies a host-registered function (e.g., `"formspec-fn:lookupPatient"`). The host maps the function name to a callback. This allows integration with application-specific data layers without embedding external URLs in the Definition. |

A Data Source MUST declare exactly one of `source`, `response`, or `data`
alone; `data` MAY also back either external source as a fallback. A `response`
source MUST include a `schema` declaring the exact paths and types to project
(§4.4.1). For other sources, `schema` is OPTIONAL and informative; processors
are not required to validate their contents against it.

Secondary instances populated by Data Sources are **read-only** during form
completion unless declared `readonly: false`, which admits host writes only
(§4.4.1). No Bind targets a path within a secondary instance — Bind paths
resolve to Items (§4.3.3) — and a conformant processor MUST signal a definition
error if such a Bind is encountered.

Repeatable Groups MAY declare `seedFrom` to open `$primary` rows from a secondary-instance array at creation time, after host primary data (§4.2.2.1).
Repeatable Groups MAY also declare `rowReferences` (§4.2.2.2) naming same-scope completed `ResponseSelection` queries and a `keyField`; at Submit, removing a row whose key is referenced by any selected filed Response MUST fail closed with `REFERENCED_ROW_REMOVED` (`context.missingKey`), without disclosing foreign-form or cross-scope data.

> **Example.** Data source declarations:
>
> ```json
> {
>   "instances": {
>     "countryCodes": {
>       "data": [
>         { "code": "US", "label": "United States" },
>         { "code": "GB", "label": "United Kingdom" },
>         { "code": "CA", "label": "Canada" }
>       ]
>     },
>     "priorYear": {
>       "response": {
>         "definition": { "url": "https://example.org/forms/annual-report" },
>         "subject": [
>           { "key": "year", "op": "eq", "from": { "subject": "year" }, "offset": -1 }
>         ],
>         "status": "completed", "whenNone": "empty",
>         "cardinality": "latest", "pin": "none"
>       },
>       "schema": { "totalIncome": "decimal" },
>       "data": {}
>     },
>     "inventory": {
>       "source": "formspec-fn:loadInventoryData"
>     }
>   }
> }
> ```
>
> These data sources are then referenced in FEL expressions:
>
> ```
> @instance('priorYear').totalIncome
> @instance('countryCodes')  
> ```

### 2.1.N Cross-record fact authority (normative)

When facts about a signing event or response are recorded in more than one
layer (Formspec Response, WOS provenance, Trellis ledger), exactly one record
is the source-of-truth. Every other record is derived or corroborating.
Divergence between the source-of-truth and any derived record is a MUST-fail
at admission.

| Fact | Source-of-truth record (canonical) | Derived / corroborating |
|---|---|---|
| Signer identity | `Response.authoredSignatures[*].signerId` | `RespondentLedger.signature*` events; WOS `SignatureAffirmation.signerId` |
| Canonical signed bytes | `Response.authoredSignatures[*].signedPayload` (the bytes the signer assented to) | `signedPayload.digest`; Trellis `065-certificates`; UCA |
| Signed-at timestamp | `Response.authoredSignatures[*].signedPayload.signedAt` (the field within the signed payload) | ledger-event timestamp; WOS affirmation timestamp; response consent path |
| Signing intent | `Response.authoredSignatures[*].signedPayload.signingIntent` | WOS `SignatureAffirmation.signingIntent` |
| Document binding | `Response.authoredSignatures[*].documentHash` and `signedPayload.responseId` | top-level Response `id` (MUST equal `signedPayload.responseId`) |
| Ceremony state | WOS workflow state machine | nothing |
| Custody / integrity at rest | Trellis ledger envelope | nothing |
| Verification result | `VerificationReceipt.receiptBytes` (the signed receipt) when present, else receipt fields | WOS `primitiveVerification`; admission record |
| What was read | `Response.resolvedInstances` | Server evaluation receipt |
| Review outcome | WOS determination | `DispositionAuthority` answers |

The whole-Response canonicalization profile omits `authoredSignatures`.
Consequently, nesting `signedAt`, `signingIntent`, or a document hash in that
evidence record does not itself place those facts in the signed bytes. A
producer that claims to bind these act facts MUST retain them in covered
Response content and admission MUST compare the evidence fields with that
covered record. The recognized signing-content extension (§8.4.1) supplies
this record for a delegated whole-Response act.

### 2.2 Relationships

The six core abstractions relate to each other as follows. A conformant
processor MUST maintain these relationships.

```
┌────────────────────────────────────────────────────────────────┐
│                         Definition                         │
│  (url + version = unique identity)                         │
│                                                            │
│  ┌────────────┐  ┌──────────┐  ┌────────────┐  ┌────────────┐  │
│  │ Items      │  │ Binds    │  │ Shapes     │  │ Data       │  │
│  │ (tree)     │  │ (list)   │  │ (list)     │  │ Sources    │  │
│  └──────┬─────┘  └────┬─────┘  └─────┬──────┘  └────────────┘  │
│       │             │             │                            │
└───────┼─────────────┼─────────────┼────────────────────────────┘
       │             │             │
       │    target    │    target   │
       │   (by path)  │  (by path)  │
       ▼             ▼             ▼
┌─────────────────────────────────────────┐
│        Instance (JSON object)          │
│  Mirrors Item tree structure.          │
│  Contains current field values.        │
└───────────────────┬─────────────────────┘
                    │
                    │ contained in
                    ▼
┌─────────────────────────────────────────┐
│          Response                      │
│  references Definition (url+version)   │
│  contains Instance (data)              │
│  carries metadata (who, when, status)  │
└─────────────────────────────────────────┘
```

**Formal relationship constraints:**

1. A Definition MUST contain one or more Items. Items form a tree (a single
   root list of Items, each of which may have `children`).
2. A Definition MAY contain zero or more Binds. Each Bind MUST reference at
   least one Item by path. A conformant processor MUST signal an error if a
   Bind’s `target` does not resolve to any Item in the Definition.
3. A Definition MAY contain zero or more Validation Shapes. Each Shape MUST
   reference at least one Item by path.
4. A Response MUST reference exactly one Definition by the tuple
   `(definitionUrl, definitionVersion)`.
5. A Response contains exactly one primary Instance. The Instance’s structure
   MUST conform to the Definition’s Item tree.
6. Binds and Shapes operate on Instance data. They reference Items by path,
   and those paths resolve to nodes in the Instance.

### 2.3 The Three Layers

Formspec enforces a strict **three-layer separation of concerns**. This
separation is not a suggestion — it is an architectural invariant.

#### Layer 1: Structure Layer (Items)

The Structure Layer answers the question: **WHAT data is collected?**

This layer defines:

- The hierarchical tree of fields, groups, and display nodes.
- Each field’s data type.
- Which groups are repeatable.
- The set of valid options for choice fields.
- Labels and help text (as human-readable metadata, not rendering instructions).

The Structure Layer is a pure schema. It contains no logic, no expressions, and
no conditional behavior. A Definition consisting only of a Structure Layer is
valid — it describes a simple, static form.

#### Layer 2: Behavior Layer (Binds + Shapes)

The Behavior Layer answers the question: **HOW does data behave?**

This layer defines:

- Computed values (`calculate` Binds).
- Conditional visibility (`relevant` Binds).
- Dynamic required/read-only state (`required`, `readonly` Binds).
- Per-field constraints (`constraint` Binds).
- Cross-field and cross-section validation (Shapes).
- Default values (`default` Binds).

All behavior is expressed in FEL (§3). The Behavior Layer is reactive: when
data changes, affected expressions are re-evaluated automatically.

The Behavior Layer MUST NOT contain any rendering instructions, layout
directives, widget specifications, or style information. It operates entirely
in the data/logic domain.

#### Layer 3: Presentation Layer

The Presentation Layer answers the question: **HOW is data displayed?**

This specification provides OPTIONAL **presentation hints** — advisory
metadata that helps renderers make informed decisions about widget selection,
layout, and accessibility. Presentation hints are defined in §4.2.5
(per-item) and §4.1.1 (form-wide).

Presentation hints are strictly advisory:

- A conforming processor MAY ignore any or all presentation hints.
- A conforming definition MUST NOT require presentation hints for correct
  data capture, validation, or submission.
- Hints MUST NOT alter data semantics, validation results, or processing
  behavior.

The following remain **out of scope** and are NOT defined by this
specification:

- Rendering engines, widget toolkits, or CSS.
- Platform-specific affordances (touch targets, screen reader APIs).
- Navigation and focus management.
- Visual style, themes, and branding.

The [Formspec Theme Specification](theme-spec.md) defines sidecar theme
documents that override Tier 1 presentation hints with a selector cascade,
design tokens, widget configurations, and page layout. Companion
specifications MAY standardize additional Presentation Layer schemas
(e.g., component models). Such specifications are independent of this
document.

This separation ensures that a single Definition can drive a web form, a mobile
form, a PDF rendering, a voice-guided form, and an API-only validation endpoint
— all without modification.

### 2.4 Processing Model

Formspec defines a four-phase processing cycle, adapted from the XForms
processing model, that governs how changes in Instance data propagate through
Binds and Shapes. A conformant processor MUST implement these four phases and
MUST execute them in the specified order.

Creation-time values (`minRepeat` padding, `seedFrom`, `prePopulate`, and
`initialValue`) are outside this cycle. A processor re-evaluating an existing
Response MUST NOT apply them.

#### Phase 1: Rebuild

**Trigger:** The structural shape of the Instance has changed — specifically,
a repeat instance has been added or removed, or the Definition itself has been
replaced (e.g., version migration).

**Action:** The processor MUST:

1. Re-index all Items, updating path-to-node mappings for any repeat instances.
2. Reconstruct the dependency graph. The dependency graph is a directed acyclic
   graph (DAG) where each node is a Bind or Shape expression and each edge
   represents a field reference within that expression. New repeat instances
   introduce new nodes; removed repeat instances remove nodes.
3. Validate that the dependency graph remains acyclic. If a cycle is detected,
   the processor MUST signal a definition error and MUST NOT proceed to
   Phase 2.

**Postcondition:** The dependency graph accurately reflects the current
structure of the Instance.

> *Informative note:* For Definitions with no repeatable groups, the Rebuild
> phase is a no-op after initial load. Processors MAY optimize accordingly.

#### Phase 2: Recalculate

**Trigger:** One or more field values in the Instance have changed (via user
input, programmatic update, or a prior Recalculate pass), or Phase 1 has
completed.

**Action:** The processor MUST:

1. Identify the set of **dirty nodes** — fields whose values have changed
   since the last Recalculate.
2. Compute the **affected subgraph** — the transitive closure of all nodes
   reachable from the dirty nodes in the dependency graph.
3. Topologically sort the affected subgraph.
4. Evaluate each Bind expression in topological order:
   - `calculate` — Compute the value and write it to the Instance. If the
     computed value differs from the current value, mark the target node as
     dirty (which may expand the affected subgraph; the processor MUST
     iterate until no new dirty nodes are produced, up to a
     processor-defined limit of at least 100 iterations).
   - `relevant` — Evaluate and store the boolean result. If a node transitions
     from relevant to non-relevant, the processor MUST mark all descendant
     nodes as non-relevant. If a node transitions from non-relevant to
     relevant, the processor MUST re-evaluate all descendant Binds.
   - `required` — Evaluate and store the boolean result.
   - `readonly` — Evaluate and store the boolean result.

**Postcondition:** All `calculate`, `relevant`, `required`, and `readonly`
Bind states are consistent with current Instance data. The Instance contains
no stale computed values.

**Minimal recalculation:** A conformant processor MUST NOT re-evaluate Bind
expressions that are not in the affected subgraph. This is the minimal
recalculation guarantee, borrowed from XForms.

#### Phase 3: Revalidate

**Trigger:** Phase 2 has completed.

**Action:** The processor MUST:

1. For each relevant field that is in the affected subgraph or whose
   `required` / `relevant` state changed in Phase 2:
   a. If the field has a `constraint` Bind, evaluate the constraint expression.
      Rebuild checks the expression for Definition errors (§3.10.1).
      An evaluation error (§3.10.2) yields `null`, which passes the constraint.
      If the result is `false`, record a ValidationResult with severity
      `"error"` and the Bind’s `constraintMessage`.
   b. If the field has a `required` Bind that evaluated to `true`, and the
      field’s value is empty (`null`, empty string `""`, or empty array `[]`), record a ValidationResult with
      severity `"error"` and a processor-generated message. A Locale Document
      may replace it (`<key>.requiredMessage`, Locale spec §3.1.4); a Bind
      carries no required message of its own.
2. For each Validation Shape whose target paths intersect the affected
   subgraph, evaluate the Shape’s constraint expressions and record
   ValidationResult entries for any failures.
3. Composed Shapes (`and`, `or`, `not`, `xone`) MUST be evaluated by
   evaluating their constituent Shapes and combining results according to
   the composition operator.
4. In the `on-submit` validation profile ([Validation Mapping §3](validation-mapping.md)),
   run the explanation pass over the warning Shape findings from evaluation of
   the candidate Response data. Compare the supplied `explanations` against
   those findings using the basis in §2.1.6 and emit the derived results in
   §5.3.1. Evaluation MUST leave the Response and explanation entries unchanged.

**Postcondition:** A complete, current set of ValidationResult entries exists
for all affected nodes.

#### Phase 4: Notify

**Trigger:** Phase 3 has completed.

**Action:** The processor MUST signal state changes to any attached
Presentation Layer or observer. The notification mechanism is
implementation-defined, but MUST convey at minimum:

- The set of fields whose values changed.
- The set of fields whose `relevant`, `required`, or `readonly` state changed.
- The set of fields whose validation state changed (new errors, resolved
  errors, new warnings).

A Presentation Layer receiving these notifications can update the display
accordingly. The Formspec specification does not prescribe how notifications
are delivered (events, callbacks, reactive signals, polling).

#### Deferred Processing

During **batch operations** — such as loading an entire Response, importing
data from an external source, or programmatically setting multiple fields —
the processor SHOULD defer the four-phase cycle until the batch completes.
This avoids redundant intermediate evaluations.

Specifically, during a batch:

1. All field writes are accumulated.
2. No Rebuild, Recalculate, Revalidate, or Notify phases execute.
3. When the batch ends, the processor executes one complete four-phase cycle
   with the union of all dirty nodes.

A conformant processor MUST produce the same final state regardless of whether
changes are processed individually or in a batch.

#### Presentation Hints and Processing

The `presentation` (§4.2.5) and `formPresentation` (§4.1.1) objects are
metadata. They do NOT participate in the Rebuild → Recalculate → Revalidate
→ Notify processing cycle. FEL expressions MUST NOT reference `presentation`
properties. When a processor serializes a Response, `presentation` properties
MUST NOT appear in the Response data.

### 2.5 Validation Results

Validation in Formspec produces **structured results**, not boolean pass/fail
flags. This section defines the ValidationResult data structure. Every
conformant processor MUST produce ValidationResult entries conforming to
this structure.

#### 2.5.1 ValidationResult Entry

A single ValidationResult entry is a JSON object with the following properties:

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `severity` | string | REQUIRED | One of `"error"`, `"warning"`, or `"info"`. See §2.5.2 for severity semantics. |
| `path` | string | REQUIRED | The dot-notation path to the data node that produced this result (e.g., `"demographics.dob"`, `"lineItems[2].amount"`). For repeat instances, the path MUST include the concrete 0-based index (not the `[*]` wildcard). See §4.3.3 for the distinction between definition-time FieldRef paths and resolved instance paths. Definition findings identify the authored slot with a JSONPath, or use an empty string for a dependency cycle. |
| `message` | string | REQUIRED | A human-readable description of the finding. Suitable for display to end users. Processors SHOULD support localization of messages, but the mechanism is implementation-defined. |
| `constraintKind` | string | REQUIRED | The category of constraint that produced this result. MUST be one of `"required"` (required field has no value), `"type"` (value does not conform to declared `dataType`), `"cardinality"` (repeatable group violates `minRepeat`/`maxRepeat`), `"constraint"` (Bind `constraint` evaluated to `false`), `"shape"` (named Shape's constraint evaluated to `false`), `"external"` (external system injected this result), `"explanation"` (warning answer check, §5.3.1), or `"definition"` (an authored Definition error). |
| `code` | string | RECOMMENDED | A machine-readable identifier for this class of finding. Processors SHOULD include this using the standard built-in codes when no specific code is declared. REQUIRED for `"explanation"` results. |
| `source` | string | OPTIONAL | Identifies the origin of the finding: `"bind"`, `"shape"`, `"external"`, or `"definition"`. REQUIRED with value `"shape"` for `"explanation"` results. |
| `shapeId` | string | OPTIONAL | The `id` of the Validation Shape that produced this entry or whose instance explanation is being checked. |
| `constraint` | string | OPTIONAL | The FEL constraint expression that failed. Included for diagnostic purposes. Processors MAY omit this in production to reduce payload size. |

**Standard Built-in Constraint Codes:**

The following codes are RESERVED. Conformant processors MUST use these exact
codes for the corresponding built-in constraints. Shape-level and external
codes override the generic defaults.

| Code | constraintKind | Triggered When |
|------|---------------|---------------|
| `REQUIRED` | `required` | A required field is null, empty string, or empty array. |
| `TYPE_MISMATCH` | `type` | Value cannot be interpreted as the field's `dataType`, or is not a member of the field's resolved option list. |
| `OPTIONS_UNAVAILABLE` | `type` | A `choice` or `multiChoice` field references a remote option source (a URL-backed `optionSet` or a URI-string `options`) and the host did not supply a resolved option list (§4.2.3, §4.6). |
| `MIN_REPEAT` | `cardinality` | Fewer repeat instances than `minRepeat`. |
| `MAX_REPEAT` | `cardinality` | More repeat instances than `maxRepeat`. |
| `CONSTRAINT_FAILED` | `constraint` | Bind `constraint` returned `false`. |
| `REFERENCED_ROW_REMOVED` | `constraint` | At Submit, a repeat row identified by `keyField` is absent while referenced by a same-scope completed Response matched by `rowReferences` (§4.2.2.2). Carries `context.missingKey` and exposes no foreign-form or cross-scope data. |
| `UNDEFINED_FUNCTION` | `definition` | An authored expression calls a function outside the built-in catalog and the evaluation’s extension registry (§3.10.1). |
| `SYNTAX_ERROR` | `definition` | An authored FEL expression does not conform to the grammar (§3.10.1). Rebuild refuses evaluation at the authored expression. A `{{}}` text interpolation is exempt: it renders literally (§4.2.1). |
| `ARITY_MISMATCH` | `definition` | An authored FEL expression calls a built-in or registered extension function with the wrong number of arguments (§3.10.1). Rebuild refuses evaluation at the authored expression. A `{{}}` text interpolation is exempt. |
| `SEED_PREDICATE_SCOPE` | `definition` | A `seedFrom.where` predicate reads a source outside its creation scope (§4.2.2.1). Rebuild refuses evaluation at the authored predicate. |
| `UNSUBSCRIPTED_REPEAT_REFERENCE` | `definition` | An authored field path continues past a repeatable Group without a subscript (§3.2.2). Rebuild refuses evaluation at the authored expression. |
| `MIP_ARGUMENT_NOT_FIELD` | `definition` | A model-item property query takes an argument other than a `$path` field reference (§3.5.9). Rebuild refuses evaluation at the authored expression. |
| `UNASSEMBLED_DEFINITION_REFERENCE` | `definition` | A Group still carries a `$ref` inclusion that assembly (§6.6.2) has not resolved. Rebuild refuses evaluation at the authored reference. |
| `CIRCULAR_DEPENDENCY` | `definition` | The dependency graph contains a cycle (§3.6). |
| `SHAPE_FAILED` | `shape` | Shape's constraint returned `false`. |
| `EXTERNAL_FAILED` | `external` | External validation source reported a failure. |
| `EXPLANATION_REQUIRED` | `explanation` | A required warning answer is missing, or `explain` text is absent or empty. |
| `EXPLANATION_STALE` | `explanation` | The entry's `basis` or its grouped `paths` differ from the current finding set. |
| `EXPLANATION_UNUSED` | `explanation` | A stored entry has no current finding requiring it. |

**Normative rule `validation.constraint-result`.** When a Bind `constraint`
evaluates to `false`, a conforming processor MUST emit an error-severity
ValidationResult with `constraintKind: "constraint"` and code
`CONSTRAINT_FAILED`. A processor MUST NOT report that Response snapshot as
valid while this result remains current.

> **Example.** A set of ValidationResult entries:
>
> ```json
> [
>   {
>     "severity": "error",
>     "path": "ssn",
>     "message": "SSN must be in the format 000-00-0000.",
>     "code": "FORMAT_SSN",
>     "source": "bind",
>     "expression": "matches($ssn, '^[0-9]{3}-[0-9]{2}-[0-9]{4}$')"
>   },
>   {
>     "severity": "warning",
>     "path": "endDate",
>     "message": "Date range exceeds one year. Please verify.",
>     "code": "DATE_RANGE_002",
>     "source": "shape",
>     "shapeId": "dateRangeReasonable"
>   },
>   {
>     "severity": "error",
>     "path": "lineItems[2].quantity",
>     "message": "This field is required.",
>     "code": "REQUIRED",
>     "source": "bind"
>   }
> ]
> ```

#### 2.5.2 Severity Levels

Formspec defines three severity levels. Severity levels are strictly ordered:
`error` > `warning` > `info`.

| Severity | Semantics | Effect on Response status |
|----------|-----------|-------------------------|
| `error` | The data is invalid. The finding MUST be resolved before the Response can transition to `"completed"` status. | A Response with one or more `error`-severity results MUST NOT be marked `"completed"`. It MAY remain `"in-progress"`. |
| `warning` | The data is suspect but not provably invalid. The finding SHOULD be reviewed but does not block completion. | A Response with only `warning` and/or `info` results MAY be marked `"completed"`. |
| `info` | An informational observation. No action is required. Typically used for guidance, suggestions, or calculated summaries. | No effect on Response status. |

A conformant processor MUST distinguish between the three severity levels in
its result output. A processor MUST NOT collapse `warning` into `error` or
omit `info` results without explicit user configuration.

#### 2.5.3 Aggregated Validation State

The aggregated validation state of a Response is derived from its
ValidationResult entries:

| Condition | Aggregated state |
|-----------|------------------|
| One or more entries with `severity = "error"` | `"invalid"` |
| No `"error"` entries, one or more `"warning"` entries | `"valid-with-warnings"` |
| No `"error"` or `"warning"` entries (zero or more `"info"` entries) | `"valid"` |

The aggregated state is a convenience derivation. A conformant processor MUST
be able to report the aggregated state but MUST also provide access to the full
list of individual ValidationResult entries.

#### 2.5.4 Non-Relevant Fields

Fields that are non-relevant (i.e., whose `relevant` Bind evaluates to `false`)
MUST NOT produce ValidationResult entries. If a field transitions from relevant
to non-relevant during Recalculate, any previously-emitted ValidationResult
entries for that field MUST be removed during Revalidate.

Conversely, when a field transitions from non-relevant to relevant, the
processor MUST evaluate all applicable Binds and Shapes for that field during
the next Revalidate phase.

***

## 3. Expression Language — Formspec Expression Language (FEL)

### 3.1 Design Goals

The Formspec Expression Language (FEL) is a small, deterministic, side-effect-free
expression language designed for evaluating form logic. It is **not** a
general-purpose programming language. It has no statements, no loops, no
variable assignment, no I/O, and no user-defined functions (though extensions
MAY register additional built-in functions).

FEL’s design goals are:

1. **Host-language independence.** FEL MUST be implementable in any
   general-purpose programming language. It MUST NOT depend on JavaScript
   semantics, XPath axes, Python operator overloading, or any other
   host-language feature.
2. **Familiarity.** FEL syntax is designed to be readable by spreadsheet users
   and web developers. Function names follow common conventions (e.g.,
   `sum()`, `if()`, `today()`). Operators use standard mathematical notation.
3. **Unambiguous grammar.** FEL’s grammar is a Parsing Expression Grammar (PEG),
   which is unambiguous by construction. There is exactly one valid parse tree
   for any syntactically valid FEL expression.
4. **Determinism.** Given the same Instance data, a FEL expression MUST always
   produce the same result, regardless of implementation language or platform.
   The sole exception is `now()`, which returns the current date-time and is
   therefore non-deterministic by design; processors SHOULD document their
   `now()` resolution behavior.
5. **Type safety.** FEL uses a small, explicit type system. Type mismatches
   produce errors, not silent coercions. This prevents an entire class of bugs
   common in loosely typed expression languages.

### 3.2 Field References

FEL expressions operate on Instance data by referencing fields. A **field
reference** resolves to the current value of a field in the Instance.

#### 3.2.1 Simple References

The `$` sigil introduces a field reference:

| Syntax | Resolves to | Example |
|--------|------------|--------|
| `$fieldKey` | The value of the field with the given key in the nearest enclosing scope that declares it. | `$firstName` → `"Ada"` |
| `$parentKey.childKey` | The value of a nested field. Dot-separated path segments correspond to group keys. | `$demographics.dob` → `"1815-12-10"` |
| `$` | The current node’s own value. Used in `constraint` expressions where the Bind’s target is the field being validated. | `$ > 0` (the current field’s value must be positive) |

Field references are **lexically scoped** at every expression site, including
Binds, Shapes, Item text, variables, and component `when` expressions. The
processor searches the enclosing Groups and repeat instances from the innermost
scope through the Response root. The first scope that declares the reference's
first key determines its meaning. A declared field with no value resolves to
`null` (§3.8.3).

#### 3.2.2 Repeat References

Within a repeat, `$siblingField` reads the sibling in the same instance. This
mirrors XForms scoping. `@current`, `@index`, and `@count` exist only inside a
repeat.

An expression can reference a repeat collection or an indexed instance from
any site.

| Syntax | Resolves to | Example |
|--------|------------|--------|
| `$repeatKey[index].fieldKey` | The value of `fieldKey` in the repeat instance at the given 1-based `index`. | `$lineItems[1].amount` → `100.00` |
| `$repeatKey[*]` or `$repeatKey` | The array of repeat instance objects in row order, including rows with no answers. Zero rows produce `[]`. | `count($lineItems)` → `3` for three rows |
| `$repeatKey[*].fieldKey` | An **array** of all values of `fieldKey` across all instances of the repeat. Intended for use with aggregate functions. | `sum($lineItems[*].amount)` → `350.00` |
| `@current` | An explicit reference to the current repeat instance object. Useful for disambiguation. | `@current.quantity * @current.unitPrice` |
| `@index` | The 1-based position of the current repeat instance within its parent collection. | `if(@index = 1, 'First', 'Subsequent')` |
| `@count` | The total number of instances in the current repeat collection. | `@count >= 1` (at least one entry required) |

A conformant processor MUST signal an error if an explicit index is out of
bounds (less than 1 or greater than the number of repeat instances).

When a field path continues past a repeatable Group, a subscript (`[n]` or
`[*]`) MUST immediately follow that Group's key. Omitting the subscript is a
definition error (§3.10.1) at any depth, as in `$rows.amount`,
`$section.rows.amount`, or `$outer[*].inner.amount`. Use `$amount` or
`@current.amount` for the current row and `$rows[*].amount` for all rows.
A projected field contributes `null` for each row that has no value for it.

#### 3.2.3 Cross-Instance References

To reference data in a secondary instance, use the `@instance()` accessor:

```
@instance('priorYear').totalIncome
```

The argument to `@instance()` MUST be a string literal matching the `name` of a
declared data source in the Definition. If the named instance does not exist,
the processor MUST signal an error.

Field paths after `@instance()` follow the same dot-notation as primary
instance references.

> **Example.** A calculation that compares current-year income to prior-year:
>
> ```
> $totalIncome - @instance('priorYear').totalIncome
> ```

### 3.3 Operators

FEL defines the following operators, listed from lowest to highest precedence.
Operators at the same precedence level are left-associative unless otherwise
noted.

#### Precedence Table

| Precedence | Operator(s) | Category | Associativity |
|-----------|------------|----------|---------------|
| 1 (lowest) | `? :` | Ternary conditional | Right |
| 2 | `or` | Logical disjunction | Left |
| 3 | `and` | Logical conjunction | Left |
| 4 | `=`, `!=` | Equality | Left |
| 5 | `<`, `>`, `<=`, `>=` | Comparison | Left |
| 6 | `in`, `not in` | Membership | Left |
| 7 | `??` | Null-coalescing | Left |
| 8 | `+`, `-`, `&` | Addition / concatenation | Left |
| 9 | `*`, `/`, `%` | Multiplication | Left |
| 10 (highest) | `not` / `!` (prefix), `-` (negate) | Unary | Right |

#### Operator Semantics

**Arithmetic operators** (`+`, `-`, `*`, `/`, `%`):

- Both operands MUST be of type `number`. If either operand is not a number,
  the processor MUST signal a type error.
- Division by zero MUST signal an evaluation error (not produce `Infinity` or
  `NaN`).
- The `%` (modulo) operator returns the remainder of integer division. Both
  operands MUST be numbers; the result follows the sign of the dividend.

**Comparison operators** (`<`, `>`, `<=`, `>=`):

- Both operands MUST be of the same type: `number` compared with `number`,
  `string` compared with `string` (lexicographic, Unicode code-point order),
  `date` compared with `date` (chronological order).
- Comparing operands of different types MUST signal a type error, with one
  exception: comparing any value to `null` is permitted and is defined below.

**Equality operators** (`=`, `!=`):

- Any two values of the same type may be compared for equality.
- `null = null` evaluates to `true`.
- `null = <any non-null value>` evaluates to `false`.
- Cross-type equality (e.g., `number = string`) MUST signal a type error.

**Logical operators** (`and`, `or`, `not` / `!`):

- Operands MUST be of type `boolean`. Non-boolean operands MUST signal a type
  error (no truthy/falsy coercion).
- `and` and `or` use short-circuit evaluation: if the left operand of `and` is
  `false`, the right operand is not evaluated; if the left operand of `or` is
  `true`, the right operand is not evaluated.

**String concatenation** (`&`):

- Both operands MUST be of type `string`. Use `string()` to convert non-string
  values before concatenation.
- The `&` operator is used instead of `+` to prevent ambiguity between numeric
  addition and string concatenation.

> **Example:** `$firstName & ' ' & $lastName` → `"Ada Lovelace"`

**Null-coalescing operator** (`??`):

- If the left operand is `null`, the result is the right operand. Otherwise,
  the result is the left operand.
- Both operands MUST be of the same type (or the left operand is `null`).

> **Example:** `$middleName ?? 'N/A'` → `"N/A"` if `middleName` is null.

**Membership operators** (`in`, `not in`):

- The left operand is a scalar value. The right operand MUST be an `array`.
- `value in array` evaluates to `true` if the array contains an element equal
  to the value (using `=` semantics).
- `value not in array` is equivalent to `not (value in array)`.

> **Example:** `$status in ['active', 'pending']`

**Ternary conditional** (`? :`):

- Syntax: `condition ? thenExpr : elseExpr`
- `condition` MUST be of type `boolean`.
- If `condition` is `true`, the result is `thenExpr`; otherwise, `elseExpr`.
- Only the selected branch is evaluated.

### 3.4 Type System

FEL defines five primitive types and one compound type.

#### 3.4.1 Primitive Types

| Type | Description | JSON representation | Literal syntax in FEL |
|------|------------|-------------------|---------------------|
| `string` | A Unicode character sequence. | JSON string | `'hello'` or `"hello"` (single or double quotes) |
| `number` | A decimal (base-10) value. Implementations MUST NOT introduce binary floating-point rounding errors in arithmetic operations on values representable as finite decimal fractions. Minimum precision: 18 significant decimal digits. | JSON number | `42`, `3.14`, `-7`, `0.001` |
| `boolean` | A truth value. | JSON `true` or `false` | `true`, `false` |
| `date` | A calendar date (no time component). | JSON string in ISO 8601 format (`YYYY-MM-DD`) | `@2025-07-10` |
| `money` | A monetary value with currency identity. | `{ "amount": "50000.00", "currency": "USD" }` | No literal syntax; use `money(50000, 'USD')` |
| `null` | The absence of a value. | JSON `null` | `null` |

> **Decimal precision rationale:** The `number` type uses decimal (base-10)
> semantics rather than IEEE 754 binary floating-point. This ensures that
> `0.1 + 0.2 = 0.3` — a critical property for financial calculations.
> JSON serialization uses JSON number syntax per RFC 8259. Implementations
> SHOULD preserve the original decimal representation when round-tripping
> values through the Instance.

> **Money type:** The `amount` field of a `money` value MUST be serialized as
> a JSON string containing a decimal number (not a JSON number) to preserve
> precision. `currency` is an ISO 4217 three-letter code. Processors that do
> not support the `money` type MUST fall back to treating the value as a JSON
> object with `amount` and `currency` string properties.

#### 3.4.2 Compound Type

| Type | Description | JSON representation |
|------|------------|-------------------|
| `array` | An ordered sequence of values of the same type. Produced by repeat wildcard references (`$repeat[*].field`) and array literals. Used as input to aggregate functions. | JSON array |

Array literals are supported in FEL:

```
['active', 'pending', 'review']
[1, 2, 3, 4, 5]
```

All elements of an array literal MUST be of the same type. A mixed-type array
literal is a parse error.

#### 3.4.3 Coercion Rules

FEL does **not** perform implicit type coercion. The following rules are
normative:

1. Arithmetic operators (`+`, `-`, `*`, `/`, `%`) require both operands to be
   `number`. Applying an arithmetic operator to a non-number operand MUST
   signal a type error.
2. The concatenation operator (`&`) requires both operands to be `string`.
3. Logical operators (`and`, `or`, `not`) require `boolean` operands.
4. Comparison operators require both operands to be of the same type (or one
   to be `null`).
5. There is no "truthy" or "falsy" concept. The number `0` is not `false`;
   the empty string `''` is not `false`; `null` is not `false`. Only the
   boolean value `false` is `false`.

Explicit coercion is performed via cast functions:

| Function | Input | Output | Behavior |
|----------|-------|--------|----------|
| `number(value)` | `string` | `number` | Parses the string as a decimal number. MUST signal an error if the string is not a valid number. |
| `number(value)` | `boolean` | `number` | `true` → `1`, `false` → `0`. |
| `number(value)` | `null` | `null` | Returns `null`. |
| `string(value)` | `number` | `string` | Decimal representation, no trailing zeros. |
| `string(value)` | `boolean` | `string` | `"true"` or `"false"`. |
| `string(value)` | `date` | `string` | ISO 8601 date string (`YYYY-MM-DD`). |
| `string(value)` | `null` | `string` | Returns `""` (empty string). |
| `boolean(value)` | `string` | `boolean` | `"true"` → `true`, `"false"` → `false`. All other strings MUST signal an error. |
| `boolean(value)` | `number` | `boolean` | `0` → `false`, all other numbers → `true`. |
| `boolean(value)` | `null` | `boolean` | Returns `false`. |
| `date(value)` | `string` | `date` | Parses ISO 8601 date. MUST signal an error if the string is not a valid date. |
| `date(value)` | `null` | `null` | Returns `null`. |

**Critical distinction:** Empty string and `null` are **not** the same.

- `null` means the value is **absent** — the field has never been set.
- `''` (empty string) means the value is **present but empty** — the field
  was set to an empty string.

A `required` Bind treats both `null` and `''` as unsatisfied (the field is
not considered answered). But in all other contexts, `null != ''`.

### 3.5 Built-in Functions

The following functions are part of the core FEL specification. A conformant
processor MUST implement all functions in this section. Extension functions
(§7) MAY supplement but MUST NOT override these functions.

In the signatures below, `T` denotes any type, and `?` after a parameter name
indicates it is optional.

#### 3.5.1 Aggregate Functions

Aggregate functions operate on arrays and reduce them to a single value.

| Function | Signature | Returns | Description |
|----------|-----------|---------|------------|
| `sum` | `sum(array<number>) → number` | `number` | Sum of all numeric elements. `sum([])` returns `0`. Null elements are skipped. Arrays containing `money` MUST be rejected with diagnostic code `FEL_SUM_REJECTS_MONEY`; use `moneySum()` for money arrays. |
| `count` | `count(array<T>) → number` | `number` | Number of non-null elements. Zero, false, and the empty string each count. `count([])` returns `0`. A null array returns null. |
| `countWhere` | `countWhere(array, boolean) → number` | `number` | Count of elements where the expression evaluates to `true`. Within the expression, `$` refers to the current element. E.g., `countWhere($line_items[*].amount, $ > 10000)`. |
| `sumWhere` | `sumWhere(array<number>, boolean) → number` | `number` | Sum of numeric elements whose predicate evaluates to `true`. Within the expression, `$` refers to the current element. Non-numeric matches are skipped. |
| `avgWhere` | `avgWhere(array<number>, boolean) → number` | `number` | Arithmetic mean of numeric elements whose predicate evaluates to `true`. Returns `null` when no elements match. |
| `minWhere` | `minWhere(array<any>, boolean) → any` | `any` | Smallest element whose predicate evaluates to `true`. Returns `null` when no elements match. Also works on `array<date>` and `array<string>`. |
| `maxWhere` | `maxWhere(array<any>, boolean) → any` | `any` | Largest element whose predicate evaluates to `true`. Returns `null` when no elements match. Also works on `array<date>` and `array<string>`. |
| `every` | `every(array, boolean) → boolean` | `boolean` | `true` when the array is empty or the predicate evaluates to `true` for every element. Within the predicate, `$` refers to the current element (same rebinding rules as `countWhere`). A null array argument yields `null`. |
| `some` | `some(array, boolean) → boolean` | `boolean` | `true` when at least one element satisfies the predicate. `some([], …)` is `false`. Within the predicate, `$` refers to the current element. A null array argument yields `null`. |
| `avg` | `avg(array<number>) → number` | `number` | Arithmetic mean of non-null elements. `avg([])` MUST signal an error (division by zero). |
| `min` | `min(array<number>) → number` | `number` | Smallest non-null element. `min([])` returns `null`. Also works on `array<date>` and `array<string>`. |
| `max` | `max(array<number>) → number` | `number` | Largest non-null element. `max([])` returns `null`. Also works on `array<date>` and `array<string>`. |

For `countWhere`, `sumWhere`, `avgWhere`, `minWhere`, `maxWhere`, `every`, and `some`, the second argument is a **predicate expression** evaluated once per array element. It MUST be FEL expression syntax — not a string literal that embeds FEL source, and not an opaque host-defined mini-language. Within the predicate, `$` is rebound to the **current element**, which may be any value type (scalar, object, array, date, money, etc.). When the element is an **object**, dotted postfix after `$` (e.g. `$.amount`, `$.lineTotal`) resolves named properties on that object using the same postfix access rules as elsewhere in FEL (§3.6). For example, `every($lineItems[*], $.quantity > 0)` is valid when each projected element is an object with a `quantity` field.

> **Example.** Compute a line-item total:
>
> ```
> sum($lineItems[*].quantity * $lineItems[*].unitPrice)
> ```
>
> *Informative note:* The above requires element-wise multiplication of two
> arrays. When two arrays of equal length are operands to an arithmetic
> operator, the operation is applied element-wise, producing a new array.
> If the arrays are of different lengths, the processor MUST signal an error.

#### 3.5.2 String Functions

| Function | Signature | Returns | Description |
|----------|-----------|---------|------------|
| `length` | `length(string) → number` | `number` | Number of Unicode code points. `length(null)` returns `0`. |
| `contains` | `contains(string, string) → boolean` | `boolean` | `true` if the first string contains the second as a substring. Case-sensitive. |
| `startsWith` | `startsWith(string, string) → boolean` | `boolean` | `true` if the first string starts with the second. |
| `endsWith` | `endsWith(string, string) → boolean` | `boolean` | `true` if the first string ends with the second. |
| `substring` | `substring(string, number, number?) → string` | `string` | Extract a substring. First `number` is the 1-based start position. Second `number` is the length (optional; if omitted, returns from start to end). |
| `replace` | `replace(string, string, string) → string` | `string` | Replace all occurrences of the second argument in the first argument with the third argument. Literal string matching, not regex. |
| `upper` | `upper(string) → string` | `string` | Convert to uppercase (Unicode-aware). |
| `lower` | `lower(string) → string` | `string` | Convert to lowercase (Unicode-aware). |
| `trim` | `trim(string) → string` | `string` | Remove leading and trailing whitespace. |
| `matches` | `matches(string, string) → boolean` | `boolean` | `true` if the first string matches the regular expression in the second string. The regex syntax is a subset of ECMA-262: character classes, quantifiers, anchors, alternation, and grouping. Lookahead/lookbehind are NOT REQUIRED. |
| `format` | `format(string, any...) → string` | `string` | String interpolation. Positional placeholders `{0}`, `{1}`, etc. are replaced with the corresponding arguments, formatted as strings. E.g., `format('{0} of {1}', $current, $total)`. |

#### 3.5.3 Numeric Functions

| Function | Signature | Returns | Description |
|----------|-----------|---------|------------|
| `round` | `round(number, number?) → number` | `number` | Round to the given precision (default 0). Uses "round half to even" (banker’s rounding). |
| `floor` | `floor(number) → number` | `number` | Largest integer ≤ the argument. |
| `ceil` | `ceil(number) → number` | `number` | Smallest integer ≥ the argument. |
| `abs` | `abs(number) → number` | `number` | Absolute value. |
| `power` | `power(number, number) → number` | `number` | Exponentiation. `power(2, 10)` returns `1024`. |

#### 3.5.4 Date Functions

| Function | Signature | Returns | Description |
|----------|-----------|---------|------------|
| `today` | `today() → date` | `date` | The current date in the processor’s local time zone (or UTC, at the processor’s discretion; processors SHOULD document their choice). |
| `now` | `now() → date` | `date` | The current date-time. Non-deterministic. |
| `hours` | `hours(string) → integer` | `time` | Extract the hours component (0–23) from an ISO 8601 time string. E.g., `hours('14:30:00')` → `14`. |
| `minutes` | `minutes(string) → integer` | `time` | Extract the minutes component (0–59) from an ISO 8601 time string. E.g., `minutes('14:30:00')` → `30`. |
| `seconds` | `seconds(string) → integer` | `time` | Extract the seconds component (0–59) from an ISO 8601 time string. E.g., `seconds('14:30:00')` → `0`. |
| `time` | `time(integer, integer, integer) → string` | `time` | Construct an ISO 8601 time string from hours, minutes, seconds. E.g., `time(14, 30, 0)` → `'14:30:00'`. Hours MUST be 0–23, minutes and seconds 0–59. |
| `timeDiff` | `timeDiff(string, string) → integer` | `time` | Difference in seconds between two ISO 8601 time strings. `timeDiff('14:30:00', '13:00:00')` → `5400`. Result MAY be negative. |
| `duration` | `duration(string) → number` | `number` | Parses an ISO 8601 **duration** string in the `PnYnMnDTnHnMnS` form (optional leading `-` for negative durations). Returns the length in **milliseconds**. In the date component, `Y` is treated as 365 days and `M` as 30 days (fixed lengths, not calendar-month arithmetic). This is distinct from `timeDiff`, which compares two **time-of-day** strings and returns **seconds**. Invalid or unsupported duration strings MUST produce an evaluation diagnostic and yield `null`. |
| `year` | `year(date) → number` | `number` | The four-digit year component. |
| `month` | `month(date) → number` | `number` | The month component (1–12). |
| `day` | `day(date) → number` | `number` | The day-of-month component (1–31). |
| `dateDiff` | `dateDiff(date, date, string) → number` | `number` | The difference between two dates in the specified unit. The third argument MUST be one of `'years'`, `'months'`, `'days'`. The result is `date1 - date2` (positive if date1 is later). For `'years'` and `'months'`, the result is a whole number (truncated, not rounded). |
| `dateAdd` | `dateAdd(date, number, string) → date` | `date` | Add the specified amount in the specified unit to the date. Units are `'years'`, `'months'`, `'days'`. If adding months produces an invalid date (e.g., Jan 31 + 1 month), the result is the last day of the target month. |

#### 3.5.5 Logical Functions

| Function | Signature | Returns | Description |
|----------|-----------|---------|------------|
| `if` | `if(boolean, T, T) → T` | `T` | If the first argument is `true`, returns the second argument; otherwise returns the third. Only the selected branch is evaluated. The second and third arguments MUST be of the same type. |
| `coalesce` | `coalesce(T, T, ...T) → T` | `T` | Returns the first non-null argument. If all arguments are `null`, returns `null`. All arguments MUST be of the same type (or `null`). |
| `empty` | `empty(T) → boolean` | `boolean` | `true` if the argument is `null`, an empty string (`''`), or an empty array (`[]`). `false` otherwise. |
| `present` | `present(T) → boolean` | `boolean` | The logical inverse of `empty()`. Total boolean function; never returns `null`. |
| `selected` | `selected(array, string) → boolean` | `boolean` | Returns `true` if the multiChoice field's value array contains the specified value. Returns `false` when the array argument is `null` or `[]`. Shorthand for `value in $field`. |

#### 3.5.6 Type-Checking Functions

| Function | Signature | Returns | Description |
|----------|-----------|---------|------------|
| `isNumber` | `isNumber(T) → boolean` | `boolean` | `true` if the argument is of type `number`. |
| `isString` | `isString(T) → boolean` | `boolean` | `true` if the argument is of type `string`. |
| `isDate` | `isDate(T) → boolean` | `boolean` | `true` if the argument is of type `date`. |
| `isNull` | `isNull(T) → boolean` | `boolean` | `true` if the argument is `null`. Equivalent to `$ = null`. |
| `typeOf` | `typeOf(T) → string` | `string` | Returns the type name as a string: `"string"`, `"number"`, `"boolean"`, `"date"`, `"null"`, or `"array"`. |

#### 3.5.7 Money Functions

| Function | Signature | Returns | Description |
|----------|-----------|---------|-------------|
| `money` | `money(number, string) → money` | `money` | Construct a Money value. |
| `moneyAmount` | `moneyAmount(money) → number` | `number` | Extract the decimal amount. |
| `moneyCurrency` | `moneyCurrency(money) → string` | `string` | Extract the ISO 4217 currency code. |
| `moneyAdd` | `moneyAdd(money, money) → money` | `money` | Add two Money values. Operands MUST have the same currency; mismatched currencies produce a type error. |
| `moneySum` | `moneySum(array) → money` | `money` | Sum an array of Money values. All elements MUST share the same currency. Empty array returns `null`. |
| `moneySumWhere` | `moneySumWhere(array<money>, boolean) → money` | `money` | Sum of Money elements whose predicate evaluates to `true`. Within the expression, `$` refers to the current element. All matching elements MUST share the same currency. Returns `null` when no elements match. |

#### 3.5.8 FEL Diagnostic Codes

Implementations SHOULD emit stable machine-readable diagnostic codes for runtime consumers:

| Code | Condition |
|------|-----------|
| `FEL_SUM_REJECTS_MONEY` | sum receives one or more money elements. |
| `FEL_MONEY_SUM_MIXED_CURRENCIES` | moneySum or moneySumWhere sees more than one currency code. |
| `FEL_MONEY_SUM_NON_MONEY` | moneySum or moneySumWhere receives a non-money, non-null element. |

#### 3.5.9 MIP-State Query Functions

These functions query the computed state of model item properties in the same
evaluation. Any FEL expression of a Definition MAY call them, including the Bind
expressions that Recalculate evaluates.

For a field or group `p`, `valid($p)` is `false` exactly when the evaluation
reports an error at `p` itself with `constraintKind` of `required`, `type`,
`cardinality`, `constraint` or `shape` (§5.3.1). Findings on descendants,
external results (§5.7) and explanation results (§5.3.1) do not affect it.
A non-relevant item has no findings (§2.5.4), so it reads as valid.
The processor MUST report the single state in which every `valid()` read agrees
with these results. The dependencies in §3.6.1 make that state unique. Repeating
Recalculate and Revalidate until those reads stop changing reaches it.
A processor that cannot reach it MUST refuse with `CIRCULAR_DEPENDENCY`.

| Function | Signature | Returns | Description |
|----------|-----------|---------|-------------|
| `valid` | `valid($path)` | boolean or null | `true` if the item has no error of the kinds listed above at its own path. |
| `relevant` | `relevant($path)` | boolean or null | `true` if the referenced item is currently relevant. |
| `readonly` | `readonly($path)` | boolean or null | `true` if the referenced item is currently readonly. |
| `required` | `required($path)` | boolean or null | `true` if the referenced item is currently required. |

The argument MUST be a field reference in `$path` syntax, such as `$ein`,
`$group.field` or `$rows[2].amount`. Inside a repeat row, `$amount` names the
current row's field (§3.2.2). A wildcard or an index outside the repeat's
one-based row range yields `null` for all four queries. Any other argument form,
including `@current.amount`, a variable, a literal or a function result, is a
definition error (§3.10.1).

```
if(not(valid($ein)), "Please correct EIN before proceeding", "")
```

#### 3.5.10 Repeat Navigation Functions

These functions navigate within repeat contexts. All MUST only be called
within a repeat context; calling them outside a repeat is a definition error.

| Function | Signature | Returns | Description |
|----------|-----------|---------|-------------|
| `prev` | `prev() → object \| null` | object or null | Returns the previous row (`@index - 1`). Returns `null` for the first row. |
| `next` | `next() → object \| null` | object or null | Returns the next row (`@index + 1`). Returns `null` for the last row. |
| `parent` | `parent() → object` | object | Returns the parent context of the current repeat row. Within a nested repeat, returns the enclosing repeat row. At the top-level repeat, returns the root instance object. |

Usage:

```
prev().cumulative_total + @current.amount
parent().section_total
```

**Dependency semantics:** When row order changes (insert, delete, reorder),
all expressions using `prev()` or `next()` in the affected repeat MUST be
re-evaluated. Implementations SHOULD treat `prev()`/`next()` as depending on
the entire repeat collection for dependency tracking purposes.

#### 3.5.11 Locale, Runtime Metadata, and Instance Lookup

These functions support host-provided locale and metadata, Response identity,
programmatic access to secondary instance data, and plural selection aligned
with Unicode CLDR cardinal plural rules.

| Function | Signature | Returns | Description |
|----------|-----------|---------|-------------|
| `instance` | `instance(string, string?) → any` | `any` | Reads a value from a named secondary instance (§3.2.3). The first argument is the instance name; the optional second argument is a dotted path within that instance (e.g., `instance('priorYear', 'totals.income')`). Returns `null` if the instance is undefined or the path does not resolve. For literal instance names and paths, `@instance('name').field` syntax is equivalent. |
| `locale` | `locale() → string` | `string` | Returns the active BCP 47 locale tag from the evaluation context, or `null` if the host has not set a locale. |
| `runtimeMeta` | `runtimeMeta(string) → any` | `any` | Returns the value for `key` from the host-supplied runtime metadata map, or `null` if absent. The key MUST be a string. |
| `subject` | `subject(string) → any` | `any` | Returns the form's own key from `Response.subject.keys`, preserving its declared scalar type (§4.1), or `null` if the key or explicit subject is absent. The key MUST be a string. A non-string argument is a type error. |
| `pluralCategory` | `pluralCategory(number, string?) → string` | `string` | Returns the CLDR cardinal plural category for the integer part of `count` (toward zero): one of `zero`, `one`, `two`, `few`, `many`, or `other`. If the optional locale argument is omitted, the active context locale (see `locale()`) is used; if no locale is available, returns `null`. Unsupported or unparseable locale tags SHOULD fall back to English cardinal rules. |
| `formatNumber` | `formatNumber(number, string?) → string` | `string` | Formats a number using deterministic locale decimal and grouping conventions. If the optional locale argument is omitted, the active context locale is used. Unsupported or unparseable locale tags SHOULD fall back to English formatting. |
| `formatDate` | `formatDate(any, string?, string?) → string` | `string` | Formats a FEL date value or ISO 8601 date string using the `short`, `medium`, `long`, or `full` pattern. The pattern defaults to `medium`; the optional locale argument defaults to the active context locale. Unsupported or unparseable locale tags SHOULD fall back to English formatting. |

The processor reads `subject()` from Response identity (§2.1.6), independently
of editable answers and runtime metadata.

For example, `some(@instance('orgList').organizations, $.orgId = subject('orgId'))`
checks whether the delivered list contains a row matching the form's subject.
The instance's declared projection is the data minimization boundary.
The server authorizes and selects Responses before FEL reads the delivered rows.

### 3.6 Dependency Tracking

FEL expressions are the source of all reactive behavior in Formspec. To
support minimal recalculation (§2.4, Phase 2), a conformant processor MUST
implement dependency tracking as specified in this section.

#### 3.6.1 Reference Extraction

When a Definition is loaded, the processor MUST parse every FEL expression in
every Bind and Shape and extract the set of **field references** contained in
that expression. A field reference is any syntactic construct that resolves to
an Instance value:

- `$fieldKey`
- `$parent.child`
- `$repeat[*].field`
- `$repeat[index].field`
- `@current.field`
- `@instance('name').field`

See [FEL Grammar §6.2.1](https://github.com/Formspec-Labs/fel-core/blob/main/specs/fel/fel-grammar.md#621-keyed-row-lookup) for the dependencies of a keyed row lookup (§4.4.2).

For a warning explanation basis (§2.1.6), extraction also includes reads of
the current node (`$`), the current row (`@current`), Definition variables,
secondary instances through `instance()`, subject keys through `subject()`,
and data reached through `prev()`, `next()` or `parent()`. Resolve these reads
in the expression's evaluation scope and use the resolved keys in §2.1.6.

The processor MUST build a **dependency graph** — a directed graph `G = (V, E)`
where:

- Each vertex `v ∈ V` is a data node (a field in the Instance) or a Bind/Shape
  expression.
- Each edge `(u, v) ∈ E` means "the expression for `v` references the value of
  `u`." In other words, `v` depends on `u`.

A model-item property query (§3.5.9) depends on the state it reads. `valid($p)`
depends on `p`'s value, its `required` and `constraint` Binds, the `relevant`
Binds of `p` and its ancestors, and every error-severity Shape that targets `p`.
`relevant($p)` and `readonly($p)` depend on the `relevant` or `readonly` Binds of
`p` and its ancestors. `required($p)` depends on `p`'s `required` Bind and on
the `relevant` Binds of `p` and its ancestors. A cycle through these
dependencies is a circular dependency (§3.6.2).

#### 3.6.2 Topological Ordering

The dependency graph MUST be a directed acyclic graph (DAG). A conformant
processor MUST verify acyclicity during the Rebuild phase (§2.4, Phase 1).

If a cycle is detected, the processor MUST:

1. Signal a **definition error** (not a runtime error).
2. Include in the error message the set of field keys that participate in at
   least one cycle.
3. Refuse to proceed with Recalculate, Revalidate, or Notify.

If the graph is acyclic, the processor MUST compute a topological ordering of
the vertices. This ordering determines the evaluation sequence: a Bind’s
expression is evaluated only after all expressions it depends on have been
evaluated.

#### 3.6.3 Incremental Re-evaluation

When a field value changes (due to user input or an external update), the
processor MUST:

1. Identify the changed field as the **root** of the dirty subgraph.
2. Compute the **affected set** — all vertices reachable from the root by
   following dependency edges forward (i.e., all expressions that directly or
   transitively depend on the changed field).
3. Topologically sort the affected set.
4. Re-evaluate only the expressions in the affected set, in topological order.

Expressions outside the affected set MUST NOT be re-evaluated. This is the
**minimal recalculation guarantee**.

> **Example.** Consider three fields and two Binds:
>
> - `$price` (user-entered)
> - `$quantity` (user-entered)
> - `$subtotal` with Bind: `calculate = $price * $quantity`
> - `$total` with Bind: `calculate = sum($lineItems[*].subtotal) + $tax`
>
> If the user changes `$price`, the affected set is `{$subtotal, $total}`.
> The processor re-evaluates `$subtotal` first (because `$total` depends on
> `$subtotal`), then `$total`. The field `$quantity` and any Binds that do
> not transitively depend on `$price` are untouched.

#### 3.6.4 Wildcard Dependencies

A wildcard repeat reference (`$repeat[*].field`) introduces a dependency on
**every** instance of `field` within the repeat. When any instance of that
field changes, or when a repeat instance is added or removed, the expression
containing the wildcard reference is in the affected set.

A conformant processor MUST track wildcard dependencies at the collection
level: a change to any element of the collection marks the wildcard-dependent
expression as dirty.

### 3.7 Grammar (Informative)

This section provides a simplified Parsing Expression Grammar (PEG) for FEL.
It is **informative**, not normative — the normative semantics are defined in
§§3.2–3.6 above. This grammar is provided to demonstrate that FEL is
unambiguous and PEG-parseable, and to serve as a starting point for
implementors.

The grammar uses the following PEG conventions:

- `'literal'` — literal string match
- `/` — ordered choice
- `*` — zero or more
- `+` — one or more
- `?` — optional
- `( )` — grouping
- `!` — negative lookahead

```peg
# ============================================================
# Formspec Expression Language (FEL) — PEG Grammar (Informative)
# ============================================================

Expression     ← _ LetExpr _

LetExpr        ← 'let' _ Identifier _ '=' _ LetValue _ 'in' _ LetExpr
               / IfExpr

# LetValue omits Membership to disambiguate the 'in' keyword.
# Use parentheses for membership in let-value position: let x = (1 in $arr) in ...
LetValue       ← IfExpr   # with Membership production omitted from the chain

IfExpr         ← 'if' _ Ternary _ 'then' _ IfExpr _ 'else' _ IfExpr
               / Ternary

Ternary        ← LogicalOr (_ '?' _ Expression _ ':' _ Expression)?

LogicalOr      ← LogicalAnd (_ 'or' _ LogicalAnd)*

LogicalAnd     ← Equality (_ 'and' _ Equality)*

Equality       ← Comparison ((_ '=' / _ '!=') _ Comparison)*

Comparison     ← Membership ((_ '<=' / _ '>=' / _ '<' / _ '>') _ Membership)*

Membership     ← NullCoalesce ((_ 'not' _ 'in' / _ 'in') _ NullCoalesce)?

NullCoalesce   ← Addition (_ '??' _ Addition)*

Addition       ← Multiplication ((_ '+' / _ '-' / _ '&') _ Multiplication)*

Multiplication ← Unary ((_ '*' / _ '/' / _ '%') _ Unary)*

Unary          ← 'not' _ Unary
               / '-' _ Unary
               / Postfix

Postfix        ← Atom PathTail*

PathTail       ← '.' Identifier
               / '[' _ ( Integer / '*' / RowKey _ ('==' / '=') _ Expression ) _ ']'

RowKey         ← Identifier ('.' Identifier)*

Atom           ← IfCall
               / FunctionCall
               / FieldRef
               / ObjectLiteral
               / ArrayLiteral
               / Literal
               / '(' _ Expression _ ')'

IfCall         ← 'if' _ '(' _ ArgList? _ ')'

FieldRef       ← '$' Identifier PathTail*
               / '$'
               / '@' Identifier ('(' _ StringLiteral _ ')')? ('.' Identifier)*

FunctionCall   ← Identifier '(' _ ArgList? _ ')'
ArgList        ← Expression (_ ',' _ Expression)*

ObjectLiteral  ← '{' _ ObjectEntries? _ '}'
ObjectEntries  ← ObjectEntry (_ ',' _ ObjectEntry)*
ObjectEntry    ← (Identifier / StringLiteral) _ ':' _ Expression

ArrayLiteral   ← '[' _ (Expression (_ ',' _ Expression)*)? _ ']'

Literal        ← DateTimeLiteral
               / DateLiteral
               / NumberLiteral
               / StringLiteral
               / 'true'
               / 'false'
               / 'null'

DateLiteral     ← '@' [0-9]{4} '-' [0-9]{2} '-' [0-9]{2}
DateTimeLiteral ← '@' [0-9]{4} '-' [0-9]{2} '-' [0-9]{2} 'T'
                   [0-9]{2} ':' [0-9]{2} ':' [0-9]{2} ('Z' / [+-][0-9]{2}':'[0-9]{2})

# --- Lexical rules ---

Identifier     ← [a-zA-Z_] [a-zA-Z0-9_]*

NumberLiteral  ← '-'? [0-9]+ ('.' [0-9]+)? (('e' / 'E') ('+' / '-')? [0-9]+)?

StringLiteral  ← '\'' (!'\'' .)* '\''
               / '"' (!'"' .)* '"'

Integer        ← [0-9]+

_              ← [ \t\n\r]*              # Optional whitespace
```

> *Informative note:* This grammar intentionally omits Unicode escape sequences
> in string literals, detailed whitespace rules, and comment syntax. The
> normative grammar is defined in the companion document *FEL Normative
> Grammar v1.0*.

### 3.8 Null Propagation

Null values require special handling in an expression language used for form
logic. Fields are frequently null — a user has not yet filled in a value, a
repeated section is empty, a secondary instance lookup returns no match.
Formspec defines explicit null-propagation rules to avoid ambiguity.

#### 3.8.1 General Rule

Unless otherwise specified by a specific function or operator, **null
propagates through expressions**: if any operand to a function or operator is
`null`, the result is `null`.

This rule applies to:

- **Arithmetic operators:** `null + 5` → `null`, `10 * null` → `null`.
- **String concatenation:** `'hello' & null` → `null`.
- **Comparison operators:** `null < 5` → `null` (not `true` or `false`).

When a `null` result reaches a context that requires a `boolean` — such as a
`relevant`, `required`, `constraint`, or `if()` condition — the processor MUST
treat `null` as follows:

| Context | `null` is treated as | Rationale |
|---------|---------------------|----------|
| `relevant` | `true` | A field whose relevance cannot be determined SHOULD remain visible. Hiding fields silently is worse than showing them. |
| `required` | `false` | A field whose required-ness cannot be determined SHOULD NOT block submission. |
| `readonly` | `false` | A field whose read-only state cannot be determined SHOULD remain editable. |
| `constraint` | `true` (passes) | A constraint that cannot be evaluated due to null inputs is not considered violated. The `required` Bind, not the `constraint` Bind, is responsible for ensuring the field has a value. |
| Shape `activeWhen` | `false` (inactive) | The Shape runs only when its activation condition is true (§5.2). |
| `if()` condition | The processor MUST signal an evaluation error. | Unlike Bind contexts, `if()` is a general-purpose function and should not silently swallow nulls. Use `coalesce()` or `?? false` to handle explicitly. |

#### 3.8.2 Functions with Special Null Handling

The following functions define their own null behavior and do NOT follow the
general propagation rule:

| Function | Null behavior |
|----------|---------------|
| `coalesce(v1, v2, ...)` | Skips null arguments, returns first non-null. Returns `null` only if all arguments are null. |
| `empty(value)` | Returns `true` if the argument is `null`. |
| `present(value)` | Returns `false` if the argument is `null`. |
| `selected(array, value)` | Returns `false` if the array argument is `null`. |
| `isNull(value)` | Returns `true` if the argument is `null`. |
| `typeOf(value)` | Returns `"null"` if the argument is `null`. |
| `subject(key)` | A null key is a type error. It does not propagate. |
| `count(array)` | Skips null elements in the array. |
| `sum(array)` | Skips null elements. `sum([null, null])` → `0`. Arrays containing `money` MUST emit diagnostic code `FEL_SUM_REJECTS_MONEY` and return `null`. |
| `avg(array)` | Skips null elements. `avg([null, 10, null, 20])` → `15`. |
| `min(array)` | Skips null elements. |
| `max(array)` | Skips null elements. |
| `??` (null-coalescing) | Returns right operand if left is null. |
| `string(null)` | Returns `""`. |
| `boolean(null)` | Returns `false`. |
| `number(null)` | Returns `null`. |
| `date(null)` | Returns `null`. |
| `length(null)` | Returns `0`. |

#### 3.8.3 Missing Field References

If a FEL expression references a field key that exists in the Definition but
has no value in the Instance (i.e., the JSON property is absent or explicitly
`null`), the reference resolves to `null`.

If a FEL expression references a field key that does **not** exist in the
Definition, the processor MUST signal a **definition error** at load time (not
at evaluation time). This is a static check.

### 3.9 Element-Wise Array Operations

When an arithmetic, comparison, or string operator is applied to two arrays of
equal length, the operation is performed **element-wise**, producing a new
array of the same length.

**Formal rules:**

1. If both operands are arrays of equal length `n`, the result is an array of
   length `n` where element `i` is the result of applying the operator to
   element `i` of each operand.
2. If both operands are arrays of different lengths, the processor MUST signal
   an evaluation error.
3. If one operand is a scalar and the other is an array of length `n`, the
   scalar is **broadcast**: the result is an array of length `n` where each
   element is the result of applying the operator to the scalar and the
   corresponding array element.
4. Null elements within arrays follow the null-propagation rules (§3.8.1):
   an operation on a null element produces null in the corresponding position.

Element-wise operations are the primary mechanism for computing derived values
across repeat collections before aggregation.

> **Example.** Compute line-item totals and then sum them:
>
> ```
> sum($lineItems[*].quantity * $lineItems[*].unitPrice)
> ```
>
> If the Instance contains:
>
> ```json
> {
>   "lineItems": [
>     { "quantity": 2, "unitPrice": 10.00 },
>     { "quantity": 5, "unitPrice": 3.50 },
>     { "quantity": 1, "unitPrice": 25.00 }
>   ]
> }
> ```
>
> Then `$lineItems[*].quantity` → `[2, 5, 1]` and
> `$lineItems[*].unitPrice` → `[10.00, 3.50, 25.00]`.
>
> Element-wise multiplication: `[2, 5, 1] * [10.00, 3.50, 25.00]` →
> `[20.00, 17.50, 25.00]`.
>
> `sum([20.00, 17.50, 25.00])` → `62.50`.

> **Example.** Scalar broadcast — apply a tax rate to all line totals:
>
> ```
> $lineItems[*].amount * $taxRate
> ```
>
> If `$taxRate` is `0.08` and `$lineItems[*].amount` is `[20.00, 17.50, 25.00]`,
> the result is `[1.60, 1.40, 2.00]`.

### 3.10 Error Handling and Static Analysis

Formspec distinguishes between three classes of findings: **definition errors**
(detected at load time), **evaluation errors** (detected at runtime during
expression evaluation), and **definition advisories** (static analysis findings
about Bind consistency).

#### 3.10.1 Definition Errors

A definition error indicates that the Definition document is malformed or
internally inconsistent. Definition errors are detected during the initial
load and Rebuild phase. A conformant processor MUST detect all of the
following and MUST NOT proceed to Recalculate:

| Error | Description |
|-------|-------------|
| **Syntax error** | A FEL expression does not conform to the grammar (§3.7). The error message MUST include the expression text and the approximate position of the error. |
| **Undefined reference** | A field reference (`$key` or `$parent.child`) does not correspond to any Item in the Definition. |
| **Unsubscripted repeat reference** | A field path continues past a repeatable Group without a subscript immediately after that Group's key (§3.2.2). |
| **Undefined instance** | An `@instance('name')` reference names a Data Source that is not declared in the Definition. |
| **Undefined function** | A function call names a function that is neither a built-in (§3.5) nor a registered extension function. |
| **Circular dependency** | The dependency graph (§3.6) contains a cycle. The error message MUST identify at least one field key in the cycle. |
| **Arity mismatch** | A function is called with the wrong number of arguments. |
| **MIP query argument** | The argument of `valid`, `relevant`, `readonly` or `required` is not a `$path` field reference (§3.5.9). |
| **Calculate target conflict** | A `calculate` Bind targets a field that is also targeted by another `calculate` Bind. Each field MUST have at most one `calculate` Bind. |
| **Instance-path Bind** | A Bind `path` names a secondary instance (`instances.<name>…` or `@instance('<name>')…`) rather than an Item. Bind paths resolve to Items only (§4.3.3); no Bind writes an instance, whatever its `readonly` value (§4.4.1). |

Rebuild checks function names and argument counts against the built-in catalog
and the extension signatures registered for the evaluation. It checks calls
inside branches that evaluation might skip. Report `UNDEFINED_FUNCTION` or
`ARITY_MISMATCH` at the authored expression’s JSONPath with a
processor-generated message. See §2.5.1 for the reserved codes.

#### 3.10.2 Evaluation Errors

An evaluation error occurs during expression evaluation when operand values
violate type or domain constraints. A conformant processor MUST handle
evaluation errors as follows:

| Error | Description | Processor behavior |
|-------|-------------|-------------------|
| **Type error** | An operator or function receives an operand of an unexpected type (e.g., `'hello' + 5`). | The expression result is `null`. The processor MUST record a diagnostic. The diagnostic SHOULD be surfaced to Definition authors (e.g., in a debug console) but MUST NOT be surfaced to end users as a validation error. |
| **Division by zero** | The `/` or `%` operator has a zero right operand. | Same as type error: result is `null`, diagnostic recorded. |
| **Arithmetic overflow** | An operator, a numeric or money function, or an aggregate's running total produces a value outside the supported decimal range (§3.4). | The result is `null` and the processor MUST record `FEL_ARITHMETIC_OVERFLOW`. |
| **Index out of bounds** | An explicit repeat index (`$repeat[n].field`) references a position that does not exist. | Same as type error: result is `null`, diagnostic recorded. |
| **Ambiguous row lookup** | More than one row has the requested key (§4.4.2). | The lookup yields `null` and emits `FEL_AMBIGUOUS_ROW_LOOKUP`. Formspec surfaces the diagnostic message from Bind constraints and Shapes. |
| **Date overflow** | A `dateAdd()` operation produces an invalid date that cannot be normalized (e.g., adding 1 month to January 31 is normalized to February 28/29, which is valid — but implementation-specific edge cases may arise). | Processor MUST normalize to the nearest valid date. If normalization is not possible, result is `null`, diagnostic recorded. |
| **Regex error** | The `matches()` function receives an invalid regular expression string. | The expression result is `null`. The processor MUST record a diagnostic. |

**Design rationale:** Evaluation errors produce `null` rather than halting
evaluation because form users should not be punished for a Definition author's
mistake. A type error in one expression should not prevent the rest of the form
from functioning. The diagnostic recording ensures that errors are observable
by authors during testing.

#### 3.10.3 Definition Advisories

A **definition advisory** identifies a Bind combination whose behavior may not
match author intent, without indicating a structural or syntactic error.
Processors MAY detect and report definition advisories. A processor that does
not implement advisory detection remains conformant.

An advisory MUST NOT halt processing, invalidate the Definition, or affect the
`valid` status of a lint or validation result. A processor MUST NOT promote an
advisory to an error, including in a strict lint mode. Normal processing and
validation still apply: for example, a required field whose calculation returns
`null` can still fail required validation.

Each reported advisory MUST include a stable code, the targeted Bind path, a
severity of `warning` or `info`, and a human-readable message. The codes and
severities below identify these findings; they do not prescribe a lint pipeline
or require a particular implementation.

Analysis MUST use the effective Bind properties for a path after merging
multiple Binds according to §4.3.1, together with the targeted Item's properties.
An expression is **statically true** for these checks only if its result is
always `true` without evaluating against Instance data. Processors implementing
these checks MUST recognize the literal expression `"true"` and MAY recognize
other constant expressions. Expressions containing field references MUST NOT
be treated as statically true. Processors SHOULD NOT report DA-01 or DA-03 when
their `required` or `readonly` condition depends on Instance data.

**DA-01 — Required and read-only without a value source (`W900`, `warning`).**
This pattern has statically true `required` and `readonly` properties and none
of the following declared value sources for the targeted field:

- A `calculate` expression targeting the same path.
- An `initialValue` property on the Item (§4.2.3).
- A `prePopulate` declaration on the Item (§4.2.3).

Processors detecting this pattern SHOULD report DA-01. The user cannot supply
the required value through normal input, and the Definition declares no source
that fills the field at initialization or recalculation.

The `default` Bind property does not count as a value source for DA-01. It
applies on a transition from non-relevant to relevant (§4.3.1), rather than on
initial Response creation. It therefore does not ensure an initial value for a
required, read-only field.

This analysis does not establish that the field is empty: a loaded Response,
Mapping, or other programmatic population may already supply its value. An
advisory SHOULD describe the missing declared source rather than assert that
validation will always fail.

**DA-02 — Pre-population overwritten by calculation (`W901`, `warning`).**
This pattern has both a `prePopulate` declaration and a `calculate` expression
targeting the same field. Processors detecting this pattern SHOULD report
DA-02: calculation replaces the initialized value during Recalculate (§2.4,
§4.3.1), so the pre-populated value may not serve the author's intended purpose.

The `prePopulate.editable` flag does not affect this check. It controls whether
the user can edit the populated field; it does not prevent calculation from
replacing its value. This advisory does not change the initialization rules for
`prePopulate`, including relative declarations within a `seedFrom` scope
(§4.2.3).

**DA-03 — Required on a calculated read-only field (`W902`, `info`).**
This pattern has statically true `required`, a `calculate` expression, and a
read-only state that is either statically true or implicit because `readonly`
is absent (§4.3.1). An explicit `readonly: "false"` or an Instance-dependent
`readonly` expression does not establish this pattern.

Processors MAY report DA-03 to invite the author to verify the combination.
When calculation always produces a non-empty value, `required` adds no further
validation. A calculation may intentionally produce `null` or another empty
value, however, and `required` may deliberately reject that result. DA-03 MUST
NOT suppress required validation or imply that the author must remove it.

### 3.11 Reserved Words

The following identifiers are reserved in FEL and MUST NOT be used as field
keys, Data Source names, or extension function names:

```
and       or        not       in        true      false     null
```

Additionally, all built-in function names (§3.5) are reserved in the function
namespace: a field key MAY be `sum` (it is referenced as `$sum`), but an
extension function MUST NOT be named `sum`.

### 3.12 Extension Functions

Formspec allows domain-specific extensions to register additional functions with
the FEL evaluator. Extension functions are the primary mechanism for extending
FEL without modifying the core specification.

An extension function MUST:

1. Have a name that does not collide with any built-in function (§3.5) or
   reserved word (§3.11).
2. Be **pure** — given the same arguments, it MUST always return the same
   result. Extension functions MUST NOT have side effects.
3. Be **total** — it MUST return a value (possibly `null`) for every valid
   combination of argument types. It MUST NOT throw exceptions that propagate
   to the FEL evaluator; instead, it returns `null` and the processor records
   a diagnostic.
4. Declare its **signature** — parameter types and return type — so that the
   processor can perform static type checking during the Rebuild phase.

An extension function SHOULD be registered with the processor before the
Definition is loaded. If a Definition references an extension function that is
not registered, the processor MUST signal a definition error (§3.10.1).

> **Example.** A healthcare extension function:
>
> A Definition in a healthcare context might use:
>
> ```
> bmi($weightKg, $heightCm)
> ```
>
> The host application registers `bmi` as an extension function with signature
> `bmi(number, number) → number` and implementation
> `weight / ((height / 100) ^ 2)`. The FEL evaluator treats it identically to
> a built-in function.

A Definition that uses extension functions SHOULD declare them in a top-level
`extensions` array so that processors can detect missing extensions at load
time rather than at evaluation time:

> ```json
> {
>   "extensions": [
>     {
>       "namespace": "https://example.org/healthcare",
>       "functions": [
>         {
>           "name": "bmi",
>           "params": [
>             { "name": "weightKg", "type": "number" },
>             { "name": "heightCm", "type": "number" }
>           ],
>           "returns": "number",
>           "description": "Body Mass Index: weight / (height_m)^2"
>         }
>       ]
>     }
>   ]
> }
> ```

***

***

## 4. Definition Schema

### 4.0 Bottom Line Up Front

<!-- bluf:start file=definition-spec.bluf.md -->
- This section defines the canonical Definition document shape for form structure and behavior declarations.
- A valid definition requires `$formspec`, `url`, `version`, `status`, `title`, and `items`.
- Definition identity is the immutable tuple `(url, version)`; processors must not silently substitute versions.
- `warningExplanation` sets the default answer mode for warning Shapes. A Shape can override it with `explanation` (§5.2.1).
- This BLUF is governed by `schemas/definition.schema.json`; generated references are the structural contract.
<!-- bluf:end -->

### 4.1 Top-Level Structure

A Formspec Definition is a JSON object. Conforming implementations MUST
recognize the following top-level properties and MUST reject any Definition
that omits a REQUIRED property.

`warningExplanation` sets the default answer mode for warning Shapes (§5.2.1).
Its values are `none`, `confirm`, `explain`, and `acknowledge`. Omission means
`none`.

```json
{
  "$formspec": "1.0",
  "url": "https://example.gov/forms/annual-report",
  "version": "2025.1.0",
  "versionAlgorithm": "semver",
  "status": "active",
  "derivedFrom": "https://example.gov/forms/annual-report|2024.1.0",
  "title": "Annual Financial Report",
  "description": "...",
  "metadata": {
    "assurance": { "ial": "L2", "aal": "L2", "jurisdiction": "US" }
  },
  "items": [],
  "binds": [],
  "shapes": [],
  "instances": {},
  "fees": {
    "currency": "USD",
    "lineItems": [
      { "id": "baseFee", "label": "Base filing fee", "calculate": "25" }
    ]
  },
  "formPresentation": {
    "pageMode": "single",
    "labelPosition": "top",
    "density": "comfortable"
  },
  "extensions": {}
}
```

The canonical structural contract for Definition top-level properties is
generated from `schemas/definition.schema.json`:

<!-- schema-ref:start id=core-definition-top-level schema=schemas/definition.schema.json pointers=# -->
<!-- generated:schema-ref id=core-definition-top-level -->
| Pointer | Field | Type | Required | Notes | Description |
|---|---|---|---|---|---|
| `#/properties/$formspec` | `$formspec` | <code>string</code> | yes | const: <code>"1.0"</code>; critical | Definition specification version. MUST be '1.0'. |
| `#/properties/binds` | `binds` | <code>array</code> | no | critical | Behavioral declarations that attach reactive FEL expressions to data nodes by path. Binds are the bridge between items (structure) and behavior (logic). Each Bind targets one or more nodes and may declare: calculate (computed value), relevant (conditional visibility), required (dynamic requiredness), readonly (edit protection), constraint (per-field validation), default (re-relevance value). Binds are evaluated reactively whenever dependencies change. |
| `#/properties/date` | `date` | <code>string</code> | no | — | Publication or last-modified date of this Definition version, in ISO 8601 date format (YYYY-MM-DD). |
| `#/properties/derivedFrom` | `derivedFrom` | <code>composite</code> | no | — | Parent definition this form is derived from. Informational only — does NOT imply behavioral inheritance or runtime linkage. Enables change analysis, pre-population from parent Responses, and lineage tracking. A plain URI string indicates derivation from the logical form in general; an object with url+version pins to a specific version. |
| `#/properties/description` | `description` | <code>string</code> | no | — | Human-readable description of the form's purpose and scope. |
| `#/properties/documents` | `documents` | <code>object</code> | no | — | Attestable documents keyed by Definition-local id. Declares source bytes and locale variants, not a completed signing act or proof of URL byte integrity. |
| `#/properties/extensions` | `extensions` | <code>object</code> | no | — | Domain-specific extension data. All keys MUST be prefixed with 'x-'. Processors MUST ignore unrecognized extensions without error. Extensions MUST NOT alter core semantics (required, relevant, readonly, calculate, validation). Preserved on round-trip. |
| `#/properties/fees` | `fees` | <code>&#36;ref</code> | no | <code>&#36;ref</code>: <code>#/&#36;defs/Fees</code> | FEL-calculated fee line items for respondent-facing cost disclosure. |
| `#/properties/formPresentation` | `formPresentation` | <code>object</code> | no | — | Form-wide presentation defaults. All properties OPTIONAL and advisory — a conforming processor MAY ignore any or all. These are Tier 1 baseline hints; overridden by Theme (Tier 2) and Component (Tier 3) specifications. MUST NOT affect data capture, validation, or submission semantics. |
| `#/properties/instances` | `instances` | <code>object</code> | no | — | Named secondary data sources available to FEL expressions at runtime via @instance('name'). Instances provide lookup tables, prior-year data, and external reference data. The property name is the instance identifier used in @instance() references. Secondary instances are read-only by default during form completion. |
| `#/properties/issuer` | `issuer` | <code>composite</code> | no | critical | Optional Issuer binding. Inline (full Issuer document) for individual/small-org case; ref ({url} only) for shared/agency case. Inverse cardinality from locale/references/ontology (Definition points OUT to Issuer). |
| `#/properties/items` | `items` | <code>array</code> | yes | critical | Root item tree defining the form's structural content. Items form a tree: each Item may have 'children' (groups) creating nested hierarchy. Three item types exist: 'field' (captures data), 'group' (structural container, optionally repeatable), 'display' (read-only presentational content). The item tree determines the shape of the Instance (form data). |
| `#/properties/metadata` | `metadata` | <code>&#36;ref</code> | no | <code>&#36;ref</code>: <code>#/&#36;defs/DefinitionMetadata</code> | Form-level metadata that affects respondent-facing explanation and policy resolution without changing the item tree. Current core entries cover preparation guidance and form-level assurance requirements. |
| `#/properties/migrations` | `migrations` | <code>&#36;ref</code> | no | <code>&#36;ref</code>: <code>#/&#36;defs/Migrations</code> | Declares how to transform Responses from prior versions into this version's structure. Migration produces a new Response pinned to the target version; the original is preserved. Fields not in fieldMap are carried forward by path matching or dropped. |
| `#/properties/modules` | `modules` | <code>array</code> | no | — | OPTIONAL declaration of substrate modules this document depends on. Each entry is a canonical ModuleRef (id + version, with optional publisher + lockHash for posture admission). Default-module-set behavior per ADR 0150 §4.9 preserves form-only documents — omitting modules[] is identical to declaring the core module set. Per ADR 0150 §4.3. |
| `#/properties/multiParty` | `multiParty` | <code>&#36;ref</code> | no | <code>&#36;ref</code>: <code>#/&#36;defs/MultiPartyPolicy</code> | EXT-28 / ADR-0155 §4: multi-party intake tier policy. Authored policy — implementations MUST NOT derive the tier from role enums or visibility rules. See core spec §4.8.2. |
| `#/properties/name` | `name` | <code>string</code> | no | pattern: <code>^[a-zA-Z][a-zA-Z0-9\-]*&#36;</code> | Machine-readable short name for the definition. Must start with a letter, may contain letters, digits, and hyphens. Unlike 'url', this is a local identifier for tooling convenience, not a globally unique reference. |
| `#/properties/nonRelevantBehavior` | `nonRelevantBehavior` | <code>string</code> | no | enum: <code>"remove"</code>, <code>"empty"</code>, <code>"keep"</code>; default: <code>"remove"</code> | Form-wide default for how non-relevant fields are treated in submitted Response data. 'remove' (DEFAULT): non-relevant nodes and descendants excluded from Response. 'empty': retained but values set to null. 'keep': retained with current values. Per-Bind overrides via Bind.nonRelevantBehavior take precedence. Regardless of this setting, non-relevant fields are always exempt from validation. |
| `#/properties/optionSets` | `optionSets` | <code>object</code> | no | — | Named, reusable option lists for choice and multiChoice fields. The property name is the set identifier, referenced by Field items via the 'optionSet' property. Avoids duplicating the same options across multiple fields. |
| `#/properties/parties` | `parties` | <code>array</code> | no | critical | EXT-28 / ADR-0155 §4: multi-party intake role-slot declarations. Each entry declares a stable party-role slot bound at Definition authoring time. Runtime binds identities to slots; runtime MUST NOT invent new role slots. The role-class taxonomy is closed (`coEqual` \| `asymmetricPrimary` \| `asymmetricSecondary` \| `guardianFor`); domain-specific party metadata uses `extensions`. See core spec §4.8. |
| `#/properties/shapes` | `shapes` | <code>array</code> | no | — | Named, composable validation rule sets (inspired by W3C SHACL). Shapes provide cross-field and form-level validation beyond per-field Bind constraints. Each Shape targets a data path, evaluates a FEL constraint expression, and produces structured ValidationResult entries with severity, message, and code on failure. Shapes compose via 'and', 'or', 'not', 'xone' operators. Only error-severity results block submission; warnings and info are advisory. |
| `#/properties/status` | `status` | <code>string</code> | yes | enum: <code>"draft"</code>, <code>"active"</code>, <code>"retired"</code>; critical | Definition lifecycle state. Transitions: draft → active → retired. Backward transitions are forbidden for the same version. 'draft': under development, not for production. 'active': in production, content is immutable. 'retired': no longer used for new data collection, but existing Responses remain valid. |
| `#/properties/subject` | `subject` | <code>object</code> | no | — | Subject declaration: a type URI and named string or integer keys; an empty key set declares a per-scope singleton. Authorization parents are derived from stored key values for each check, never persisted as duplicate relationships. Scope is not a key. |
| `#/properties/title` | `title` | <code>string</code> | yes | critical | Human-readable definition title. Displayed by authoring tools and form renderers. |
| `#/properties/url` | `url` | <code>string</code> | yes | critical | Canonical URI identifier of the logical form. Stable across versions — all versions of the same form share this URL. Combined with 'version' to form the immutable identity tuple. Referenced by Responses via definitionUrl. |
| `#/properties/variables` | `variables` | <code>array</code> | no | — | Named computed values with lexical scoping, continuously recalculated when dependencies change. Variables provide intermediate calculations reusable across Binds, Shapes, and other expressions without repetition. Referenced in FEL expressions as @variableName. MUST NOT form circular dependencies. |
| `#/properties/version` | `version` | <code>string</code> | yes | critical | Version identifier of this specific Definition document. Interpretation governed by versionAlgorithm (default: semver). Once a Definition reaches 'active' status, its content MUST NOT be modified — any change requires a new version. |
| `#/properties/versionAlgorithm` | `versionAlgorithm` | <code>string</code> | no | enum: <code>"semver"</code>, <code>"date"</code>, <code>"integer"</code>, <code>"natural"</code>; default: <code>"semver"</code> | Controls how version strings are interpreted and compared. 'semver': MAJOR.MINOR.PATCH per semver.org (pre-release labels supported). 'date': YYYY.MM.DD chronological comparison. 'integer': numeric comparison of non-negative integers. 'natural': equality-only comparison, no ordering defined. |
| `#/properties/warningExplanation` | `warningExplanation` | <code>&#36;ref</code> | no | default: <code>"none"</code>; <code>&#36;ref</code>: <code>#/&#36;defs/WarningExplanationMode</code> | Default answer mode for warning Shapes. A Shape may override this mode through explanation. See Core §4.1 and §5.2.1. |
| `#/properties/x-generation` | `x-generation` | <code>&#36;ref</code> | no | <code>&#36;ref</code>: <code>https://formspec.org/schemas/common/1.0#/&#36;defs/Generation</code> | Generation provenance for the rendered Definition title and form-level copy. Strict data-only authoring profiles require a direct current adopted Need anchor. |
<!-- schema-ref:end -->

The generated table above defines required and optional properties. In this
section, prose requirements describe semantics beyond structural constraints.

Definitions are closed by default. Processors MUST reject unrecognized
top-level properties unless the property name begins with `x-`. Processors
MUST preserve `x-*` extension properties during round-tripping but MUST NOT
assign core semantics to unrecognized extensions.

#### Subject Declaration

The OPTIONAL top-level `subject` declares a subject type URI and named
keys. Each key MUST declare `dataType` as `string` or `integer`. A per-scope
singleton declares `keys: {}` and takes relations through the scope parent
(§2.1.6). The following Definition identifies a child record within a parent
and period:

```json
{
  "subject": {
    "type": "urn:example:subject:child-unit",
    "keys": {
      "parent": { "dataType": "string", "authorizationParent": "organization" },
      "year": { "dataType": "integer" },
      "unit_id": { "dataType": "string", "minted": true }
    }
  }
}
```

`authorizationParent`, when present, MUST be on a `string` key and names the
authorization object type for that key's value. The example derives
`organization:<parent>` as a parent of the subject. The scope supplies its own
parent and MUST NOT be declared as a key.

`minted: true` declares a key the draft store assigns. It MUST be a
`string` because it is an opaque scoped identifier with no ordering or
offset semantics. It MUST NOT declare `authorizationParent` because
no one holds a grant on a fresh value. Omission or `false` indicates a
route-supplied key.

Find-or-create MUST check `open` through the scope and the declared parents
before looking up or creating a draft. The caller MUST supply the non-minted
keys. To start a new unit, the caller omits the minted keys. The store MUST
allocate fresh scoped identifiers for omitted minted keys and return the
complete subject. A retry of the same attempt MUST return the same keys and
draft while it remains open. If the caller supplies minted values, the
store MUST verify that the same scope previously assigned those values
together for that subject type under the same authorization parents. The
prior unit can be from any period. The store MUST refuse other supplied
minted values.

A route with the complete subject MAY request lookup only. It MUST pass
the same `open` check. An authorized lookup with no open draft MUST report
absence. Later checks derive parents from stored keys. Find-or-create MUST
admit at most one open draft per `(scope, definitionUrl, subject)`.
Correcting keys follows §2.1.6.

#### Form Metadata and Fees

The OPTIONAL `metadata` object carries form-level explanation and policy
annotations that do not create response data fields and do not override Binds,
Shapes, or access-control behavior.

`metadata.preparation` describes what the respondent should have ready before
starting the form. `documents[]` names needed documents, credentials,
attachments, or facts; `expectedAcquisitionWindows{}` gives realistic
acquisition-time estimates keyed by document id, item path, or preparation
category.

`metadata.assurance` declares the form-side identity and authentication
assurance floor. `ial` and `aal` use the ordered `L1` through `L4` taxonomy
defined by the respondent-ledger assurance model. `jurisdiction` names the
policy namespace in which the requirement applies.

The OPTIONAL top-level `fees` object declares respondent-facing fee line
items. Every `fees.lineItems[]` entry MUST carry a FEL `calculate` expression
so cost disclosures update as answers change. `fees` is explanatory and
calculable; it does not by itself collect payment.

#### 4.1.1 Form Presentation

The OPTIONAL `formPresentation` object on the Definition root provides
form-wide presentation defaults. All properties within `formPresentation`
are OPTIONAL and advisory. A conforming processor MAY ignore any or all of
these properties.

| Property | Type | Values | Default | Description |
|---|---|---|---|---|
| `pageMode` | string | `"single"`, `"wizard"`, `"tabs"`, `"workspace"` | `"single"` | Selects the navigation presentation for the active page source. `"wizard"`: sequential steps with navigation controls. `"tabs"`: tabbed sections. `"workspace"`: free section navigation with question search and findings. `"single"`: all items on one page. Processors that do not support the declared mode MUST fall back to `"single"`. |
| `labelPosition` | string | `"top"`, `"start"`, `"hidden"` | `"top"` | Default label placement for all Fields. `"top"`: label above input. `"start"`: label to the leading side (left in LTR, right in RTL). `"hidden"`: label suppressed visually but MUST remain in accessible markup. |
| `density` | string | `"compact"`, `"comfortable"`, `"spacious"` | `"comfortable"` | Spacing density hint. |
| `defaultCurrency` | string | ISO 4217 (e.g. `"USD"`) | (none) | Default currency code applied to all `money` fields that do not declare their own `currency` property. When set, MoneyInput widgets MUST pre-fill the currency to this value and lock it. FEL `money()` calls that omit the currency argument MAY inherit this default. |
| `direction` | string | `"ltr"`, `"rtl"`, `"auto"` | `"ltr"` | Base text direction for the form. `"auto"` derives direction from the active locale code (RTL for ar, he, fa, ur, ps, sd, yi). |
| `showProgress` | boolean | `true`, `false` | `true` | When `pageMode` is `"wizard"`, display a step progress indicator. Ignored for other modes. |
| `allowSkip` | boolean | `true`, `false` | `false` | When `pageMode` is `"wizard"`, allow navigating forward without validating the current page. Ignored for other modes. |
| `defaultTab` | integer | non-negative integer | `0` | When `pageMode` is `"tabs"`, zero-based index of the initially selected tab. Ignored for other modes. |
| `tabPosition` | string | `"top"`, `"bottom"`, `"left"`, `"right"` | `"top"` | When `pageMode` is `"tabs"`, position of the tab bar relative to the content. Ignored for other modes. |

Example:

```json
{
  "formPresentation": {
    "pageMode": "wizard",
    "labelPosition": "top",
    "density": "compact",
    "showProgress": true,
    "allowSkip": false
  }
}
```

#### 4.1.2 Page Mode Processing

A conforming processor MAY support any subset of page modes. When a
processor does not support the declared `pageMode`, it MUST fall back to
`"single"` and SHOULD emit an informative warning.

When a processor supports a given `pageMode`, it MUST satisfy the
behavioral requirements below.

Page authority is resolved in this order:

1. Root-level Component `Section` units: either a Component tree whose root
   is `Section`, or a Component root whose direct children include
   `Section` nodes.
2. Theme `PageLayout` units from `theme.pages`, used only when no
   root-level Component `Section` page units exist.
3. Generated Definition group pages, used only when neither Component nor
   Theme page units exist and the processor supports generated navigation
   pages. This fallback is a presentation convenience: it does not create
   authored page structure and MUST NOT override Component or Theme pages.

**Wizard mode** (`pageMode: "wizard"`):

1. The processor MUST render exactly one active page unit at a time. A page unit is a root-level Component `Section` when the Component document owns page structure, otherwise a Theme `PageLayout` unit, otherwise a generated Definition group page.
2. The processor MUST provide Next/Previous navigation controls.
3. The processor MUST validate the current page before allowing forward
   navigation, unless `allowSkip` is `true`.
4. When `showProgress` is `true`, the processor MUST display a progress
   indicator showing the current step and total steps.

**Tabs mode** (`pageMode: "tabs"`):

1. The processor MUST render a tab bar with one tab per active page unit,
   positioned according to `tabPosition`.
2. The processor MUST show exactly one page unit's content at a time.
3. The processor MUST allow the user to switch tabs by clicking or
   activating tab labels.
4. The processor MUST select the tab at index `defaultTab` on initial
   render.
5. All page units MUST remain mounted; tab switching changes visibility, not
   lifecycle.

**Workspace mode** (`pageMode: "workspace"`):

1. The processor MUST use the authored Component Section `id` or Theme
   `PageLayout.id` when that source supplies the page. A generated group page
   MUST use its Item key. Outside the Theme remainder described below, a
   loose run can form an addressable section only when its first non-blank
   Heading supplies its title and the run has an available Item key. The
   processor MUST use that Heading's text and the first available Item key
   in structural order. Processors MUST preserve authored titles. A
   display-only page with an authored ID remains an addressable section.
2. Content without a section ID MUST remain in authored order. Attach it to
   the preceding identified section, or to the following one when no identified
   section precedes it. If no section has an ID, render one continuous view.
   When the Theme supplies the pages, Theme §6.3 governs unassigned Items.
   If rendered and an Item key is available, those Items form one trailing
   section after all Theme pages. The processor MUST use the first available
   Item key in structural order as its section ID and the first non-blank
   Heading as its title. If the section has no such Heading, the processor
   MUST give it a localized stock title. If every Item key is already in use
   as a section ID, the Items remain at the end of the final Theme page.
3. The processor MUST render one active section and provide direct section
   selection and Previous and Next controls when multiple sections exist.
   Section changes MUST preserve the form session, move focus to the section
   heading, and update the page title where the host supports it. An
   absent or unknown section target selects the first section.
4. The processor MUST enable localized search of relevant questions and show
   current validation findings. Search and findings MUST be able to target
   concrete repeated questions across sections. After rendering the target
   section, focus its control. If the control becomes unavailable, explain
   that and focus the section or form heading. Keep findings without a
   renderable owner at form level.
5. Section selection does not gate forward movement on validation. Save,
   review and submit actions retain their whole-form scope.

**Property applicability:**

- `showProgress` and `allowSkip` are meaningful only when `pageMode` is
  `"wizard"`. Processors MUST ignore these properties for other modes.
- `defaultTab` and `tabPosition` are meaningful only when `pageMode` is
  `"tabs"`. Processors MUST ignore these properties for other modes.

> **Note on naming:** The Tabs and Panel components use `placement` for
> component-local positioning. At the `formPresentation` level, the
> equivalent tabs property remains `tabPosition`.

> **Note:** The page navigation gate in wizard mode constrains *when*
> validation errors are surfaced to the user, not *what* constitutes a
> valid submission. A form's validation semantics (§5) are independent
> of its presentation mode.

#### 4.1.3 Attestable Documents

The OPTIONAL top-level `documents` map declares documents that Fields can
reference through `attests`. Its keys are case-sensitive document identifiers
matching `^[A-Za-z][A-Za-z0-9_-]*$`, scoped to the containing Definition's
`(url, version)`. This map is separate from the explanatory
`metadata.preparation.documents` list.

Each document has a REQUIRED `defaultLocale` and a nonempty `variants` map.
Locale tags use the [Locale specification's tag grammar](../locale/locale-spec.md).
Processors MUST compare these tags case-insensitively, MUST reject
case-equivalent variant keys, and MUST require `defaultLocale` to match one
declared variant. Validation MUST NOT substitute a different variant when that
match is absent. Each variant contains exactly `source`, `mediaType`, and
`documentHash`; `mediaType` declares the source media type, including parameters
where needed.

`source` has exactly one of these closed shapes:

- `{ "kind": "url", "href": "<absolute URI>" }` identifies bytes for a host to
  resolve and retain under its source-access policy.
- `{ "kind": "inline", "data": "<standard Base64>" }` carries nonempty source
  bytes. The encoding MUST use the standard Base64 alphabet, required padding
  and zero unused padding bits, with no whitespace. UTF-8 text uses its exact
  encoded bytes; processors MUST NOT normalize text, line endings or content.

Inline input MUST contain at most 1,398,104 encoded characters and decode to at
most 1,048,576 bytes (1 MiB) per variant. A validator MUST check the encoded
bound before decoding and MUST reject invalid encoding, an oversized decoded
value, or a digest mismatch. This inline limit does not set the host's limit
for URL-backed documents.

`documentHash` MUST be exactly 64 lowercase hexadecimal characters encoding
SHA-256 of the exact source bytes: decoded inline bytes or the retained bytes
resolved from `href`. It is not a digest of the URL string, Base64 text,
ceremony JSON or rendered presentation. Offline Definition validation MUST
check an inline source's digest, MUST NOT fetch URL sources, and MUST NOT claim
to have verified unavailable URL bytes. A host that resolves a URL for signing
must check the retained bytes against the declared digest before relying on
them; successful declaration validation alone establishes no such check.

For example, this declaration pins the five UTF-8 bytes `Hello`:

```json
{
  "documents": {
    "terms-v2": {
      "defaultLocale": "en",
      "variants": {
        "en": {
          "source": { "kind": "inline", "data": "SGVsbG8=" },
          "mediaType": "text/plain; charset=utf-8",
          "documentHash": "185f8db32271fe25f561a6fc938b2e264306ec304eda518007d1764826381969"
        }
      }
    }
  }
}
```

This is a Definition fragment. A Field can refer to it with
`"attests": ["terms-v2"]`. When present, `attests` MUST be a nonempty array of
unique document identifiers, each resolving in the same Definition's
`documents` map. These rules apply to Fields at every nesting and repetition
level. Processors MUST reject `attests` on Group or Display items and in
standalone Screener documents, which do not declare this document catalog.
No particular Field `dataType` or presentation `widgetHint` is required.

`attests` declares scope; a captured value, document reference or successful
validation does not itself establish assent, a signature, viewing evidence or
governed admission. Authored signature evidence remains governed by §2.1.6.
This declaration does not change existing signing-profile bytes or the
separate `SigningContent` ceremony-wording model.

### 4.2 Item Schema

An **Item** represents a single node in the form's structural tree. Every Item
MUST declare a `key` and a `type`. The `type` determines which additional
properties are applicable.

```json
{
  "key": "budget_section",
  "type": "group",
  "label": "Budget Information",
  "description": "Enter budget details for each line item",
  "labels": {
    "short": "Budget",
    "pdf": "Section III: Budget Information"
  },
  "children": []
}
```

#### 4.2.1 Common Item Properties

The following properties are recognized on all Item types:

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `key` | string | **1..1** (REQUIRED) | Stable identifier for this Item. MUST be unique across the entire Definition (not merely among siblings). MUST match the regular expression `[a-zA-Z][a-zA-Z0-9_]*`. The `key` is used to join Definition Items to Response data nodes and MUST NOT change across versions of the same Definition if the semantic meaning is preserved. |
| `type` | string | **1..1** (REQUIRED) | Item type. MUST be one of: `"group"`, `"field"`, `"display"`. |
| `label` | string | **1..1** (REQUIRED) | Primary human-readable label. Implementations MUST display this label (or a `labels` alternative) when rendering the Item. MAY use the rich-text subset (below). |
| `description` | string | **0..1** (OPTIONAL) | Human-readable help text or description. Implementations SHOULD make this text available to users on demand (e.g., via tooltip or help icon). |
| `hint` | string | **0..1** (OPTIONAL) | Short instructional text displayed alongside the input (e.g., below the label or as placeholder guidance). Distinct from `description`, which is typically shown on demand. MAY use the rich-text subset (below). |
| `labels` | object | **0..1** (OPTIONAL) | Alternative display labels keyed by context name. Well-known context names include `"short"`, `"pdf"`, `"csv"`, and `"accessibility"`. Implementations MAY define additional context names. |
| `purpose` | object | **0..1** (OPTIONAL) | Plain-language purpose and citation metadata explaining why this item is asked or shown. `purpose` MAY cite a References entry, PKAF authority chain, rule URI, or implementation-specific authority reference. It MUST NOT replace `accessControl.class` or privacy-profile audience policy. |
| `consequences` | object | **0..1** (OPTIONAL) | Respondent-facing consequence metadata for this item, including triggered deadlines, lock-in effects, and external actions such as referrals, payments, credit checks, or mandatory reports. A consequence declaration explains and gates the action; it does not itself perform the action. |
| `accessControl` | object | **0..1** (OPTIONAL; Field and Group only) | Disclosure class of this Item's data: `class`, one token from the Access-Class Registry ([Extension Registry §3.2.3](../registry/extension-registry.md#323-access-classes)), and, only with `class: "protected"`, the renderer-only `subjectKind` (`address`, `contact`, `employer`). See **Access classes** below. |

**Access classes.** An Item's *effective class* is its own
`accessControl.class`; otherwise its nearest ancestor Group's effective class;
otherwise `unclassified`. A Field MAY override its Group in either direction.
Inheritance fails closed: a Field left unclassified inside a `protected` Group
stays protected.

A *public audience* is any reader who holds no role on the case: the
respondent's receipt and status pages, public verification output, and any
export to a third party. Staff whose case role grants them the case are not a
public audience, and the respondent's own in-progress entry is not a
disclosure. Unless a loaded audience policy (Privacy Profile) grants it, a
processor MUST NOT disclose to a public audience any value whose effective
class is not `unclassified`; it MAY show that the value exists. `subjectKind`
selects mask copy only and MUST NOT appear in any receipt, ledger event, or
export. Conformance fixture: `tests/conformance/fixtures/access-class/`.

**Text resolution.** Before display, each of an Item's text properties is
resolved through one cascade, first match wins, then interpolated (below).
With an active display context `c` (a `labels` context name such as `pdf`,
chosen by the renderer or host), `label` resolves as Locale `<key>.label@c` →
Locale `<key>.label` → `labels[c]` → `label`; `hint` and `description` resolve
as Locale `<key>.hint@c` → Locale `<key>.hint` → `hint` (no Definition-side
context alternative exists for them). With no context, each property resolves
as Locale `<key>.<property>` → inline. `<key>` is the Item's bare `key` at any
depth, and each Locale step walks the active locale's fallback chain before
the cascade moves on ([Locale specification §3.1.2,
§4.1](../locale/locale-spec.md)). The resolved text — Locale or inline — is
interpolated in the same Item scope. A batch evaluation surface with no active
display context (such as an evaluator's item-text output) returns, for each of
the three properties, the context-free resolution plus one entry per context
that a Locale string or `labels` supplies, so the renderer can apply the
cascade for its active context afterward.

**Text interpolation.** An Item's `label`, `labels` values, `description`,
and `hint` MAY contain `{{expression}}` sequences, where `expression` is a FEL
expression evaluated in the Item's binding scope — for an Item inside a
repeatable group, the current repeat instance, so `@index` and `@count`
resolve and sibling references stay within that instance (§3.2.1). Processors
MUST resolve these sequences before displaying the text, under the same rules
as Locale strings ([Locale specification §3.3.1](../locale/locale-spec.md)):
`{{{{` renders a literal `{{`; an expression that fails to parse or evaluate
renders as its literal `{{expression}}` text, with a warning, and never fails
the whole string; results coerce to strings; replacement text is not
re-scanned. Interpolation affects display only; it never changes Instance
data or validation.

**Rich text.** An Item's `label` and `hint`, and a Display Item's text
(§4.2.4), MAY use one closed Markdown subset — and so MAY the Locale strings
that override them ([Locale specification §3.1.2](../locale/locale-spec.md)),
because the subset applies to the text a property resolves to, not to where it
came from. Government questions routinely need a paragraph plus a list of
examples, a bold date range, or a statute link inside a consent checkbox; the
subset is exactly what those need and nothing more.

| Construct | Syntax | Meaning |
|---|---|---|
| Paragraph | text blocks separated by one or more blank lines | One block per paragraph; a single newline inside a paragraph is a space. |
| Unordered list | consecutive lines each beginning `- ` or `* ` | One list, one entry per line. |
| Strong | `**text**` | Strong importance. |
| Emphasis | `_text_` | Stress emphasis. Delimiters MUST sit at a word boundary, so `field_name_here` stays literal. |
| Link | `[text](uri)` | A link labelled `text`. `uri` MUST use scheme `https:`, `http:`, or `mailto:`. |

The subset is closed. Headings, ordered lists, images, block quotes, code
spans, code fences, tables, horizontal rules, reference links, and raw HTML are
NOT part of it: their source characters are literal text. A `[text](uri)`
sequence whose `uri` uses any other scheme — `javascript:` and `data:`
included — is not a link, and stays literal text in full. An unterminated
delimiter (`**` with no closer) is literal text.

**Processing order is fixed: interpolate, then parse.** A processor MUST
resolve `{{expression}}` sequences (above) first, and MUST then parse the
subset with every interpolated value treated as literal text. A value
containing `**`, a leading `- `, or `[text](uri)` MUST NOT become markup — the
markup boundary is what the author wrote, never what a respondent or a
calculated value supplied. A string containing none of the subset's characters
renders exactly as written.

The subset is display only: it never changes Instance data, validation, or the
Response. A processor that does not implement it MUST render the source string
as plain text — the `- ` bullets and `**` stay visible — and MUST NOT reject
the Definition. Where the host presentation forbids block content (a field
label, a group's legend, or a display element whose content model is phrasing
only), a renderer MUST keep the inline constructs and MAY flatten paragraphs
and list entries into line-separated inline runs.

The retired EXT-1 `privacy` sibling block is not part of the Definition
schema. Safe-address and other field-level protection semantics use
`accessControl.class`, not an item-level `privacy` object or an `x-`
extension: processors may ignore extensions (§8), so an extension cannot carry
a disclosure rule.

#### 4.2.2 Group Items

A **Group** Item is a structural container. It organizes child Items into
logical sections and MAY represent repeatable (one-to-many) data collections.

```json
{
  "key": "line_items",
  "type": "group",
  "label": "Line Items",
  "repeatable": true,
  "minRepeat": 1,
  "maxRepeat": 50,
  "children": []
}
```

Group-specific properties:

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `children` | array of Item | **1..1** (REQUIRED) | Ordered list of child Items. MAY be empty. Defines the sub-tree rooted at this Group. |
| `repeatable` | boolean | **0..1** (OPTIONAL) | When `true`, this Group represents a one-to-many collection. Each repetition creates an independent copy of the Group's `children` in the Response data. Default: `false`. |
| `minRepeat` | integer | **0..1** (OPTIONAL) | Minimum number of repetitions. Applicable only when `repeatable` is `true`. MUST be a non-negative integer. Default: `0`. If `minRepeat` is greater than zero, creation MUST open at least that many repetitions for an absent Group. The processor MUST preserve the count of a Group supplied by the host or in a saved Response. |
| `maxRepeat` | integer | **0..1** (OPTIONAL) | Maximum number of repetitions. Applicable only when `repeatable` is `true`. MUST be a positive integer, or absent for unbounded. If present, MUST be greater than or equal to `minRepeat`. Implementations MUST prevent the user from adding repetitions beyond this limit. |
| `seedFrom` | object | **0..1** (OPTIONAL) | Applicable only when `repeatable` is `true`. One new-Response repetition per selected JSON array element on a named secondary instance (`instance`, `path`, optional `where`). Normative rules in §4.2.2.1. |

A non-repeatable Group (the default) is rendered as a single structural
section. Its `children` appear exactly once in the Response data.

#### 4.2.2.1 Repeat seeding from secondary instances (`seedFrom`)

A repeatable Group MAY declare `seedFrom` (`instance`, `path`, optional `where`) to open one
`$primary` repetition per element of a JSON array on a named secondary instance
at **new Response creation** (one-shot; not continuous like `calculate`).
Extended conformance (§1.4.2). This is an array path on a Definition-local
instance, not FHIR SDC query-driven `itemPopulationContext`. Defined only for a
Group with no repeatable ancestor; a nested `seedFrom` MUST be ignored.

```json
{
  "key": "employersOnRecord",
  "type": "group",
  "label": "Your employers on record",
  "repeatable": true,
  "minRepeat": 0,
  "maxRepeat": 10,
  "seedFrom": { "instance": "claimant", "path": "employersOnRecord" },
  "children": [
    {
      "key": "payerName",
      "type": "field",
      "dataType": "string",
      "label": "Employer",
      "prePopulate": { "instance": "claimant", "path": "name", "editable": false }
    }
  ]
}
```

**Filter.** If `seedFrom.where` is present, the processor MUST evaluate the
FEL predicate once per candidate, in source order, before applying repeat
limits. Only Boolean `true` selects an element. The predicate sees the
candidate as `$` (`$.closed` reads its `closed` field), the current Response
subject via `subject(key)`, and declared secondary instances via
`@instance('name')` or `instance('name', path)`. Instance names MUST be string
literals. FEL `let` bindings and built-ins that operate on these inputs are
available. The predicate MUST NOT reference primary fields, Definition
variables, repeat navigation or state, validation state, the clock, host locale,
runtime metadata, or host extension functions. A pending instance named by the
predicate MUST keep the repeat absent even if the seed array has arrived.

For example, given a declared `records` instance with:

```{#seed-filter-data .json}
{ "list": [{ "id": "C", "closed": "2020-01-01" }, { "id": "A", "closed": null }] }
```

this declaration MUST create only the repetition for `A`, even when the
array arrives after creation starts. Relative `prePopulate` of `id` MUST copy
`A`, including when `maxRepeat` is `1`.

```{#seed-filter-declaration .json}
{ "instance": "records", "path": "list", "where": "empty($.closed)" }
```

A processor MUST report syntax, arity and scope errors at the authored
predicate as Definition errors (`SYNTAX_ERROR`, `ARITY_MISMATCH` and
`SEED_PREDICATE_SCOPE`). During creation, a predicate evaluation error or a
non-Boolean result MUST leave the repeat absent and report a diagnostic. Use
the FEL error code when available, `SEED_PREDICATE_EVALUATION` otherwise, and
`SEED_PREDICATE_TYPE` for a non-Boolean result. An error in any candidate
aborts the selection, even after enough matches have been found for `maxRepeat`.

Let `N` be the number of selected elements from the JSON array at
`seedFrom.path`. Without `where`, select every element. If the path does not
resolve to an array, `N = 0`. The processor MUST create `max(minRepeat, min(N,
maxRepeat))` repetitions when `maxRepeat` is present, or `max(minRepeat, N)`
when it is absent. Rows beyond `N` (minRepeat padding) MUST stay empty.
`seedFrom` does not lock add/remove; `minRepeat`, `maxRepeat`, and Bind
`readonly` remain authoritative.

**Relative `prePopulate`.** When a Field descends from that Group and
`prePopulate.instance` equals `seedFrom.instance`, `prePopulate.path` is
relative to the seed element for that row (e.g. `name` → element `i`'s `name`)
and MUST NOT be rewritten as `initialValue: "=@instance('…').path"` — the
expression has no row context. Absolute instance-root lookups remain available
via `initialValue`. A relative miss (index ≥ `N`) stays empty; the processor
MUST NOT fall back to the instance root.

To read the current source record after creation, a Definition can copy a
stable source key into a declared field using relative `prePopulate`. For
example, `@instance('records').list[id = $sourceId].name` looks up the row
by its stored key (§4.4.2). Removing an earlier row preserves this lookup.
Comparisons with the value as it stood at creation require a captured value
or a pinned source version.

**Host data wins; creation is one-shot.** Install host prefill before
creating values for a new Response. Every present key wins, including a
present `null` field or a present `[]` Group (zero rows). Creation fills
only absent keys. A processor MUST NOT apply creation again when resuming
a saved Response or after a later Rebuild, including when the person removes
all seeded rows.

A repeat whose `seedFrom` source is pending MUST stay absent until loading
succeeds or fails. A field whose `prePopulate` source is pending MUST NOT
receive `initialValue` while it waits. An expression `initialValue` MUST remain
pending while any instance it references directly or through a visible Definition
variable is loading (§4.5.1). When the expression computes an instance name,
a processor MAY wait for all outstanding instance sources to settle.
A processor MAY use authored fallback data for FEL while loading. On success, apply still-pending values from the
loaded data. On failure, apply them from authored fallback data when present.
Without fallback data, `seedFrom` uses `N = 0` and the processor SHOULD
emit a diagnostic. Host data and person edits still win (FH-064).

#### 4.2.2.2 Referential Integrity on Repeatable Groups (`rowReferences`)

A repeatable Group MAY declare `rowReferences`, an array of `{ keyField, selection, targetPath, message? }` entries stating that rows of the Group are referenced by completed Responses selected within the same scope (cannot be nested inside an ancestor repeatable Group):

- `keyField` MUST name a direct keyable scalar Child Field (`string`, `text`, `integer`, `choice`, or `uri`) of that repeatable Group whose value identifies each row.
- `selection` MUST be a same-scope `ResponseSelection` with `status: "completed"` and MUST NOT declare `mapping`. At Submit (including Response assembly / server Submit verification), processors resolve `selection` strictly inside the submitting Response's own storage scope and extract referenced keys at `targetPath` (`[*]` for repeat segments).
- Continuous editing (`Edit` / `continuous` validation) MUST NOT block adding, editing, or reordering rows.
- At Submit, for each `(keyField, referencedKey)` pair absent from the Group's surviving rows, the processor MUST emit an error-severity `ValidationResult` with `constraintKind: "constraint"`, `code: "REFERENCED_ROW_REMOVED"`, `path` equal to the Group path, and `context: { "missingKey": "<key>", "keyField": "<keyField>" }`. Messages and findings MUST NOT expose foreign-form payloads or data from any other storage scope.

#### 4.2.3 Field Items

A **Field** Item represents a single data-entry point. Each Field produces
exactly one value in the Response data (or one value per repetition if the
Field is inside a repeatable Group).

```json
{
  "key": "amount",
  "type": "field",
  "dataType": "decimal",
  "label": "Award Amount",
  "description": "Total federal award amount",
  "precision": 2,
  "prefix": "$",
  "children": []
}
```

Field-specific properties:

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `dataType` | string | **1..1** (REQUIRED) | The value type of this Field. MUST be one of the core data types defined below. |
| `currency` | string | **0..1** (OPTIONAL) | ISO 4217 currency code. Applicable only when `dataType` is `"money"`. Overrides `formPresentation.defaultCurrency` for this field specifically. When neither `currency` nor `defaultCurrency` is set, the currency is captured directly from user input. |
| `precision` | integer | **0..1** (OPTIONAL) | Number of decimal places. Applicable only when `dataType` is `"decimal"`. Implementations SHOULD round or constrain input to this precision. |
| `prefix` | string | **0..1** (OPTIONAL) | Display prefix rendered before the input (e.g., `"$"`). This is a presentation hint only; the prefix MUST NOT appear in the stored data value. |
| `suffix` | string | **0..1** (OPTIONAL) | Display suffix rendered after the input (e.g., `"%"`). This is a presentation hint only; the suffix MUST NOT appear in the stored data value. |
| `options` | array \| string (URI) | **0..1** (OPTIONAL) | Applicable when `dataType` is `"choice"` or `"multiChoice"`. If an array, each element MUST be an object with at least `value` (string, REQUIRED) and `label` (string, REQUIRED) properties. If a string, it MUST be a URI referencing an external option set; option membership is normative against the host-supplied resolved list for that URI, and an absent list for a non-empty value MUST emit `OPTIONS_UNAVAILABLE` (§2.5.1, §4.6) rather than accepting arbitrary values. |
| `optionSet` | string | **0..1** (OPTIONAL) | Name of a top-level option set declared in `optionSets` (§4.6). Applicable when `dataType` is `"choice"` or `"multiChoice"`. When both `options` and `optionSet` are present, `optionSet` takes precedence — including when the referenced option set is URL-backed (`source`), in which case an absent host-supplied list MUST emit `OPTIONS_UNAVAILABLE` rather than falling back to inline `options` or accepting arbitrary values. |
| `initialValue` | any \| string | **0..1** (OPTIONAL) | Initial value assigned to an absent field when a new Response is created or a new repeat instance is added, after any applicable pre-population. May be a **literal value** (any JSON value conforming to the field's `dataType`) or an **expression string** prefixed with `=` (e.g., `"=today()"`, `"=@instance('entity').name"`). An expression-based `initialValue` is evaluated **once** at creation time and is NOT re-evaluated when dependencies change (use `calculate` on a Bind for continuous recalculation). Distinct from the Bind `default` property (see §4.3). |
| `semanticType` | string | **0..1** (OPTIONAL) | Domain meaning annotation. Purely metadata — MUST NOT affect validation, calculation, or any behavioral semantics. The value MAY be a freeform namespaced identifier (e.g., `"us-gov:ein"`), a URI (e.g., `"https://schema.org/birthDate"`), or the name of a loaded registry entry with `category: "concept"` (e.g., `"x-onto-ein"`). When the value matches a loaded concept registry entry, processors SHOULD resolve it to the entry's concept metadata (URI, equivalents, display name). Unresolved values are not errors — `semanticType` remains a freeform string for processors that do not support concept resolution. Supports intelligent widget selection, data classification, cross-form alignment, and interoperability mapping. |
| `prePopulate` | object | **0..1** (OPTIONAL) | Pre-population declaration (`instance`, `path`, `editable` default `true`; `editable: false` locks the field). Takes precedence over `initialValue`, including while its source is pending. Absolute `path` is instance-root (MAY be `initialValue: "=@instance('name').path"`). Relative `path` under matching `seedFrom` is element-relative and MUST NOT be rewritten as `initialValue` (§4.2.2.1). |
| `children` | array of Item | **0..1** (OPTIONAL) | Child items. Fields MAY contain children to model dependent sub-questions. When present, the children are contextually tied to the Field's value. |
| `attests` | array of string | **0..1** (OPTIONAL) | Nonempty, unique references to the containing Definition's declared documents (§4.1.3). Declares the Field's attestation scope; it does not establish a signing act. |

**Core Data Types:**

| Data Type | JSON Representation | Description |
|---|---|---|
| `"string"` | string | Short-form text. Single line. |
| `"text"` | string | Long-form text. May span multiple lines. |
| `"integer"` | number (integer) | Whole number without fractional component. |
| `"decimal"` | number | Number with optional fractional component. |
| `"boolean"` | boolean | `true` or `false`. |
| `"date"` | string | Calendar date in `YYYY-MM-DD` format ([ISO 8601](https://www.iso.org/iso-8601-date-and-time-format.html)). |
| `"dateTime"` | string | Date and time in ISO 8601 format (e.g., `"2025-01-15T10:30:00Z"`). |
| `"time"` | string | Time of day in `HH:MM:SS` format (ISO 8601). |
| `"uri"` | string | A syntactically valid URI per RFC 3986. |
| `"attachment"` | object | A file attachment. The object MUST contain `contentType` (string, MIME type) and `url` or `data` (Base64-encoded content). |
| `"choice"` | string | A single selection from a defined set of options. The stored value is the `value` property of the selected option. |
| `"multiChoice"` | array of string | Multiple selections from a defined set of options. Each element is the `value` property of a selected option. |
| `"money"` | object | A monetary value. The object contains `amount` (string, a decimal number) and `currency` (string, ISO 4217 code). See §3.4.1. |

Attachment field values use the existing `{contentType, url or data}` shape,
exposed as `common.schema.json#/$defs/AttachmentValue`. `url` references file
bytes retained out of band; `data` carries Base64 content. Both MAY be present;
no exclusive-choice rule is imposed. `size` is optional file size in bytes.
Additional file metadata remains host-defined. `Response.data` remains an open
object; a Definition-aware validator checks attachment values at attachment
Field paths. This reusable shape does not add a parallel Intake Handoff file
list or duplicate the captured value. Signing a URL reference alone does not
prove the remote binary bytes: the host MUST preserve the retained file and
its integrity evidence for later byte verification.


Implementations MAY support additional data types via the `extensions`
mechanism. Unrecognized data types MUST be treated as `"string"` for storage
and SHOULD produce a warning.

#### 4.2.4 Display Items

A **Display** Item is a read-only, non-data-producing element. It is used for
instructions, headings, and informational text. Display Items do NOT appear in
the Response data.

```json
{
  "key": "instructions",
  "type": "display",
  "label": "Complete all fields below. Required fields are marked with an asterisk."
}
```

A Display Item's `label` is its displayed content. It follows the §4.2.1 text
resolution cascade, interpolation, and rich-text subset, so a Locale
`<key>.label` (or `<key>.label@context`) string replaces it, a display Item can
show live values (`"label": "Estimated total: {{$total}}"`), and it can carry a
paragraph, a list, bold, emphasis, or a link.

Display-specific constraints:

- Display Items MUST NOT have `children`. If `children` is present, it MUST be
  an empty array.
- Display Items MUST NOT have a `dataType`.
- Binds referencing a Display Item's key MAY use only the `relevant` property.
  All other bind properties (`required`, `calculate`, `constraint`, `readonly`)
  are meaningless for Display Items and MUST be ignored.

#### 4.2.5 Presentation Hints

The OPTIONAL `presentation` object MAY appear on any Item (Field, Group,
or Display). All properties within `presentation` are OPTIONAL and advisory.

A conforming processor MUST accept a schema-valid `presentation` object.
A conforming processor MAY ignore any recognized property within
`presentation`. Unknown keys within `presentation` are schema errors; use the
`x-*` extension namespace for non-core presentation metadata.

Presentation hints MUST NOT affect data capture, validation, calculation,
or submission semantics.

##### 4.2.5.1 Widget Hint

The `widgetHint` property is a string suggesting the preferred UI control.
When present, the value SHOULD be one of the values listed in the tables
below for the Item's type and `dataType`. Custom values MUST be prefixed
with `x-`. Non-canonical values that are not valid built-in widget names and
do not use the `x-*` prefix are schema errors. A processor receiving a
schema-valid but unsupported custom `widgetHint` MUST use its default widget
for that Item type and `dataType`.

**Group Items:**

| widgetHint | Description |
|---|---|
| `"Section"` | Standard section with heading (default). |
| `"Card"` | Visually elevated card/panel. |
| `"Accordion"` | Expandable/collapsible section. |
| `"Tabs"` | Tab panel (meaningful when `formPresentation.pageMode` is `"tabs"`). |

**Display Items:**

| widgetHint | Description |
|---|---|
| `"Text"` | Body text (default). |
| `"Heading"` | Section heading. |
| `"Divider"` | Visual separator/rule. |
| `"Alert"` | Callout or alert banner. |

**Field Items (by dataType):**

| dataType | Valid widgetHint values | Default |
|---|---|---|
| `string` | `"TextInput"` | `"TextInput"` |
| `text` | `"TextInput"` | `"TextInput"` |
| `integer` | `"NumberInput"`, `"Slider"`, `"Rating"` | `"NumberInput"` |
| `decimal` | `"NumberInput"`, `"Slider"`, `"Rating"` | `"NumberInput"` |
| `boolean` | `"Toggle"` | `"Toggle"` |
| `date` | `"DatePicker"` | `"DatePicker"` |
| `dateTime` | `"DatePicker"` | `"DatePicker"` |
| `time` | `"DatePicker"` | `"DatePicker"` |
| `uri` | `"TextInput"` | `"TextInput"` |
| `attachment` | `"FileUpload"`, `"Signature"` | `"FileUpload"` |
| `choice` | `"Select"`, `"RadioGroup"` | Renderer decides by option count |
| `multiChoice` | `"CheckboxGroup"`, `"Select"` | `"CheckboxGroup"` |
| `money` | `"MoneyInput"`, `"NumberInput"` | `"MoneyInput"` |

When `widgetHint` is absent, the processor MUST use its default widget for
that `dataType` as listed above. When a schema-valid `widgetHint` is
incompatible with the Item's type or `dataType`, the processor MUST report a
schema or lint failure before rendering/publishing rather than silently
normalizing the invalid authoring intent.

##### 4.2.5.2 Layout

The `layout` sub-object provides spatial arrangement hints.

**On Group Items:**

| Property | Type | Values | Default | Description |
|---|---|---|---|---|
| `flow` | string | `"stack"`, `"grid"`, `"inline"` | `"stack"` | How children are arranged. `"stack"`: vertical sequence. `"grid"`: multi-column grid. `"inline"`: horizontal flow. |
| `columns` | integer | 1–12 | 1 | Column count when `flow` is `"grid"`. Ignored otherwise. |
| `collapsible` | boolean | | `false` | Whether the group can be collapsed by the user. |
| `collapsedByDefault` | boolean | | `false` | Initial collapsed state. Ignored if `collapsible` is not `true`. |

**On Field and Display Items:**

| Property | Type | Values | Default | Description |
|---|---|---|---|---|
| `grid.span` | integer | 1–12 | 12 | Grid columns this item spans. Only meaningful inside a parent grid context. |
| `grid.start` | integer | 1–12 | (flow) | Grid column start. |
| `grid.rowSpan` | integer | >= 1 | 1 | Grid rows this item spans. |
| `grid.rowStart` | integer | >= 1 | (flow) | Grid row start. |

Layout properties do NOT cascade from parent Group to child Items. Each
Item's layout is independent.

##### 4.2.5.3 Style Hints

The `styleHints` sub-object provides semantic visual tokens. These are
NOT CSS — renderers map them to their own palette and sizing.

| Property | Type | Values | Default | Description |
|---|---|---|---|---|
| `emphasis` | string | `"primary"`, `"success"`, `"warning"`, `"danger"`, `"muted"` | (none) | Semantic importance or tone. |
| `size` | string | `"compact"`, `"default"`, `"large"` | `"default"` | Relative sizing. |

A renderer SHOULD honor both on the Item's whole rendering — its label,
help text, and control — and MUST keep them beneath state: a tone never
hides a validation error or a read-only treatment. They are author
defaults, so a Theme (Tier 2) styles over them. `size` scales what the
Item draws, its own spacing included, and a `size` inside another one
compounds, so a `compact` Item inside a `large` group reads near the
form's normal scale rather than smaller than it.

##### 4.2.5.4 Accessibility

The `accessibility` sub-object provides metadata for assistive technologies.

| Property | Type | Values | Default | Description |
|---|---|---|---|---|
| `role` | string | free string | (none) | Semantic role hint. Well-known values: `"alert"`, `"status"`, `"navigation"`, `"complementary"`, `"region"`. Renderers SHOULD map to platform-equivalent accessibility APIs (ARIA on web, UIAccessibility on iOS, etc.). |
| `description` | string | | (none) | Supplemental accessible description. Distinct from the Item's `hint` and `description` properties (which are visible text); this is for screen-reader-only context. |
| `liveRegion` | string | `"off"`, `"polite"`, `"assertive"` | `"off"` | For dynamic or calculated fields: how aggressively to announce value changes to assistive technology. |

The `role` and `liveRegion` properties are named after ARIA concepts but
this specification does NOT require ARIA. Renderers on non-web platforms
SHOULD map to equivalent accessibility APIs. Renderers on platforms
without accessibility APIs SHOULD ignore these properties.

##### 4.2.5.5 Precedence and Interaction

1. **`formPresentation` provides form-wide defaults.** Item-level
   `presentation` properties override them per-property (not per-object).
2. **Existing Item properties are complementary.** The properties `prefix`,
   `suffix`, `hint`, `description`, `labels`, and `semanticType` retain
   their defined semantics and are NOT superseded by `presentation`.
3. **`widgetHint` takes precedence over `semanticType` for widget selection.**
   When a Field has both `semanticType` (e.g., `"ietf:email"`) and
   `widgetHint` (e.g., `"TextInput"`), the renderer SHOULD use the
   `widgetHint` for widget selection. When only `semanticType` is present,
   renderers MAY use it to infer a widget.
4. **`disabledDisplay` on a Bind controls non-relevant rendering.**
   `presentation` properties on the same Item control relevant-state
   rendering. There is no conflict.
5. **No cascade.** `presentation` properties do NOT cascade from parent
   Group to child Items. Each Item's `presentation` is independent.

##### 4.2.5.6 Forward Compatibility

The `presentation` object is closed by default. Unknown keys are schema
errors, which catches typographical errors early. Future companion
specifications that need additional item-level metadata MUST use an `x-*`
extension property or introduce a new schema version.

> **Informative note — Presentation tiers:**
>
> The `presentation` object serves as a baseline (Tier 1) for richer
> presentation systems:
>
> - The [Formspec Theme Specification](theme-spec.md) (Tier 2) defines
>   sidecar theme documents that override inline hints with a 3-level
>   selector cascade, design tokens, and responsive page layouts.
> - The [Formspec Component Specification](component-spec.md) (Tier 3)
>   defines component documents for full presentation-tree control,
>   including custom parameterized components and slot bindings.
>
> Companion specifications treat inline `presentation` hints as
> author-specified defaults that may be overridden by higher tiers.

Example — a Field with full presentation hints:

```json
{
  "key": "annual_revenue",
  "type": "field",
  "label": "Annual Revenue",
  "dataType": "money",
  "prefix": "$",
  "presentation": {
    "widgetHint": "MoneyInput",
    "layout": {
      "grid": {
        "span": 6
      }
    },
    "styleHints": {
      "emphasis": "primary",
      "size": "large"
    },
    "accessibility": {
      "description": "Enter total revenue for the fiscal year",
      "liveRegion": "polite"
    }
  }
}
```

### 4.3 Bind Schema

A **Bind** attaches behavioral expressions to one or more data nodes
identified by a path expression. Binds are the primary mechanism for declaring
dynamic behavior — calculated values, conditional relevance, input constraints,
and requiredness — without embedding logic in the item tree.

```json
{
  "path": "budget_section.line_items[*].amount",
  "required": "true",
  "readonly": "false",
  "relevant": "$budget_section.has_budget = true",
  "calculate": null,
  "constraint": "$ >= 0",
  "default": "0"
}
```

#### 4.3.1 Bind Properties

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `path` | string | **1..1** (REQUIRED) | Path expression identifying the data node(s) this Bind targets. Uses dot notation for nesting and `[*]` for repeatable groups. The path determines the **evaluation context** for all expressions on this Bind. See §4.3.3 for path syntax. |
| `calculate` | string (FEL expression) | **0..1** (OPTIONAL) | Expression whose result replaces the node's value on each recalculation cycle. A node with a `calculate` Bind is implicitly `readonly` unless `readonly` is explicitly set to `"false"`. The expression is evaluated in the context of the node identified by `path`. |
| `relevant` | string (FEL expression → boolean) | **0..1** (OPTIONAL) | Relevance predicate. When the expression evaluates to `false`, the targeted node and all its descendants are **non-relevant**. Non-relevant nodes are excluded from submission (see §5.6) and their validation rules MUST NOT execute. |
| `required` | string (FEL expression → boolean) | **0..1** (OPTIONAL) | Requiredness predicate. When the expression evaluates to `true`, the targeted node MUST have a non-empty value for the Response to pass validation with respect to this node. A value is "empty" if it is `null`, an empty string `""`, or an empty array `[]`. |
| `readonly` | string (FEL expression → boolean) | **0..1** (OPTIONAL) | Read-only predicate. When `true`, the node SHOULD NOT be modified by direct user input. Implementations MUST still allow programmatic modification (e.g., via `calculate`). |
| `constraint` | string (FEL expression → boolean) | **0..1** (OPTIONAL) | Additional validity predicate evaluated after type checking and `required` checking. The token `$` within this expression is bound to the current value of the targeted node. The constraint passes when the expression evaluates to `true`. |
| `constraintMessage` | string | **0..1** (OPTIONAL) | Human-readable message to display when `constraint` evaluates to `false`. MAY contain `{{expression}}` sequences, resolved as for a Shape `message` with `$` bound to the targeted node. If absent, implementations SHOULD generate a generic failure message. |
| `default` | any | **0..1** (OPTIONAL) | Value to assign when a previously non-relevant node becomes relevant again. This is distinct from `initialValue` on the Item: `initialValue` is applied once at Response creation; `default` is applied on each relevance transition from non-relevant to relevant. |
| `whitespace` | string | **0..1** (OPTIONAL) | Controls how text values are normalized on input. MUST be one of: `"preserve"` (no modification — **DEFAULT**), `"trim"` (remove leading/trailing whitespace), `"normalize"` (trim then collapse internal runs to a single space), `"remove"` (remove all whitespace — useful for identifiers like phone numbers and EINs). Whitespace transformation is applied **before** the value is stored in the Instance and **before** any constraint or type validation. For `"integer"` or `"decimal"` fields, whitespace is always trimmed regardless of this setting. |
| `letterCase` | string | **0..1** (OPTIONAL) | Controls letter case on input to `string` and `text` fields. MUST be `"preserve"` (**DEFAULT**), `"upper"`, or `"lower"`. Authors MUST use it only on those field types. |
| `excludedValue` | string | **0..1** (OPTIONAL) | Controls what downstream expressions see when this field is non-relevant. MUST be one of: `"preserve"` (expressions see the field's last value — **DEFAULT**) or `"null"` (expressions see `null` when the field is non-relevant). This controls the *in-memory evaluation model*; `nonRelevantBehavior` controls the *serialized output*. |
| `nonRelevantBehavior` | string | **0..1** (OPTIONAL) | Per-path override of the Definition-level `nonRelevantBehavior`. Takes precedence over the Definition default. See §5.6. |
| `disabledDisplay` | string | **0..1** (OPTIONAL) | Presentation hint for non-relevant items. MUST be one of `"hidden"` or `"protected"`. When `"hidden"`, non-relevant items are removed from the visual layout. When `"protected"`, non-relevant items remain visible but are rendered as disabled/greyed-out. Default: `"hidden"`. (Borrowed from FHIR R5 Questionnaire.) |
| `x-generation` | [Generation](../../schemas/common.schema.json) | **0..1** (OPTIONAL) | Authoring provenance for this Bind. A strict data-only authoring profile lets it inherit per Needs §10.3 from the item(s) its path resolves to; a direct override must resolve to a current adopted Need. It does not change Bind evaluation. |

**Multiple Binds per target.** A Definition MAY contain more than one Bind
whose `path` targets the same Item. Processors MUST merge those Binds property
by property in document order: a property present on a later Bind replaces
the same property from an earlier one, and properties a later Bind omits keep
their earlier values. Merging is replacement, not logical combination — two
`constraint` or `relevant` expressions are not ANDed; author one expression
when both must hold. The merged Bind is the Item's single effective Bind for
evaluation and for the inheritance rules of §4.3.2. Authoring tools that edit
a Bind property SHOULD edit that effective value, not a shadowed earlier copy.

For string input to a Definition's `string` or `text` field, processors MUST
apply the effective `letterCase` after `whitespace` and before storage,
expression evaluation, and validation. `upper` and `lower` use full Unicode
default case conversion, including context-dependent mappings, independent of
the respondent's locale. The result may have a different length. `preserve`
leaves the case as entered. Processors apply no case conversion to other field
types or non-string values. Input includes raw prefill and values seeded when a
Response is created. A renderer MUST show the stored value when the respondent
finishes editing the field.

**Normative example.** Given a `string` field `registryId` and this Bind,
input `" ab 12 "` MUST be stored and displayed as `"AB12"`. The constraint
MUST see `"AB12"` and pass.

```{.json #letter-case-example}
{
  "path": "registryId",
  "whitespace": "remove",
  "letterCase": "upper",
  "constraint": "$ = 'AB12'"
}
```

#### 4.3.2 Inheritance Rules

Bind properties interact across the item hierarchy as follows:

- **`relevant`:** Inherited via logical AND. If any ancestor of a node is
  non-relevant, the node is non-relevant regardless of its own `relevant`
  expression. Implementations MUST enforce this: a child cannot be relevant
  when its parent is not.

- **`readonly`:** Inherited via logical OR. If any ancestor of a node is
  read-only, the node is read-only regardless of its own `readonly`
  expression. Implementations MUST enforce this: a child cannot be editable
  when its parent is read-only.

- **`required`:** NOT inherited. A required parent does not make its children
  required, and a required child does not make its parent required. Each
  `required` declaration stands alone.

- **`calculate`:** NOT inherited. Calculations execute only on the specific
  node targeted by the Bind.

- **`constraint`:** NOT inherited. Constraints are evaluated only against the
  specific node targeted by the Bind.

#### 4.3.3 Path Syntax

Bind paths use dot-separated segments to navigate the item tree. The following
forms are defined:

| Pattern | Meaning | Example |
|---|---|---|
| `fieldKey` | A root-level field | `entity_name` |
| `groupKey.fieldKey` | A field nested inside a group | `budget_section.total_budget` |
| `groupKey[*].fieldKey` | A field inside each repetition of a repeatable group | `line_items[*].amount` |
| `groupKey[@index = N].fieldKey` | A field in a specific repetition (1-based index) | `line_items[@index = 1].amount` |
| `groupA.groupB[*].fieldKey` | Deep nesting across multiple groups | `budget_section.line_items[*].amount` |

The `[*]` wildcard MUST be used when a Bind applies uniformly to all
repetitions of a repeatable group. A `[*]` path targets the Item whose
definition path is the Bind path with every `[*]` removed —
`line_items[*].amount` targets Item `line_items.amount` in every repetition —
and Binds targeting that Item merge under §4.3.1 (Multiple Binds per target).
Index-based addressing (`[@index = N]`) SHOULD be used only in exceptional circumstances (e.g., binding a calculation
to the first repetition only). FEL expression indexes (`$repeat[n]`, `@index`)
are **1-based** as defined in the FEL normative grammar (§6.1–6.2). Resolved
instance paths in ValidationResult entries use **0-based** JSON array indexes
(e.g., `line_items[2].amount`).

A path MUST resolve to at least one Item `key` in the Definition. If a path
does not resolve, implementations MUST report a Definition error.

**FieldRef vs Resolved Instance Path.** Bind `path` and Shape `target`
properties use **FieldRef** syntax — definition-time addresses with `[*]`
wildcards. ValidationResult `path` properties use **resolved instance paths**
with concrete 0-based indexes (e.g., `line_items[2].amount`). This
unambiguously identifies the specific data node that failed validation.

### 4.4 Instance Schema

An **Instance** is a named secondary data source available to expressions
within the Definition. Instances provide cross-referencing capability — for
example, validating against prior-year data or populating option lists from
external registries.

Instances are declared as properties of the top-level `instances` object. The
property name serves as the instance's identifier.

```json
{
  "instances": {
    "priorYear": {
      "response": {
        "definition": { "url": "https://example.org/forms/annual-report" },
        "subject": [
          { "key": "period", "op": "eq", "from": { "subject": "period" }, "offset": -1 }
        ],
        "status": "completed", "whenNone": "empty",
        "cardinality": "latest", "pin": "none"
      },
      "schema": {
        "total_expenditures": "decimal",
        "entity_name": "string"
      }
    },
    "stateCodes": {
      "source": "https://api.example.gov/reference/states",
      "static": true,
      "data": [
        {"code": "AL", "name": "Alabama"},
        {"code": "AK", "name": "Alaska"}
      ]
    }
  }
}
```

#### 4.4.1 Instance Properties

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `source` | string (URI) | **0..1** (OPTIONAL) | Literal URI from which to fetch JSON instance data at runtime. URI templates are not allowed. |
| `response` | `ResponseSelection` | **0..1** (OPTIONAL) | Shared subject-keyed Response selection (§2.1.6); mutually exclusive with `source`. |
| `static` | boolean | **0..1** (OPTIONAL) | If `true`, the instance data does not change during the lifetime of a single form session. Implementations MAY cache static instance data aggressively. Default: `false`. |
| `data` | any | **0..1** (OPTIONAL) | Inline instance data, or fallback for `source` or `response`. For a response selection, successful no-match follows `whenNone`; fallback does not turn authorization refusal into an available result. |
| `schema` | object | **0..1** (REQUIRED with `response`) | Path-keyed type declarations using Core data types (§4.2.3). For a response instance, authoritative projection of `Response.data`; otherwise informative type/coercion guidance. |
| `readonly` | boolean | **0..1** (OPTIONAL) | If `true`, the instance data MUST NOT be modified during form execution. Default: `true`. If `false`, the host MAY modify the instance data during form execution through the processor's API (e.g. session state such as a last-saved snapshot); expressions read the new data on the next evaluation, and the data is never part of the Response. No Bind targets an instance under either value (§4.3.3); intermediate values belong in Variables (§4.5). |

An Instance MUST declare exactly one of `source`, `response`, or `data` alone.
`data` MAY also serve as fallback for either `source` or `response`. An Instance
with both external sources, or with no content source, MUST be rejected.

A response instance MUST declare `schema` keyed by FieldRef paths, using `[*]`
for repeat traversal, for example `organizations[*].orgId`. The delivered data MUST be
upstream `Response.data` projected to exactly those paths, retaining the nested
object and array structure. Unlisted upstream paths MUST NOT enter the Mapping
or, without a Mapping, the delivered value. A declared Mapping is applied
forward to that projection; `valueDigest` covers the final delivered value.
For `latest-per-subject`, each record is projected separately, then the Mapping
receives the whole array in selection order. A successful empty match delivers
the `data` fallback, or `null` if absent, without Mapping; the digest covers
that fallback value (§2.1.6). The schema limits columns, not rows.

Definition-local selection MUST NOT use `from.routeParam`. Every `from.subject`
key MUST be declared in the consuming Definition's own `subject`. These are
single-document lint rules. The shared Rust `check_instance_projection`
operation MUST check projected paths and types against every upstream
Definition version in range, upstream subject type and key compatibility,
and `le`, `ge` and `offset` only on integer keys. App-graph authoring invokes this operation
through its injected engine port with the upstream Definitions resolved by URL;
the server MUST invoke it when either side publishes.

For an unmapped single record, a choice or multiChoice Field that directly
copies a projected field of the same type MUST use the same set of stored
option values when both lists are statically known. Compare the receiving
Field's effective options with each eligible upstream Field's options,
ignoring labels and order (§4.6). Direct copies include `prePopulate`
(with the seed element's path under §4.2.2.1) and an instance field read
returned by `initialValue` or the effective Bind `calculate` expression.
A numeric index or keyed row lookup selects a single row. Use the corresponding
`[*]` path from the instance schema to identify its Field. An external option
source has no statically known value set. A transformed expression or Mapping
does not establish a direct copy.

When `response.definition.compatibleVersions` is present, the range and the
upstream Definition versions MUST use Semantic Versioning (SemVer). Without a
range, the check MUST cover every upstream Definition version and accept version
identifiers from other schemes, including integer and date versions.

For `pin: "at-open"`, the server MUST select and record a pin with
`pinned: true` at draft open; an unavailable pin MUST refuse opening and name
the missing filing. Browser creation receives the pinned value as an instance
so `initialValue` and `seedFrom` see the server-recorded pin; the server does
not use the `create` feature. For response-backed secondary instances, the host
instance resolver request carries the declared `response` (`ResponseSelection`)
and the consuming `subject`, and a loaded resolution carries
`records`, `valueDigest`, `none`, `pinned`, optional `mapping`, and optional
`newer`. Later loads MUST return exactly the pinned records and report
`newer: {responseId, responseHash}` when a fresh selection would choose another
completed record.

Re-pin is an explicit, authorized, revision-checked draft operation (`repinDraft`
/ `POST /drafts/{draft_id}/repin`) through `assemble_candidate`. A re-pin
request MUST assert the caller's expected draft revision (`expected_draft_version`
or `draftFence.revision`) and the prior pinned `valueDigest` (and prior pinned
records when non-empty). The server or preview port MUST verify caller
authorization, expected revision, unsigned `in-progress` status, and prior pin
receipt/digest; atomically replace the pinned selection records and
`valueDigest` with the fresh selection; apply any requested refill exclusively to
the respondent's selected fields while preserving all unrelated answers; recheck
explanation and acknowledgement bases against the updated state; leave every
prior completed filing byte-identical; and refuse stale revisions, signed or
filed targets, mismatched prior receipts or digests, or unavailable fresh
selections (`409 Conflict` on HTTP, typed refusal on `DraftPort`). It MUST NOT
edit a signed Response.

Before Sign or Submit, the browser runtime (`FormEngine` and draft writer) MUST
refresh non-pinned response instances, assemble the filing candidate once in the
`on-submit` profile (`assemble_candidate`) so `resolvedInstances` and verified
`explanations` are captured from that exact evaluation without overwriting the
editable draft snapshot (`DraftRecord.responseJson` / `draft_snapshot`) with the
completed candidate, and supply the validation report from that exact single
capture to the action gate and UI without running a separate stale or drifted
validation pass.

#### 4.4.2 Referencing Instances in Expressions

Instance data is accessed in FEL expressions via the `@instance()` function:

```
@instance('priorYear').total_expenditures
@instance('stateCodes')[code = 'CA'].name
@instance('list').rows[id = subject('id')].name
```

See [FEL Grammar §6.2.1](https://github.com/Formspec-Labs/fel-core/blob/main/specs/fel/fel-grammar.md#621-keyed-row-lookup) for keyed lookup rules. A duplicate match
yields `null` and the FEL diagnostic `FEL_AMBIGUOUS_ROW_LOOKUP`. Formspec surfaces
the diagnostic message when it evaluates Bind constraints and Shapes.

The argument to `@instance()` MUST be a string literal matching an instance
name declared in the `instances` object. References to undeclared instances
MUST produce a Definition error.

When instance data is unavailable (e.g., a network fetch fails and no `data`
fallback exists), `@instance()` MUST return `null`. Expressions SHOULD be
authored defensively to handle `null` instance data.

### 4.5 Variables

**Variables** are named computed values with lexical scoping. They provide a
mechanism for defining intermediate calculations that can be referenced across
multiple Binds, Shapes, and other expressions without repetition. The design
is borrowed from FHIR SDC's `variable` extension.

Variables are declared in the top-level `variables` array.

```json
{
  "variables": [
    {
      "name": "totalBudget",
      "expression": "sum($line_items[*].amount)",
      "scope": "budget_section"
    },
    {
      "name": "priorYearTotal",
      "expression": "@instance('priorYear').total_expenditures",
      "scope": "#"
    }
  ]
}
```

#### 4.5.1 Variable Properties

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `name` | string | **1..1** (REQUIRED) | Variable name. MUST match `[a-zA-Z][a-zA-Z0-9_]*`. Referenced in FEL expressions as `@name` (e.g., `@totalBudget`). MUST be unique within its scope. |
| `expression` | string (FEL expression) | **1..1** (REQUIRED) | The expression that computes this variable's value. Evaluated in the context of the scope item. |
| `scope` | string | **0..1** (OPTIONAL) | The Item `key` this variable is scoped to. The variable is visible to expressions evaluated on that Item and all of its descendants. A variable scoped to a repeatable Group or an Item inside one is evaluated once per repeat instance in that instance's context. The special value `"#"` denotes definition-wide scope (visible everywhere). Default: `"#"`. |

#### 4.5.2 Evaluation Semantics

Variables are **continuously recalculated**. Whenever any dependency of a
variable's expression changes, the variable's value MUST be recomputed before
any dependent expressions are evaluated. This is analogous to XForms
`calculate` and FHIR SDC `calculatedExpression`.

Variables MUST NOT form circular dependencies. If a circular dependency is
detected, implementations MUST report a Definition error and MUST NOT attempt
evaluation.

The evaluation order of variables MUST respect the dependency graph:
if variable A depends on variable B, then B MUST be evaluated before A.
Within the same dependency tier, evaluation order is implementation-defined.

For one-time initialization semantics (compute once at Response creation,
never recalculate), use `initialValue` on the Item rather than a variable.

### 4.6 Option Sets

**Option Sets** are named, reusable option lists declared at the top level of
a Definition. They allow multiple `choice` or `multiChoice` fields to
reference the same options without duplication.

Option Sets are declared in the top-level `optionSets` object. The property
name serves as the set's identifier.

```json
{
  "optionSets": {
    "yes_no_na": {
      "options": [
        { "value": "yes", "label": "Yes" },
        { "value": "no", "label": "No" },
        { "value": "na", "label": "Not Applicable" }
      ]
    },
    "agency_list": {
      "source": "https://api.sam.gov/agencies",
      "valueField": "code",
      "labelField": "name"
    }
  }
}
```

#### 4.6.1 OptionSet Properties

An OptionSet is defined by one of:

| Property | Type | Description |
|----------|------|-------------|
| `options` | array of `{ value, label }` | Inline list of permitted values. Each entry MUST have `value` (string, REQUIRED) and `label` (string, REQUIRED). |
| `source` | string (URI) | External endpoint returning an array of options. |
| `valueField` | string | When using `source`, the JSON property name for the option value. Default: `"value"`. |
| `labelField` | string | When using `source`, the JSON property name for the option label. Default: `"label"`. |

A `choice` or `multiChoice` field references a named option set via the
`optionSet` property on the Field item (§4.2.3).

#### 4.6.2 Normative Option Membership for Remote Lists

Option membership is normative whether an option list is declared inline,
referenced via a URL-backed `optionSet` (`source`), or referenced via a
URI-string `Item.options` (§4.2.3). Evaluators remain pure and perform no
network I/O: the host supplies resolved option lists alongside evaluation
options, keyed by `optionSet` name (`optionSets`) and by URI (`uris`), and
filing hosts MUST retain and forward the trusted resolved option snapshot to
every authoritative recheck. For a URL-backed named `optionSet`, evaluators
check `optionSets[name]` first and then `uris[source]`. When a filing host or
workflow processor pins a resolved option snapshot by digest, the canonical
digest is computed over the canonical JSON encoding of the sorted `optionSets`
and `uris` sets under domain tag `formspec.option-snapshot.v1`; a digest
mismatch MUST fail closed before accepting the Response.

1. When a resolved option list is supplied for a remote `choice` or
   `multiChoice` field, any non-empty value whose selected value (or any
   element of a `multiChoice` array) is not in the supplied list MUST emit
   an error-severity `ValidationResult` with `constraintKind: "type"` and
   code `TYPE_MISMATCH` (including when the supplied list is empty).
2. When no resolved option list is supplied for a relevant remote `choice` or
   `multiChoice` field that carries a structurally well-typed non-empty value,
   the processor MUST emit an error-severity `ValidationResult` with
   `constraintKind: "type"`, `source: "bind"`, and reserved code
   `OPTIONS_UNAVAILABLE` (§2.5.1). Processors MUST NOT collapse an absent
   remote list to an unrestricted field and MUST NOT fall back to inline
   `options` when `optionSet` takes precedence (§4.2.3).
3. Non-relevant fields (§2.5.4) and empty/null values (§3.8.1) do not emit
   `OPTIONS_UNAVAILABLE`. Declared `optionSets` entries that no answered
   field references (for example, sets referenced only by a display Summary)
   do not emit `OPTIONS_UNAVAILABLE`.

### 4.7 Screener Routing *(Deprecated)*

> **Deprecated.** Screener routing has been extracted from the Definition
> document into its own companion document type. See the
> [Screener Specification](../screener/screener-spec.md) for the normative
> definition of screener documents, evaluation strategies, override routing,
> and Determination Records.
>
> The `screener` property is no longer part of the Definition schema as of
> v1.0. Implementations MUST use standalone Screener Documents
> (`$formspecScreener`) instead of embedded screeners.

### 4.8 Parties and Multi-Party Intake

*Status:* normative. Cross-stack artifact contract is pinned by
[ADR-0155 (Multi-Party Intake)](../../../thoughts/adr/0155-multi-party-intake.md).
This section is the Formspec-side schema binding for that contract; it does
NOT replace the ADR's role-and-tier model — it implements it. The Response-side
`partyRole` binding on `AuthoredSignature` is EXT-3 territory, NOT this section.

#### 4.8.1 Party-Role Declaration

A Definition MAY declare a `parties` array at the top level. Each entry
declares one **party-role slot** — a stable identifier bound at Definition
authoring time to which runtime party identities may attach.

**MP-01 (party-role slot identity).** Every entry in `parties` MUST carry
a `roleId` (string matching `^[a-zA-Z][a-zA-Z0-9_-]*$`) that is unique
across the Definition's `parties` array. The `roleId` is the stable handle
referenced by per-item visibility policy (§4.8.3) and by Response
`AuthoredSignature.partyRole` (EXT-3).

**MP-02 (closed role-class taxonomy).** Every entry in `parties` MUST
carry a `role` field whose value is one of the four normative role
classes: `coEqual` | `asymmetricPrimary` | `asymmetricSecondary` |
`guardianFor`. The role-class enum is **closed**. Inventing new role
classes (e.g., `witness`, `notary`, `coSigner`) at Definition authoring
time or at runtime is a **definition error**. Domain-specific party
semantics that cannot be expressed within the four classes belong in
extensions (`x-*`), not in the core `role` field.

**MP-03 (party-role object closure).** Each `parties[*]` object MUST set
`additionalProperties: false`. Authors extending party-role declarations
with domain-specific metadata MUST use the `extensions` property (keys
prefixed with `x-`). Implementations MUST reject unknown sibling
properties.

**MP-04 (cardinality).** Each entry MUST declare `cardinality: {min, max}`.
`min` is a non-negative integer; `max` is a positive integer or the
string `"unbounded"`. When `min > 0` the runtime MUST have at least `min`
identities bound to that role slot before the Response is complete. The
following class-implied bounds are normative:
- `coEqual` requires `min >= 2`.
- `asymmetricPrimary` requires `max == 1`.
- `asymmetricSecondary` and `guardianFor` carry no class-implied bounds.

**MP-05 (runtime role-class invariance).** Runtime MAY vary cardinality
inside a declared role slot (e.g., bind 1 or 5 `adultHouseholdMember`
identities). Runtime MUST NOT invent a new role slot whose `roleId` was
not declared at Definition authoring time. Identity-to-slot binding is a
runtime concern; slot existence is a Definition concern.

#### 4.8.2 Multi-Party Tier

A Definition MAY declare a `multiParty` block at the top level expressing
the orchestration tier per ADR-0155 §4:

| Tier | Boundary |
|---|---|
| `coEqual` | Intake-only is sufficient. All parties share role, downstream obligations, and client-side orchestration. |
| `asymmetric` | WOS orchestration is required. Roles, visibility, deadlines, obligations, or case-state access differ by party. |

**MP-06 (tier authority).** The tier is authored policy. Implementations
MUST NOT derive the tier from the `role` enum or visibility rules. The
custody case is the counterexample: `coEqual`-class parents may still
require the `asymmetric` tier because disagreement state, safe-address
handling, and party-scoped status make orchestration more complex than a
same-obligation co-signature flow.

**MP-07 (tier closed enum).** The `multiParty.tier` value MUST be one of
`coEqual` | `asymmetric`. The enum is closed.

#### 4.8.3 Per-Item Party Policy

Items MAY declare a `partyPolicy` block defining party-scoped visibility,
editability, and signature obligations.

**MP-08 (visibility kinds, closed set).** The `partyPolicy` object's
fields are closed to the set `{visibleTo, editableBy, signedBy}`.
Implementations MUST reject `additionalProperties`. Authors needing
additional axes (e.g., per-party redaction policies, per-party
notification policies) MUST use `extensions` (`x-*`), not invent new
top-level visibility kinds.

**MP-09 (visibility values).** Each of `visibleTo`, `editableBy`, and
`signedBy` is an array of `roleId` strings. Each `roleId` MUST resolve
to a `parties[*].roleId` declared in the same Definition. Implementations
MUST report a **definition error** for any reference that does not
resolve.

**MP-10 (default visibility).** Absence of a `partyPolicy` block means
the item is visible-to, editable-by, and signed-by **all** declared
parties — the legacy single-party semantics extended to N parties.
Empty arrays (`visibleTo: []`) are NOT permitted; an item that is
visible to no party is a definition error. Authors who want to scope an
item to a single party MUST enumerate that party's `roleId` explicitly.

**MP-11 (cross-mode coherence).** `editableBy` MUST be a subset of
`visibleTo` (a party cannot edit what it cannot see). `signedBy` MUST
be a subset of `visibleTo` (a party cannot sign over what it cannot
see). Implementations MUST report a **definition error** for any
violation.

#### 4.8.4 Lifecycle and Versioning

**MP-12 (lifecycle — adding roles).** Adding a new entry to `parties[]`
in a new Definition version is a backward-incompatible change. The new
version MUST advance MAJOR per semver (or equivalent under the
Definition's `versionAlgorithm`) when the new role's `cardinality.min
> 0`, because existing Responses cannot satisfy a slot that did not
exist when they were signed. When the added role has `cardinality.min
== 0`, the change is backward-compatible (MINOR is acceptable).

**MP-13 (lifecycle — removing roles).** Removing an entry from
`parties[]` in a new Definition version is a backward-incompatible
change. The new version MUST advance MAJOR. Removing a role whose
`roleId` is referenced by any existing per-item `partyPolicy`
visibility set is a **definition error** in the new version unless the
references are also removed.

**MP-14 (lifecycle — changing role class).** Changing a `parties[*]
.role` value between versions is a backward-incompatible change. The
new version MUST advance MAJOR. Changing the `roleId` of an existing
party-role entry is identical to removing the old slot and adding a
new one (MP-12 + MP-13 apply).

#### 4.8.5 Interaction with EXT-3 (Response Authored Signatures)

Per ADR-0155 §5, each party's signing act produces an `AuthoredSignature`
record on the Response using `formspec-response-section-signing-v1`. The
`partyRole` field and explicit `coveredPaths` set on each signature MUST bind
that party's section as specified in §2.1.6. `partyRole` MUST equal the `roleId` of a `parties[*]` entry
declared in the Definition referenced by the Response. Implementations
verifying a multi-party Response MUST:

1. Confirm each `AuthoredSignature.partyRole` resolves to a declared
   `parties[*].roleId`.
2. Confirm cardinality invariants (per `parties[*].cardinality.min`) are
   satisfied.
3. Confirm `signedBy` policies (per §4.8.3) are satisfied — every item
   whose `partyPolicy.signedBy` enumerates a `roleId` has at least one
   current section `AuthoredSignature` from a party bound to that slot whose
   explicit `coveredPaths` covers the concrete Field values.
4. Verify each section digest and independent re-signing under §2.1.6;
   a common whole-response digest does not satisfy multi-party section signing.

A `partySignatures[]` projection at the Response wire level is OPTIONAL
per ADR-0155 §5; when present it MUST be derivable from
`authoredSignatures[]` plus the Definition role slots.

#### 4.8.6 Domain-Error Codes (Informative)

The following definition-error codes SHOULD be emitted by static lint
when the corresponding MUST clauses are violated:

| Code | Clause |
|---|---|
| `MULTI_PARTY_DUPLICATE_ROLE_ID` | MP-01 |
| `MULTI_PARTY_UNKNOWN_ROLE_CLASS` | MP-02 |
| `MULTI_PARTY_ROLE_EXTRA_PROPERTY` | MP-03 |
| `MULTI_PARTY_COEQUAL_CARDINALITY_TOO_LOW` | MP-04 |
| `MULTI_PARTY_PRIMARY_CARDINALITY_TOO_HIGH` | MP-04 |
| `MULTI_PARTY_UNDECLARED_ROLE_AT_RUNTIME` | MP-05 |
| `MULTI_PARTY_UNKNOWN_TIER` | MP-07 |
| `MULTI_PARTY_VISIBILITY_EXTRA_KIND` | MP-08 |
| `MULTI_PARTY_UNRESOLVED_ROLE_REF` | MP-09 |
| `MULTI_PARTY_EMPTY_VISIBILITY` | MP-10 |
| `MULTI_PARTY_INCOHERENT_EDITABLE_BY` | MP-11 |
| `MULTI_PARTY_INCOHERENT_SIGNED_BY` | MP-11 |

***

## 5. Validation

### 5.1 Severity Levels

Formspec defines three severity levels for validation results, borrowed from
[SHACL](https://www.w3.org/TR/shacl/) with modified conformance semantics:

| Level | Code | Blocks Submission | Meaning |
|---|---|---|---|
| Error | `"error"` | **Yes** | The data is invalid and MUST be corrected before the Response can be submitted. |
| Warning | `"warning"` | **No** | Advisory. The data is accepted but flagged for attention. |
| Info | `"info"` | **No** | Informational. No user action is required. |

**Conformance Rule (VC-01):** A Response is **valid** if and only if zero
validation results with severity `"error"` exist. Warning-level and
info-level results do NOT affect validity. This differs from SHACL, where any
validation result of any severity indicates non-conformance.

Implementations MUST clearly distinguish severity levels in the user
interface. Error-level results SHOULD be presented with prominent visual
treatment (e.g., red borders, error icons). Warning-level results SHOULD be
visually distinct from errors (e.g., yellow/amber treatment).

### 5.2 Validation Shape Schema

A **Shape** is a named, composable validation rule set. Shapes provide
validation logic that operates at a higher level than individual Bind
constraints — cross-field checks, conditional rules, and composite
validations. The design is borrowed from SHACL's shape concept, adapted for
JSON data.

```json
{
  "shapes": [
    {
      "id": "budget_total_check",
      "target": "budget_section",
      "severity": "error",
      "message": "Line item amounts must sum to the total budget",
      "code": "BUDGET_SUM_MISMATCH",
      "constraint": "sum($line_items[*].amount) = $total_budget"
    }
  ]
}
```

#### 5.2.1 Shape Properties

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `id` | string | **1..1** (REQUIRED) | Unique identifier for this Shape. MUST be unique across all Shapes in the Definition. MUST match `[a-zA-Z][a-zA-Z0-9_\-]*`. |
| `target` | string | **1..1** (REQUIRED) | Path expression identifying the data node(s) this Shape validates. Uses the same path syntax as Binds (§4.3.3). The special value `"#"` targets the entire Response root. |
| `severity` | string | **0..1** (OPTIONAL) | Severity of the validation result produced when this Shape fails. MUST be one of `"error"`, `"warning"`, `"info"`. Default: `"error"`. |
| `constraint` | string (FEL expression → boolean) | **0..1** (OPTIONAL) | Validity predicate evaluated in the Shape's target context. The expression evaluates to `true` when the data is valid and `false` when it is invalid. REQUIRED unless the Shape uses composition operators (`and`, `or`, `not`, `xone`). |
| `message` | string | **1..1** (REQUIRED) | Human-readable failure message displayed when the Shape's constraint evaluates to `false`. MAY contain `{{expression}}` interpolation sequences, evaluated in the Shape's target context and rendered under [Locale §3.3.1](../locale/locale-spec.md). |
| `code` | string | **0..1** (OPTIONAL) | Machine-readable error code. Implementations SHOULD use these codes for programmatic error handling, localization lookups, and API responses. |
| `explanation` | string | **0..1** (OPTIONAL) | Warning answer mode. Overrides the Definition's `warningExplanation`, including an explicit `none`. |
| `context` | object | **0..1** (OPTIONAL) | Additional context data included in the ValidationResult when the Shape fails. Keys are context field names; values are FEL expressions evaluated in the Shape's target context at the time of failure. |
| `activeWhen` | string (FEL → boolean) | **0..1** (OPTIONAL) | When present, the shape is evaluated only when this expression evaluates to `true` in the Shape's target context. When absent or `true`, the shape is always evaluated (subject to non-relevant suppression). When `false` or `null`, the shape is skipped entirely — it produces no results of any severity. `activeWhen` is evaluated during the Revalidate phase, before the shape's `constraint`. `activeWhen` is independent of the target's relevance; non-relevant suppression (§5.6 rule 1) takes precedence. |
| `timing` | string | **0..1** (OPTIONAL) | Controls when this shape is evaluated. MUST be one of: `"continuous"` (evaluated whenever any dependency changes — **DEFAULT**), `"submit"` (evaluated only when submission is requested), `"demand"` (evaluated only when explicitly requested by the consuming application). The global validation mode (§5.5) acts as an override: when `"disabled"`, no shapes fire; when `"deferred"`, all shapes are deferred; when `"continuous"`, shapes fire per their individual `timing`. |
| `x-generation` | [Generation](../../schemas/common.schema.json) | **0..1** (OPTIONAL) | Authoring provenance for this Shape. A strict data-only authoring profile lets it inherit per Needs §10.3 from the item(s) its target resolves to, or the Definition root for #; a direct override must resolve to a current adopted Need. It does not change Shape evaluation. |

A non-warning Shape MUST omit `explanation` or set it to `none`. For a
warning Shape, the effective mode comes from `explanation` when supplied and
otherwise from `warningExplanation` (§4.1).

| Mode | Response entry for a firing (§2.1.6) |
|---|---|
| `none` | No entry. |
| `confirm` | One entry per `(shapeId, path)`, with optional `text`. |
| `explain` | One entry per `(shapeId, path)`, with nonempty `text`. |
| `acknowledge` | One review action per explicit, nonempty `code`, covering all its current firings. Group entries record the covered paths (§2.1.6). |

An `acknowledge` Shape MUST declare `code`. When any Shape with a given code
has effective mode `acknowledge`, all warning Shapes sharing that code MUST
have that effective mode. A Shape without `code` shares the reserved default
`SHAPE_FAILED` (§2.5.1) for this rule. A renderer MAY use the Locale prompt for
`confirm` or `explain` ([Locale §3.1.6](../locale/locale-spec.md#shape-rule-messages-and-explanation-prompts)).

#### 5.2.2 Composition Operators

Shapes MAY be composed from other Shapes using the following operators,
borrowed from SHACL's logical constraint components:

| Operator | Type | Semantics |
|---|---|---|
| `and` | array of string | The Shape passes if and only if **all** elements pass. |
| `or` | array of string | The Shape passes if and only if **at least one** element passes. |
| `not` | string | The Shape passes if and only if the element **does NOT** pass. |
| `xone` | array of string | The Shape passes if and only if **exactly one** element passes. |

Each element in a composition operator (and the single string value of `not`)
may be either:

- A shape `id` string referencing another defined shape in the definition's
  `shapes` array — the referenced shape is evaluated and its pass/fail result
  is used; or
- An inline FEL boolean expression string — the expression is evaluated
  directly and its boolean result is used.

A shape `id` is resolved by looking it up in the definition's `shapes` array;
if not found, the element is treated as an inline FEL expression.

When a composition operator is present, the `constraint` property is OPTIONAL.
If both `constraint` and a composition operator are present, they are combined
with implicit AND: the Shape passes only if the `constraint` evaluates to
`true` AND the composition operator's condition is met.

Example — disjunctive composition using shape `id` references:

```json
{
  "id": "contact_info_complete",
  "target": "#",
  "severity": "error",
  "message": "Provide either email or phone number",
  "or": ["has_email", "has_phone"]
}
```

Example — disjunctive composition using inline FEL expressions:

```json
{
  "id": "contact_info_complete",
  "target": "#",
  "severity": "error",
  "message": "Provide either email or phone number",
  "or": ["present($email)", "present($phone)"]
}
```

Inline FEL is simpler and more ergonomic when the condition does not need to
be reused across multiple shapes. Shape `id` references remain useful for
sharing named constraints and for nested composition.

Composition MAY be nested: a referenced Shape MAY itself use composition
operators. Implementations MUST detect circular references among Shapes and
report a Definition error.

### 5.3 Validation Result Schema

Each failed constraint — whether from a Bind `constraint`, a Bind `required`
check, a type check, or a Shape — produces a structured **ValidationResult**.
The schema is borrowed from SHACL's Validation Result vocabulary.

```json
{
  "path": "budget_section.total_budget",
  "severity": "error",
  "message": "Line item amounts must sum to the total budget",
  "code": "BUDGET_SUM_MISMATCH",
  "shapeId": "budget_total_check",
  "value": 50000,
  "context": {
    "expectedTotal": 75000,
    "actualTotal": 50000
  }
}
```

#### 5.3.1 ValidationResult Properties

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `path` | string | **1..1** (REQUIRED) | The resolved instance path of the node that failed validation. For repeat instances, the path MUST include the concrete 0-based index (e.g., `line_items[2].amount`), not the wildcard `[*]`. See §4.3.3 for the FieldRef/resolved-path distinction. |
| `severity` | string | **1..1** (REQUIRED) | The severity level. MUST be one of `"error"`, `"warning"`, `"info"`. |
| `constraintKind` | string | **1..1** (REQUIRED) | The category of constraint that produced this result. MUST be one of `"required"`, `"type"`, `"cardinality"`, `"constraint"`, `"shape"`, `"external"`, or `"explanation"`. See §2.5.1. |
| `message` | string | **1..1** (REQUIRED) | Human-readable description of the failure. All `{{expression}}` interpolation sequences MUST be resolved before this value is surfaced. |
| `code` | string | **0..1** (RECOMMENDED) | Machine-readable error code. Processors SHOULD include this using the standard built-in codes (§2.5.1) when no specific code is declared. Explanation results MUST carry their reserved code. |
| `source` | string | **0..1** (OPTIONAL) | The origin of the finding (§2.5.1). Explanation results MUST use `"shape"`. |
| `shapeId` | string | **0..1** (OPTIONAL) | The `id` of the Shape that produced this result, if applicable. MUST be absent for results produced by Bind constraints, type checks, or required checks. |
| `value` | any | **0..1** (OPTIONAL) | The actual value of the node at the time of validation failure. Implementations SHOULD include this for debugging purposes. For attachment fields, the value SHOULD be omitted or replaced with metadata (filename, size) to avoid excessive payload size. |
| `constraint` | string | **0..1** (OPTIONAL) | The constraint expression that failed, as authored in the Definition. Included for debugging and logging. Implementations MUST NOT display raw constraint expressions to end users. |
| `context` | object | **0..1** (OPTIONAL) | Additional context data. For a Shape failure, these are the evaluated values of its `context` expressions. For a group explanation result, this object identifies the group. |

Implementations MUST produce ValidationResults for all of the following
condition types:

1. **Type mismatch** — the value does not conform to the Field's `dataType`.
2. **Required violation** — a required node has an empty value.
3. **Bind constraint failure** — a Bind's `constraint` evaluates to `false`.
3a. **Bind constraint definition error** — a Bind's `constraint` calls an undefined function. Processors MUST surface this as a validation error rather than silently passing.
4. **Shape constraint failure** — a Shape's `constraint` or composition evaluates to invalid.
5. **Repeat cardinality violation** — a repeatable Group has fewer than `minRepeat` or more than `maxRepeat` repetitions.
6. **Definition error** — Rebuild detects a definition error (§3.10.1) and refuses evaluation, with the reserved code from §2.5.1.

In `on-submit`, the explanation pass (§2.4) MUST emit results with
`constraintKind: "explanation"` and `source: "shape"` as follows. The original
Shape findings keep severity `warning` (VC-01).

| Situation | Code | Severity |
|---|---|---|
| An instance requires an entry and none matches its identity, or an `acknowledge` code fires and has no group entries. | `EXPLANATION_REQUIRED` | `error` |
| An instance entry's basis differs, or a firing `acknowledge` code has group entries whose combined paths or individual bases fail the checks in §2.1.6. | `EXPLANATION_STALE` | `error` |
| The basis matches but an `explain` entry has absent or empty `text`. | `EXPLANATION_REQUIRED` | `error` |
| A saved instance entry has no current finding that requires it, or group entries remain for a code with no current acknowledge firings. | `EXPLANATION_UNUSED` | `info` |

Emit at most one result per instance identity and one group result per
`acknowledge` code. Instance results identify the `shapeId` and resolved
`path`. Group results use `path: "#"`, omit `shapeId`, and carry only the Shape
code in `context.code`. Results at non-relevant item paths are suppressed (§5.6).

### 5.4 Validation Report Schema

A **ValidationReport** aggregates all ValidationResults for a given Response
at a point in time.

```json
{
  "valid": true,
  "results": [],
  "counts": {
    "error": 0,
    "warning": 2,
    "info": 1
  },
  "timestamp": "2025-01-15T10:30:00Z"
}
```

#### 5.4.1 ValidationReport Properties

The canonical structural contract for ValidationReport properties is generated
from `schemas/validation-report.schema.json`:

<!-- schema-ref:start id=core-validation-report-top-level schema=schemas/validation-report.schema.json pointers=# -->
<!-- generated:schema-ref id=core-validation-report-top-level -->
| Pointer | Field | Type | Required | Notes | Description |
|---|---|---|---|---|---|
| `#/properties/$formspecValidationReport` | `$formspecValidationReport` | <code>string</code> | yes | const: <code>"1.0"</code>; critical | Validation report specification version. MUST be '1.0'. |
| `#/properties/counts` | `counts` | <code>object</code> | yes | critical | Pre-aggregated counts of results by severity level. Invariant: counts.error + counts.warning + counts.info = results.length. Invariant: valid = (counts.error === 0). Processors MUST ensure both invariants hold. Useful for summary badges, progress indicators, and report-level QA without iterating the full results array. |
| `#/properties/definitionUrl` | `definitionUrl` | <code>string</code> | no | — | The canonical URL of the Definition that was validated against. Matches the Response's definitionUrl. Together with definitionVersion, identifies the exact Definition whose Binds, Shapes, and item tree governed this validation run. Enables consumers to retrieve the Definition for constraint introspection or re-validation. |
| `#/properties/definitionVersion` | `definitionVersion` | <code>string</code> | no | — | The version of the Definition that was validated against. A report is always produced against the Response's pinned version (Pinning Rule VP-01), never against a newer version. Version string interpretation depends on the Definition's versionAlgorithm (semver, date, integer, natural). |
| `#/properties/extensions` | `extensions` | <code>object</code> | no | — | Implementor-specific extension data on the report itself. All keys MUST be prefixed with 'x-'. Processors MUST ignore unrecognized extensions and MUST preserve them during round-tripping. Extensions MUST NOT alter the valid flag or core validation semantics. Common uses: workflow metadata, audit annotations, performance metrics. |
| `#/properties/results` | `results` | <code>array</code> | yes | critical | Complete ordered set of validation findings across all sources: Bind constraints, Bind required checks, type checks, repeatable group cardinality checks, Validation Shapes (including composed shapes), and external validation injections. Empty array means no findings of any severity — the Response is fully clean. Results for non-relevant fields are guaranteed absent. Each entry is a self-contained ValidationResult with path, severity, constraintKind, and human-readable message. Consumers can filter by severity, constraintKind, source, path prefix, or shapeId to build targeted error displays. |
| `#/properties/timestamp` | `timestamp` | <code>string</code> | yes | critical | ISO 8601 date-time (with timezone) indicating when this validation run was performed. Used for staleness detection when a report is persisted alongside its Response — if the Response's 'authored' timestamp is later than this timestamp, the report may be stale. Also serves as an audit trail element and ordering key when multiple reports exist for the same Response. |
| `#/properties/valid` | `valid` | <code>boolean</code> | yes | critical | true if and only if the results array contains zero entries with severity 'error'. This is the sole conformance indicator — warning and info results do NOT affect validity (deliberate divergence from SHACL, where any result indicates non-conformance). A Response with valid=false MUST NOT transition to 'completed' status. A Response with valid=true MAY have warning and info results and is still submittable. Invariant: valid = (counts.error === 0). Processors MUST ensure this invariant holds. |
<!-- schema-ref:end -->

Implementations MUST ensure that `valid` is consistent with `counts.error`:
`valid` MUST be `true` when `counts.error` is `0` and `false` otherwise.

### 5.5 Validation Modes

Formspec defines three validation modes controlling when the validation
pipeline executes. Validation mode is a **runtime concern**, not part of the
Definition. Implementations MUST support all three modes and MUST support
switching between modes at runtime without data loss.

| Mode | Code | Behavior |
|---|---|---|
| Continuous | `"continuous"` | Validation executes on every value change. Results are immediately available after each edit. This is the RECOMMENDED default for interactive editing. |
| Deferred | `"deferred"` | Validation executes only on explicit request — for example, on save, submit, section navigation, or programmatic invocation. This mode allows saving incomplete or partially invalid data without user friction. |
| Disabled | `"disabled"` | Validation is skipped entirely. No ValidationResults are produced. This mode is intended for bulk import, data migration, and administrative override scenarios. |

**Critical Rule (VE-05):** Saving data MUST never be blocked by validation.
Regardless of the active validation mode, an implementation MUST allow the
user (or calling system) to persist the current state of the Response data.
Validation results are **advisory** until the point of submission. Only the
submission action requires `valid = true` (i.e., zero error-level results).

Implementations MAY offer a `"continuous-soft"` variant where validation runs
continuously but results are displayed only after the user has interacted with
(blurred) the relevant field. A field the user cannot change (read-only,
calculated, or protected) is not interacted with by focusing or leaving it; its
results are displayed after an explicit pass over all fields, such as save,
submit, or page navigation. This is a presentation-layer concern and does
not constitute a distinct validation mode.

**Per-Shape Timing Interaction:** Individual Shapes MAY declare a `timing`
property (§5.2.1) that controls when they fire (`"continuous"`, `"submit"`,
`"demand"`). The global validation mode acts as an override:

- When the global mode is `"disabled"`, no shapes fire regardless of `timing`.
- When the global mode is `"deferred"`, all shapes (including `"continuous"`) are deferred.
- When the global mode is `"continuous"` (default), shapes fire per their individual `timing`.

#### 5.5.1 Action Intent Mapping (informative pointer)

Per-shape `timing` and global mode together compose four named **Validation Profiles** (`live`, `on-submit`, `on-demand`, `off`) defined in the companion [Validation Mapping specification](validation-mapping.md). The mapping document is the normative reconciliation between this section, Component `ActionButton.actionRef` (Component §5.19), Component `ValidationSummary.source` (Component §6.13), ValidationReport severity, and Response status transitions. Mapping-Aware processors consult that document for the master table of action intents; non-Mapping-Aware processors implement Core §5.5 as written.

### 5.6 Non-Relevant Field Handling

When a node's `relevant` Bind expression evaluates to `false` (or when any
ancestor is non-relevant per the inheritance rules in §4.3.2), the following
rules apply:

1. **Validation suppression.** Validation rules targeting the non-relevant
   node MUST NOT execute. The node MUST NOT produce any ValidationResults.
   This includes Bind constraints, Shape constraints, required checks, and
   type checks.

2. **Submission behavior.** The node's treatment in the submitted Response
   is governed by the `nonRelevantBehavior` property (Definition-level
   default, overridable per-Bind). The three modes are:
   - `"remove"` (**DEFAULT**) — non-relevant nodes and descendants are
     excluded from the submitted Response.
   - `"empty"` — non-relevant nodes are retained but values set to `null`.
   - `"keep"` — non-relevant nodes are retained with current values.

3. **Required suppression.** A non-relevant node is never required, regardless
   of its `required` Bind. Implementations MUST NOT produce a required-
   violation ValidationResult for a non-relevant node.

4. **Calculation continuation.** A non-relevant node's `calculate` Bind
   MUST continue to evaluate. The computed value exists in the in-memory data
   model and MAY be referenced by other expressions. For user-input fields
   that become non-relevant, the `excludedValue` Bind property (§4.3.1)
   controls what downstream expressions see: `"preserve"` (default, last
   value) or `"null"` (expressions see `null`). Submission behavior is
   governed separately by `nonRelevantBehavior` (rule 2).

5. **Re-relevance.** When a previously non-relevant node becomes relevant
   again, its value is restored. If a `default` is declared on the node's
   Bind, the `default` value MUST be applied. If no `default` is declared,
   the node retains whatever value it had before becoming non-relevant.

Before filing a Response, the processor MUST evaluate in the submit profile
and feed each pass's output `data` into the next pass until the output equals
the input. A single pass can leave answers whose relevance depends on an
answer pruned in that pass. A later pass sees answers omitted from its input
as `null` and recomputes calculations. All passes use the same evaluation time.
Across convergence passes, the processor MUST accumulate every non-display,
non-calculated leaf field path whose non-empty held value was removed under
`remove` non-relevant behavior and evaluate the built-in grouped
`HIDDEN_ANSWERS_OMITTED` acknowledgement (§2.1.6, §5.3.1) against that complete
omitted set on the settled pass, while ensuring the settled `data` omits every
removed held value. The filer MUST use the settled evaluation's `data` and
validation results, including any external validation results under §5.7.

When rechecking a submitted Response, the processor MUST evaluate the filed
`data` in the submit profile and refuse the Response if re-evaluation changes
its data. For this comparison, an omitted declared repeat is equivalent to
an empty array, including any enclosing group objects that exist only to hold
such arrays.

### 5.7 External Validation Results

External systems — server-side APIs, third-party validators, business rule
engines — MAY inject validation results into the Formspec validation pipeline.
This enables validation logic that cannot be expressed in FEL (e.g., database
lookups, cross-system consistency checks).

```json
{
  "path": "entity.ein",
  "severity": "error",
  "message": "EIN not found in IRS database",
  "code": "EIN_NOT_FOUND",
  "source": "external",
  "sourceId": "irs-ein-lookup"
}
```

#### 5.7.1 External Result Requirements

External validation results conform to the ValidationResult schema (§5.3)
with the following additional properties and constraints:

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `source` | string | **1..1** (REQUIRED) | MUST be the string `"external"`. This property distinguishes externally injected results from those derived from the Definition's Binds and Shapes. |
| `sourceId` | string | **0..1** (OPTIONAL) | Identifier of the external system that produced this result. Implementations SHOULD include this for audit and debugging purposes. |

#### 5.7.2 Merging Rules

- External results MUST be merged into the ValidationReport alongside
  Definition-derived results.
- External results with severity `"error"` MUST be included in the `valid`
  determination. An external error blocks submission, just as a
  Definition-derived error does.
- External results MUST be included in the `counts` aggregation.
- Implementations MUST support injecting external results at any time during
  the form session — not only at submission.
- When the same `path` + `code` combination is injected multiple times, the
  most recent result SHOULD replace the prior one (idempotent injection).
- Implementations SHOULD provide a mechanism to clear external results (e.g.,
  when the external system confirms the issue has been resolved).

***

## 6. Versioning & Evolution

### 6.1 Identity Model

A Definition is identified by its canonical `url`. The `url` represents the
logical form — it is stable across versions. All versions of the same logical
form share the same `url` and differ only in their `version` property.

The **fully qualified reference** to a specific Definition version uses the
pipe syntax:

```
url|version
```

For example:

```
https://example.gov/forms/annual-report|2025.1.0
```

When a reference omits the `|version` suffix, it refers to the logical form
without specifying a version. The resolution semantics of unversioned
references are context-dependent:

- In a Response's `definition` property, the version MUST be specified.
  Unversioned references are invalid in this context (§6.4).
- In `derivedFrom`, a plain URI string indicates derivation from the
  logical form in general. An object form `{ "url": "...", "version": "..." }`
  pins derivation to a specific version.
- In `$ref` composition, an unversioned reference SHOULD resolve to the
  latest `"active"` version at assembly time.

### 6.2 Version Algorithms

The `versionAlgorithm` property governs interpretation and ordering of
`version` strings. Conforming implementations MUST support all four
algorithms:

| Algorithm | Format | Comparison Semantics |
|---|---|---|
| `"semver"` | `MAJOR.MINOR.PATCH` | Per [Semantic Versioning 2.0.0](https://semver.org/). Pre-release labels and build metadata are supported (e.g., `1.0.0-rc.1`). |
| `"date"` | `YYYY.MM.DD` | Chronological comparison. Each segment is compared numerically: year, then month, then day. |
| `"integer"` | Integer string (e.g., `"42"`) | Numeric comparison. The version string MUST be parseable as a non-negative integer. |
| `"natural"` | Any string | No ordering is defined. Versions can only be compared for equality. Implementations MUST NOT assume any ordering when `versionAlgorithm` is `"natural"`. |

When `versionAlgorithm` is absent, implementations MUST default to
`"semver"`. A version string that does not conform to its declared algorithm
MUST be treated as a Definition error.

#### 6.2.1 Version Semantics for Form Definitions

When `versionAlgorithm` is `"semver"`, the following guidance applies to
form definition changes. This guidance is RECOMMENDED, not REQUIRED.

| Increment | Change Type | Response Compatibility |
|-----------|------------|----------------------|
| **Patch** (2.1.0 → 2.1.1) | Cosmetic only — labels, descriptions, help text. | Existing responses remain fully valid. |
| **Minor** (2.1.0 → 2.2.0) | Additive — new optional fields, relaxed constraints. | Existing responses valid but may lack new fields. |
| **Major** (2.1.0 → 3.0.0) | Breaking — removed/renamed fields, tightened constraints. | Existing responses MAY fail. Migration (§6.7) RECOMMENDED. |

### 6.3 Status Lifecycle

Every Definition MUST declare a `status`. The permitted values and their
lifecycle transitions are:

```
  draft ────▶ active ────▶ retired
    ▲                        │
    └──────────────────────┘
    (new version, not same Definition)
```

- **`"draft"`** — The Definition is under development. It SHOULD NOT be used
  for production data collection. Implementations MAY restrict access to draft
  Definitions to authoring tools and preview environments.

- **`"active"`** — The Definition is in production. New Responses SHOULD
  reference active Definitions. Multiple versions of the same logical form
  MAY be active simultaneously (e.g., during a transition period).

- **`"retired"`** — The Definition is no longer in use for new data
  collection. Existing Responses that reference a retired Definition remain
  valid and MUST still be processable. New Responses SHOULD NOT reference
  retired Definitions. Implementations MAY enforce this as a hard constraint.

**Transition constraints:**

- A Definition MUST NOT transition backward: `active → draft` and
  `retired → active` are forbidden for the *same* Definition version.
- To revise a retired form, authors MUST create a new version with status
  `"draft"` and progress it through the lifecycle independently.
- The transition `draft → active` SHOULD be gated by a validation step
  confirming that the Definition is internally consistent (all paths resolve,
  no circular dependencies, all referenced Shapes exist, etc.).

### 6.4 Response Pinning

A Response MUST reference a specific Definition version using
`definitionUrl` and `definitionVersion` properties:

```json
{
  "definitionUrl": "https://example.gov/forms/annual-report",
  "definitionVersion": "2025.1.0",
  "status": "in-progress",
  "authored": "2025-01-15T14:30:00Z",
  "data": {}
}
```

**Pinning Rule (VP-01):** A Response is always validated against the
Definition version it references, even if a newer version of the same logical
form exists. This guarantees that existing Responses are never retroactively
invalidated by Definition changes.

**Implication:** If a Definition author discovers a flaw in version `2025.1.0`
after Responses have been collected, they MUST publish a new version
(e.g., `2025.1.1`) and migrate Responses explicitly. They MUST NOT alter
version `2025.1.0` in place.

**Immutability Rule (VP-02):** Once a Definition version reaches `"active"`
status, its content MUST NOT be modified. Any change — however minor —
requires a new version. This ensures that the `url|version` pair is a stable,
immutable reference.

### 6.5 Variant Derivation

A Definition MAY declare `derivedFrom` to indicate it is a variant of another
Definition. Common derivation scenarios include:

- **Year-over-year updates** — `annual-report` version `2025.1.0` derived
  from `{ "url": "https://example.gov/forms/annual-report", "version": "2024.1.0" }`.
- **Long form / short form** — `annual-report-short` derived from the
  `annual-report` definition (unversioned URI string).
- **Domain-specific specialization** — `annual-report-healthcare` derived
  from a specific version via the object form.

**Semantics:** `derivedFrom` is **informational only**. It does NOT imply
behavioral inheritance, structural inclusion, or any runtime linkage between
the parent and derived Definitions. The derived Definition is a fully
independent artifact.

`derivedFrom` enables the following tooling capabilities:

1. **Change analysis** — Tooling MAY compare the derived Definition to its
   parent to highlight structural and behavioral differences.
2. **Pre-population** — Implementations MAY use `derivedFrom` to identify
   Responses to the parent Definition that can serve as pre-population sources
   for the derived Definition, mapping data by matching `key` values.
3. **Lineage tracking** — Audit systems MAY use `derivedFrom` to construct
   the full derivation history of a Definition.

### 6.6 Modular Composition

Definitions MAY include items from other Definitions via the `$ref` property
on a Group Item. This enables reuse of common item sets (e.g., demographics,
address blocks, signature sections) across multiple Definitions.

```json
{
  "key": "demographics",
  "type": "group",
  "label": "Demographics",
  "$ref": "https://example.gov/forms/common/demographics|1.0.0",
  "keyPrefix": "demo_"
}
```

#### 6.6.1 Composition Properties

| Property | Type | Cardinality | Description |
|---|---|---|---|
| `$ref` | string (URI) | **0..1** (OPTIONAL) | Canonical reference to another Definition, using the `url\|version` syntax. By default, all root-level Items from the referenced Definition are included as children of this Group. A **fragment** (after `#`) MAY be appended to select a single item by `key`: e.g., `"<https://grants.gov/forms/common/demographics>|1.0.0#mailing_address"`. When a fragment is present, only the item with the matching key (and its descendants) is included. If the fragment key does not exist in the referenced Definition, assembly MUST fail with an error. |
| `keyPrefix` | string | **0..1** (OPTIONAL) | A string prepended to every `key` imported from the referenced Definition. This prevents key collisions when the same referenced Definition is included multiple times or when its keys conflict with the host Definition. The prefix MUST match `[a-zA-Z][a-zA-Z0-9_]*`. Borrowed from FHIR SDC's `linkIdPrefix` concept. |

#### 6.6.2 Assembly

**Assembly** is the process of resolving all `$ref` inclusions to produce a
self-contained Definition with no external references. Assembly SHOULD be
performed at **publish time** (when a Definition transitions from `"draft"` to
`"active"`). The output of assembly is a fully expanded Definition that can be
processed without access to the referenced Definitions.

Assembly rules:

1. All root-level Items from the referenced Definition MUST be inserted as
   children of the Group that declares the `$ref`.
2. If `keyPrefix` is specified, every `key` in the imported items (including
   deeply nested children) MUST be prefixed. Bind paths, Shape targets, and
   variable scopes referencing those keys MUST be updated accordingly.
3. Binds, Shapes, and Variables from the referenced Definition MUST be
   imported into the host Definition. Their paths and scopes MUST be
   rewritten to reflect the new position in the host item tree and any
   `keyPrefix` transformation.
4. If a key collision exists after prefix application, the assembler MUST
   report an error and abort.
5. `$ref` resolution MUST be recursive: if the referenced Definition itself
   contains `$ref` inclusions, those MUST be resolved as well.
6. Circular `$ref` chains MUST be detected and reported as a Definition
   error.

The assembled Definition SHOULD carry an `assembledFrom` metadata array
listing all referenced Definitions:

```json
{
  "assembledFrom": [
    {
      "url": "https://example.gov/forms/common/demographics",
      "version": "1.0.0",
      "keyPrefix": "demo_"
    }
  ]
}
```

This metadata is informational and MUST NOT affect runtime behavior.

### 6.7 Version Migrations

Definitions MAY declare a `migrations` section describing how to transform
Responses from prior versions into the current version's structure. This
addresses the operational gap when a major version introduces breaking changes.

```json
{
  "migrations": {
    "from": {
      "2.1.0": {
        "description": "Restructured budget section; split other_costs into subcategories",
        "fieldMap": [
          {
            "source": "expenditures.other_costs",
            "target": "expenditures.miscellaneous.total",
            "transform": "preserve"
          },
          {
            "source": "indirect_rate",
            "target": null,
            "transform": "drop"
          }
        ],
        "defaults": {
          "expenditures.miscellaneous.description": "",
          "reporting.frequency": "quarterly"
        }
      }
    }
  }
}
```

#### 6.7.1 Migration Map Structure

| Property | Type | Description |
|----------|------|-------------|
| `from` | object | Keys are source version strings. Values are migration descriptors. |
| `from[version].description` | string | Human-readable description of what changed. |
| `from[version].fieldMap` | array | Ordered list of field mapping rules. |
| `from[version].defaults` | object | Default values for new fields that have no source mapping. Keys are target field paths; values are literal defaults. |

Each field mapping rule contains:

| Property | Type | Description |
|----------|------|-------------|
| `source` | string | Field path in the source version's instance. |
| `target` | string or null | Field path in the target (current) version. `null` means the field is dropped. |
| `transform` | string | One of: `"preserve"` (copy value as-is), `"drop"` (discard), `"expression"` (apply a FEL transform). |
| `expression` | string | When `transform` is `"expression"`, a FEL expression evaluated with `$` bound to the source field's value and `@source` bound to the entire source response data. |

#### 6.7.2 Migration Semantics

- A conformant processor SHOULD support migrating Responses when a migration
  map exists for the Response's pinned version.
- Migration produces a **new** Response pinned to the target version. The
  original Response is preserved unchanged.
- Fields present in the source but absent from `fieldMap` are carried forward
  by path matching (if the path exists in the target version) or dropped
  (if it does not).
- The migrated Response's `status` SHOULD be reset to `"in-progress"` to
  signal that the respondent should review the migrated data.

***

## 7. Concrete Examples

This section provides normative examples demonstrating how Formspec
Definitions, Instances, Responses, and ValidationReports interoperate in
realistic scenarios. Each example is a complete or near-complete JSON
fragment. Processors conforming to this specification MUST be able to
consume and correctly evaluate all examples in this section.

***

### 7.1 Budget Line Items with Calculated Totals

This example demonstrates a repeatable "line items" group where each row
contains a category, description, and dollar amount. A calculated grand
total sums all line-item amounts. An external data source pre-populates
the authorized award amount. A cross-field validation constraint ensures
the calculated total equals the award amount exactly.

**Demonstrated features:**

- Repeatable group with child fields
- Calculated field aggregating across repeat instances (`sum()`)
- Pre-populated field from a secondary instance
- Cross-field validation (sum MUST equal award)
- Definition fragment, Instance data, and Response data

#### 7.1.1 Definition Fragment

```json
{
  "url": "https://grants.example.gov/forms/budget-detail",
  "version": "2025-06-01",
  "status": "active",
  "title": "Budget Detail — Line Items",

  "instances": {
    "main": {
      "description": "Primary form data"
    },
    "award": {
      "description": "Pre-populated award data from grants management system",
      "source": "https://api.grants.example.gov/awards/GR-2025-04817",
      "schema": {
        "award_amount": "decimal",
        "award_number": "string",
        "period_start": "date",
        "period_end":   "date"
      },
      "data": {
        "award_amount": 250000.00,
        "award_number": "GR-2025-04817",
        "period_start": "2025-01-01",
        "period_end":   "2025-12-31"
      }
    }
  },

  "items": [
    {
      "key": "award_amount",
      "type": "field",
      "dataType": "decimal",
      "label": "Authorized Award Amount",
      "hint": "This value is pre-populated from the grants management system and cannot be edited.",
      "initialValue": "=@instance('award').award_amount"
    },
    {
      "key": "line_items",
      "type": "group",
      "repeatable": true,
      "label": "Budget Line Items",
      "minRepeat": 1,
      "maxRepeat": 50,
      "children": [
        {
          "key": "category",
          "type": "field",
          "dataType": "string",
          "label": "Budget Category",
          "options": [
            { "value": "personnel",    "label": "Personnel" },
            { "value": "fringe",       "label": "Fringe Benefits" },
            { "value": "travel",       "label": "Travel" },
            { "value": "equipment",    "label": "Equipment" },
            { "value": "supplies",     "label": "Supplies" },
            { "value": "contractual",  "label": "Contractual" },
            { "value": "other",        "label": "Other" },
            { "value": "indirect",     "label": "Indirect Costs" }
          ]
        },
        {
          "key": "description",
          "type": "field",
          "dataType": "string",
          "label": "Description"
        },
        {
          "key": "amount",
          "type": "field",
          "dataType": "decimal",
          "label": "Amount ($)"
        }
      ]
    },
    {
      "key": "total_budget",
      "type": "field",
      "dataType": "decimal",
      "label": "Total Budget",
      "hint": "Auto-calculated. Must equal the authorized award amount."
    }
  ],

  "binds": [
    {
      "path": "award_amount",
      "readonly": "true"
    },
    {
      "path": "line_items[*].category",
      "required": "true"
    },
    {
      "path": "line_items[*].description",
      "required": "true"
    },
    {
      "path": "line_items[*].amount",
      "required": "true",
      "constraint": "$ > 0",
      "constraintMessage": "Amount must be greater than zero."
    },
    {
      "path": "total_budget",
      "calculate": "sum($line_items[*].amount)",
      "readonly": "true"
    }
  ],

  "shapes": [
    {
      "id": "budget-balances",
      "severity": "error",
      "target": "total_budget",
      "constraint": "$total_budget = $award_amount",
      "message": "Total budget ({{$total_budget}}) must equal the authorized award amount ({{$award_amount}})."
    }
  ]
}
```

#### 7.1.2 Instance Data (In Progress)

The following Instance represents a partially completed form with three
line items:

```json
{
  "definitionUrl": "https://grants.example.gov/forms/budget-detail",
  "definitionVersion": "2025-06-01",
  "status": "in-progress",
  "data": {
    "award_amount": 250000.00,
    "line_items": [
      {
        "category": "personnel",
        "description": "Senior researcher — 0.5 FTE",
        "amount": 95000.00
      },
      {
        "category": "fringe",
        "description": "Benefits at 32% of personnel",
        "amount": 30400.00
      },
      {
        "category": "travel",
        "description": "Conference attendance — 2 domestic trips",
        "amount": 4600.00
      }
    ],
    "total_budget": 130000.00
  }
}
```

Note: `total_budget` is 130,000.00 (the calculated sum) while
`award_amount` is 250,000.00. The `budget-balances` shape will produce
an error-severity result because the two values are not equal. The user
must add additional line items totaling $120,000.00 to reach balance.

#### 7.1.3 Response Data (Final Submission)

```json
{
  "definitionUrl": "https://grants.example.gov/forms/budget-detail",
  "definitionVersion": "2025-06-01",
  "status": "completed",
  "data": {
    "award_amount": 250000.00,
    "line_items": [
      { "category": "personnel",   "description": "Senior researcher — 0.5 FTE",          "amount": 95000.00 },
      { "category": "fringe",      "description": "Benefits at 32% of personnel",          "amount": 30400.00 },
      { "category": "travel",      "description": "Conference attendance — 2 domestic trips","amount": 4600.00 },
      { "category": "equipment",   "description": "Lab workstation and peripherals",       "amount": 12000.00 },
      { "category": "supplies",    "description": "Reagents and consumables",               "amount": 28000.00 },
      { "category": "contractual", "description": "Statistical analysis subcontract",       "amount": 45000.00 },
      { "category": "indirect",    "description": "F&A at 52% of MTDC",                    "amount": 35000.00 }
    ],
    "total_budget": 250000.00
  }
}
```

The `total_budget` now equals `award_amount`. The `budget-balances`
shape produces no results, and the Response is valid.

***

### 7.2 Conditional Section with Dependent Validation

This example demonstrates a conditional "subcontracting" section that
appears only when the user indicates subcontracting occurred. When the
section is not relevant, its fields are excluded from the Response and
their validation constraints are suspended.

**Demonstrated features:**

- Boolean field controlling group visibility
- `relevant` bind on a group
- `required` binds that apply only when the parent group is relevant
- Non-relevant exclusion from Response data

#### 7.2.1 Definition Fragment

```json
{
  "url": "https://grants.example.gov/forms/progress-report",
  "version": "2025-06-01",
  "status": "active",
  "title": "Annual Progress Report — Subcontracting Section",

  "items": [
    {
      "key": "has_subcontracts",
      "type": "field",
      "dataType": "boolean",
      "label": "Did you subcontract any work during this reporting period?"
    },
    {
      "key": "subcontracting",
      "type": "group",
      "label": "Subcontracting Details",
      "repeatable": true,
      "minRepeat": 1,
      "maxRepeat": 20,
      "children": [
        {
          "key": "subcontractor_name",
          "type": "field",
          "dataType": "string",
          "label": "Subcontractor Name"
        },
        {
          "key": "subcontractor_ein",
          "type": "field",
          "dataType": "string",
          "label": "Subcontractor EIN"
        },
        {
          "key": "subcontract_amount",
          "type": "field",
          "dataType": "decimal",
          "label": "Subcontract Amount ($)"
        },
        {
          "key": "work_description",
          "type": "field",
          "dataType": "string",
          "label": "Description of Subcontracted Work"
        }
      ]
    },
    {
      "key": "subcontract_total",
      "type": "field",
      "dataType": "decimal",
      "label": "Total Subcontracted Amount"
    }
  ],

  "binds": [
    {
      "path": "has_subcontracts",
      "required": "true"
    },
    {
      "path": "subcontracting",
      "relevant": "$has_subcontracts = true"
    },
    {
      "path": "subcontracting[*].subcontractor_name",
      "required": "true"
    },
    {
      "path": "subcontracting[*].subcontractor_ein",
      "required": "true",
      "constraint": "matches($, '^[0-9]{2}-[0-9]{7}$')",
      "constraintMessage": "EIN must be in XX-XXXXXXX format."
    },
    {
      "path": "subcontracting[*].subcontract_amount",
      "required": "true",
      "constraint": "$ > 0",
      "constraintMessage": "Amount must be greater than zero."
    },
    {
      "path": "subcontracting[*].work_description",
      "required": "true"
    },
    {
      "path": "subcontract_total",
      "relevant": "$has_subcontracts = true",
      "calculate": "sum($subcontracting[*].subcontract_amount)",
      "readonly": "true"
    }
  ]
}
```

#### 7.2.2 Response — No Subcontracting

When the user selects "No", the `subcontracting` group and
`subcontract_total` field are non-relevant. Conforming processors MUST
exclude non-relevant fields from the Response `data` object:

```json
{
  "definitionUrl": "https://grants.example.gov/forms/progress-report",
  "definitionVersion": "2025-06-01",
  "status": "completed",
  "data": {
    "has_subcontracts": false
  }
}
```

Note the absence of `subcontracting` and `subcontract_total`. These
fields are not set to `null` or empty — they are omitted entirely.
Validation constraints on `subcontractor_name`, `subcontractor_ein`,
and `subcontract_amount` (all marked `required`) are NOT evaluated
because their nearest relevant ancestor (`subcontracting`) is
non-relevant.

#### 7.2.3 Response — With Subcontracting

```json
{
  "definitionUrl": "https://grants.example.gov/forms/progress-report",
  "definitionVersion": "2025-06-01",
  "status": "completed",
  "data": {
    "has_subcontracts": true,
    "subcontracting": [
      {
        "subcontractor_name": "Acme Analytics, LLC",
        "subcontractor_ein": "84-1234567",
        "subcontract_amount": 45000.00,
        "work_description": "Statistical modeling and data analysis for Phase II trials."
      },
      {
        "subcontractor_name": "BioSample Services, Inc.",
        "subcontractor_ein": "91-7654321",
        "subcontract_amount": 18500.00,
        "work_description": "Sample preparation and cold-chain logistics."
      }
    ],
    "subcontract_total": 63500.00
  }
}
```

All `required` constraints on the child fields are now active and
evaluated. The `subcontract_total` is calculated as the sum of all
`subcontract_amount` values.

***

### 7.3 Repeatable Rows with Per-Row Calculations and Cross-Row Total

This example demonstrates an "expenditure categories" repeatable where
each row contains three cost fields and a per-row calculated total. A
grand total aggregates all row totals. A percentage-based validation
raises a warning if any single cost category exceeds 50% of its row
total.

**Demonstrated features:**

- Per-row calculated field within a repeatable group
- Cross-row aggregate calculation
- Per-row percentage-based validation (warning severity)
- Bind paths using `[*]` notation for repeat context

#### 7.3.1 Definition Fragment

```json
{
  "url": "https://grants.example.gov/forms/expenditure-report",
  "version": "2025-06-01",
  "status": "active",
  "title": "Quarterly Expenditure Report — By Category",

  "items": [
    {
      "key": "categories",
      "type": "group",
      "repeatable": true,
      "label": "Expenditure Categories",
      "minRepeat": 1,
      "maxRepeat": 25,
      "children": [
        {
          "key": "category_name",
          "type": "field",
          "dataType": "string",
          "label": "Category Name"
        },
        {
          "key": "personnel_costs",
          "type": "field",
          "dataType": "decimal",
          "label": "Personnel Costs ($)"
        },
        {
          "key": "travel_costs",
          "type": "field",
          "dataType": "decimal",
          "label": "Travel Costs ($)"
        },
        {
          "key": "supply_costs",
          "type": "field",
          "dataType": "decimal",
          "label": "Supply Costs ($)"
        },
        {
          "key": "row_total",
          "type": "field",
          "dataType": "decimal",
          "label": "Row Total ($)"
        }
      ]
    },
    {
      "key": "grand_total",
      "type": "field",
      "dataType": "decimal",
      "label": "Grand Total ($)"
    }
  ],

  "binds": [
    {
      "path": "categories[*].category_name",
      "required": "true"
    },
    {
      "path": "categories[*].personnel_costs",
      "required": "true",
      "constraint": "$ >= 0",
      "constraintMessage": "Costs must not be negative."
    },
    {
      "path": "categories[*].travel_costs",
      "required": "true",
      "constraint": "$ >= 0",
      "constraintMessage": "Costs must not be negative."
    },
    {
      "path": "categories[*].supply_costs",
      "required": "true",
      "constraint": "$ >= 0",
      "constraintMessage": "Costs must not be negative."
    },
    {
      "path": "categories[*].row_total",
      "calculate": "$personnel_costs + $travel_costs + $supply_costs",
      "readonly": "true"
    },
    {
      "path": "grand_total",
      "calculate": "sum($categories[*].row_total)",
      "readonly": "true"
    }
  ],

  "shapes": [
    {
      "id": "personnel-concentration-warning",
      "severity": "warning",
      "target": "categories[*].personnel_costs",
      "constraint": "$row_total = 0 or ($personnel_costs / $row_total) <= 0.50",
      "message": "Personnel costs ({{$personnel_costs}}) exceed 50% of the row total ({{$row_total}}). Verify this allocation is correct."
    },
    {
      "id": "travel-concentration-warning",
      "severity": "warning",
      "target": "categories[*].travel_costs",
      "constraint": "$row_total = 0 or ($travel_costs / $row_total) <= 0.50",
      "message": "Travel costs ({{$travel_costs}}) exceed 50% of the row total ({{$row_total}}). Verify this allocation is correct."
    },
    {
      "id": "supply-concentration-warning",
      "severity": "warning",
      "target": "categories[*].supply_costs",
      "constraint": "$row_total = 0 or ($supply_costs / $row_total) <= 0.50",
      "message": "Supply costs ({{$supply_costs}}) exceed 50% of the row total ({{$row_total}}). Verify this allocation is correct."
    }
  ]
}
```

**Commentary on per-row expression context:** The `calculate` expression
on `categories[*].row_total` uses unqualified field references
(`$personnel_costs`, `$travel_costs`, `$supply_costs`). Within a bind
that targets `categories[*]`, unqualified references resolve against the
current repeat instance. A processor MUST evaluate this expression once
per repeat instance, scoped to that instance's data. The expression
`$personnel_costs` within the third repeat instance refers to
`categories[2].personnel_costs`, not to a global field.

The `grand_total` bind uses `sum($categories[*].row_total)`, which
aggregates across ALL repeat instances. The `[*]` within a `sum()`,
`count()`, or other aggregate function denotes collection-level
aggregation. Processors MUST distinguish between:

- **Per-instance context:** `categories[*].row_total` as a bind path —
  the expression evaluates once per row.
- **Aggregate context:** `sum($categories[*].row_total)` as an expression —
  the function receives all values and returns a single scalar.

#### 7.3.2 Instance Data with Warning

```json
{
  "definitionUrl": "https://grants.example.gov/forms/expenditure-report",
  "definitionVersion": "2025-06-01",
  "status": "in-progress",
  "data": {
    "categories": [
      {
        "category_name": "Core Research",
        "personnel_costs": 80000.00,
        "travel_costs": 5000.00,
        "supply_costs": 15000.00,
        "row_total": 100000.00
      },
      {
        "category_name": "Outreach",
        "personnel_costs": 3000.00,
        "travel_costs": 22000.00,
        "supply_costs": 5000.00,
        "row_total": 30000.00
      }
    ],
    "grand_total": 130000.00
  }
}
```

#### 7.3.3 ValidationReport

The first row has `personnel_costs` at 80% of `row_total` (80,000 /
100,000). The second row has `travel_costs` at 73% of `row_total`
(22,000 / 30,000). Both exceed the 50% threshold:

```json
{
  "definitionUrl": "https://grants.example.gov/forms/expenditure-report",
  "definitionVersion": "2025-06-01",
  "valid": true,
  "results": [
    {
      "path": "categories[0].personnel_costs",
      "severity": "warning",
      "shapeId": "personnel-concentration-warning",
      "message": "Personnel costs ($80,000.00) exceed 50% of the row total ($100,000.00). Verify this allocation is correct.",
      "value": 80000.00,
      "context": {
        "row_total": 100000.00,
        "percentage": 0.80
      }
    },
    {
      "path": "categories[1].travel_costs",
      "severity": "warning",
      "shapeId": "travel-concentration-warning",
      "message": "Travel costs ($22,000.00) exceed 50% of the row total ($30,000.00). Verify this allocation is correct.",
      "value": 22000.00,
      "context": {
        "row_total": 30000.00,
        "percentage": 0.73
      }
    }
  ]
}
```

`valid` is `true` because both results have warning severity. Only
error-severity results cause `valid` to be `false`. Advisory warnings
SHOULD be presented to the user but MUST NOT block submission.

***

### 7.4 Year-over-Year Comparison Warning

This example demonstrates a field whose current-year value is compared
against a prior-year value loaded from a secondary instance. If the
change exceeds 25% in either direction, a warning is raised with
interpolated values in the message.

**Demonstrated features:**

- Secondary instance declaration with external source
- Cross-instance FEL expression
- Warning-severity shape
- Message interpolation with computed values

#### 7.4.1 Definition Fragment

```json
{
  "url": "https://grants.example.gov/forms/annual-budget",
  "version": "2025-06-01",
  "status": "active",
  "title": "Annual Budget — Year-over-Year Review",

  "instances": {
    "main": {
      "description": "Current-year budget submission"
    },
    "prior_year": {
      "description": "Prior-year actuals from financial system",
      "source": "https://api.grants.example.gov/actuals/GR-2025-04817/2024",
      "schema": {
        "total_expenditure":  "decimal",
        "personnel_total":    "decimal",
        "travel_total":       "decimal",
        "equipment_total":    "decimal",
        "reporting_year":     "integer"
      },
      "data": {
        "total_expenditure": 200000.00,
        "personnel_total":   120000.00,
        "travel_total":       15000.00,
        "equipment_total":    25000.00,
        "reporting_year":     2024
      }
    }
  },

  "variables": [
    {
      "name": "prior_total",
      "expression": "@instance('prior_year').total_expenditure",
      "scope": "#"
    },
    {
      "name": "yoy_change_pct",
      "expression": "if(@prior_total != 0, abs($total_expenditure - @prior_total) / @prior_total, 0)",
      "scope": "#"
    }
  ],

  "items": [
    {
      "key": "total_expenditure",
      "type": "field",
      "dataType": "decimal",
      "label": "Total Proposed Expenditure for Current Year ($)"
    },
    {
      "key": "budget_justification",
      "type": "field",
      "dataType": "string",
      "label": "Budget Justification Narrative"
    }
  ],

  "binds": [
    {
      "path": "total_expenditure",
      "required": "true",
      "constraint": "$ > 0",
      "constraintMessage": "Total expenditure must be greater than zero."
    },
    {
      "path": "budget_justification",
      "required": "true"
    }
  ],

  "shapes": [
    {
      "id": "yoy-variance-warning",
      "severity": "warning",
      "target": "total_expenditure",
      "constraint": "@yoy_change_pct <= 0.25",
      "message": "The proposed expenditure ({{$total_expenditure}}) differs from the prior year actual ({{@prior_total}}) by {{round(@yoy_change_pct * 100)}}%. Changes exceeding 25% require additional justification in the narrative."
    }
  ]
}
```

#### 7.4.2 Instance Data Triggering the Warning

```json
{
  "definitionUrl": "https://grants.example.gov/forms/annual-budget",
  "definitionVersion": "2025-06-01",
  "status": "in-progress",
  "data": {
    "total_expenditure": 280000.00,
    "budget_justification": ""
  }
}
```

The prior-year total is $200,000.00. The proposed amount is $280,000.00.
The year-over-year change is 40%, exceeding the 25% threshold.

#### 7.4.3 ValidationReport

```json
{
  "definitionUrl": "https://grants.example.gov/forms/annual-budget",
  "definitionVersion": "2025-06-01",
  "valid": false,
  "results": [
    {
      "path": "total_expenditure",
      "severity": "warning",
      "shapeId": "yoy-variance-warning",
      "message": "The proposed expenditure ($280,000.00) differs from the prior year actual ($200,000.00) by 40%. Changes exceeding 25% require additional justification in the narrative.",
      "value": 280000.00,
      "context": {
        "prior_year_value": 200000.00,
        "change_percentage": 40
      }
    },
    {
      "path": "budget_justification",
      "severity": "error",
      "code": "REQUIRED",
      "message": "This field is required.",
      "value": ""
    }
  ]
}
```

`valid` is `false` because of the error-severity result on
`budget_justification` (empty string fails `required`). The warning on
`total_expenditure` does not by itself cause invalidity. Once the user
provides a justification narrative, `valid` will become `true` even
though the year-over-year warning persists.

***

### 7.5 Screener Routing to Form Variants *(Deprecated)*

> **Deprecated.** Screener routing is now defined in the standalone
> [Screener Specification](../screener/screener-spec.md). See that document
> for screener examples, evaluation strategies, and Determination Records.

***

### 7.6 External Validation Failure

This example demonstrates a field that passes local (client-side)
validation but fails external (server-side) validation. The field is an
Employer Identification Number (EIN) that conforms to the required
format pattern but references a non-existent entity in an external
database.

**Demonstrated features:**

- Field with pattern constraint (local format validation)
- External validation result injected with `source: "external"`
- Both local and external results in the same ValidationReport
- Report is invalid due to external error

#### 7.6.1 Definition Fragment

```json
{
  "url": "https://grants.example.gov/forms/entity-registration",
  "version": "2025-06-01",
  "status": "active",
  "title": "Entity Registration — Identification",

  "items": [
    {
      "key": "organization_name",
      "type": "field",
      "dataType": "string",
      "label": "Organization Legal Name"
    },
    {
      "key": "ein",
      "type": "field",
      "dataType": "string",
      "label": "Employer Identification Number (EIN)",
      "hint": "Nine-digit number assigned by the IRS, in XX-XXXXXXX format."
    },
    {
      "key": "duns_number",
      "type": "field",
      "dataType": "string",
      "label": "UEI / DUNS Number"
    }
  ],

  "binds": [
    {
      "path": "organization_name",
      "required": "true"
    },
    {
      "path": "ein",
      "required": "true",
      "constraint": "matches($, '^[0-9]{2}-[0-9]{7}$')",
      "constraintMessage": "EIN must be in XX-XXXXXXX format (e.g., 12-3456789)."
    },
    {
      "path": "duns_number",
      "required": "true",
      "constraint": "matches($, '^[A-Z0-9]{12}$')",
      "constraintMessage": "UEI must be exactly 12 alphanumeric characters."
    }
  ],

  "extensions": {
    "x-irs-validation": {
      "fields": ["ein"],
      "endpoint": "https://api.irs.gov/validate-ein",
      "timeout": 5000,
      "description": "Validates EIN existence against IRS database. Invoked server-side after local validation passes."
    }
  }
}
```

#### 7.6.2 Instance Data

```json
{
  "definitionUrl": "https://grants.example.gov/forms/entity-registration",
  "definitionVersion": "2025-06-01",
  "status": "in-progress",
  "data": {
    "organization_name": "Northwind Research Foundation",
    "ein": "99-0000001",
    "duns_number": "N8K4Q2R7J1M3"
  }
}
```

The EIN `99-0000001` matches the pattern `^[0-9]{2}-[0-9]{7}$`, so
local validation passes. However, the IRS database lookup determines
that this EIN does not correspond to any registered entity.

#### 7.6.3 ValidationReport — Combined Local and External Results

A processor that performs both local and external validation MUST
produce a single ValidationReport containing results from both sources:

```json
{
  "definitionUrl": "https://grants.example.gov/forms/entity-registration",
  "definitionVersion": "2025-06-01",
  "valid": false,
  "results": [
    {
      "path": "ein",
      "severity": "error",
      "code": "external-validation-failed",
      "message": "EIN 99-0000001 was not found in the IRS database. Verify the number and try again.",
      "value": "99-0000001",
      "source": "external",
      "sourceId": "x-irs-validation",
      "context": {
        "endpoint": "https://api.irs.gov/validate-ein",
        "response_code": 404,
        "checked_at": "2025-06-15T14:32:07Z"
      }
    }
  ]
}
```

**Key observations:**

1. **Local validation passed:** There is no result for the `constraint`
   bind on `ein` because the pattern check succeeded. Absence of a
   result for a constraint means the constraint is satisfied.

2. **External validation failed:** The result has `source: "external"`
   and `sourceId: "x-irs-validation"`, identifying it as originating
   from an external system rather than from bind or shape evaluation.

3. **Report is invalid:** `valid` is `false` because the external
   result has error severity. External results participate in the
   conformance determination identically to local results: error
   severity → invalid; warning or info severity → does not affect
   validity.

4. **Context metadata:** The `context` object carries diagnostic
   information from the external system. Processors SHOULD include
   sufficient context for debugging but MUST NOT include sensitive
   credentials or internal system details.

Processors MUST support external validation results being injected into
a ValidationReport after initial local validation. The combined report
MUST re-evaluate the `valid` flag considering all results regardless of
source.

***

## 8. Extension Points

Formspec is designed to be extended without modifying the core
specification. This section defines the normative requirements for
extension mechanisms. Implementors MAY use these mechanisms to support
domain-specific functionality while preserving interoperability with
conforming processors.

All extension identifiers (type names, function names, property keys,
constraint names, namespace keys) MUST be prefixed with `x-` to
guarantee no collision with identifiers introduced in future versions of
this specification. A processor encountering a non-prefixed identifier
it does not recognize MUST treat it as a specification error.

***

### 8.1 Custom Data Types, Functions, and Constraints

Custom data types, functions, and validation constraint components are
declared and published through the **Extension Registry** system (see the
Extension Registry specification). The registry provides structured
metadata including parameter signatures, base types, compatibility
information, and versioning for each extension.

Definitions that use custom extensions SHOULD reference them in the
top-level `extensions` object for discoverability. The following
general requirements apply:

1. All custom identifiers MUST be prefixed with `x-`.

2. Custom data types are declared via the item-level `extensions`
   object (e.g. `"extensions": { "x-formspec-email": true }`). The
   field's `dataType` MUST remain a core type from the table in §2;
   the registry entry's `baseType` declares which core type it
   extends. Processors that encounter an enabled extension they do
   not support MUST validate against the field's core `dataType` and
   SHOULD log an informational notice.

3. Processors that encounter a custom function or constraint they do
   not support MUST raise a clear, actionable error. Processors MUST
   NOT silently skip unsupported functions or constraints.

4. Custom functions MUST be pure (side-effect-free) with respect to
   Instance data.

5. Custom constraints MUST NOT produce false-positive validation
   results when unsupported — processors MUST fail rather than skip.

**Pinned Extension Registry Documents for Authoritative Rechecks.** When a
Definition relies on Extension Registry custom `dataType` constraints (such as
`pattern`, `maxLength`, `minimum`, or `maximum`), publishers and filing hosts
MUST pin the governing Extension Registry documents alongside the published
Definition version and pass those exact pinned documents into every
authoritative server or workflow recheck. Evaluators MUST NOT perform network
discovery to fetch Extension Registry documents during recheck. Authoritative
recheck qualification MUST parse pinned registry documents while preserving
exact decimal `minimum`/`maximum` bounds (without IEEE-754 floating-point
rounding) and MUST fail closed on malformed registry documents or entries,
duplicate extension names across the supplied registry set, unsupported
constraint keys outside `{pattern, maxLength, minimum, maximum}`, invalid
regular expressions, non-integer or negative `maxLength`, non-decimal numeric
bounds, or inverted ranges (`minimum > maximum`).

***

### 8.1.1 Concept and Vocabulary Registry Entries

In addition to the five extension categories defined in §8.1, the Extension
Registry specification defines two metadata categories — `concept` and
`vocabulary` — for publishing shared concept identity and terminology system
bindings.

**Concept entries** associate a registry name with an external concept URI
(IRI) and cross-system equivalences using SKOS relationship types (`exact`,
`broader`, `narrower`, `related`, `close`). A field's `semanticType` may
reference a concept entry by name (e.g., `"semanticType": "x-onto-ein"`),
enabling processors to resolve the entry and access its concept URI,
equivalents, and display metadata.

**Vocabulary entries** associate a registry name with a terminology system
URI, version, and optional subset filter. Vocabulary entries complement
Ontology Document vocabulary bindings (see the Ontology specification) by
providing shared, reusable terminology metadata at the registry level.

Unlike extension categories, concept and vocabulary entries MUST NOT affect
the processing model defined in §2.4. They are pure metadata consumed by
ontology-aware tooling, data science pipelines, and interoperability layers.
A processor that does not understand concept or vocabulary entries MUST
ignore them without error.

***

### 8.4 Extension Properties

Any object in a Formspec Definition, Instance, Response, or
ValidationReport MAY carry an `extensions` property containing
implementor-specific data.

```json
{
  "key": "ein",
  "type": "field",
  "dataType": "string",
  "label": "Employer Identification Number",
  "extensions": {
    "x-irs-validation": {
      "endpoint": "https://api.irs.gov/validate-ein",
      "timeout": 5000,
      "retryPolicy": {
        "maxAttempts": 3,
        "backoffMs": 1000
      }
    },
    "x-analytics": {
      "trackFocus": true,
      "trackDuration": true
    }
  }
}
```

The following requirements apply to extension properties:

1. All keys within an `extensions` object MUST be prefixed with `x-`.

2. Processors MUST ignore extension properties they do not understand.
   Unrecognized extension properties MUST NOT cause a processing error,
   warning, or behavioral change.

3. Extension properties MUST NOT alter the core semantics defined by
   this specification. Specifically:
   - An extension property MUST NOT change whether a field is
     required, relevant, readonly, or calculated.
   - An extension property MUST NOT modify the evaluation of FEL
     expressions.
   - An extension property MUST NOT affect the `valid` flag of a
     ValidationReport through core validation logic. (An extension
     MAY contribute external validation results per §7.6, but these
     are external results, not core-semantic alterations.)

4. Extension properties SHOULD be self-documenting. Each top-level
   extension key SHOULD correspond to a published extension
   specification or at minimum include a `description` property.

5. When serializing a Formspec document, processors MUST preserve
   extension properties they do not understand. A round-trip through
   a conforming processor MUST NOT strip unrecognized extensions.

***

### 8.4.1 Recognized Signing Content Extension

`Definition.extensions["x-formspec-signing-content"]` MAY contain the closed
`SigningContentCatalog` defined in the Common schema. Its format version is
`"1.0"`; `entries` maps stable simple identifiers to complete `SigningContent`
objects. Each content object includes its source reference and content version,
locale, document identifier, intent, full declaration, electronic-consent text
and control label, paper alternative, affirmation, and delegated-signing notice.
These are exact plain strings: processors MUST NOT trim, normalize code points,
interpret HTML, or substitute wording. Locale documents do not rewrite these
extension entries; each language needs its own authored content entry.

A content source reference MUST be the pinned Definition's exact `url` followed
by `#/extensions/x-formspec-signing-content/entries/<identifier>`. The identifier
MUST match `[A-Za-z][A-Za-z0-9_-]*`. A resolver MUST use the already admitted
immutable Definition matching the Response's `definitionUrl` and
`definitionVersion`, traverse own properties, validate the shared content
schema, and match the requested source reference, content version, and locale.
Locale equality is case-insensitive. A present `displayedLocale.locale` MUST
also match. Missing content or disagreement MUST refuse signing; a resolver
MUST NOT fetch a newer Definition, select a fallback language, or use host copy.
Surface configuration MAY select locale-specific source references. Qualified
Data Source delivery supplies the same resolved content to a signing widget.

`documentHash` is lowercase hexadecimal SHA-256 of UTF-8 RFC 8785 JCS of the
entire resolved `SigningContent` object, including source pins and every string.
This content hash uses no additional domain prefix and defines no new Response
canonicalization profile.

After an explicit Sign act, `Response.extensions["x-formspec-signing-content"]`
MAY retain the closed `SigningContentCommitment` defined in the Response schema.
It contains format version, the delegated service's scope-derived `issuer` URI,
unsigned saved draft ID and revision, verified actor reference, signer name,
signed-at time, accepted consent, resolved content, and
content hash. `draftVersion` records the exact unsigned revision given to the
producer and MUST NOT be rewritten when the signed Response is saved. Consent
acceptance, signer name, and signed-at time MUST NOT be asserted during a
pre-display preparation. A retry MUST retain the same logical act facts and
unchanged candidate; an intervening answer, identity, content, language, or
revision change requires a new explicit act.

The host MUST obtain the expected issuer from trusted deployment configuration
before constructing the commitment. The signing service MUST derive its issuer
from its admitted scope and require exact equality with the commitment's
`issuer` before signing. A relying party MUST independently select the expected
issuer and trusted verification keys and require exact issuer equality when
admitting either a new or a retained signed Response. It MUST NOT derive the
expected issuer from the candidate Response, replace it after signing, or
normalize either value for comparison. A missing issuer or a foreign-scope
issuer MUST fail trusted admission even when the cryptographic signature is
valid. This issuer identifies the signing service's scope; it is distinct from
the respondent-facing Issuer branding sidecar and `displayedIssuer`.

The existing whole-Response profile covers this extension. Admission MUST
independently resolve the authoritative content and verify its hash, the actor,
current owned revision, and cryptographic signature. The outer signature's
signer ID/name, signed-at time, intent, consent reference/version/acceptance and
affirmation, document ID, document hash, and hash algorithm MUST equal the
covered commitment. A service-key signature MUST be described as delegated
service-key signing; it does not prove possession of a personal signing key.

Recognition of this extension does not change core required/relevant/readonly,
calculation, or validation behavior. Application signing and Submit admission
policy remains explicit. When an upstream Prepare action (`operation: "prepare"`,
[Response Actions §6.6](../response-actions/response-actions-spec.md#66-service-requests))
saves the filing candidate for a signing ceremony, its response supplies the
committed unsigned draft identity (`draft_id`), committed unsigned revision
(`draft_version`), and canonical Response (`canonical_response`). The host MUST
bind that exact draft identity, committed revision, and canonical Response
digest (`responseHash`) into the signing ceremony's delivered `draft` input
(`{ id, version, responseHash }`) and `response` input, and MUST supply that
exact revision as the optimistic draft revision fence on Sign and Submit. Any
intervening edit or stale revision MUST be refused before signing or filing.
Sign and Submit are separate actions: Sign returns a persisted signed Response
with its committed revision; Submit uses that exact current Response and
performs its own admission checks. Widget completion feedback alone is not
evidence of persisted, verified signing.

### 8.5 Extension Namespaces

Organizations publishing multiple related extensions SHOULD use a
namespace convention to group them under a single `x-{namespace}` key.

```json
{
  "extensions": {
    "x-gov-grants": {
      "version": "2.0",
      "cfda-number": true,
      "sam-registration-required": true,
      "single-audit-threshold": 750000
    },
    "x-org-branding": {
      "version": "1.3",
      "theme": "agency-dark",
      "logoUrl": "https://example.gov/assets/logo.svg"
    }
  }
}
```

The following requirements apply to extension namespaces:

1. A namespace key MUST follow the pattern `x-{organization}-{domain}`
   or `x-{domain}` where `{organization}` and `{domain}` consist of
   lowercase ASCII letters and hyphens only.

2. Namespace objects SHOULD include a `version` property to support
   evolution of the extension independently of the Formspec
   specification version.

3. Organizations SHOULD publish a machine-readable schema for their
   extension namespace to enable validation by processors that
   support the extension.

4. Processors MUST treat the entire namespace object as opaque if
   they do not support the namespace. The requirements of §8.4
   (ignore, preserve, do not alter core semantics) apply to namespace
   objects in their entirety.

***

## 9. Lineage — What Was Borrowed and Why

Formspec is not designed in a vacuum. This section documents the
standards, specifications, and systems from which Formspec draws its
concepts, and explains the adaptations made for the JSON-native,
form-validation context. This section is informative, not normative.

Transparency of lineage serves three purposes:

1. **Intellectual honesty.** Credit where credit is due.
2. **Onboarding.** Implementors familiar with the source standards can
   map their existing knowledge to Formspec concepts.
3. **Design rationale.** Where Formspec diverges from a source, the
   reason is documented to prevent future re-litigation.

***

### 9.1 From W3C XForms (2003)

XForms is the most significant ancestor of Formspec. The core
architectural decisions — separation of model from view, reactive
dependency graphs, non-relevant pruning, and the four-phase processing
cycle — all originate in XForms.

| Concept | XForms Origin | Formspec Adaptation |
|---------|--------------|---------------------|
| Model Item Properties | `<bind>` elements with `calculate`, `constraint`, `relevant`, `required`, `readonly` attributes | Bind objects with identical property names; FEL expressions replace XPath |
| Reactive dependency graph | Topological sort of XPath dependencies with pertinent subgraph recalculation | Identical algorithm, applied to FEL field references parsed from `$fieldKey` tokens |
| Non-relevant exclusion | `relevant="false()"` causes node to be pruned from submission XML | Same semantics: non-relevant = hidden from user + excluded from Response + validation suspended |
| Repeat | `<repeat nodeset="...">` with dynamic per-item evaluation context | Repeatable groups with `[*]` path notation; `@index` and `@count` built-in accessors |
| Multiple instances | `instance('id')` function to reference secondary data sources | Named instances with `@instance('id')` in FEL; declared with schema and optional inline data |
| MVC separation | Model / View / Controller as independent architectural layers | Structure layer / Behavior layer / Presentation layer (presentation explicitly out of scope) |
| Four-phase processing cycle | Rebuild → Recalculate → Revalidate → Refresh | Rebuild → Recalculate → Revalidate → Notify (Refresh renamed; UI update is implementation-specific) |
| Submission pipeline | Select relevant nodes → prune non-relevant → validate → serialize to XML | Same pipeline; serialization target is JSON, not XML |
| Expression context scoping | Nearest ancestor binding element narrows the XPath evaluation context | Lexical scoping through item hierarchy; `$` as self-reference within constraints |

**What was NOT borrowed from XForms:**

- **XML Events.** XForms uses XML Events (DOM Level 2 Events with XML
  syntax) for action dispatching. Formspec has no event system; state
  transitions are implicit in the reactive dependency graph.
- **XPath dependency on XML namespaces and node types.** FEL operates
  on JSON values, which have no namespace axis, attribute axis, or
  mixed content.
- **The action system.** XForms defines `setvalue`, `insert`, `delete`,
  `send`, `toggle`, `setfocus`, and others. Formspec treats all
  mutations as data changes that trigger the processing cycle, not as
  imperative actions.
- **The UI control vocabulary.** XForms defines `<input>`, `<select>`,
  `<select1>`, `<trigger>`, `<output>`, etc. Formspec delegates all
  UI concerns to the presentation layer.
- **Synchronous/asynchronous submission modes.** Formspec Responses are
  data documents; transport is outside the specification's scope.

***

### 9.2 From W3C SHACL (2017)

SHACL (Shapes Constraint Language) provides the architectural model for
Formspec's validation system. The concept of "shapes" as named,
composable validation rule sets applied to a data graph is directly
borrowed.

| Concept | SHACL Origin | Formspec Adaptation |
|---------|-------------|---------------------|
| Three severity levels | `sh:Violation`, `sh:Warning`, `sh:Info` | `error`, `warning`, `info` — with a different conformance rule (see below) |
| Structured ValidationResult | `focusNode`, `resultPath`, `value`, `message`, `sourceShape`, `sourceConstraintComponent` | `path`, `severity`, `message`, `code`, `shapeId`, `value`, `context` |
| Constraint composition | `sh:and`, `sh:or`, `sh:not`, `sh:xone` | `and`, `or`, `not`, `xone` logical combinators on validation shapes |
| Shapes/data separation | Shapes graph + data graph as independent inputs | Definitions + Instances as independent documents |
| Custom constraint components | `sh:ConstraintComponent` with parameters + validators | Extension constraints with parameters + external implementation (§8.3) |
| Severity as metadata | Declared per-shape, not per-individual-constraint | Same: `severity` is a shape-level property; all results from a shape inherit its severity |

**Key divergence from SHACL:**

In SHACL, `sh:conforms` is `false` if ANY validation result exists,
regardless of severity. A shapes graph that produces only `sh:Info`
results is non-conforming. This design makes warnings and informational
messages operationally useless in systems where advisory messages are
expected — which includes virtually all form-based data collection
systems.

Formspec deliberately breaks from SHACL on this point:

> **Formspec conformance rule:** `valid` is `false` if and only if at
> least one result with `severity: "error"` exists. Results with
> `severity: "warning"` or `severity: "info"` do not affect the `valid`
> flag.

This decision was motivated by real-world requirements in grants
management, healthcare reporting, and financial compliance, where forms
routinely produce advisory warnings ("this value is unusually high") and
informational notes ("this field was auto-calculated") that must not
block submission.

***

### 9.3 From HL7 FHIR R5 / SDC (2023)

FHIR's Questionnaire and Structured Data Capture (SDC) implementation
guide represent the most mature modern form standard in production use.
Formspec borrows heavily from FHIR's identity model, response
architecture, and expression extensions.

| Concept | FHIR Origin | Formspec Adaptation |
|---------|------------|---------------------|
| Canonical URL + version + status | `Questionnaire.url`, `.version`, `.status` lifecycle model | Identical: `url` + `version` + `status` with same semantics |
| Response pinning | `QuestionnaireResponse.questionnaire` references a specific Questionnaire version | `Response.definition` uses `url\|version` format for unambiguous binding |
| `derivedFrom` | `Questionnaire.derivedFrom` for lineage tracking between form versions | Same property name and semantics |
| `linkId` | Stable item identifier bridging Questionnaire ↔ QuestionnaireResponse | `key` property on items; serves identical bridging function |
| Item taxonomy | `group` / `display` / `question` item types | `group` / `display` / `field` (renamed from `question` for clarity and generality) |
| Two-tier conditionals | `enableWhen` (simple comparison) + `enableWhenExpression` (FHIRPath) | Single tier using FEL; simple cases are just simple expressions, eliminating the need for a separate simple syntax |
| `disabledDisplay` | `hidden` / `protected` display modes for disabled items | Same property on binds; same behavioral semantics |
| Variable scoping | SDC `variable` extension with `name` + `expression` + ancestor→descendant visibility | `variables` array with `name` + `expression` + explicit `scope` property |
| `initialExpression` vs `calculatedExpression` | Once-evaluated vs continuously-evaluated expressions | `initialValue` (evaluated once at instantiation) vs `calculate` bind (continuously reactive) |
| Modular composition | `subQuestionnaire` + `$assemble` operation + `keyPrefix` | `$ref` + `keyPrefix` + assembly at publish time |
| `assembledFrom` | Metadata listing source Questionnaires after `$assemble` | Same metadata property populated after assembly |
| `versionAlgorithm` | Explicit declaration of version comparison semantics (`semver`, `integer`, `date`, etc.) | Same property with same purpose |

**What was NOT borrowed from FHIR:**

- **FHIR resource model.** Formspec documents are plain JSON, not FHIR
  resources. They do not require a FHIR server, FHIR identifier
  system, or FHIR-specific serialization.
- **FHIRPath as the expression language.** FHIRPath is tightly coupled
  to FHIR's type system and resource navigation model. FEL is designed
  for flat and nested JSON field references without FHIR dependencies.
- **`enableWhen` simple operator syntax.** FHIR provides both
  `enableWhen` (a simple `{question, operator, answer}` tuple) and
  `enableWhenExpression` (a FHIRPath string). Formspec uses only FEL
  expressions, accepting the slight verbosity increase for simple
  cases in exchange for a single, consistent conditional mechanism.
- **Answer value sets via FHIR terminology services.** Formspec's
  `choices` are inline JSON arrays. Integration with external
  terminology services is an extension concern, not a core feature.
- **The three population mechanisms.** FHIR SDC `$populate` /
  `$populatehtml` / `$populatelink` and query-driven
  `itemPopulationContext` become Definition-local instances,
  `initialValue`, `prePopulate`, and repeatable `seedFrom` (an array
  path on a named instance, not a FHIR query).

***

### 9.4 From Secondary Sources

| Concept | Source | Formspec Adaptation |
|---------|--------|---------------------|
| `${field}` reference syntax | ODK XLSForm | `$fieldKey` reference syntax — `$` prefix instead of `${}` wrapper for cleaner nesting in complex expressions |
| `.` self-reference in constraints | ODK XLSForm | `$` as self-reference within constraint expressions, unifying the reference syntax |
| PEG-parseable expression grammar | SurveyJS | FEL is designed to be parseable by a PEG (Parsing Expression Grammar) parser, ensuring unambiguous parsing without separate lexer/parser stages |
| Rich built-in operators | SurveyJS (`empty`, `contains`, `notempty`) | Built-in FEL functions: `empty()`, `contains()`, `present()`, `length()`, with a defined type signature for each |
| Expression validation API | SurveyJS (client-side expression testing) | Recommended implementation feature: processors SHOULD expose an API for validating FEL expressions at design time, prior to form deployment |
| Data/UI schema separation | JSON Forms (JSON Schema for data, UI Schema for layout) | Structure layer / Presentation layer separation; presentation explicitly out of scope to avoid under-specifying a complex domain |
| Validation modes | JSON Forms (`validateMode: "onBlur"`, `"onChange"`, etc.) | `continuous` / `deferred` / `disabled` validation modes; the mapping to UI events is an implementation concern |
| External error injection | JSON Forms / React JSON Schema Form (RJSF) `additionalErrors` | External validation results with `source` and `sourceId` properties, merged into a single ValidationReport |
| Mapping DSL for data transformation | CommonGrants (proposed) | Published as a companion specification: **Formspec Mapping DSL v1.0** (see [`mapping-spec.md`](mapping-spec.md)). Covers bidirectional transforms between Formspec Responses and external schemas (JSON, XML, CSV). |

***

### 9.5 What Is Original to Formspec

While Formspec is deliberately derivative — preferring proven concepts
over novel invention — several design elements are original
combinations or new constructs not found in the source standards.

1. **Unified expression language (FEL).** Formspec introduces a
   purpose-built expression language that is neither XPath (XForms),
   FHIRPath (FHIR), JavaScript (most web form libraries), nor a
   proprietary grammar. FEL is designed for exactly one domain — form
   logic — with an explicit type system, JSON-native value semantics,
   no host-language dependency, and guaranteed PEG-parseability. The
   language is intentionally small: it supports field references,
   arithmetic, comparison, logical operators, string functions, and
   aggregate functions. It deliberately excludes variable assignment,
   loops, closures, and side effects.

2. **Validation Shapes as first-class composable objects.** Neither
   XForms nor FHIR R5 have named, composable, reusable validation rule
   sets. XForms has per-node `constraint` attributes; FHIR has simple
   `invariant` elements. Formspec borrows SHACL's shape architecture
   — named shapes with targets, severity, and structured results —
   and applies it to form validation. This combination (SHACL shapes +
   form data model) is novel.

3. **Modified SHACL conformance semantics.** The decision that only
   error-severity results (not warnings or info) affect the `valid`
   flag is an original divergence from SHACL, motivated by operational
   requirements in real-world form systems where advisory messages are
   the norm, not the exception.

4. **Bind paths with repeat notation.** The `group[*].field` path
   syntax for binding within repeatable contexts is a JSON-native
   alternative to XPath node-set expressions. It is designed for the
   hierarchical JSON data model and provides clear semantics for
   per-instance vs. aggregate expression evaluation without requiring
   a full path language.

5. **The three-layer separation applied to JSON forms.** While XForms
   pioneered MVC separation for forms-over-XML, Formspec is the first
   specification to apply this architecture as
   Structure / Behavior / Presentation with JSON as the native data
   format and an explicitly out-of-scope presentation layer. The
   deliberate exclusion of presentation concerns is itself a design
   decision: by refusing to under-specify UI, Formspec avoids the
   trap of mandating a lowest-common-denominator widget set.

6. **Cross-instance expressions with named instances.** While XForms
   has multiple instances accessed via `instance('id')`, Formspec's
   `@instance('id')` syntax within FEL is original, as is the
   declaration model for secondary data sources that combines a
   schema definition, a source URL for runtime resolution, and inline
   fallback data for offline or testing scenarios — all in a single
   declaration.

7. **Extension namespace convention with fallback guarantees.** The
   `x-` prefix convention for custom types, functions, constraints,
   and properties, combined with the requirement that custom types
   declare a `baseType` fallback and that processors preserve
   unrecognized extensions on round-trip, provides a forward-
   compatibility contract not found in the source standards. This
   enables domain-specific extension (federal grants, clinical trials,
   financial reporting) without fragmenting the core specification.

***

*End of Part 3 — Sections 7–9.*

***

## Appendix A: Requirements Traceability

This appendix maps the motivating requirements to the specification sections
that address them. This appendix is informative.

### Field Definitions

| Req | Description | Addressed By |
|-----|-------------|--------------|
| FT-01 | Standard types (text, numeric, date, select, etc.) | §4.2.3 Field Items — `dataType` enumeration |
| FT-02 | Financial fields with currency formatting | §4.2.3 `money` dataType; §3.5.7 Money Functions; §3.4.1 decimal precision semantics |
| FT-03 | File attachment fields | §4.2.3 `attachment` dataType |
| FT-04 | Auto-calculated fields | §4.3 Bind `calculate` property; §3 FEL expression language |
| FT-05 | Pre-populated fields (editable vs locked) | §4.2.3 `prePopulate` + `initialValue` (expression-based with `=` prefix); §4.2.2.1 `seedFrom` (array path on a Definition instance); §4.3 Bind `readonly`; §4.4 Instances |
| FM-01 | Field metadata (label, description, alt labels) | §4.2.1 `label`, `description`; `labels` object for context-specific labels |
| FM-02 | Default value when excluded by conditional logic | §4.3 Bind `default` property |

### Form Logic

| Req | Description | Addressed By |
|-----|-------------|--------------|
| FL-01 | Conditional visibility | §4.3 Bind `relevant` expression |
| FL-02 | Non-relevant data exclusion | §5.6 Non-Relevant Field Handling; §2.5.4 |
| FL-03 | Repeatable sections | §4.2.2 Group Items with `repeatable`, `minRepeat`, `maxRepeat` |
| FL-04 | Cross-form field dependencies | §4.4 Named instances with cross-instance references; §3.2.3 `@instance()` |
| FL-05 | Screener/routing logic | See [Screener Specification](../screener/screener-spec.md) |

### Validation

| Req | Description | Addressed By |
|-----|-------------|--------------|
| VR-01 | Three severity levels | §5.1 Severity Levels |
| VS-01 | Field-level validation | §4.3 Bind `constraint`; §5.2 Shapes targeting individual paths |
| VS-02 | Field-group validation | §5.2 Shapes targeting group paths; §7.3 cross-row total example |
| VS-03 | Form-level validation | §5.2 Shapes targeting `#` (root); §7.1 budget total check |
| VS-04 | Cross-form validation | §3.2.3 Cross-instance references; §7.4 year-over-year example |
| VE-01 | Incremental re-evaluation | §3.6 Dependency Tracking; §2.4 Phase 2 Recalculate |
| VE-02 | Formula-based validation rules | §5.2 Shape `constraint` uses FEL; same language as `calculate` |
| VE-03 | Prior-year comparison rules | §7.4 Year-over-Year Comparison Warning example |
| VE-04 | Inline explanatory messages | §5.2 Shape `message` with `{{expression}}` interpolation |
| VE-05 | Saving never blocked by validation | §5.5 Validation Modes; deferred mode |
| VE-06 | External validation injection | §5.7 External Validation Results |
| VX-01 | Structured validation results | §5.3 Validation Result Schema |
| VX-02 | Results partitioned by severity | §5.4 ValidationReport; `valid` considers only errors |
| VX-03 | Results consumable by any system | §5.3, §5.4 — JSON results with no implementation dependency |

### Versioning & Evolution

| Req | Description | Addressed By |
|-----|-------------|--------------|
| VC-01 | Multiple versions coexisting | §6.1 Identity Model; `url` + `version` |
| VC-02 | Responses pinned to definition version | §6.4 Response Pinning |
| VC-03 | Definitions evolve without breaking responses | §6.4 Responses validated against pinned version |
| VC-04 | Form variants from common base | §6.5 Variant Derivation; `derivedFrom` |
| VC-05 | Year-over-year pre-population | §4.4 Instances with prior-year source; §7.4 example |
| VC-06 | Definition lifecycle | §6.3 Status Lifecycle (draft → active → retired) |

### Authoring & Extensibility

| Req | Description | Addressed By |
|-----|-------------|--------------|
| AD-01 | Schema-driven (definitions are data) | §1.2 Design Principles; entire spec is JSON documents |
| AD-02 | Supports visual/no-code authoring | §1.2; declarative JSON is tooling-friendly by design |
| AD-03 | Program-agnostic | §1.2; no domain-specific types in core |
| AD-04 | Extensible for domain-specific needs | §8 Extension Points (custom types, functions, constraints, properties, namespaces) |

### Presentation

| Req | Description | Addressed By |
|-----|-------------|--------------|
| PR-01 | Advisory widget selection hints | §4.2.5.1 `widgetHint` per Item type and `dataType` |
| PR-02 | Layout and spatial arrangement | §4.2.5.2 `layout` — `flow`, `columns`, `grid` |
| PR-03 | Semantic style tokens | §4.2.5.3 `styleHints` — `emphasis`, `size` |
| PR-04 | Accessibility metadata | §4.2.5.4 `accessibility` — `role`, `description`, `liveRegion` |
| PR-05 | Form-wide defaults | §4.1.1 `formPresentation` — `pageMode`, `labelPosition`, `density` |
| PR-06 | No impact on data semantics | §2.4 "Presentation Hints and Processing"; §4.2.5 normative statement |
| PR-07 | Forward compatibility for richer systems | §4.2.5.6 closed `presentation` object with explicit `x-*` extension lanes or schema-versioned additions |
