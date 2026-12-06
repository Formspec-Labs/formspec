/** @filedesc Shared nested-parent + repeat-row breadcrumb formatter for validation findings across renderers. */
import { placementKey } from './page-sequence.js';
import type { ChromeStringKey } from './ui-strings.js';

export interface ContextualFindingLabelOptions {
    /** Concrete instance path (for example `details.offices[1].staff[0].email`). */
    path: string;
    /** Leaf field label when the path resolves to a field; omit or pass null for group/repeat targets. */
    leafLabel?: string | null;
    /** Resolve a group or repeat label for a concrete or normalized path. */
    groupLabel(path: string): string | undefined;
    /** Renderer chrome lookup (used for `repeat.row`). */
    chrome(key: ChromeStringKey, params?: Record<string, string | number>): string;
    /** Optional non-repeat ancestor paths already shown separately (for example workspace section roots). */
    excludeAncestors?: ReadonlySet<string>;
    /** Max length per ancestor breadcrumb segment before word-boundary truncation. Default: 54. */
    maxSegmentLength?: number;
}

interface ParsedPathSegment {
    /** Concrete prefix path up to and including this segment (with index when indexed). */
    path: string;
    /** Concrete prefix path up to this segment without its trailing `[index]`/`[*]`. */
    basePath: string;
    /** 0-based concrete repeat index when this segment is an indexed repeat row, else null. */
    index: number | null;
    /** Final item key name (fallback if no label is authored). */
    key: string;
}

function cleanLabel(raw: string): string {
    return raw.trimEnd().replace(/:+$/, '').trim();
}

function truncateSegment(label: string, maxLen: number): string {
    if (label.length <= maxLen) return label;
    const cut = label.slice(0, maxLen - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > maxLen * 0.5 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

function parsePathSegments(path: string): ParsedPathSegment[] {
    if (!path) return [];
    const rawParts = path.split('.').filter(Boolean);
    const segments: ParsedPathSegment[] = [];
    let prefix = '';
    for (const part of rawParts) {
        const match = /^([^[\]]+)(?:\[(\d+|\*)\])?$/.exec(part);
        const key = match ? match[1] : part;
        const rawIndex = match?.[2];
        const basePath = prefix ? `${prefix}.${key}` : key;
        const concretePath = prefix ? `${prefix}.${part}` : part;
        const index = rawIndex !== undefined && rawIndex !== '*' ? Number(rawIndex) : null;
        segments.push({ path: concretePath, basePath, index, key });
        prefix = concretePath;
    }
    return segments;
}

/**
 * Collect authored static `label` strings from a definition's nested `items` tree, keyed by normalized path.
 * Used as a fallback when an engine does not have a live `getItemLabelSignal` entry for a static ancestor.
 */
export function collectStaticItemLabels(
    items: readonly Record<string, unknown>[] | undefined,
    prefix = '',
    out = new Map<string, string>(),
): Map<string, string> {
    if (!Array.isArray(items)) return out;
    for (const item of items) {
        const key = typeof item.key === 'string' ? item.key : '';
        if (!key) continue;
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof item.label === 'string' && item.label.trim()) {
            out.set(path, item.label);
        }
        if (Array.isArray(item.children)) {
            collectStaticItemLabels(item.children as readonly Record<string, unknown>[], path, out);
        }
    }
    return out;
}

/**
 * Format a validation finding's label with its full nested parent group and repeat-row breadcrumb.
 *
 * Examples:
 * - `rows[1].rowName` -> `Row 2 — Row name`
 * - `details.offices[1].staff[0].email` -> `Details › Offices 2 › Staff 1 — Work email`
 * - `secMonitoring.visits.yearOne` (with `secMonitoring` excluded) -> `8.1a. Planned Visits — Year One`
 * - `details.offices[1].staff[0]` (group/repeat target) -> `Details › Offices 2 › Staff 1`
 */
export function formatContextualFindingLabel({
    path,
    leafLabel,
    groupLabel,
    chrome,
    excludeAncestors,
    maxSegmentLength = 54,
}: ContextualFindingLabelOptions): string | null {
    const segments = parsePathSegments(path);
    const cleanedLeaf = leafLabel ? cleanLabel(leafLabel) : '';
    if (segments.length === 0) return cleanedLeaf || null;

    const lookupGroup = (segPath: string): string => {
        const direct = groupLabel(segPath);
        if (direct) return cleanLabel(direct);
        const normalized = placementKey(segPath);
        if (normalized !== segPath) {
            const fallback = groupLabel(normalized);
            if (fallback) return cleanLabel(fallback);
        }
        return '';
    };

    const ancestorParts: string[] = [];
    const rawNonRepeatAncestors: string[] = [];
    let hasRepeatAncestor = false;

    for (let i = 0; i < segments.length - 1; i++) {
        const seg = segments[i];
        if (seg.index !== null) {
            hasRepeatAncestor = true;
            const rawBase = lookupGroup(seg.path) || lookupGroup(seg.basePath) || seg.key;
            const rowLabel = cleanLabel(chrome('repeat.row', {
                label: truncateSegment(rawBase, maxSegmentLength),
                index: seg.index + 1,
            }));
            if (rowLabel && ancestorParts[ancestorParts.length - 1]?.toLowerCase() !== rowLabel.toLowerCase()) {
                ancestorParts.push(rowLabel);
            }
            continue;
        }

        const normalized = placementKey(seg.path);
        if (excludeAncestors && (excludeAncestors.has(seg.path) || excludeAncestors.has(normalized))) {
            continue;
        }
        const raw = lookupGroup(seg.path);
        if (!raw) continue;
        const truncated = truncateSegment(raw, maxSegmentLength);
        if (ancestorParts[ancestorParts.length - 1]?.toLowerCase() === truncated.toLowerCase()) {
            continue;
        }
        ancestorParts.push(truncated);
        rawNonRepeatAncestors.push(raw);
    }

    if (cleanedLeaf) {
        if (ancestorParts.length === 0) return cleanedLeaf;
        if (
            ancestorParts.length === 1
            && !hasRepeatAncestor
            && rawNonRepeatAncestors.length === 1
            && (
                cleanedLeaf.toLowerCase().startsWith(ancestorParts[0].toLowerCase())
                || cleanedLeaf.toLowerCase().startsWith(rawNonRepeatAncestors[0].toLowerCase())
            )
        ) {
            return cleanedLeaf;
        }
        return `${ancestorParts.join(' › ')} — ${cleanedLeaf}`;
    }

    // Group or repeat target (no leaf FieldViewModel).
    const last = segments[segments.length - 1];
    let selfLabel = '';
    if (last.index !== null) {
        const rawBase = lookupGroup(last.path) || lookupGroup(last.basePath) || last.key;
        selfLabel = cleanLabel(chrome('repeat.row', {
            label: truncateSegment(rawBase, maxSegmentLength),
            index: last.index + 1,
        }));
    } else {
        selfLabel = lookupGroup(last.path);
    }

    if (!selfLabel) {
        return ancestorParts.length > 0 ? ancestorParts.join(' › ') : null;
    }
    if (ancestorParts.length === 0) return selfLabel;
    if (
        ancestorParts.length === 1
        && !hasRepeatAncestor
        && rawNonRepeatAncestors.length === 1
        && (
            selfLabel.toLowerCase().startsWith(ancestorParts[0].toLowerCase())
            || selfLabel.toLowerCase().startsWith(rawNonRepeatAncestors[0].toLowerCase())
        )
    ) {
        return selfLabel;
    }
    return `${ancestorParts.join(' › ')} › ${selfLabel}`;
}
