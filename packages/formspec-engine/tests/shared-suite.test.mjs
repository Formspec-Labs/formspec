/** @filedesc Shared-suite parity guard: every conformance case through FormEngine, the WASM evaluator and a recheck of the filed bytes */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJsonExact } from '@formspec-org/integrity-canonical';
import {
  legViolations,
  loadSuite,
  readJson,
  runCase,
  same,
  show,
} from '../conformance/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const suiteDir = path.join(repoRoot, 'tests', 'conformance', 'suite');
const realExamplesManifestPath = path.join(suiteDir, 'real-examples.manifest.json');
const RUNNER = 'ts';

test('shared-suite comparisons preserve exact decimal digits', () => {
  assert.equal(same(0.1234567890123, 0.1234567890124), false);
  const exact = parseJsonExact('0.1234567890123456789012345678');
  assert.equal(same(exact, parseJsonExact('0.1234567890123456789012345679')), false);
  assert.equal(same(exact, parseJsonExact('1.234567890123456789012345678e-1')), true);
  assert.equal(show({ exact }), '{"exact":0.1234567890123456789012345678}');
});

const CASES = loadSuite(suiteDir, repoRoot);

test('shared-suite real examples manifest references existing case files', () => {
  const manifest = readJson(realExamplesManifestPath);
  assert.ok(Array.isArray(manifest.caseFiles) && manifest.caseFiles.length > 0);
  for (const relName of manifest.caseFiles) {
    assert.ok(fs.existsSync(path.join(suiteDir, relName)), `missing manifest case file: ${relName}`);
  }
  for (const { file, doc } of CASES) {
    if (typeof doc.definitionPath === 'string' && doc.definitionPath.startsWith('examples/')) {
      assert.ok(manifest.caseFiles.includes(file), `${file} uses examples/ and must be listed in real-examples.manifest.json`);
    }
  }
});

test('shared-suite case ids are unique and every case cites its spec sections', () => {
  const seen = new Set();
  for (const { file, doc } of CASES) {
    assert.ok(typeof doc.id === 'string' && doc.id.length > 0, `${file}: id`);
    assert.ok(!seen.has(doc.id), `duplicate shared-suite case id: ${doc.id}`);
    seen.add(doc.id);
    assert.ok(Array.isArray(doc.specRefs) && doc.specRefs.length > 0, `${file}: specRefs`);
  }
});

for (const { file, doc } of CASES) {
  test(`shared suite: ${file}`, async () => {
    const legs = await runCase(doc, repoRoot, {
      serverRegistries: true,
      serverResolvedOptions: true,
    });
    const violations = legViolations(legs, {}, RUNNER);
    assert.deepEqual(violations, [], `${doc.id} (${RUNNER}; specRefs: ${doc.specRefs.join('; ')})\n  ${violations.join('\n  ')}`);
  });
}

test('server-leg registry and resolved-option pins clear all fs-20e3 and fs-oxsy suite cases', async () => {
  const checkedIds = new Set();
  for (const { doc } of CASES) {
    const hasRegistries = Array.isArray(doc.registryPaths) && doc.registryPaths.length > 0;
    const hasRemoteOptions =
      doc.resolvedOptions !== undefined || doc.id.startsWith('parity.remote-options-');
    if (!hasRegistries && !hasRemoteOptions) continue;
    const legs = await runCase(doc, repoRoot, {
      serverRegistries: true,
      serverResolvedOptions: true,
    });
    for (const [leg, problems] of legs) {
      assert.deepEqual(problems, [], `${doc.id} (${RUNNER} pinned leg ${leg})`);
    }
    checkedIds.add(doc.id);
  }
  assert.equal(checkedIds.size, 10);
});
