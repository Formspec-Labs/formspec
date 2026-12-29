---
"@formspec-org/assist": patch
"@formspec-org/engine": patch
"@formspec-org/surface-react": patch
---

<!-- tier: foundation -->

Stop `@formspec-org/assist` from pulling the 4.66 MiB authoring tools WASM by importing `deepEqual` from `@formspec-org/engine/render`, switch WASM template interpolation to `exact_json::from_str` (`serde_json >= 1.0.157` safety), harden `SurfaceSlot` `sourceSchema` rejection, and add source-entrypoint bundle isolation gates across `@formspec-org/{assist,react,surface,surface-react}`.
