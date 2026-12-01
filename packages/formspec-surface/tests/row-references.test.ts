/** @filedesc Tests for cross-form repeatable-group referential integrity helpers (`rowReferences`, Core §4.2.2.2). */
import { describe, expect, it, vi } from 'vitest';
import {
  initFormspecEngine,
  initFormspecEngineTools,
  responseSubjectId,
  selectResponses,
} from '@formspec-org/engine';
import type {
  DefinitionResponseSelectionRequest,
  FormDefinition,
  ResponseSelector,
} from '@formspec-org/types';
import {
  collectReferencedKeysFromValue,
  collectReferencedRowKeys,
  extractRowReferences,
  responseSelectionRecord,
} from '../src/index.js';

const followupSelection: DefinitionResponseSelectionRequest['selection'] = {
  definition: { url: 'urn:example:followup' },
  subject: [
    { key: 'org', op: 'eq', from: { subject: 'org' } },
    { key: 'period', op: 'eq', from: { subject: 'period' } },
  ],
  status: 'completed',
  cardinality: 'latest-per-subject',
  pin: 'none',
};

function reportDefinition(withRowRefs = true): FormDefinition {
  return {
    $formspec: '1.0',
    url: 'urn:example:report',
    version: '1.0.0',
    title: 'Report',
    subject: {
      type: 'urn:example:report',
      keys: {
        org: { dataType: 'string' },
        period: { dataType: 'integer' },
      },
    },
    items: [
      {
        key: 'entries',
        type: 'group',
        repeatable: true,
        label: 'Entries',
        ...(withRowRefs && {
          rowReferences: [
            {
              keyField: 'entryId',
              selection: { ...followupSelection, status: 'completed' },
              targetPath: 'refs[*].entryId',
              message: 'Cannot remove entry referenced by a follow-up.',
            },
          ],
        }),
        children: [
          { key: 'entryId', type: 'field', dataType: 'string', label: 'Entry ID' },
        ],
      },
      {
        key: 'nested',
        type: 'group',
        repeatable: false,
        label: 'Nested Section',
        children: [
          {
            key: 'items',
            type: 'group',
            repeatable: true,
            label: 'Nested Items',
            ...(withRowRefs && {
              rowReferences: [
                {
                  keyField: 'itemId',
                  selection: followupSelection,
                  targetPath: 'selectedIds[0]',
                },
              ],
            }),
            children: [
              { key: 'itemId', type: 'field', dataType: 'string', label: 'Item ID' },
            ],
          },
        ],
      },
    ],
  } as FormDefinition;
}

describe('rowReferences helpers', () => {
  it('extracts repeatable-group declarations including nested paths and skips non-repeatable groups', () => {
    const def = reportDefinition(true);
    const decls = extractRowReferences(def);
    expect(decls).toEqual([
      {
        groupPath: 'entries',
        keyField: 'entryId',
        selection: followupSelection,
        targetPath: 'refs[*].entryId',
        message: 'Cannot remove entry referenced by a follow-up.',
      },
      {
        groupPath: 'nested.items',
        keyField: 'itemId',
        selection: followupSelection,
        targetPath: 'selectedIds[0]',
      },
    ]);
  });

  it('collects referenced keys across dotted, wildcard, indexed, and array leaf paths', () => {
    expect(
      collectReferencedKeysFromValue('refs[*].entryId', [
        { refs: [{ entryId: 'row-2' }, { entryId: 'row-1' }] },
        { refs: [{ entryId: 'row-1' }] },
      ]),
    ).toEqual(['row-1', 'row-2']);

    expect(
      collectReferencedKeysFromValue('parent.refId', { parent: { refId: 42 } }),
    ).toEqual(['42']);

    expect(
      collectReferencedKeysFromValue('refs[0].entryId', {
        refs: [{ entryId: 'first-only' }, { entryId: 'ignored' }],
      }),
    ).toEqual(['first-only']);

    expect(
      collectReferencedKeysFromValue('selectedIds', { selectedIds: ['b', 'a', 'b'] }),
    ).toEqual(['a', 'b']);

    expect(collectReferencedKeysFromValue('refs[*].entryId', null)).toEqual([]);
  });

  it('skips ResponseSelector when definition has no rowReferences even with failClosed', async () => {
    const select = vi.fn<ResponseSelector['select']>();
    const def = reportDefinition(false);
    await expect(
      collectReferencedRowKeys(def, { select }, { scope: 'scope-a', failClosed: true }),
    ).resolves.toEqual({});
    await expect(
      collectReferencedRowKeys(def, undefined, { scope: 'scope-a', failClosed: true }),
    ).resolves.toEqual({});
    expect(select).not.toHaveBeenCalled();
  });

  it('enforces completed status, pin none, whenNone empty, normalized projection, and strict scope', async () => {
    const def = reportDefinition(true);
    const seenRequests: DefinitionResponseSelectionRequest[] = [];
    const selector: ResponseSelector = {
      async select(requests) {
        for (const req of requests) {
          if (req.kind === 'definition') seenRequests.push(req);
        }
        return new Map([
          [
            requests[0]!.key,
            {
              status: 'available',
              records: [],
              value: [{ refs: [{ entryId: 'row-1' }] }],
              valueDigest: 'sha256:00',
              none: false,
              pinned: false,
            },
          ],
          [
            requests[1]!.key,
            {
              status: 'available',
              records: [],
              value: [],
              valueDigest: 'sha256:01',
              none: true,
              pinned: false,
            },
          ],
        ]);
      },
    };

    const collected = await collectReferencedRowKeys(
      def,
      selector,
      { scope: 'scope-a', consumerSubject: { org: 'org-1', period: 2026 } },
    );

    expect(collected).toEqual({ entries: { entryId: ['row-1'] } });
    expect(seenRequests).toHaveLength(2);
    expect(seenRequests[0]).toMatchObject({
      kind: 'definition',
      scope: 'scope-a',
      consumerSubject: { org: 'org-1', period: 2026 },
      projection: ['refs[*].entryId'],
      selection: {
        ...followupSelection,
        status: 'completed',
        pin: 'none',
        whenNone: 'empty',
      },
    });
    expect(seenRequests[1]?.projection).toEqual(['selectedIds[*]']);
  });

  it('fails closed at Submit when failClosed is true and selector is absent or returns unavailable', async () => {
    const def = reportDefinition(true);
    await expect(
      collectReferencedRowKeys(def, undefined, { scope: 'scope-a' }),
    ).resolves.toEqual({});
    await expect(
      collectReferencedRowKeys(def, undefined, { scope: 'scope-a', failClosed: true }),
    ).rejects.toThrow('Unable to verify row references before submit.');

    const unavailableSelector: ResponseSelector = {
      async select(requests) {
        return new Map(
          requests.map(req => [req.key, { status: 'unavailable' as const }]),
        );
      },
    };

    await expect(
      collectReferencedRowKeys(def, unavailableSelector, { scope: 'scope-a' }),
    ).resolves.toEqual({});
    await expect(
      collectReferencedRowKeys(def, unavailableSelector, { scope: 'scope-a', failClosed: true }),
    ).rejects.toThrow('Unable to verify row references before submit.');
  });

  it('isolates multiple keyFields on the same repeatable Group and resolves indexed targetPath via real Rust selectResponses', async () => {
    await initFormspecEngine();
    await initFormspecEngineTools();

    const multiKeyDef = {
      $formspec: '1.0',
      url: 'urn:example:multi-report',
      version: '1.0.0',
      title: 'Multi Key Report',
      subject: {
        type: 'urn:example:report',
        keys: { org: { dataType: 'string' }, period: { dataType: 'integer' } },
      },
      items: [
        {
          key: 'entries',
          type: 'group',
          repeatable: true,
          label: 'Entries',
          rowReferences: [
            {
              keyField: 'entryId',
              selection: followupSelection,
              targetPath: 'selectedIds[0]',
            },
            {
              keyField: 'externalCode',
              selection: {
                ...followupSelection,
                definition: { url: 'urn:example:audit' },
              },
              targetPath: 'auditCodes[*].code',
            },
          ],
          children: [
            { key: 'entryId', type: 'field', dataType: 'string', label: 'Entry ID' },
            { key: 'externalCode', type: 'field', dataType: 'string', label: 'External Code' },
          ],
        },
      ],
    } as FormDefinition;

    const unitKeys = { org: 'org-1', period: 2026 };
    const followupUpstreamSubject: FormDefinition['subject'] = {
      type: 'urn:example:followup',
      keys: { org: { dataType: 'string' }, period: { dataType: 'integer' } },
    };
    const auditUpstreamSubject: FormDefinition['subject'] = {
      type: 'urn:example:audit',
      keys: { org: { dataType: 'string' }, period: { dataType: 'integer' } },
    };

    const followupResponse = JSON.stringify({
      $formspecResponse: '1.0',
      id: 'urn:resp:followup-1',
      definitionUrl: 'urn:example:followup',
      definitionVersion: '1.0.0',
      status: 'completed',
      authored: '2026-01-01T00:00:00Z',
      subject: {
        id: responseSubjectId('urn:example:followup', unitKeys),
        type: 'urn:example:followup',
        keys: unitKeys,
      },
      data: { selectedIds: ['first-id', 'second-id'] },
    });
    const auditResponse = JSON.stringify({
      $formspecResponse: '1.0',
      id: 'urn:resp:audit-1',
      definitionUrl: 'urn:example:audit',
      definitionVersion: '1.0.0',
      status: 'completed',
      authored: '2026-01-01T00:00:00Z',
      subject: {
        id: responseSubjectId('urn:example:audit', unitKeys),
        type: 'urn:example:audit',
        keys: unitKeys,
      },
      data: { auditCodes: [{ code: 'ext-9' }, { code: 'ext-2' }] },
    });

    const realSelector: ResponseSelector = {
      async select(requests) {
        const out = new Map();
        for (const req of requests) {
          if (req.kind !== 'definition') continue;
          const isAudit = req.selection.definition.url === 'urn:example:audit';
          const upstreamSubject = isAudit ? auditUpstreamSubject : followupUpstreamSubject;
          const rawJson = isAudit ? auditResponse : followupResponse;
          const rec = responseSelectionRecord(
            {
              scope: req.scope,
              definitionUrl: req.selection.definition.url,
              subject: {
                id: responseSubjectId(req.selection.definition.url, unitKeys),
                type: req.selection.definition.url,
                keys: unitKeys,
              },
            },
            rawJson,
            'filing',
          );
          const result = selectResponses([rec], req.selection, {
            scope: req.scope,
            authorized: true,
            source: 'definition',
            upstreamSubject,
            ...(req.projection ? { projection: [...req.projection] } : {}),
            ...(req.consumerSubject ? { consumerSubject: req.consumerSubject } : {}),
          });
          out.set(req.key, result);
        }
        return out;
      },
    };

    const collected = await collectReferencedRowKeys(
      multiKeyDef,
      realSelector,
      { scope: 'scope-a', consumerSubject: unitKeys, failClosed: true },
    );

    expect(collected).toEqual({
      entries: {
        entryId: ['first-id'],
        externalCode: ['ext-2', 'ext-9'],
      },
    });
  });
});
