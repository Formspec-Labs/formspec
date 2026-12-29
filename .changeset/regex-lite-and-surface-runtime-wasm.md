---
"@formspec-org/engine": patch
"@formspec-org/core": patch
"@formspec-org/surface-react": patch
---

<!-- tier: foundation -->

Replace the browser `RegExp` host bridge in runtime WASM with linear-time `regex-lite` across native and WebAssembly (ReDoS-safe, identical ASCII `\d`/`\w` semantics, +17.6 KiB gzip), rewrite the `x-formspec-ssn` registry pattern without lookahead, and remove the dead `fel-tools` dynamic import in `SurfaceSlot` so `@formspec-org/surface-react` and `@formspec-org/surface-react/core` bundles no longer emit the 4.66 MiB tools WASM.
