---
"@formspec-org/react": patch
---

<!-- tier: foundation -->

`import '@formspec-org/react'` works under Node ESM again. The ESM build bundled the CommonJS `sanitize-html`, whose `require("path")` threw "Dynamic require of \"path\" is not supported" on import. The package no longer uses `sanitize-html`: it renders inline markdown from an allowlist of `marked` tokens and escapes raw HTML. Links keep `http`, `https`, `mailto`, `tel` and relative addresses; any other address, protocol-relative (`//host`) included, renders as plain text.
