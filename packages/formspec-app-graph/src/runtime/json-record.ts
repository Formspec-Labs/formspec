/** @filedesc Shared pure JSON record helpers for runtime and authoring graph modules. */

export type JsonRecord = Record<string, unknown>;

export function record(value: unknown): JsonRecord | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRecord
    : undefined;
}

export function ownProp(value: JsonRecord | undefined, key: string): unknown {
  return value && Object.prototype.hasOwnProperty.call(value, key)
    ? value[key]
    : undefined;
}

export function stringProp(value: JsonRecord | undefined, key: string): string | undefined {
  const candidate = ownProp(value, key);
  return typeof candidate === 'string' ? candidate : undefined;
}

export function recordArray(value: unknown): JsonRecord[] {
  if (!Array.isArray(value)) return [];
  const items: JsonRecord[] = [];
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.prototype.hasOwnProperty.call(value, index)) continue;
    const item = record(value[index]);
    if (item) items.push(item);
  }
  return items;
}
