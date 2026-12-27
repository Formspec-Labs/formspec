---
"@formspec-org/types": minor
---

<!-- tier: kernel -->

`definitionFromJson(json)` types a Definition imported from a `.json` file, so hosts no longer need `as unknown as FormDefinition`. TypeScript widens `"type": "field"` in such a file to `string`, which `FormDefinition` refuses. Missing keys and wrong value types still fail to compile; use `lintDocument` to check the words inside strings.
