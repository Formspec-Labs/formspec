/** @filedesc Two-form preview `rowReferences` Submit integrity and scope isolation tests (`fs-rir8`). */
import { expect, it } from 'vitest';
import { prepareResponseFixtures, type DraftKey } from '@formspec-org/surface';
import type {
  FormDefinition,
  ResponseActionsDocument,
  ResponseSelector,
  ValidationReport,
} from '@formspec-org/types';
import {
  createMemoryFilingStore,
  previewResponseRecordTools,
} from '../src/browser-draft-port.js';
import { createDraftSession } from '../src/draft-session.js';
import { previewFilingInvoker } from '../src/preview-filing-invoker.js';

const version = '1.0.0';
const reportUrl = 'urn:example:report';
const followupUrl = 'urn:example:followup';
const unitKeys = { org: 'org-1', period: 2026 };

const subjectSchema: NonNullable<FormDefinition['subject']> = {
  type: reportUrl,
  keys: {
    org: { dataType: 'string' },
    period: { dataType: 'integer' },
  },
};

const reportDef: FormDefinition = {
  $formspec: '1.0',
  url: reportUrl,
  version,
  title: 'Annual Report',
  subject: subjectSchema,
  items: [
    {
      key: 'entries',
      type: 'group',
      repeatable: true,
      label: 'Entries',
      rowReferences: [
        {
          keyField: 'entryId',
          selection: {
            definition: { url: followupUrl },
            subject: [
              { key: 'org', op: 'eq', from: { subject: 'org' } },
              { key: 'period', op: 'eq', from: { subject: 'period' } },
            ],
            status: 'completed',
            cardinality: 'latest-per-subject',
            pin: 'none',
          },
          targetPath: 'refs[*].entryId',
        },
      ],
      children: [
        { key: 'entryId', type: 'field', dataType: 'string', label: 'Entry ID' },
        { key: 'label', type: 'field', dataType: 'string', label: 'Label' },
      ],
    },
  ],
};

const followupDef: FormDefinition = {
  $formspec: '1.0',
  url: followupUrl,
  version,
  title: 'Follow-up Report',
  subject: { ...subjectSchema, type: followupUrl },
  items: [
    {
      key: 'refs',
      type: 'group',
      repeatable: true,
      label: 'Referenced Entries',
      children: [
        { key: 'entryId', type: 'field', dataType: 'string', label: 'Entry ID' },
      ],
    },
    { key: 'internalNote', type: 'field', dataType: 'string', label: 'Internal Note' },
  ],
};

const definitions = new Map<string, FormDefinition>([
  [reportUrl, reportDef],
  [followupUrl, followupDef],
]);

const actions: ResponseActionsDocument = {
  $formspecResponseActions: '1.0',
  version,
  targetDefinition: { url: reportUrl },
  actions: [
    {
      id: 'file',
      label: { literal: 'File Report' },
      intent: 'submit',
      effects: [{ type: 'hostEvent', eventName: 'filed' }],
    },
  ],
};

async function buildFollowupJson(
  id: string,
  entryIds: readonly string[],
  internalNote: string,
): Promise<string> {
  const tools = await previewResponseRecordTools();
  return JSON.stringify({
    $formspecResponse: '1.0',
    id,
    definitionUrl: followupUrl,
    definitionVersion: version,
    status: 'completed',
    authored: '2026-01-01T00:00:00Z',
    subject: { id: tools.subjectId(followupUrl, unitKeys), type: followupUrl, keys: unitKeys },
    data: {
      refs: entryIds.map(entryId => ({ entryId })),
      internalNote,
    },
  });
}

async function seedEditableReportDraft(
  store: ReturnType<typeof createMemoryFilingStore>,
  scope: string,
  responseId: string,
  rows: ReadonlyArray<{ entryId: string; label: string }>,
): Promise<DraftKey> {
  const tools = await previewResponseRecordTools();
  const subject = { id: tools.subjectId(reportUrl, unitKeys), type: reportUrl, keys: unitKeys };
  const key: DraftKey = { scope, definitionUrl: reportUrl, subject };
  const responseJson = JSON.stringify({
    $formspecResponse: '1.0',
    id: responseId,
    definitionUrl: reportUrl,
    definitionVersion: version,
    status: 'in-progress',
    authored: '2026-01-01T00:00:00Z',
    subject,
    data: { entries: rows },
  });
  const saved = await store.drafts.save({
    key,
    expectedRevision: null,
    definitionVersion: version,
    responseJson,
    snapshotJson: JSON.stringify({
      definitionUrl: reportUrl,
      definitionVersion: version,
      data: { entries: rows },
    }),
    summary: null,
  });
  expect(saved.status).toBe('saved');
  return key;
}

it('blocks Submit on REFERENCED_ROW_REMOVED without blocking Edit or leaking cross-scope data', async () => {
  const tools = await previewResponseRecordTools();
  const scopeA = 'scope-a';
  const scopeB = 'scope-b';

  const followupAJson = await buildFollowupJson('urn:followup:a1', ['row-1'], 'SECRET_SCOPE_A_NOTE');
  const followupBJson = await buildFollowupJson(
    'urn:followup:b1',
    ['row-2', 'row-other'],
    'SECRET_SCOPE_B_NOTE',
  );

  const storeA = createMemoryFilingStore({
    scope: scopeA,
    definitions,
    preparedFixtures: prepareResponseFixtures(scopeA, definitions, { filings: [{ responseJson: followupAJson }] }, tools),
  });
  const storeB = createMemoryFilingStore({
    scope: scopeB,
    definitions,
    preparedFixtures: prepareResponseFixtures(scopeB, definitions, { filings: [{ responseJson: followupBJson }] }, tools),
  });

  const multiScopeSelector: ResponseSelector = {
    select: (requests, signal) => {
      const targetScope = requests[0]?.scope;
      return (targetScope === scopeB ? storeB.responses : storeA.responses).select(requests, signal);
    },
  };

  const reportKey = await seedEditableReportDraft(storeA, scopeA, 'urn:report:a-draft', [
    { entryId: 'row-1', label: 'Referenced in scope A' },
    { entryId: 'row-2', label: 'Referenced only in scope B' },
  ]);

  const input = {
    plan: { definition: reportDef },
    grant: {},
    responseActionsDocument: actions,
    semanticControlScope: { responseId: 'urn:report:a-draft' },
    responseActionInvoker: previewFilingInvoker(storeA.submit),
  } as unknown as Parameters<ReturnType<typeof createDraftSession>['acquire']>[1];

  const session = createDraftSession({ scope: scopeA, port: storeA.drafts, responses: multiScopeSelector });
  try {
    const draft = await session.acquire(reportKey, input, () => {}).result;
    if (draft.status !== 'ready') throw new Error(`unexpected session status: ${draft.status}`);

    // Continuous Edit MUST NOT block removing row-1.
    draft.engine.removeRepeatInstance('entries', 0);
    expect(draft.engine.getValidationReport({ profile: 'live' }).valid).toBe(true);

    // Submit refuses with REFERENCED_ROW_REMOVED and never leaks foreign or cross-scope data.
    const blocked = await draft.writer.invoke({
      document: actions,
      actionRef: 'file',
      ports: {
        submit: ({ profile }) => draft.engine.getResponseSnapshot({ profile }),
        dispatchHostEvent: () => {},
      },
    }) as {
      status: string;
      blockedCause?: string;
      detail?: { validationReport?: ValidationReport };
    };

    expect(blocked.status).toBe('blocked');
    expect(blocked.blockedCause).toBe('validation');
    const finding = blocked.detail?.validationReport?.results?.find(
      item => item.code === 'REFERENCED_ROW_REMOVED',
    );
    expect(finding).toMatchObject({
      path: 'entries',
      severity: 'error',
      constraintKind: 'constraint',
      code: 'REFERENCED_ROW_REMOVED',
      context: { missingKey: 'row-1', keyField: 'entryId' },
    });
    const serialized = JSON.stringify(blocked);
    expect(serialized).not.toContain('SECRET_SCOPE_A_NOTE');
    expect(serialized).not.toContain('SECRET_SCOPE_B_NOTE');
    expect(serialized).not.toContain('row-other');
    expect(serialized).not.toContain(followupUrl);
    expect(await storeA.drafts.loadFiling!(reportKey, version)).toEqual({ status: 'absent' });

    // Keeping row-1 and removing row-2 (unreferenced in scope A, referenced in scope B) succeeds.
    draft.engine.loadResponseData({ entries: [{ entryId: 'row-1', label: 'Referenced in scope A' }] });
    expect(await draft.writer.flush(true)).toBe(true);

    const submitted = await draft.writer.invoke({
      document: actions,
      actionRef: 'file',
      ports: {
        submit: ({ profile }) => draft.engine.getResponseSnapshot({ profile }),
        dispatchHostEvent: () => {},
      },
    });
    expect(submitted.status).toBe('completed');
    expect(await storeA.drafts.loadFiling!(reportKey, version)).toMatchObject({ status: 'loaded' });
  } finally {
    session.dispose();
  }
});

it('refreshes referenced rows right before Submit and fails closed when ResponseSelector is absent', async () => {
  const tools = await previewResponseRecordTools();
  const scopeLive = 'scope-live';
  const followupKey: DraftKey = {
    scope: scopeLive,
    definitionUrl: followupUrl,
    subject: { id: tools.subjectId(followupUrl, unitKeys), type: followupUrl, keys: unitKeys },
  };
  const followupLateJson = await buildFollowupJson('urn:followup:late', ['row-live'], 'LATE_NOTE');

  const store = createMemoryFilingStore({ scope: scopeLive, definitions });
  const reportKey = await seedEditableReportDraft(store, scopeLive, 'urn:report:live-draft', [
    { entryId: 'row-live', label: 'Row Live' },
  ]);

  const input = {
    plan: { definition: reportDef },
    grant: {},
    responseActionsDocument: actions,
    semanticControlScope: { responseId: 'urn:report:live-draft' },
    responseActionInvoker: previewFilingInvoker(store.submit),
  } as unknown as Parameters<ReturnType<typeof createDraftSession>['acquire']>[1];

  const liveSession = createDraftSession({ scope: scopeLive, port: store.drafts, responses: store.responses });
  try {
    const draft = await liveSession.acquire(reportKey, input, () => {}).result;
    if (draft.status !== 'ready') throw new Error(`unexpected status: ${draft.status}`);

    // Now file follow-up Response AFTER Form A opened.
    const fDraftJson = followupLateJson.replace('"completed"', '"in-progress"');
    const savedF = await store.drafts.save({
      key: followupKey,
      expectedRevision: null,
      definitionVersion: version,
      responseJson: fDraftJson,
      snapshotJson: JSON.stringify({
        definitionUrl: followupUrl,
        definitionVersion: version,
        data: { refs: [{ entryId: 'row-live' }], internalNote: 'LATE_NOTE' },
      }),
      summary: null,
    });
    if (savedF.status !== 'saved') throw new Error(`unexpected save: ${savedF.status}`);
    const filed = await store.submit(
      { key: followupKey, definitionVersion: version, revision: savedF.revision, responseJson: fDraftJson },
      followupLateJson,
    );
    expect(filed.status).toBe('filed');

    draft.engine.removeRepeatInstance('entries', 0);
    const blocked = await draft.writer.invoke({
      document: actions,
      actionRef: 'file',
      ports: {
        submit: ({ profile }) => draft.engine.getResponseSnapshot({ profile }),
        dispatchHostEvent: () => {},
      },
    }) as { status: string; detail?: { validationReport?: ValidationReport } };

    expect(blocked.status).toBe('blocked');
    expect(blocked.detail?.validationReport?.results).toContainEqual(
      expect.objectContaining({
        code: 'REFERENCED_ROW_REMOVED',
        context: { missingKey: 'row-live', keyField: 'entryId' },
      }),
    );
  } finally {
    liveSession.dispose();
  }

  // Omitting ResponseSelector fails closed on Submit rather than silently allowing row deletion.
  const noSelectorSession = createDraftSession({ scope: scopeLive, port: store.drafts });
  try {
    const draft = await noSelectorSession.acquire(reportKey, input, () => {}).result;
    if (draft.status !== 'ready') throw new Error(`unexpected status: ${draft.status}`);
    await expect(
      draft.writer.invoke({
        document: actions,
        actionRef: 'file',
        ports: {
          submit: ({ profile }) => draft.engine.getResponseSnapshot({ profile }),
          dispatchHostEvent: () => {},
        },
      }),
    ).rejects.toThrow('Unable to verify row references before submit.');
  } finally {
    noSelectorSession.dispose();
  }
});

it('isolates distinct keyFields on the same Group, refreshes on prepare/sign, and skips refresh without rowReferences', async () => {
  const tools = await previewResponseRecordTools();
  const scopeIso = 'scope-isolated';
  const auditUrl = 'urn:example:audit';
  const dualReportUrl = 'urn:example:dual-report';

  const auditDef: FormDefinition = {
    $formspec: '1.0',
    url: auditUrl,
    version,
    title: 'Audit Form',
    subject: { ...subjectSchema, type: auditUrl },
    items: [
      {
        key: 'auditRefs',
        type: 'group',
        repeatable: true,
        label: 'Audit References',
        children: [{ key: 'externalCode', type: 'field', dataType: 'string', label: 'External Code' }],
      },
    ],
  };

  const dualReportDef: FormDefinition = {
    $formspec: '1.0',
    url: dualReportUrl,
    version,
    title: 'Dual KeyField Report',
    subject: { ...subjectSchema, type: dualReportUrl },
    items: [
      {
        key: 'entries',
        type: 'group',
        repeatable: true,
        label: 'Entries',
        rowReferences: [
          {
            keyField: 'entryId',
            selection: {
              definition: { url: followupUrl },
              subject: [
                { key: 'org', op: 'eq', from: { subject: 'org' } },
                { key: 'period', op: 'eq', from: { subject: 'period' } },
              ],
              status: 'completed',
              cardinality: 'latest-per-subject',
              pin: 'none',
            },
            targetPath: 'refs[*].entryId',
          },
          {
            keyField: 'externalCode',
            selection: {
              definition: { url: auditUrl },
              subject: [
                { key: 'org', op: 'eq', from: { subject: 'org' } },
                { key: 'period', op: 'eq', from: { subject: 'period' } },
              ],
              status: 'completed',
              cardinality: 'latest-per-subject',
              pin: 'none',
            },
            targetPath: 'auditRefs[*].externalCode',
          },
        ],
        children: [
          { key: 'entryId', type: 'field', dataType: 'string', label: 'Entry ID' },
          { key: 'externalCode', type: 'field', dataType: 'string', label: 'External Code' },
        ],
      },
    ],
  };

  const plainReportUrl = 'urn:example:plain-report';
  const plainReportDef: FormDefinition = {
    $formspec: '1.0',
    url: plainReportUrl,
    version,
    title: 'Plain Report',
    subject: { ...subjectSchema, type: plainReportUrl },
    items: [
      { key: 'summary', type: 'field', dataType: 'string', label: 'Summary' },
    ],
  };

  const localDefs = new Map<string, FormDefinition>([
    [dualReportUrl, dualReportDef],
    [followupUrl, followupDef],
    [auditUrl, auditDef],
    [plainReportUrl, plainReportDef],
  ]);

  const dualActions: ResponseActionsDocument = {
    $formspecResponseActions: '1.0',
    version,
    targetDefinition: { url: dualReportUrl },
    'x-formspec-runtime': {
      version: '1.0',
      requests: [
        { id: 'prepareReq', operation: 'prepare', adapter: 'http-json', request: { method: 'POST', pathTemplate: '/prepare' } },
        { id: 'signReq', operation: 'sign', adapter: 'http-json', request: { method: 'POST', pathTemplate: '/sign' } },
      ],
    },
    actions: [
      {
        id: 'prepare',
        label: { literal: 'Prepare' },
        intent: 'submit',
        effects: [{ type: 'serviceRequest', requestRef: 'prepareReq', idempotencyKey: 'k-prep', onError: 'fail' }],
      },
      {
        id: 'sign',
        label: { literal: 'Sign' },
        intent: 'submit',
        effects: [{ type: 'serviceRequest', requestRef: 'signReq', idempotencyKey: 'k-sign', onError: 'fail' }],
      },
    ],
  } as unknown as ResponseActionsDocument;

  const auditJson = JSON.stringify({
    $formspecResponse: '1.0',
    id: 'urn:audit:1',
    definitionUrl: auditUrl,
    definitionVersion: version,
    status: 'completed',
    authored: '2026-01-01T00:00:00Z',
    subject: { id: tools.subjectId(auditUrl, unitKeys), type: auditUrl, keys: unitKeys },
    data: { auditRefs: [{ externalCode: 'ext-keep' }] },
  });
  const followupJson = await buildFollowupJson('urn:followup:iso', ['id-keep'], 'NOTE');

  const store = createMemoryFilingStore({
    scope: scopeIso,
    definitions: localDefs,
    preparedFixtures: prepareResponseFixtures(
      scopeIso,
      localDefs,
      { filings: [{ responseJson: followupJson }, { responseJson: auditJson }] },
      tools,
    ),
  });

  const dualSubject = { id: tools.subjectId(dualReportUrl, unitKeys), type: dualReportUrl, keys: unitKeys };
  const dualKey: DraftKey = { scope: scopeIso, definitionUrl: dualReportUrl, subject: dualSubject };
  await store.drafts.save({
    key: dualKey,
    expectedRevision: null,
    definitionVersion: version,
    responseJson: JSON.stringify({
      $formspecResponse: '1.0',
      id: 'urn:dual:1',
      definitionUrl: dualReportUrl,
      definitionVersion: version,
      status: 'in-progress',
      authored: '2026-01-01T00:00:00Z',
      subject: dualSubject,
      data: { entries: [{ entryId: 'id-keep', externalCode: 'ext-keep' }] },
    }),
    snapshotJson: JSON.stringify({
      definitionUrl: dualReportUrl,
      definitionVersion: version,
      data: { entries: [{ entryId: 'id-keep', externalCode: 'ext-keep' }] },
    }),
    summary: null,
  });

  // 1. Multi-keyField isolation & prepare/sign fail-closed behavior without ResponseSelector.
  const noSelSession = createDraftSession({ scope: scopeIso, port: store.drafts });
  try {
    const draft = await noSelSession.acquire(dualKey, {
      plan: { definition: dualReportDef },
      grant: {},
      responseActionsDocument: dualActions,
      semanticControlScope: { responseId: 'urn:dual:1' },
      responseActionInvoker: previewFilingInvoker(store.submit),
    } as unknown as Parameters<ReturnType<typeof createDraftSession>['acquire']>[1], () => {}).result;
    if (draft.status !== 'ready') throw new Error(`unexpected status: ${draft.status}`);

    for (const actionRef of ['prepare', 'sign'] as const) {
      await expect(
        draft.writer.invoke({
          document: dualActions,
          actionRef,
          ports: {
            submit: ({ profile }) => draft.engine.getResponseSnapshot({ profile }),
            dispatchHostEvent: () => {},
          },
        }),
      ).rejects.toThrow('Unable to verify row references before submit.');
    }
  } finally {
    noSelSession.dispose();
  }

  // 2. With selector: removing referenced row fails with the exact missing keyField on prepare & sign.
  const session = createDraftSession({ scope: scopeIso, port: store.drafts, responses: store.responses });
  try {
    const draft = await session.acquire(dualKey, {
      plan: { definition: dualReportDef },
      grant: {},
      responseActionsDocument: dualActions,
      semanticControlScope: { responseId: 'urn:dual:1' },
      responseActionInvoker: previewFilingInvoker(store.submit),
    } as unknown as Parameters<ReturnType<typeof createDraftSession>['acquire']>[1], () => {}).result;
    if (draft.status !== 'ready') throw new Error(`unexpected status: ${draft.status}`);

    // Remove externalCode='ext-keep' while leaving entryId='id-keep' intact -> ONLY externalCode triggers.
    draft.engine.loadResponseData({ entries: [{ entryId: 'id-keep', externalCode: 'ext-other' }] });
    for (const actionRef of ['prepare', 'sign'] as const) {
      const blocked = await draft.writer.invoke({
        document: dualActions,
        actionRef,
        ports: {
          submit: ({ profile }) => draft.engine.getResponseSnapshot({ profile }),
          dispatchHostEvent: () => {},
        },
      }) as { status: string; detail?: { validationReport?: ValidationReport } };
      expect(blocked.status).toBe('blocked');
      const refFindings = blocked.detail?.validationReport?.results?.filter(
        r => r.code === 'REFERENCED_ROW_REMOVED',
      );
      expect(refFindings).toEqual([
        expect.objectContaining({
          context: { missingKey: 'ext-keep', keyField: 'externalCode' },
        }),
      ]);
    }
  } finally {
    session.dispose();
  }

  // 3. Forms without rowReferences do not bump engine.evaluationVersion via setReferencedRowKeys on Submit.
  const plainSubject = { id: tools.subjectId(plainReportUrl, unitKeys), type: plainReportUrl, keys: unitKeys };
  const plainKey: DraftKey = { scope: scopeIso, definitionUrl: plainReportUrl, subject: plainSubject };
  await store.drafts.save({
    key: plainKey,
    expectedRevision: null,
    definitionVersion: version,
    responseJson: JSON.stringify({
      $formspecResponse: '1.0',
      id: 'urn:plain:1',
      definitionUrl: plainReportUrl,
      definitionVersion: version,
      status: 'in-progress',
      authored: '2026-01-01T00:00:00Z',
      subject: plainSubject,
      data: { summary: 'ok' },
    }),
    snapshotJson: JSON.stringify({
      definitionUrl: plainReportUrl,
      definitionVersion: version,
      data: { summary: 'ok' },
    }),
    summary: null,
  });

  const plainActions: ResponseActionsDocument = {
    $formspecResponseActions: '1.0',
    version,
    targetDefinition: { url: plainReportUrl },
    actions: [
      {
        id: 'file',
        label: { literal: 'File' },
        intent: 'submit',
        effects: [{ type: 'hostEvent', eventName: 'filed' }],
      },
    ],
  };

  const plainSession = createDraftSession({ scope: scopeIso, port: store.drafts, responses: store.responses });
  try {
    const draft = await plainSession.acquire(plainKey, {
      plan: { definition: plainReportDef },
      grant: {},
      responseActionsDocument: plainActions,
      semanticControlScope: { responseId: 'urn:plain:1' },
      responseActionInvoker: previewFilingInvoker(store.submit),
    } as unknown as Parameters<ReturnType<typeof createDraftSession>['acquire']>[1], () => {}).result;
    if (draft.status !== 'ready') throw new Error(`unexpected status: ${draft.status}`);

    const origSetter = draft.engine.setReferencedRowKeys?.bind(draft.engine);
    let setCount = 0;
    draft.engine.setReferencedRowKeys = (keys) => {
      setCount += 1;
      origSetter?.(keys);
    };
    const versionBefore = draft.engine.evaluationVersion.value;
    const submitted = await draft.writer.invoke({
      document: plainActions,
      actionRef: 'file',
      ports: {
        submit: ({ profile }) => draft.engine.getResponseSnapshot({ profile }),
        dispatchHostEvent: () => {},
      },
    });
    expect(submitted.status).toBe('completed');
    expect(setCount).toBe(0);
    expect(draft.engine.evaluationVersion.value).toBe(versionBefore);
  } finally {
    plainSession.dispose();
  }
});
