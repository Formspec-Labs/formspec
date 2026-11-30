# ADR 0073 shared fixture additions

Bundles 001–008 exercise signature admission and evidence export. Their
`manifest.toml` files use [the fixture manifest schema](manifest.schema.json).
Both WOS and Trellis conformance tests assert that discovery returns exactly
those eight IDs. Land the new bundles together with updates to both consumers.

| Bundle | Handoff input | WOS facts in append order | Trellis export |
|---|---|---|---|
| `009-workflow-initiated-attach` | `workflowInitiated` with the existing governed `caseRef` | One `wos.kernel.intake_accepted` with `caseIntent: "attachToExistingCase"`, `caseDisposition: "attachToExistingCase"`, and the existing case in `outputs` | One intake catalog row anchored to the acceptance event |
| `010-public-intake-create` | `publicIntake` without a `caseRef` | `wos.kernel.intake_accepted` with `caseIntent: "requestGovernedCaseCreation"` and `caseDisposition: "createGovernedCase"`, then `wos.kernel.case_created` for the same case and handoff | One intake catalog row anchored to both events |

Generate each bundle from a completed, domain-neutral `formspec-response.json`
and an `intake-handoff.json` that validates against
[`intake-handoff.schema.json`](../../../schemas/intake-handoff.schema.json).
Use a distinct response ID and handoff ID for each case. Bind
`responseRef`, `definitionRef` and `responseHash` to the Response. Write the
exact bytes from Integrity Canonical's Response handoff profile as
`formspec-response.json` and hash those bytes with SHA-256.

Store the WOS facts in `wos-provenance.cbor`. Each fact carries the handoff ID,
the governed case reference and the case ledger TypeID through the published
WOS record schema. Put the signed events and checkpoint in
`trellis-export.zip`. The archive's `063-intake-handoffs.cbor` is an array with
one map containing `handoff`, `response_bytes` and the 32-byte
`intake_event_hash`. Bundle 010 also requires the 32-byte
`case_created_event_hash`; omit that member from bundle 009. Pin the catalog
digest in the export manifest. Replay the WOS facts through Trellis admission,
verify the produced export offline, and keep the response-hash mismatch
refusal check.

Extend the fixture manifest schema to admit IDs 009 and 010, mark
`intake_handoff`, `formspec_response`, `wos_provenance` and `trellis_export`
as required for this pair, and record the ordered WOS event literals under an
intake-specific expected outcome. Signature receipts and posture declarations
are unnecessary for these unsigned Responses. Extend the shared harness's
manifest type and required-file checks in the same change.

Trellis append vectors 020, 021 and 022 and export vectors 008 and 007 are the
existing implementations to replay when generating the shared pair. Replace
the append test's Trellis-local reads of 020–022 with reads from bundles 009
and 010 after checking canonical payloads, event order, and export verification.
