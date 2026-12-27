---
"@formspec-org/engine": minor
"@formspec-org/webcomponent": minor
"@formspec-org/surface-react": patch
---

<!-- tier: foundation -->

A site that only shows forms no longer ships the tools WebAssembly (4.65 MB, 1.50 MB gzip). Vite emits a `.wasm` file for every module it reaches, so the `import()` inside `initFormspecEngineTools` was enough to add it to the build. `@formspec-org/engine/init-formspec-engine` now reaches the runtime WebAssembly alone, and `@formspec-org/webcomponent` imports from `@formspec-org/engine/render` instead of the package root.

Breaking: `initFormspecEngineTools`, `isFormspecEngineToolsInitialized` and `loadProjectionLinter` are no longer exported from `@formspec-org/engine/init-formspec-engine`. Import them from `@formspec-org/engine/fel-tools` or `@formspec-org/engine`.
