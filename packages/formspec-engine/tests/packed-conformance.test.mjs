/** @filedesc The packed engine runs `formspec-conformance` outside the repository, with no sibling `schemas/`. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The directory Node resolves a dependency to, workspace link or installed copy. */
function installedDir(name) {
  const paths = createRequire(path.join(pkgDir, 'package.json')).resolve.paths(name);
  const dir = paths.map((base) => path.join(base, name)).find((candidate) => fs.existsSync(candidate));
  assert.ok(dir, `${name} is not installed`);
  return fs.realpathSync(dir);
}

test('the packed formspec-conformance command validates and runs a suite', () => {
  const work = fs.mkdtempSync(path.join(tmpdir(), 'formspec-packed-conformance-'));
  try {
    const [{ filename }] = JSON.parse(execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', work], { cwd: pkgDir, encoding: 'utf8' }));
    const modules = path.join(work, 'node_modules');
    const installed = path.join(modules, '@formspec-org', 'engine');
    fs.mkdirSync(installed, { recursive: true });
    execFileSync('tar', ['-xzf', path.join(work, filename), '--strip-components=1', '-C', installed]);
    const { dependencies } = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8'));
    for (const name of Object.keys(dependencies)) {
      const link = path.join(modules, name);
      fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.symlinkSync(installedDir(name), link, 'junction');
    }
    fs.writeFileSync(path.join(work, 'form.json'), JSON.stringify({
      $formspec: '1.0', url: 'urn:example:packed', version: '1.0.0', status: 'draft', title: 'Packed',
      items: [{ key: 'name', type: 'field', dataType: 'string', label: 'Name' }],
      binds: [{ path: 'name', required: 'true' }],
    }));
    fs.writeFileSync(path.join(work, 'suite.json'), JSON.stringify({
      defaults: { kind: 'ENGINE_PROCESSING', definitionPath: 'form.json', origin: 'saved', mode: 'continuous', specRefs: ['Core §4.3'] },
      cases: [{ id: 'required', inputData: {}, expected: { present: [{ path: 'name', code: 'REQUIRED', count: 1 }] } }],
    }));
    const report = JSON.parse(execFileSync(process.execPath,
      [path.join(installed, 'conformance', 'cli.mjs'), 'run', '--root', work, '--suite', 'suite.json'], { encoding: 'utf8' }));
    assert.equal(report.ok, true, JSON.stringify(report.cases, null, 2));
    assert.equal(report.passedCases, 1);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});
