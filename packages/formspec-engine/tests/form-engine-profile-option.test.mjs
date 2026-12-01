/** @filedesc FormEngine accepts ValidationProfile vocabulary at the validation API boundary. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FormEngine, evaluateDefinition, preactReactiveRuntime } from '../dist/index.js';
import { definitionHasWarningExplanations } from '../dist/engine/warning-explanations.js';
import { buildFormspecResponseEnvelope } from '../dist/engine/response-assembly.js';

function buildDefinition() {
  return {
    $formspec: '1.0',
    url: 'http://example.org/profile-test',
    version: '1.0.0',
    title: 'Validation Profile Test',
    items: [
      { key: 'liveOk', type: 'field', dataType: 'boolean', label: 'Live', initialValue: false },
      { key: 'submitOk', type: 'field', dataType: 'boolean', label: 'Submit', initialValue: false },
      { key: 'demandOk', type: 'field', dataType: 'boolean', label: 'Demand', initialValue: false },
    ],
    shapes: [
      {
        id: 'liveCheck',
        target: '#',
        timing: 'continuous',
        constraint: 'liveOk == true',
        message: 'Live check failed',
      },
      {
        id: 'submitCheck',
        target: '#',
        timing: 'submit',
        constraint: 'submitOk == true',
        message: 'Submit check failed',
      },
      {
        id: 'demandCheck',
        target: '#',
        timing: 'demand',
        constraint: 'demandOk == true',
        message: 'Demand check failed',
      },
    ],
  };
}

function shapeIds(report) {
  return report.results.map((result) => result.shapeId).filter(Boolean).sort();
}

function openFormWithHiddenCalculationInput() {
  const definition = {
    ...buildDefinition(),
    items: [
      { key: 'show', type: 'field', dataType: 'boolean' },
      { key: 'x', type: 'field', dataType: 'integer' },
      { key: 'c', type: 'field', dataType: 'integer' },
      { key: 'y', type: 'field', dataType: 'integer' },
    ],
    binds: [
      { path: 'x', relevant: '$show' },
      { path: 'c', calculate: '$x + 1' },
      { path: 'y', constraint: '$ = $c', constraintMessage: 'y must equal c' },
    ],
    shapes: [],
  };
  return new FormEngine(definition, {
    savedResponseData: { show: false, x: 5, y: 6 },
    runtimeContext: { now: '2026-11-18T12:00:00Z' },
  });
}

test('profile=on-submit recomputes constraints after hidden inputs are removed', () => {
  const engine = openFormWithHiddenCalculationInput();

  assert.equal(engine.getValidationReport().valid, true);
  const report = engine.getValidationReport({ profile: 'on-submit' });
  assert.equal(report.valid, false);
  assert.deepEqual(report.results.map(({ path, code }) => [path, code]), [
    ['y', 'CONSTRAINT_FAILED'],
    ['#', 'EXPLANATION_REQUIRED'],
  ]);
  assert.equal(engine.getValidationReport().valid, true);
  assert.deepEqual(engine.getDraftSnapshot().data, { show: false, x: 5, y: 6 });

  const valid = preactReactiveRuntime.computed(() => engine.getValidationReport({ profile: 'on-submit' }).valid);
  assert.equal(valid.value, false);
  engine.setValue('show', true);
  assert.equal(valid.value, true);
});

test('the submit snapshot and getResponse agree with a fresh recheck of the filed data', () => {
  const engine = openFormWithHiddenCalculationInput();
  const snapshot = engine.getResponseSnapshot({ profile: 'on-submit' });
  const response = engine.getResponse({ profile: 'on-submit' });
  const recheck = evaluateDefinition(engine.definition, response.data, { trigger: 'submit' });

  assert.deepEqual(response.data, { show: false, c: null, y: 6 });
  assert.deepEqual(response.data, recheck.data);
  assert.deepEqual(response, snapshot.response);
  assert.deepEqual(snapshot.validationReport, engine.getValidationReport({ profile: 'on-submit' }));
  assert.equal(response.status, 'in-progress');
  assert.equal(snapshot.validationReport.valid, false);
  assert.deepEqual(
    response.validationResults.filter(({ code }) => code !== 'EXPLANATION_REQUIRED').map(({ path, code }) => [path, code]),
    recheck.validations.map(({ path, code }) => [path, code]),
  );
  assert.equal(response.validationResults.some(({ path, code }) => path === '#' && code === 'EXPLANATION_REQUIRED'), true);
});

test('a draft Response keeps its own data even when its report settles cascading relevance', () => {
  const engine = new FormEngine({
    ...buildDefinition(),
    items: ['x', 'y', 'z'].map(key => ({ key, type: 'field', dataType: 'integer' })),
    binds: [
      { path: 'x', relevant: 'false' },
      { path: 'y', relevant: '$x = 5' },
      { path: 'z', relevant: '$y = 6', constraint: 'false' },
    ],
    shapes: [],
  }, { savedResponseData: { x: 5, y: 6, z: 7 } });

  assert.equal(engine.getValidationReport().valid, false);
  const { response, validationReport } = engine.getResponseSnapshot({ profile: 'off' }, 'on-submit');
  // The action validates for submit but persists a draft using the Response profile.
  assert.deepEqual(response.data, { y: 6, z: 7 });
  assert.deepEqual(engine.getResponse({ profile: 'on-submit' }).data, {});
  assert.equal(validationReport.valid, false);
  assert.deepEqual(validationReport.results.map(({ path, code }) => [path, code]), [
    ['#', 'EXPLANATION_REQUIRED'],
  ]);
  assert.equal(engine.acknowledge('HIDDEN_ANSWERS_OMITTED'), true);
  assert.equal(engine.getValidationReport({ profile: 'on-submit' }).valid, true);
  assert.equal(response.status, 'in-progress');
  assert.equal(Object.hasOwn(response, 'validationResults'), false);
  assert.deepEqual(engine.getDraftSnapshot().data, { x: 5, y: 6, z: 7 });
});

test('submit keeps an answer that becomes relevant at the new filing time', () => {
  let days = 18;
  let reads = 0;
  const engine = new FormEngine({
    ...buildDefinition(),
    items: [{ key: 'x', type: 'field', dataType: 'integer' }],
    binds: [{ path: 'x', relevant: 'day(today()) = 19' }],
    shapes: [],
  }, {
    savedResponseData: { x: 5 },
    runtimeContext: { now: () => { reads += 1; return `2026-11-${days}T12:00:00Z`; } },
  });

  assert.deepEqual(engine.getResponse({ profile: 'live' }).data, {});
  days = 19;
  const before = reads;
  const snapshot = engine.getResponseSnapshot({ profile: 'on-submit' });
  assert.deepEqual(snapshot.response.data, { x: 5 });
  assert.equal(reads - before, 1);
});

test('submit can settle a relevance chain longer than 100 fields', () => {
  const keys = Array.from({ length: 102 }, (_, index) => `field${index}`);
  const engine = new FormEngine({
    ...buildDefinition(),
    items: keys.map(key => ({ key, type: 'field', dataType: 'integer' })),
    binds: keys.map((path, index) => ({ path, relevant: index === 0 ? 'false' : `$${keys[index - 1]} = 1` })),
    shapes: [],
  }, { savedResponseData: Object.fromEntries(keys.map(key => [key, 1])) });

  assert.deepEqual(engine.getResponse({ profile: 'on-submit' }).data, {});
});

test('profile=live produces the continuous report', () => {
  const engine = new FormEngine(buildDefinition());
  const report = engine.getValidationReport({ profile: 'live' });

  assert.deepEqual(shapeIds(report), ['liveCheck']);
});

test('profile=on-submit includes continuous and submit-timing shapes', () => {
  const engine = new FormEngine(buildDefinition());
  const report = engine.getValidationReport({ profile: 'on-submit' });

  assert.deepEqual(shapeIds(report), ['liveCheck', 'submitCheck']);
});

test('profile=on-demand produces only demand-timing shape findings', () => {
  const engine = new FormEngine(buildDefinition());
  const report = engine.getValidationReport({ profile: 'on-demand' });

  assert.deepEqual(shapeIds(report), ['demandCheck']);
});

test('profile=off produces no ValidationReport', () => {
  const engine = new FormEngine(buildDefinition());

  assert.equal(engine.getValidationReport({ profile: 'off' }), null);
  assert.equal(engine.getDiagnosticsSnapshot({ profile: 'off' }).validation, null);
});

test('getResponse omits validationResults when profile=off', () => {
  const engine = new FormEngine(buildDefinition());
  const response = engine.getResponse({ profile: 'off' });

  assert.equal(response.status, 'in-progress');
  assert.equal(Object.prototype.hasOwnProperty.call(response, 'validationResults'), false);
});

test('only profile=on-submit can complete a response snapshot', () => {
  const engine = new FormEngine(buildDefinition());
  engine.setValue('liveOk', true);
  engine.setValue('submitOk', true);
  engine.setValue('demandOk', true);

  assert.equal(engine.getValidationReport({ profile: 'live' }).valid, true);
  assert.equal(engine.getValidationReport({ profile: 'on-demand' }).valid, true);
  assert.equal(engine.getValidationReport({ profile: 'on-submit' }).valid, true);
  assert.equal(engine.getResponse({ profile: 'live' }).status, 'in-progress');
  assert.equal(engine.getResponse({ profile: 'on-demand' }).status, 'in-progress');
  assert.equal(engine.getResponse({ profile: 'on-submit' }).status, 'completed');
});

test('removed mode option is rejected at runtime', () => {
  const engine = new FormEngine(buildDefinition());

  assert.throws(
    () => engine.getValidationReport({ mode: 'continuous' }),
    /mode.*removed.*profile/i,
  );
  assert.throws(
    () => engine.getResponse({ mode: 'submit' }),
    /mode.*removed.*profile/i,
  );
});

test('unknown validation report options are rejected at runtime', () => {
  const engine = new FormEngine(buildDefinition());

  assert.throws(
    () => engine.getValidationReport({ timing: 'continuous' }),
    /unknown validation option.*timing/i,
  );
  assert.throws(
    () => engine.getDiagnosticsSnapshot({ timing: 'continuous' }),
    /unknown validation option.*timing/i,
  );
});

test('on-demand reports a Definition refusal before Shape timing applies', () => {
  for (const [bind, code] of [
    [{ calculate: '1 +' }, 'SYNTAX_ERROR'],
    [{ constraint: '1 +' }, 'SYNTAX_ERROR'],
    [{ calculate: 'date(2027, 10, 1)' }, 'ARITY_MISMATCH'],
  ]) {
    const definition = buildDefinition();
    definition.binds = [{ path: 'liveOk', ...bind }];
    const engine = new FormEngine(definition);
    for (const report of [
      engine.getValidationReport({ profile: 'on-demand' }),
      engine.getResponseSnapshot({ profile: 'on-demand' }).validationReport,
    ]) {
      assert.equal(report.valid, false);
      assert.deepEqual(report.results.map(finding => finding.code), [code]);
    }
  }
});

test('on-demand preserves a subject refusal in the report and refuses the Response snapshot', () => {
  const type = 'urn:test:filing-unit';
  const definition = {
    ...buildDefinition(),
    subject: { type, keys: { id: { dataType: 'integer' } } },
    shapes: [],
  };
  const engine = new FormEngine(definition, {
    savedResponseData: {},
    responseSubject: { id: 'unit', type, keys: { id: 'wrong type' } },
  });
  const options = { profile: 'on-demand' };
  const report = engine.getValidationReport(options);
  assert.equal(report.valid, false);
  assert.deepEqual(report.results.map(({ path, code }) => [path, code]), [
    ['#subjectKeys.id', 'TYPE_MISMATCH'],
  ]);
  // A refused subject has no Core id, so its Response would be schema-invalid (fs-aght review).
  assert.throws(() => engine.getResponseSnapshot(options),
    /^Error: Response subject refused: #subjectKeys\.id: Subject key must be an integer$/);
});

test('on-demand preserves a decimal range refusal on create and resume', () => {
  const definition = {
    ...buildDefinition(),
    items: [{ key: 'amount', type: 'field', dataType: 'decimal' }],
    shapes: [],
  };
  for (const dataOption of ['responseData', 'savedResponseData']) {
    const engine = new FormEngine(definition, { [dataOption]: { amount: 1e30 } });
    const options = { profile: 'on-demand' };
    const report = engine.getValidationReport(options);
    assert.equal(report.valid, false);
    assert.deepEqual(report.results.map(({ path, code }) => [path, code]), [
      ['amount', 'TYPE_MISMATCH'],
    ]);
    assert.deepEqual(engine.getResponseSnapshot(options).response.validationResults, report.results);
    engine.dispose();
  }
});

test('on-demand preserves a flat and nested conflict in a saved Response', () => {
  const definition = {
    ...buildDefinition(),
    items: [{ key: 'group', type: 'group', children: [
      { key: 'amount', type: 'field', dataType: 'integer' },
    ] }],
    shapes: [],
  };
  const options = { profile: 'on-demand' };
  for (const dataOption of ['responseData', 'savedResponseData']) {
    const engine = new FormEngine(definition, {
      [dataOption]: { 'group.amount': 1, group: { amount: 2 } },
    });
    engine.clearExternalValidation();
    const report = engine.getValidationReport(options);
    assert.equal(report.valid, false);
    assert.deepEqual(report.results.map(({ path, code }) => [path, code]), [
      ['group.amount', 'TYPE_MISMATCH'],
    ]);
    assert.deepEqual(engine.getResponseSnapshot(options).response.validationResults, report.results);
    engine.loadResponseData({ group: { amount: 3 } });
    assert.equal(engine.getValidationReport(options).valid, true);
    assert.deepEqual(engine.getResponseSnapshot(options).response.data, { group: { amount: 3 } });
    engine.dispose();
  }
});

test('subject-declaring Definitions require a matching filing-unit identity before completion (fs-6l3i)', () => {
  const type = 'urn:test:filing-unit';
  const baseDef = { ...buildDefinition(), shapes: [] };

  // Keyed unit without constructor responseSubject refuses completion & rejects late unkeyed subject.
  const keyedDef = { ...baseDef, subject: { type, keys: { org: { dataType: 'string' } } } };
  const missingKeyed = new FormEngine(keyedDef);
  try {
    const submitReport = missingKeyed.getValidationReport({ profile: 'on-submit' });
    assert.equal(submitReport.valid, false);
    assert.equal(submitReport.results[0].path, '#subjectType');
    assert.throws(() => missingKeyed.getResponse({ profile: 'on-submit' }), /Response subject refused/);
    assert.throws(() => missingKeyed.getResponseSnapshot({ profile: 'on-submit' }), /Response subject refused/);
    assert.throws(
      () => missingKeyed.getResponse({ profile: 'on-submit', subject: { id: 'late-host', type } }),
      /Supply subject identity through the responseSubject constructor option/,
    );
  } finally {
    missingKeyed.dispose();
  }

  // Valid keyed unit completes cleanly.
  const validKeyed = new FormEngine(keyedDef, { responseSubject: { type, keys: { org: 'org-1' } } });
  try {
    const completed = validKeyed.getResponse({ profile: 'on-submit' });
    assert.equal(completed.status, 'completed');
    assert.equal(completed.subject?.type, type);
    assert.deepEqual(completed.subject?.keys, { org: 'org-1' });
    assert.match(completed.subject?.id ?? '', /^[0-9a-f]{64}$/);
  } finally {
    validKeyed.dispose();
  }

  // Per-scope singleton: absent responseSubject fails; matching `{ type, keys: {} }` completes cleanly.
  const singletonDef = { ...baseDef, subject: { type, keys: {} } };
  const missingSingleton = new FormEngine(singletonDef);
  try {
    assert.equal(missingSingleton.getValidationReport({ profile: 'on-submit' }).valid, false);
    assert.throws(() => missingSingleton.getResponse({ profile: 'on-submit' }), /Response subject refused/);
  } finally {
    missingSingleton.dispose();
  }
  const validSingleton = new FormEngine(singletonDef, { responseSubject: { type, keys: {} } });
  try {
    const completed = validSingleton.getResponse({ profile: 'on-submit' });
    assert.equal(completed.status, 'completed');
    assert.equal(completed.subject?.type, type);
    assert.deepEqual(completed.subject?.keys, {});
    assert.match(completed.subject?.id ?? '', /^[0-9a-f]{64}$/);
  } finally {
    validSingleton.dispose();
  }

  // Subjectless Definition preserves existing behavior.
  const subjectless = new FormEngine(baseDef);
  try {
    assert.equal(subjectless.getResponse({ profile: 'on-submit' }).status, 'completed');
  } finally {
    subjectless.dispose();
  }

  // responseSubject with type but missing keys refuses Submit on keyed Definition.
  const missingKeysEngine = new FormEngine(keyedDef, { responseSubject: { type } });
  try {
    assert.equal(missingKeysEngine.getValidationReport({ profile: 'on-submit' }).valid, false);
    assert.throws(() => missingKeysEngine.getResponse({ profile: 'on-submit' }), /Response subject refused/);
  } finally {
    missingKeysEngine.dispose();
  }

  // buildFormspecResponseEnvelope defense-in-depth rejects array keys and mismatched subject.type.
  const arrayKeysResp = buildFormspecResponseEnvelope({
    definition: keyedDef,
    data: { liveOk: false, submitOk: false, demandOk: false },
    report: { valid: true, results: [] },
    completionEligible: true,
    timestamp: '2026-01-01T00:00:00Z',
    subject: { id: 'id-1', type, keys: [] },
  });
  assert.equal(arrayKeysResp.status, 'in-progress');

  const wrongTypeResp = buildFormspecResponseEnvelope({
    definition: keyedDef,
    data: { liveOk: false, submitOk: false, demandOk: false },
    report: { valid: true, results: [] },
    completionEligible: true,
    timestamp: '2026-01-01T00:00:00Z',
    subject: { id: 'id-1', type: 'urn:test:other', keys: { org: 'org-1' } },
  });
  assert.equal(wrongTypeResp.status, 'in-progress');
});

test('definitionHasWarningExplanations stops fallback on explanation: null (fs-vqun)', () => {
  const baseDef = buildDefinition();
  const def = {
    ...baseDef,
    warningExplanation: 'explain',
    shapes: [
      {
        id: 'warnOptOut',
        target: '#',
        severity: 'warning',
        explanation: null,
        constraint: 'false',
        message: 'Soft warning with explicit null explanation override',
      },
    ],
  };
  assert.equal(definitionHasWarningExplanations(def), false);

  const engine = new FormEngine(def);
  try {
    assert.equal(engine.getResponse({ profile: 'on-submit' }).status, 'completed');
  } finally {
    engine.dispose();
  }
});
