---
"@formspec-org/types": patch
---

<!-- tier: kernel -->

`ValidationResult.message` no longer says a Bind can declare a `requiredMessage`. It cannot: the Definition schema refuses the property (Core Phase 3 step 1b). To replace the default "Required" text, load a Locale Document with `<key>.requiredMessage` or `<key>.errors.REQUIRED`.
