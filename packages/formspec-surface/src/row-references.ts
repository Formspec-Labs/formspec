/** @filedesc Cross-form repeatable-group referential integrity key collection (`rowReferences`, Core §4.2.2.2). */
import type {
  DefinitionResponseSelectionRequest,
  FormDefinition,
  ResponseSelector,
} from '@formspec-org/types';
import type { DataSourceSubject } from './data-source-loader.js';

export interface RowReferenceDecl {
  groupPath: string;
  keyField: string;
  selection: DefinitionResponseSelectionRequest['selection'];
  targetPath: string;
  message?: string;
}

interface ItemLike {
  key?: unknown;
  type?: unknown;
  repeatable?: unknown;
  rowReferences?: unknown;
  children?: unknown;
}

/** Extract all repeatable-group `rowReferences` rules from a Definition. */
export function extractRowReferences(definition: FormDefinition): RowReferenceDecl[] {
  const decls: RowReferenceDecl[] = [];
  const visit = (items: unknown, parentPath?: string) => {
    if (!Array.isArray(items)) return;
    for (const raw of items) {
      const item = raw as ItemLike;
      if (typeof item?.key !== 'string' || item.key.length === 0) continue;
      const dottedPath = parentPath ? `${parentPath}.${item.key}` : item.key;
      const isRepeatGroup = item.type === 'group' && item.repeatable === true;
      if (isRepeatGroup && Array.isArray(item.rowReferences)) {
        for (const entry of item.rowReferences) {
          if (!entry || typeof entry !== 'object') continue;
          const record = entry as Record<string, unknown>;
          if (
            typeof record.keyField !== 'string' || record.keyField.length === 0
            || typeof record.targetPath !== 'string' || record.targetPath.length === 0
            || !record.selection || typeof record.selection !== 'object'
          ) {
            continue;
          }
          decls.push({
            groupPath: dottedPath,
            keyField: record.keyField,
            selection: record.selection as DefinitionResponseSelectionRequest['selection'],
            targetPath: record.targetPath,
            ...(typeof record.message === 'string' && record.message.length > 0
              ? { message: record.message }
              : {}),
          });
        }
      }
      if (Array.isArray(item.children)) {
        visit(item.children, isRepeatGroup ? `${dottedPath}[*]` : dottedPath);
      }
    }
  };
  visit(definition.items);
  return decls;
}

function collectLeafKeys(current: unknown, segments: readonly string[], out: Set<string>): void {
  if (segments.length === 0) {
    if (Array.isArray(current)) {
      for (const item of current) {
        collectLeafKeys(item, segments, out);
      }
      return;
    }
    if (typeof current === 'string' && current.length > 0) {
      out.add(current);
    } else if (typeof current === 'number' && Number.isSafeInteger(current)) {
      out.add(String(current));
    }
    return;
  }
  const [head, ...tail] = segments;
  if (head === '[*]') {
    if (Array.isArray(current)) {
      for (const elem of current) {
        collectLeafKeys(elem, tail, out);
      }
    }
    return;
  }
  const indexMatch = head?.match(/^\[(\d+)\]$/);
  if (indexMatch) {
    if (Array.isArray(current)) {
      collectLeafKeys(current[Number(indexMatch[1])], tail, out);
    }
    return;
  }
  if (current && typeof current === 'object' && !Array.isArray(current) && head) {
    const record = current as Record<string, unknown>;
    if (Object.hasOwn(record, head)) {
      collectLeafKeys(record[head], tail, out);
    }
  }
}

function splitFieldRefSegments(targetPath: string): string[] {
  const segments: string[] = [];
  for (const part of targetPath.split('.')) {
    if (!part) continue;
    let rest = part;
    const keyEnd = rest.indexOf('[');
    if (keyEnd === -1) {
      segments.push(rest);
      continue;
    }
    if (keyEnd > 0) {
      segments.push(rest.slice(0, keyEnd));
      rest = rest.slice(keyEnd);
    }
    while (rest.length > 0) {
      const close = rest.indexOf(']');
      if (close === -1) break;
      segments.push(rest.slice(0, close + 1));
      rest = rest.slice(close + 1);
    }
  }
  return segments;
}

/** Collect referenced key strings across delivered Response data values along `targetPath`. */
export function collectReferencedKeysFromValue(targetPath: string, value: unknown): string[] {
  const out = new Set<string>();
  const segments = splitFieldRefSegments(targetPath);
  if (segments.length === 0 || value === null || value === undefined) return [];
  const items = Array.isArray(value) ? value : [value];
  for (const item of items) {
    collectLeafKeys(item, segments, out);
  }
  return [...out].sort();
}

/**
 * Resolve each `rowReferences` selection strictly inside `context.scope` (`status: 'completed'`)
 * and collect referenced row keys grouped by `(groupPath, keyField)`.
 */
export async function collectReferencedRowKeys(
  definition: FormDefinition,
  selector: ResponseSelector | undefined,
  context: { scope: string; consumerSubject?: DataSourceSubject['keys']; failClosed?: boolean },
  signal?: AbortSignal,
): Promise<Record<string, Record<string, string[]>>> {
  const decls = extractRowReferences(definition);
  if (decls.length === 0) return {};
  if (!selector) {
    if (context.failClosed) {
      throw new Error('Unable to verify row references before submit.');
    }
    return {};
  }

  const requests: DefinitionResponseSelectionRequest[] = decls.map((decl, index) => ({
    key: `rowref:${index}:${decl.groupPath}`,
    kind: 'definition',
    scope: context.scope,
    selection: { ...decl.selection, status: 'completed', pin: 'none', whenNone: 'empty' },
    projection: [decl.targetPath.replace(/\[\d+\]/g, '[*]')],
    ...(context.consumerSubject && { consumerSubject: context.consumerSubject }),
  }));

  const outcomes = await selector.select(requests, signal);
  signal?.throwIfAborted();

  const grouped = new Map<string, Map<string, Set<string>>>();
  for (let index = 0; index < decls.length; index += 1) {
    const decl = decls[index]!;
    const reqKey = requests[index]!.key;
    const outcome = outcomes.get(reqKey);
    if (!outcome || outcome.status !== 'available') {
      if (context.failClosed) {
        throw new Error('Unable to verify row references before submit.');
      }
      continue;
    }
    if (outcome.none) continue;
    let byKeyField = grouped.get(decl.groupPath);
    if (!byKeyField) {
      byKeyField = new Map<string, Set<string>>();
      grouped.set(decl.groupPath, byKeyField);
    }
    let bucket = byKeyField.get(decl.keyField);
    if (!bucket) {
      bucket = new Set<string>();
      byKeyField.set(decl.keyField, bucket);
    }
    for (const key of collectReferencedKeysFromValue(decl.targetPath, outcome.value)) {
      bucket.add(key);
    }
  }
  return Object.fromEntries(
    [...grouped.entries()].map(([groupPath, byKeyField]) => [
      groupPath,
      Object.fromEntries(
        [...byKeyField.entries()].map(([keyField, keys]) => [keyField, [...keys].sort()]),
      ),
    ]),
  );
}
