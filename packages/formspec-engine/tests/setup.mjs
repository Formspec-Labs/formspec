/** @filedesc Test setup — initializes runtime + tools WASM before any test files run. */
import { initFormspecEngine } from '../dist/init-formspec-engine.js';
import { initFormspecEngineTools } from '../dist/init-tools.js';

await initFormspecEngine();
await initFormspecEngineTools();
