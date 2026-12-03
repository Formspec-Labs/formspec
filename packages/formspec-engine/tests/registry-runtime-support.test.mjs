/** @filedesc Registry 1.1 runtime support: built-ins, custom constraint evaluators, fail-closed checks, and resolveVocabulary. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FormEngine, resolveVocabulary } from '../dist/index.js';
import { wasmEvaluateDefinition } from '../dist/wasm-bridge-runtime.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const registryPath = resolve(__dirname, '../../../registries/formspec-common.registry.json');
const commonRegistry = JSON.parse(readFileSync(registryPath, 'utf-8'));

function findCommonEntry(name) {
  const entry = commonRegistry.entries.find((e) => e.name === name);
  if (!entry) throw new Error(`Missing common registry entry: ${name}`);
  return entry;
}

test('built-in registry extensions x-formspec-luhn, age, mask, plural-category work in FormEngine', () => {
  const registryEntries = [
    findCommonEntry('x-formspec-luhn'),
    findCommonEntry('x-formspec-age'),
    findCommonEntry('x-formspec-mask'),
    findCommonEntry('x-formspec-plural-category'),
  ];

  const engine = new FormEngine(
    {
      $formspec: '1.0',
      url: 'urn:test:registry-builtins',
      version: '1.0.0',
      title: 'Built-ins',
      items: [
        { key: 'card', type: 'field', dataType: 'string', extensions: { 'x-formspec-luhn': true } },
        { key: 'dob', type: 'field', dataType: 'date' },
        { key: 'ssn', type: 'field', dataType: 'string' },
        { key: 'n', type: 'field', dataType: 'integer' },
        { key: 'age', type: 'field', dataType: 'integer' },
        { key: 'masked', type: 'field', dataType: 'string' },
        { key: 'pluralDefault', type: 'field', dataType: 'string' },
        { key: 'pluralPolish', type: 'field', dataType: 'string' },
      ],
      binds: [
        { path: 'age', calculate: 'x_formspec_age($dob)' },
        { path: 'masked', calculate: "x_formspec_mask($ssn, 4, '#')" },
        { path: 'pluralDefault', calculate: 'x_formspec_plural_category($n)' },
        { path: 'pluralPolish', calculate: "x_formspec_plural_category($n, 'pl')" },
      ],
    },
    {
      registryEntries,
      runtimeContext: {
        now: '2026-06-15T12:00:00Z',
        locale: 'en-US',
      },
      responseData: {
        card: '4111111111111111',
        dob: '2000-06-15',
        ssn: '123456789',
        n: 3,
      },
    },
  );

  assert.equal(engine.signals.age.value, 26);
  assert.equal(engine.signals.masked.value, '#####6789');
  assert.equal(engine.signals.pluralDefault.value, 'other');
  assert.equal(engine.signals.pluralPolish.value, 'few');
  assert.equal(engine.getValidationReport({ profile: 'live' }).valid, true);

  engine.setValue('card', '4111111111111112');
  const invalidReport = engine.getValidationReport({ profile: 'live' });
  assert.equal(invalidReport.valid, false);
  assert.ok(
    invalidReport.results.some((r) => r.path === 'card' && r.code === 'CONSTRAINT_FAILED'),
    JSON.stringify(invalidReport.results),
  );
  engine.dispose();
});

test('custom extensionConstraints receive config objects, support dynamic registration, and fail closed on throw', () => {
  const customMin = {
    name: 'x-org-min',
    category: 'constraint',
    status: 'stable',
    parameters: [{ name: 'value', type: 'integer' }],
  };
  const customThrow = {
    name: 'x-org-boom',
    category: 'constraint',
    status: 'stable',
    parameters: [{ name: 'value', type: 'string' }],
  };
  const customLater = {
    name: 'x-org-later',
    category: 'constraint',
    status: 'stable',
    parameters: [{ name: 'value', type: 'string' }],
  };

  let capturedPath;
  let capturedConfig;
  const engine = new FormEngine(
    {
      $formspec: '1.0',
      url: 'urn:test:custom-constraints',
      version: '1.0.0',
      title: 'Custom Constraints',
      items: [
        { key: 'amount', type: 'field', dataType: 'integer', extensions: { 'x-org-min': { min: 100 } } },
        { key: 'unstable', type: 'field', dataType: 'string', extensions: { 'x-org-boom': true } },
        { key: 'later', type: 'field', dataType: 'string', extensions: { 'x-org-later': true } },
      ],
    },
    {
      registryEntries: [customMin, customThrow, customLater],
      extensionConstraints: {
        'x-org-min': (value, config, itemPath) => {
          capturedConfig = config;
          capturedPath = itemPath;
          const min = Number(config?.min ?? 0);
          return typeof value === 'number' && value >= min
            ? true
            : { valid: false, message: `Must be at least ${min}` };
        },
        'x-org-boom': {
          evaluate: () => {
            throw new Error('evaluator exploded');
          },
        },
      },
      responseData: {
        amount: 50,
        unstable: 'trigger',
        later: 'pending',
      },
    },
  );

  assert.equal(capturedPath, 'amount');
  assert.deepEqual(capturedConfig, { min: 100 });

  const initial = engine.getValidationReport({ profile: 'live' });
  assert.ok(initial.results.some((r) => r.path === 'amount' && r.code === 'CONSTRAINT_FAILED' && r.message === 'Must be at least 100'));
  assert.ok(initial.results.some((r) => r.path === 'unstable' && r.code === 'CONSTRAINT_FAILED' && r.message.includes('evaluator exploded')));
  assert.ok(initial.results.some((r) => r.path === 'later' && r.code === 'UNSUPPORTED_EXTENSION'));
  const diagSnapshot = engine.getDiagnosticsSnapshot();
  assert.ok(
    diagSnapshot.evaluationDiagnostics.some((d) => d.path === 'unstable' && d.code === 'EXTENSION_CONSTRAINT_ERROR'),
    JSON.stringify(diagSnapshot.evaluationDiagnostics),
  );

  // Dynamically registering x-org-later replaces UNSUPPORTED_EXTENSION cleanly.
  engine.registerExtensionConstraint('x-org-later', (value) => value === 'ready');
  let afterReg = engine.getValidationReport({ profile: 'live' });
  assert.ok(afterReg.results.some((r) => r.path === 'later' && r.code === 'CONSTRAINT_FAILED'));

  engine.setValue('later', 'ready');
  afterReg = engine.getValidationReport({ profile: 'live' });
  assert.ok(!afterReg.results.some((r) => r.path === 'later'));
  engine.dispose();
});

test('vocabulary and concept item extensions do not fail validation while unsupported constraints fail even when empty', () => {
  const entries = [
    { name: 'x-org-vocab', category: 'vocabulary', status: 'stable', vocabularySystem: 'urn:example:vocab' },
    { name: 'x-org-concept', category: 'concept', status: 'stable', conceptUri: 'urn:example:concept' },
    { name: 'x-org-unsupported', category: 'constraint', status: 'stable', parameters: [{ name: 'v', type: 'string' }] },
  ];
  const engine = new FormEngine(
    {
      $formspec: '1.0',
      url: 'urn:test:noninterference',
      version: '1.0.0',
      title: 'Noninterference',
      items: [
        { key: 'vField', type: 'field', dataType: 'string', extensions: { 'x-org-vocab': true } },
        { key: 'cField', type: 'field', dataType: 'string', extensions: { 'x-org-concept': true } },
        { key: 'uField', type: 'field', dataType: 'string', extensions: { 'x-org-unsupported': true } },
      ],
    },
    { registryEntries: entries },
  );

  const report = engine.getValidationReport({ profile: 'live' });
  assert.deepEqual(
    report.results.map((r) => [r.path, r.code]),
    [['uField', 'UNSUPPORTED_EXTENSION']],
  );
  engine.dispose();
});

test('resolveVocabulary merges ontology overrides over registry defaults and refuses multi-registry collisions', () => {
  const regA = {
    $formspec: '1.0',
    kind: 'registry',
    url: 'urn:test:reg-a',
    version: '1.0.0',
    status: 'active',
    published: '2026-01-01T00:00:00Z',
    publisher: { name: 'Org A' },
    entries: [{
      name: 'x-org-naics',
      category: 'vocabulary',
      version: '1.0.0',
      status: 'stable',
      description: 'NAICS codes',
      vocabularySystem: 'urn:naics:2022',
      vocabularyVersion: '2022',
      filter: { ancestor: '54', maxDepth: 2 },
      metadata: { displayName: 'NAICS' },
    }],
  };

  const merged = resolveVocabulary([regA], 'urn:naics:2022', '2024', { include: ['541511'] });
  assert.deepEqual(merged, {
    system: 'urn:naics:2022',
    version: '2024',
    filter: { include: ['541511'] },
    registryEntry: 'x-org-naics',
    metadata: { displayName: 'NAICS' },
  });

  const regB = {
    $formspec: '1.0',
    kind: 'registry',
    url: 'urn:test:reg-b',
    version: '1.0.0',
    status: 'active',
    published: '2026-01-01T00:00:00Z',
    publisher: { name: 'Org B' },
    entries: [{
      name: 'x-org-naics-dup',
      category: 'vocabulary',
      version: '1.0.0',
      status: 'stable',
      description: 'Duplicate NAICS',
      vocabularySystem: 'urn:naics:2022',
    }],
  };

  assert.throws(
    () => resolveVocabulary([regA, regB], 'urn:naics:2022'),
    /multiple|Ambiguous/i,
  );
});

test('FormEngine ad-hoc helpers (compileExpression, getDerivationTree, interpolate) support registry built-ins', () => {
  const registryEntries = [
    findCommonEntry('x-formspec-age'),
    findCommonEntry('x-formspec-mask'),
    findCommonEntry('x-formspec-plural-category'),
  ];
  const engine = new FormEngine(
    {
      $formspec: '1.0',
      url: 'urn:test:adhoc-builtins',
      version: '1.0.0',
      title: 'Ad-hoc helpers',
      items: [
        { key: 'dob', type: 'field', dataType: 'date' },
        { key: 'ssn', type: 'field', dataType: 'string', label: 'Last 4: {{x_formspec_mask($ssn, 4)}}' },
        { key: 'age', type: 'field', dataType: 'integer' },
      ],
      binds: [
        { path: 'age', calculate: 'x_formspec_age($dob)' },
      ],
    },
    {
      registryEntries,
      runtimeContext: {
        now: '2026-06-15T12:00:00Z',
        locale: 'pl',
      },
      responseData: {
        dob: '2000-06-15',
        ssn: '123456789',
      },
    },
  );

  const computedAge = engine.compileExpression('x_formspec_age($dob)');
  assert.equal(computedAge(), 26);

  const computedPlural = engine.compileExpression('x_formspec_plural_category(3)');
  assert.equal(computedPlural(), 'few');

  const derivation = engine.getDerivationTree('age');
  assert.ok(derivation.length > 0, 'Expected non-empty derivation trace for age calculation');

  const ssnVm = engine.getFieldVM('ssn');
  assert.equal(ssnVm.label.value, 'Last 4: *****6789');
  assert.equal(ssnVm.interpolate('Mask: {{x_formspec_mask($ssn, 4)}}'), 'Mask: *****6789');
  engine.dispose();
});

test('throwing or non-boolean supports() on WASM ExtensionConstraintHost fails closed even on empty values', () => {
  const def = {
    $formspec: '1.0',
    url: 'urn:test:throwing-supports',
    version: '1.0.0',
    title: 'Throwing supports',
    items: [
      { key: 'emptyField', type: 'field', dataType: 'string', extensions: { 'x-org-check': true } },
      { key: 'filledField', type: 'field', dataType: 'string', extensions: { 'x-org-check': true } },
    ],
  };
  const registryDocuments = [{
    entries: [{ name: 'x-org-check', category: 'constraint', status: 'stable', parameters: [{ name: 'v', type: 'string' }] }],
  }];

  const throwingHost = {
    supports(name) {
      throw new Error(`supports boom on ${name}`);
    },
    evaluate() {
      return JSON.stringify({ status: 'pass' });
    },
  };

  const resThrown = wasmEvaluateDefinition(
    def,
    { filledField: 'abc' },
    { nowIso: '2026-06-15T00:00:00Z', registryDocuments },
    undefined,
    throwingHost,
  );
  for (const path of ['emptyField', 'filledField']) {
    assert.ok(
      resThrown.validations.some((v) => v.path === path && v.code === 'CONSTRAINT_FAILED' && v.message.includes('supports boom on x-org-check')),
      JSON.stringify(resThrown.validations),
    );
    assert.ok(
      resThrown.diagnostics.some((d) => d.path === path && d.code === 'EXTENSION_CONSTRAINT_ERROR' && d.message.includes('supports boom on x-org-check')),
      JSON.stringify(resThrown.diagnostics),
    );
  }

  const nonBoolHost = {
    supports() {
      return 'yes';
    },
    evaluate() {
      return JSON.stringify({ status: 'pass' });
    },
  };
  const resNonBool = wasmEvaluateDefinition(
    def,
    { filledField: 'abc' },
    { nowIso: '2026-06-15T00:00:00Z', registryDocuments },
    undefined,
    nonBoolHost,
  );
  assert.ok(
    resNonBool.validations.some((v) => v.path === 'emptyField' && v.code === 'CONSTRAINT_FAILED' && v.message.includes('must return a boolean')),
    JSON.stringify(resNonBool.validations),
  );
});
