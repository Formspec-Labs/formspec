/** @filedesc Shared widget delivery contract mismatch comparison for runtime registry and authoring checks. */

import { record } from './json-record.js';

export interface WidgetRenderedConfigNodeContract {
  pointerPattern: string;
  kind: string;
}

/** What a renderer publishes for one widget (registry.schema.json `widgetShape.deliveryContractId`). */
export interface WidgetRuntimeContract {
  deliveryContractId: string;
  registryEntryVersion: string;
  renderedConfigNodes: readonly WidgetRenderedConfigNodeContract[];
}

export type WidgetRuntimeContractMismatchReason =
  | 'runtime-contract-missing'
  | 'registry-entry-version-mismatch'
  | 'delivery-contract-id-mismatch'
  | 'rendered-config-inventory-mismatch';

/** The Registry fields a delivery contract is compared against. */
export interface WidgetRuntimeContractEntry {
  version?: unknown;
  widgetShape?: unknown;
}

function normalizedRenderedConfigNodes(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const normalized: string[] = [];
  for (const rawNode of value) {
    const node = record(rawNode);
    if (typeof node?.pointerPattern !== 'string' || typeof node.kind !== 'string') {
      return undefined;
    }
    normalized.push(`${node.pointerPattern}\u0000${node.kind}`);
  }
  return normalized.sort();
}

/**
 * Why a delivered contract does not implement a Registry widget entry; empty
 * when it does, or when the entry declares no runtime contract. The runtime
 * resolver (`@formspec-org/surface` `createWidgetRegistry`) and the authoring
 * check `validateHostWidgetContracts` both call this, so a refusal reads
 * the same at authoring and at publication.
 */
export function widgetContractMismatchReasons(
  entry: WidgetRuntimeContractEntry,
  contract: WidgetRuntimeContract | undefined,
): WidgetRuntimeContractMismatchReason[] {
  const shape = record(entry.widgetShape);
  const deliveryContractId = shape?.deliveryContractId;
  const renderedConfigNodes = shape?.renderedConfigNodes;
  const declaresRuntimeContract =
    deliveryContractId !== undefined || renderedConfigNodes !== undefined;
  if (!declaresRuntimeContract) return [];
  if (!contract) return ['runtime-contract-missing'];

  const reasons: WidgetRuntimeContractMismatchReason[] = [];
  if (entry.version !== contract.registryEntryVersion) {
    reasons.push('registry-entry-version-mismatch');
  }
  if (
    typeof deliveryContractId !== 'string'
    || deliveryContractId !== contract.deliveryContractId
  ) {
    reasons.push('delivery-contract-id-mismatch');
  }
  const declaredNodes = normalizedRenderedConfigNodes(renderedConfigNodes);
  const deliveredNodes = normalizedRenderedConfigNodes(contract.renderedConfigNodes);
  if (
    declaredNodes === undefined
    || deliveredNodes === undefined
    || declaredNodes.length !== deliveredNodes.length
    || declaredNodes.some((node, index) => node !== deliveredNodes[index])
  ) {
    reasons.push('rendered-config-inventory-mismatch');
  }
  return reasons;
}
