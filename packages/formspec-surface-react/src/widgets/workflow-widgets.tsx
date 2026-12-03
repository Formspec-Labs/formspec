/**
 * @filedesc Standard domain-neutral multi-actor workflow widgets.
 *
 * Every widget consumes qualified Data Sources inputs, static `binding.config`,
 * and resolved `actions` routed exclusively through `emitAction`. None hardcode
 * program vocabulary, navigate directly, synthesize actions, or fall back to
 * `window.confirm`.
 */
import { useId, useState } from 'react';
import { generationNeedAnchors } from '@formspec-org/surface';
import type { Generation } from '@formspec-org/types';
import { Heading, nextLevel } from '../heading.js';
import { needTraceAttributes } from '../need-trace.js';
import { admitSurfaceWidgetActionInput } from '../widget-action-runtime.js';
import type {
  SurfaceWidgetAction,
  SurfaceWidgetActionFeedbackStatus,
  SurfaceWidgetActionInput,
  SurfaceWidgetProps,
} from '../widget-api.js';
import { WidgetEmptyState } from './empty-state.js';
import type {
  AuthorizedExportFormatConfig,
  DesignationSummaryFieldConfig,
  ReviewQueueColumnConfig,
  ReviewQueueRowActionConfig,
  ReviewQueueStatusOptionConfig,
  WorkflowActionConfirmationConfig,
  WorkflowPayloadConfig,
} from './workflow-widgets-metadata.js';

type UnknownRecord = Readonly<Record<string, unknown>>;

const SAFE_PATH_PART = /^[a-zA-Z0-9_-]+$/;
const SAFE_PAYLOAD_NAME = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
const UNSAFE_PATH_PARTS = new Set(['__proto__', 'prototype', 'constructor']);
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_TIME_RE =
  /^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$/;

function record(value: unknown): UnknownRecord | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function readSafePath(root: unknown, path: string): unknown {
  if (path === '') return root;
  const parts = path.split('.');
  if (parts.some((part) => !SAFE_PATH_PART.test(part) || UNSAFE_PATH_PARTS.has(part))) {
    return undefined;
  }
  let current: unknown = root;
  for (const part of parts) {
    if (
      (typeof current !== 'object' && typeof current !== 'function')
      || current === null
      || !Object.prototype.hasOwnProperty.call(current, part)
    ) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function resolveAction(
  outputName: string | undefined,
  available: readonly SurfaceWidgetAction[] | undefined,
): SurfaceWidgetAction | undefined {
  if (!outputName || !available) return undefined;
  const matches = available.filter((candidate) => candidate.outputName === outputName);
  return matches.length === 1 ? matches[0] : undefined;
}

function literalActionLabel(action: SurfaceWidgetAction | undefined): string | undefined {
  const label = action?.label;
  return label && 'literal' in label ? nonEmptyString(label.literal) : undefined;
}

function isValidIsoCalendarDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year
    && utc.getUTCMonth() === month - 1
    && utc.getUTCDate() === day
  );
}

function isValidIsoDateTime(value: string): boolean {
  if (!ISO_DATE_TIME_RE.test(value) || !Number.isFinite(Date.parse(value))) return false;
  const [datePart] = value.split(/[Tt]/);
  return datePart !== undefined && isValidIsoCalendarDate(datePart);
}

function isSafeArtifactUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

interface AdmittedConfirmation {
  heading: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  anchors: readonly string[];
}

type ConfirmationAdmission =
  | { status: 'absent' }
  | { status: 'valid'; confirmation: AdmittedConfirmation }
  | { status: 'invalid' };

function admitConfirmation(raw: unknown): ConfirmationAdmission {
  if (raw === undefined) return { status: 'absent' };
  const candidate = record(raw);
  if (!candidate) return { status: 'invalid' };
  const heading = nonEmptyString(candidate.heading);
  const body = nonEmptyString(candidate.body);
  const confirmLabel = nonEmptyString(candidate.confirmLabel);
  const cancelLabel = nonEmptyString(candidate.cancelLabel);
  if (!heading || !body || !confirmLabel || !cancelLabel) {
    return { status: 'invalid' };
  }
  return {
    status: 'valid',
    confirmation: {
      heading,
      body,
      confirmLabel,
      cancelLabel,
      anchors: generationNeedAnchors(candidate),
    },
  };
}

function selectPayload(
  configured: unknown,
  root: unknown,
  extra?: Readonly<Record<string, unknown>>,
): { accepted: true; input?: SurfaceWidgetActionInput } | { accepted: false } {
  const selected: Record<string, unknown> = {};
  if (configured !== undefined) {
    const selectors = record(configured);
    if (!selectors) return { accepted: false };
    for (const [name, candidate] of Object.entries(selectors)) {
      const selector = record(candidate);
      if (!SAFE_PAYLOAD_NAME.test(name) || !selector || typeof selector.path !== 'string') {
        return { accepted: false };
      }
      const value = readSafePath(root, selector.path);
      if (value === undefined) return { accepted: false };
      selected[name] = value;
    }
  }
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (!SAFE_PAYLOAD_NAME.test(key)) return { accepted: false };
      if (value !== undefined) selected[key] = value;
    }
  }
  if (Object.keys(selected).length === 0) return { accepted: true };
  const admission = admitSurfaceWidgetActionInput(selected);
  if (!admission.accepted) return { accepted: false };
  return admission.input !== undefined
    ? { accepted: true, input: admission.input }
    : { accepted: true };
}

type ActionFeedback = {
  status: 'idle' | 'pending' | SurfaceWidgetActionFeedbackStatus;
  message?: string;
};

async function runWorkflowEmit(
  emitAction: SurfaceWidgetProps['emitAction'],
  outputName: string,
  input: SurfaceWidgetActionInput | undefined,
  messages: { success?: string; failure?: string },
  setFeedback: (next: ActionFeedback) => void,
): Promise<boolean> {
  setFeedback({ status: 'pending' });
  const emission = emitAction(outputName, input);
  if (!emission) {
    setFeedback({ status: 'completed', ...(messages.success ? { message: messages.success } : {}) });
    return true;
  }
  try {
    const terminal = await emission.completion;
    if (terminal.status === 'completed') {
      setFeedback({ status: 'completed', ...(messages.success ? { message: messages.success } : {}) });
      return true;
    }
    setFeedback({
      status: terminal.status,
      ...(messages.failure ? { message: messages.failure } : {}),
    });
    return false;
  } catch {
    setFeedback({
      status: 'failed',
      ...(messages.failure ? { message: messages.failure } : {}),
    });
    return false;
  }
}

function ActionStatusBanner({ feedback }: { feedback: ActionFeedback }) {
  if (feedback.status === 'idle' || feedback.status === 'pending' || !feedback.message) {
    return null;
  }
  const isError = feedback.status !== 'completed';
  return (
    <p
      className={`fs-workflow__feedback fs-workflow__feedback--${isError ? 'error' : 'success'}`}
      role={isError ? 'alert' : 'status'}
      data-workflow-feedback={feedback.status}
    >
      {feedback.message}
    </p>
  );
}

/* ── 1. ReviewQueue ──────────────────────────────────────────────────────── */

function readReviewItems(data: Readonly<Record<string, unknown>>): readonly UnknownRecord[] {
  const source = data.items;
  if (Array.isArray(source)) {
    return source.filter((item): item is UnknownRecord => record(item) !== undefined);
  }
  const container = record(source);
  const nested = Array.isArray(container?.items)
    ? container.items
    : Array.isArray(container?.rows)
      ? container.rows
      : [];
  return nested.filter((item): item is UnknownRecord => record(item) !== undefined);
}

function readReviewColumns(config: UnknownRecord): ReviewQueueColumnConfig[] {
  if (!Array.isArray(config.columns)) return [];
  return config.columns.flatMap((raw): ReviewQueueColumnConfig[] => {
    const col = record(raw);
    const id = nonEmptyString(col?.id);
    const key = nonEmptyString(col?.key);
    const label = nonEmptyString(col?.label);
    if (!col || !id || !key || !label) return [];
    return [{
      id,
      key,
      label,
      ...(col.numeric === true ? { numeric: true } : {}),
      ...(record(col['x-generation']) ? { 'x-generation': col['x-generation'] as Generation } : {}),
    }];
  });
}

function readReviewStatuses(config: UnknownRecord): ReviewQueueStatusOptionConfig[] {
  if (!Array.isArray(config.statuses)) return [];
  return config.statuses.flatMap((raw): ReviewQueueStatusOptionConfig[] => {
    const opt = record(raw);
    const value = nonEmptyString(opt?.value);
    const label = nonEmptyString(opt?.label);
    if (!opt || !value || !label) return [];
    return [{
      value,
      label,
      ...(record(opt['x-generation']) ? { 'x-generation': opt['x-generation'] as Generation } : {}),
    }];
  });
}

function readReviewRowActions(config: UnknownRecord): ReviewQueueRowActionConfig[] {
  if (!Array.isArray(config.rowActions)) return [];
  return config.rowActions.flatMap((raw): ReviewQueueRowActionConfig[] => {
    const act = record(raw);
    const id = nonEmptyString(act?.id);
    const outputName = nonEmptyString(act?.outputName);
    if (!act || !id || !outputName) return [];
    const allowedStatuses = Array.isArray(act.allowedStatuses)
      ? act.allowedStatuses.filter((s): s is string => typeof s === 'string' && s.length > 0)
      : undefined;
    const emphasis =
      act.emphasis === 'primary' || act.emphasis === 'secondary' || act.emphasis === 'danger'
        ? act.emphasis
        : undefined;
    return [{
      id,
      outputName,
      ...(emphasis ? { emphasis } : {}),
      ...(allowedStatuses && allowedStatuses.length > 0 ? { allowedStatuses } : {}),
      ...(act.requireComment === true ? { requireComment: true } : {}),
      ...(nonEmptyString(act.commentField) ? { commentField: nonEmptyString(act.commentField)! } : {}),
      ...(record(act.payload) ? { payload: act.payload as WorkflowPayloadConfig } : {}),
      ...(nonEmptyString(act.pendingLabel) ? { pendingLabel: nonEmptyString(act.pendingLabel)! } : {}),
      ...(nonEmptyString(act.successMessage) ? { successMessage: nonEmptyString(act.successMessage)! } : {}),
      ...(nonEmptyString(act.failureMessage) ? { failureMessage: nonEmptyString(act.failureMessage)! } : {}),
      ...(act.confirmation !== undefined ? { confirmation: act.confirmation as WorkflowActionConfirmationConfig } : {}),
      ...(record(act['x-generation']) ? { 'x-generation': act['x-generation'] as Generation } : {}),
    }];
  });
}

export function ReviewQueue({
  config,
  data,
  actions,
  emitAction,
  headingLevel,
}: SurfaceWidgetProps) {
  const commentId = useId();
  const rootAnchors = generationNeedAnchors(config);
  const heading = nonEmptyString(config.heading);
  const caption = nonEmptyString(config.caption);
  const emptyMessage = nonEmptyString(config.emptyMessage) ?? 'No items are waiting for review.';
  const filterLabel = nonEmptyString(config.filterLabel) ?? 'Filter by status';
  const allStatusesLabel = nonEmptyString(config.allStatusesLabel) ?? 'All';
  const commentLabel = nonEmptyString(config.commentLabel) ?? 'Review rationale';
  const commentPlaceholder = nonEmptyString(config.commentPlaceholder) ?? '';
  const rowKeyPath = nonEmptyString(config.rowKey) ?? 'id';
  const statusKeyPath = nonEmptyString(config.statusKey) ?? 'status';
  const columns = readReviewColumns(config);
  const statuses = readReviewStatuses(config);
  const rowActions = readReviewRowActions(config);
  const items = readReviewItems(data);

  const [selectedStatus, setSelectedStatus] = useState<string>('__all__');
  const [activePrompt, setActivePrompt] = useState<{
    rowId: string;
    row: UnknownRecord;
    actionConfig: ReviewQueueRowActionConfig;
    action: SurfaceWidgetAction;
    confirmation?: AdmittedConfirmation;
  } | null>(null);
  const [commentText, setCommentText] = useState('');
  const [feedback, setFeedback] = useState<ActionFeedback>({ status: 'idle' });

  const visibleItems = selectedStatus === '__all__'
    ? items
    : items.filter((row) => cellText(readSafePath(row, statusKeyPath)) === selectedStatus);
  const rowHeaderKey = nonEmptyString(config.rowHeaderKey) ?? columns[0]?.key ?? rowKeyPath;
  const subHeading = heading ? nextLevel(headingLevel) : headingLevel;

  const triggerRowAction = async (
    rowId: string,
    row: UnknownRecord,
    actionConfig: ReviewQueueRowActionConfig,
    action: SurfaceWidgetAction,
    confirmation: AdmittedConfirmation | undefined,
  ) => {
    if (actionConfig.requireComment === true || confirmation !== undefined) {
      setCommentText('');
      setFeedback({ status: 'idle' });
      setActivePrompt({
        rowId,
        row,
        actionConfig,
        action,
        ...(confirmation ? { confirmation } : {}),
      });
      return;
    }
    const payload = selectPayload(actionConfig.payload, row);
    if (!payload.accepted) return;
    await runWorkflowEmit(
      emitAction,
      action.outputName,
      payload.input,
      {
        ...(actionConfig.successMessage ? { success: actionConfig.successMessage } : {}),
        ...(actionConfig.failureMessage ? { failure: actionConfig.failureMessage } : {}),
      },
      setFeedback,
    );
  };

  const confirmActivePrompt = async () => {
    if (!activePrompt || feedback.status === 'pending') return;
    const { row, actionConfig, action } = activePrompt;
    const trimmed = commentText.trim();
    if (actionConfig.requireComment === true && trimmed.length === 0) return;
    const commentField = actionConfig.commentField ?? 'comment';
    const extra = actionConfig.requireComment === true ? { [commentField]: trimmed } : undefined;
    const payload = selectPayload(actionConfig.payload, row, extra);
    if (!payload.accepted) return;
    const ok = await runWorkflowEmit(
      emitAction,
      action.outputName,
      payload.input,
      {
        ...(actionConfig.successMessage ? { success: actionConfig.successMessage } : {}),
        ...(actionConfig.failureMessage ? { failure: actionConfig.failureMessage } : {}),
      },
      setFeedback,
    );
    if (ok) {
      setActivePrompt(null);
      setCommentText('');
    }
  };

  return (
    <div
      className="fs-workflow fs-workflow-review-queue"
      data-widget="review-queue"
      {...needTraceAttributes(rootAnchors)}
    >
      {heading && (
        <Heading level={headingLevel} className="fs-workflow__heading">
          {heading}
        </Heading>
      )}
      {statuses.length > 0 && (
        <div className="fs-workflow-review-queue__filters" role="group" aria-label={filterLabel}>
          <button
            type="button"
            className="fs-surface-action-button fs-surface-action-button--secondary"
            aria-pressed={selectedStatus === '__all__'}
            onClick={() => setSelectedStatus('__all__')}
          >
            {allStatusesLabel}
          </button>
          {statuses.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className="fs-surface-action-button fs-surface-action-button--secondary"
              aria-pressed={selectedStatus === opt.value}
              {...needTraceAttributes(generationNeedAnchors(opt))}
              onClick={() => setSelectedStatus(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {visibleItems.length === 0 || columns.length === 0 ? (
        <WidgetEmptyState>{emptyMessage}</WidgetEmptyState>
      ) : (
        <div className="fs-surface-queue__scroll" tabIndex={0} role="region" aria-label={caption ?? heading ?? 'Review queue'}>
          <table className="fs-surface-queue__table">
            {caption && <caption>{caption}</caption>}
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.id}
                    scope="col"
                    data-numeric={col.numeric ? 'true' : undefined}
                    {...needTraceAttributes(generationNeedAnchors(col))}
                  >
                    {col.label}
                  </th>
                ))}
                {rowActions.length > 0 && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((row, index) => {
                const rawRowId = readSafePath(row, rowKeyPath);
                const rowId = rawRowId !== undefined && rawRowId !== null && String(rawRowId) !== ''
                  ? String(rawRowId)
                  : `row-${index}`;
                const rowStatus = cellText(readSafePath(row, statusKeyPath));
                const renderedActions = rowActions.flatMap((actConfig) => {
                  if (
                    actConfig.allowedStatuses
                    && actConfig.allowedStatuses.length > 0
                    && !actConfig.allowedStatuses.includes(rowStatus)
                  ) {
                    return [];
                  }
                  const action = resolveAction(actConfig.outputName, actions);
                  const label = literalActionLabel(action);
                  if (!action || !label) return [];
                  const confAdmission = admitConfirmation(actConfig.confirmation);
                  if (confAdmission.status === 'invalid') return [];
                  return [{
                    actConfig,
                    action,
                    label,
                    confirmation: confAdmission.status === 'valid' ? confAdmission.confirmation : undefined,
                  }];
                });

                return (
                  <tr key={rowId} data-row-id={rowId} data-row-status={rowStatus || undefined}>
                    {columns.map((col) => {
                      const value = cellText(readSafePath(row, col.key));
                      if (col.key === rowHeaderKey) {
                        return (
                          <th key={col.id} scope="row">
                            {value}
                          </th>
                        );
                      }
                      return (
                        <td key={col.id} data-numeric={col.numeric ? 'true' : undefined}>
                          {value}
                        </td>
                      );
                    })}
                    {rowActions.length > 0 && (
                      <td className="fs-workflow-review-queue__actions">
                        {renderedActions.map(({ actConfig, action, label, confirmation }) => (
                          <button
                            key={actConfig.id}
                            type="button"
                            className={`fs-surface-action-button fs-surface-action-button--${actConfig.emphasis ?? 'secondary'}`}
                            data-action-output={action.outputName}
                            disabled={feedback.status === 'pending'}
                            {...needTraceAttributes(generationNeedAnchors(actConfig))}
                            onClick={() => void triggerRowAction(rowId, row, actConfig, action, confirmation)}
                          >
                            {label}
                          </button>
                        ))}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activePrompt && (
        <div
          className="fs-workflow__dialog"
          role="region"
          aria-label={activePrompt.confirmation?.heading ?? literalActionLabel(activePrompt.action) ?? 'Confirm action'}
          data-workflow-confirmation="open"
          {...needTraceAttributes(activePrompt.confirmation?.anchors ?? [])}
        >
          <Heading level={subHeading} className="fs-workflow__dialog-heading">
            {activePrompt.confirmation?.heading ?? literalActionLabel(activePrompt.action)}
          </Heading>
          {activePrompt.confirmation && <p>{activePrompt.confirmation.body}</p>}
          {activePrompt.actionConfig.requireComment === true && (
            <div className="fs-workflow__field">
              <label htmlFor={commentId}>{commentLabel}</label>
              <textarea
                id={commentId}
                rows={3}
                value={commentText}
                placeholder={commentPlaceholder}
                required
                onChange={(event) => setCommentText(event.target.value)}
              />
            </div>
          )}
          <div className="fs-workflow__dialog-actions">
            <button
              type="button"
              className={`fs-surface-action-button fs-surface-action-button--${activePrompt.actionConfig.emphasis ?? 'primary'}`}
              data-workflow-confirm="true"
              disabled={
                feedback.status === 'pending'
                || (activePrompt.actionConfig.requireComment === true && commentText.trim().length === 0)
              }
              onClick={() => void confirmActivePrompt()}
            >
              {feedback.status === 'pending'
                ? (activePrompt.actionConfig.pendingLabel ?? activePrompt.confirmation?.confirmLabel ?? literalActionLabel(activePrompt.action))
                : (activePrompt.confirmation?.confirmLabel ?? literalActionLabel(activePrompt.action))}
            </button>
            <button
              type="button"
              className="fs-surface-action-button fs-surface-action-button--secondary"
              data-workflow-cancel="true"
              disabled={feedback.status === 'pending'}
              onClick={() => {
                setActivePrompt(null);
                setCommentText('');
              }}
            >
              {activePrompt.confirmation?.cancelLabel ?? 'Cancel'}
            </button>
          </div>
        </div>
      )}

      <ActionStatusBanner feedback={feedback} />
    </div>
  );
}

/* ── 2. DesignationConfirmation ──────────────────────────────────────────── */

function readSummaryFields(config: UnknownRecord): DesignationSummaryFieldConfig[] {
  if (!Array.isArray(config.summaryFields)) return [];
  return config.summaryFields.flatMap((raw): DesignationSummaryFieldConfig[] => {
    const field = record(raw);
    const id = nonEmptyString(field?.id);
    const label = nonEmptyString(field?.label);
    const path = nonEmptyString(field?.path);
    if (!field || !id || !label || !path) return [];
    return [{
      id,
      label,
      path,
      ...(record(field['x-generation']) ? { 'x-generation': field['x-generation'] as Generation } : {}),
    }];
  });
}

export function DesignationConfirmation({
  config,
  data,
  actions,
  emitAction,
  headingLevel,
  admitsTenantTheme,
}: SurfaceWidgetProps) {
  const checkboxId = useId();
  const noteId = useId();
  const rootAnchors = generationNeedAnchors(config);
  const heading = nonEmptyString(config.heading);
  const statement = nonEmptyString(config.statement);
  const acknowledgementLabel = nonEmptyString(config.acknowledgementLabel);
  const confirmOutputName = nonEmptyString(config.confirmOutputName) ?? 'confirm';
  const declineOutputName = nonEmptyString(config.declineOutputName) ?? 'decline';
  const noteLabel = nonEmptyString(config.noteLabel) ?? 'Confirmation note';
  const requireNoteOnDecline = config.requireNoteOnDecline === true;
  const unavailableMessage =
    nonEmptyString(config.unavailableMessage)
    ?? 'Designation details are unavailable for confirmation.';
  const summaryFields = readSummaryFields(config);
  const confirmationAdmission = admitConfirmation(config.confirmation);

  const designation = record(data.designation);
  const actor = record(data.actor);
  const subjectId = nonEmptyString(designation?.subjectId);
  const actorId = nonEmptyString(actor?.id);
  const status = nonEmptyString(designation?.status);
  const authorityBlocked = designation?.authorityVerified === false || status === 'revoked';

  const confirmAction = resolveAction(confirmOutputName, actions);
  const confirmLabel = literalActionLabel(confirmAction);
  const declineAction = resolveAction(declineOutputName, actions);
  const declineLabel = literalActionLabel(declineAction);

  const [acknowledged, setAcknowledged] = useState(false);
  const [note, setNote] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<ActionFeedback>({ status: 'idle' });

  const canConfirm =
    Boolean(heading && statement && acknowledgementLabel && subjectId && actorId)
    && !authorityBlocked
    && confirmationAdmission.status !== 'invalid'
    && Boolean(confirmAction && confirmLabel);

  const emitConfirm = async () => {
    if (!canConfirm || !acknowledged || !subjectId || !actorId || !confirmAction) return;
    const trimmedNote = note.trim();
    const payload = selectPayload(undefined, {}, {
      subjectId,
      actorId,
      acknowledged: true,
      ...(trimmedNote.length > 0 ? { note: trimmedNote } : {}),
    });
    if (!payload.accepted) return;
    const ok = await runWorkflowEmit(
      emitAction,
      confirmAction.outputName,
      payload.input,
      {
        ...(nonEmptyString(config.successMessage) ? { success: nonEmptyString(config.successMessage)! } : {}),
        ...(nonEmptyString(config.failureMessage) ? { failure: nonEmptyString(config.failureMessage)! } : {}),
      },
      setFeedback,
    );
    if (ok) setConfirmOpen(false);
  };

  const emitDecline = async () => {
    if (!declineAction || !subjectId || !actorId || authorityBlocked) return;
    const trimmedNote = note.trim();
    if (requireNoteOnDecline && trimmedNote.length === 0) return;
    const payload = selectPayload(undefined, {}, {
      subjectId,
      actorId,
      ...(trimmedNote.length > 0 ? { note: trimmedNote } : {}),
    });
    if (!payload.accepted) return;
    await runWorkflowEmit(
      emitAction,
      declineAction.outputName,
      payload.input,
      {
        ...(nonEmptyString(config.successMessage) ? { success: nonEmptyString(config.successMessage)! } : {}),
        ...(nonEmptyString(config.failureMessage) ? { failure: nonEmptyString(config.failureMessage)! } : {}),
      },
      setFeedback,
    );
  };

  if (!heading || !statement || !acknowledgementLabel || !designation || !subjectId || !actor || !actorId || authorityBlocked) {
    return (
      <div
        className="fs-workflow fs-workflow-designation"
        data-widget="designation-confirmation"
        data-tenant-theme={admitsTenantTheme ? 'admitted' : 'refused'}
        data-designation-status={authorityBlocked ? 'blocked' : 'unavailable'}
        {...needTraceAttributes(rootAnchors)}
      >
        {heading && <Heading level={headingLevel} className="fs-workflow__heading">{heading}</Heading>}
        <WidgetEmptyState>{unavailableMessage}</WidgetEmptyState>
      </div>
    );
  }

  return (
    <div
      className="fs-workflow fs-workflow-designation"
      data-widget="designation-confirmation"
      data-tenant-theme={admitsTenantTheme ? 'admitted' : 'refused'}
      data-designation-status={status ?? 'pending'}
      {...needTraceAttributes(rootAnchors)}
    >
      <Heading level={headingLevel} className="fs-workflow__heading">{heading}</Heading>
      <blockquote className="fs-surface-ceremony__statement" data-probe="designation-statement">
        {statement}
      </blockquote>
      {summaryFields.length > 0 && (
        <dl className="fs-workflow__facts">
          {summaryFields.map((field) => (
            <div
              key={field.id}
              className="fs-workflow__fact"
              {...needTraceAttributes(generationNeedAnchors(field))}
            >
              <dt>{field.label}</dt>
              <dd>{cellText(readSafePath(designation, field.path))}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="fs-workflow__checkbox">
        <input
          id={checkboxId}
          type="checkbox"
          checked={acknowledged}
          disabled={feedback.status === 'pending'}
          onChange={(event) => {
            setAcknowledged(event.target.checked);
            if (!event.target.checked) setConfirmOpen(false);
          }}
        />
        <label htmlFor={checkboxId}>{acknowledgementLabel}</label>
      </div>
      {(declineAction || nonEmptyString(config.noteLabel)) && (
        <div className="fs-workflow__field">
          <label htmlFor={noteId}>{noteLabel}</label>
          <textarea
            id={noteId}
            rows={2}
            value={note}
            disabled={feedback.status === 'pending'}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      )}
      <div className="fs-workflow__actions">
        {canConfirm && confirmAction && confirmLabel && (
          <button
            type="button"
            className="fs-surface-action-button fs-surface-action-button--primary"
            data-action-output={confirmAction.outputName}
            disabled={!acknowledged || feedback.status === 'pending'}
            onClick={() => {
              if (confirmationAdmission.status === 'valid') {
                setConfirmOpen(true);
              } else {
                void emitConfirm();
              }
            }}
          >
            {feedback.status === 'pending'
              ? (nonEmptyString(config.pendingLabel) ?? confirmLabel)
              : confirmLabel}
          </button>
        )}
        {declineAction && declineLabel && (
          <button
            type="button"
            className="fs-surface-action-button fs-surface-action-button--secondary"
            data-action-output={declineAction.outputName}
            disabled={
              feedback.status === 'pending'
              || (requireNoteOnDecline && note.trim().length === 0)
            }
            onClick={() => void emitDecline()}
          >
            {declineLabel}
          </button>
        )}
      </div>

      {confirmOpen && confirmationAdmission.status === 'valid' && (
        <div
          className="fs-workflow__dialog"
          role="region"
          aria-label={confirmationAdmission.confirmation.heading}
          data-workflow-confirmation="open"
          {...needTraceAttributes(confirmationAdmission.confirmation.anchors)}
        >
          <Heading level={nextLevel(headingLevel)} className="fs-workflow__dialog-heading">
            {confirmationAdmission.confirmation.heading}
          </Heading>
          <p>{confirmationAdmission.confirmation.body}</p>
          <div className="fs-workflow__dialog-actions">
            <button
              type="button"
              className="fs-surface-action-button fs-surface-action-button--primary"
              data-workflow-confirm="true"
              disabled={!acknowledged || feedback.status === 'pending'}
              onClick={() => void emitConfirm()}
            >
              {confirmationAdmission.confirmation.confirmLabel}
            </button>
            <button
              type="button"
              className="fs-surface-action-button fs-surface-action-button--secondary"
              data-workflow-cancel="true"
              disabled={feedback.status === 'pending'}
              onClick={() => setConfirmOpen(false)}
            >
              {confirmationAdmission.confirmation.cancelLabel}
            </button>
          </div>
        </div>
      )}

      <ActionStatusBanner feedback={feedback} />
    </div>
  );
}

/* ── 3. EntityClosureGuard ───────────────────────────────────────────────── */

export function EntityClosureGuard({
  config,
  data,
  actions,
  emitAction,
  headingLevel,
}: SurfaceWidgetProps) {
  const closedOnId = useId();
  const reasonId = useId();
  const rootAnchors = generationNeedAnchors(config);
  const heading = nonEmptyString(config.heading);
  const referencedGuardMessage = nonEmptyString(config.referencedGuardMessage);
  const closedOnLabel = nonEmptyString(config.closedOnLabel);
  const reasonLabel = nonEmptyString(config.reasonLabel) ?? 'Reason';
  const requireReason = config.requireReason === true;
  const alreadyClosedMessage =
    nonEmptyString(config.alreadyClosedMessage) ?? 'This entity is already closed.';
  const unavailableMessage =
    nonEmptyString(config.unavailableMessage)
    ?? 'Entity reference data is unavailable, so closure and removal are disabled.';

  const closeConf = admitConfirmation(config.closeConfirmation);
  const removeConf = admitConfirmation(config.removeConfirmation);

  const entity = record(data.entity);
  const entityId = nonEmptyString(entity?.id);
  const entityName = nonEmptyString(entity?.name);
  const rawRefCount = entity?.referenceCount;
  const validRefCount =
    typeof rawRefCount === 'number' && Number.isInteger(rawRefCount) && rawRefCount >= 0
      ? rawRefCount
      : undefined;
  const referencedBy = Array.isArray(entity?.referencedBy)
    ? entity.referencedBy.filter((item): item is string => typeof item === 'string' && item.length > 0)
    : [];
  const existingClosedOn = nonEmptyString(entity?.closedOn);
  const isAlreadyClosed = nonEmptyString(entity?.status) === 'closed' || existingClosedOn !== undefined;

  const closeAction = resolveAction('close', actions);
  const closeLabel = literalActionLabel(closeAction);
  const removeAction = resolveAction('remove', actions);
  const removeLabel = literalActionLabel(removeAction);

  const [closedOn, setClosedOn] = useState('');
  const [reason, setReason] = useState('');
  const [openDialog, setOpenDialog] = useState<'close' | 'remove' | null>(null);
  const [feedback, setFeedback] = useState<ActionFeedback>({ status: 'idle' });

  if (!heading || !referencedGuardMessage || !closedOnLabel || !entityId || !entityName || validRefCount === undefined) {
    return (
      <div
        className="fs-workflow fs-workflow-closure-guard"
        data-widget="entity-closure-guard"
        data-guard-state="unavailable"
        {...needTraceAttributes(rootAnchors)}
      >
        {heading && <Heading level={headingLevel} className="fs-workflow__heading">{heading}</Heading>}
        <WidgetEmptyState>{unavailableMessage}</WidgetEmptyState>
      </div>
    );
  }

  if (isAlreadyClosed) {
    return (
      <div
        className="fs-workflow fs-workflow-closure-guard"
        data-widget="entity-closure-guard"
        data-guard-state="closed"
        data-entity-id={entityId}
        {...needTraceAttributes(rootAnchors)}
      >
        <Heading level={headingLevel} className="fs-workflow__heading">{heading}</Heading>
        <p role="status">
          {alreadyClosedMessage}
          {existingClosedOn ? ` (${existingClosedOn})` : ''}
        </p>
      </div>
    );
  }

  const hasReferences = validRefCount > 0;
  const dateValid = isValidIsoCalendarDate(closedOn.trim());
  const reasonValid = !requireReason || reason.trim().length > 0;
  const canClose = closeConf.status === 'valid' && Boolean(closeAction && closeLabel);
  const canRemove =
    !hasReferences && removeConf.status === 'valid' && Boolean(removeAction && removeLabel);

  const executeClose = async () => {
    if (!canClose || !closeAction || !dateValid || !reasonValid) return;
    const trimmedReason = reason.trim();
    const payload = selectPayload(undefined, {}, {
      entityId,
      closedOn: closedOn.trim(),
      ...(trimmedReason.length > 0 ? { reason: trimmedReason } : {}),
    });
    if (!payload.accepted) return;
    const ok = await runWorkflowEmit(
      emitAction,
      closeAction.outputName,
      payload.input,
      {
        ...(nonEmptyString(config.successMessage) ? { success: nonEmptyString(config.successMessage)! } : {}),
        ...(nonEmptyString(config.failureMessage) ? { failure: nonEmptyString(config.failureMessage)! } : {}),
      },
      setFeedback,
    );
    if (ok) setOpenDialog(null);
  };

  const executeRemove = async () => {
    if (!canRemove || !removeAction || !reasonValid) return;
    const trimmedReason = reason.trim();
    const payload = selectPayload(undefined, {}, {
      entityId,
      ...(trimmedReason.length > 0 ? { reason: trimmedReason } : {}),
    });
    if (!payload.accepted) return;
    const ok = await runWorkflowEmit(
      emitAction,
      removeAction.outputName,
      payload.input,
      {
        ...(nonEmptyString(config.successMessage) ? { success: nonEmptyString(config.successMessage)! } : {}),
        ...(nonEmptyString(config.failureMessage) ? { failure: nonEmptyString(config.failureMessage)! } : {}),
      },
      setFeedback,
    );
    if (ok) setOpenDialog(null);
  };

  const activeConf = openDialog === 'close'
    ? (closeConf.status === 'valid' ? closeConf.confirmation : undefined)
    : openDialog === 'remove'
      ? (removeConf.status === 'valid' ? removeConf.confirmation : undefined)
      : undefined;

  return (
    <div
      className="fs-workflow fs-workflow-closure-guard"
      data-widget="entity-closure-guard"
      data-guard-state={hasReferences ? 'referenced' : 'unreferenced'}
      data-reference-count={String(validRefCount)}
      data-entity-id={entityId}
      {...needTraceAttributes(rootAnchors)}
    >
      <Heading level={headingLevel} className="fs-workflow__heading">{heading}</Heading>
      <p className="fs-workflow__subject">{entityName}</p>
      {hasReferences && (
        <div className="fs-workflow__guard-notice" role="status" data-probe="closure-reference-guard">
          <p>{referencedGuardMessage}</p>
          {referencedBy.length > 0 && (
            <ul>
              {referencedBy.map((refLabel) => <li key={refLabel}>{refLabel}</li>)}
            </ul>
          )}
        </div>
      )}

      {canClose && (
        <div className="fs-workflow__field">
          <label htmlFor={closedOnId}>{closedOnLabel}</label>
          <input
            id={closedOnId}
            type="date"
            value={closedOn}
            disabled={feedback.status === 'pending'}
            onChange={(event) => setClosedOn(event.target.value)}
          />
        </div>
      )}

      {(canClose || canRemove) && (
        <div className="fs-workflow__field">
          <label htmlFor={reasonId}>{reasonLabel}</label>
          <textarea
            id={reasonId}
            rows={2}
            value={reason}
            required={requireReason}
            disabled={feedback.status === 'pending'}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
      )}

      <div className="fs-workflow__actions">
        {canClose && closeAction && closeLabel && (
          <button
            type="button"
            className="fs-surface-action-button fs-surface-action-button--primary"
            data-action-output={closeAction.outputName}
            disabled={!dateValid || !reasonValid || feedback.status === 'pending'}
            onClick={() => setOpenDialog('close')}
          >
            {feedback.status === 'pending' && openDialog === 'close'
              ? (nonEmptyString(config.pendingLabel) ?? closeLabel)
              : closeLabel}
          </button>
        )}
        {canRemove && removeAction && removeLabel && (
          <button
            type="button"
            className="fs-surface-action-button fs-surface-action-button--danger"
            data-action-output={removeAction.outputName}
            disabled={!reasonValid || feedback.status === 'pending'}
            onClick={() => setOpenDialog('remove')}
          >
            {feedback.status === 'pending' && openDialog === 'remove'
              ? (nonEmptyString(config.pendingLabel) ?? removeLabel)
              : removeLabel}
          </button>
        )}
      </div>

      {openDialog && activeConf && (
        <div
          className="fs-workflow__dialog"
          role="region"
          aria-label={activeConf.heading}
          data-workflow-confirmation="open"
          {...needTraceAttributes(activeConf.anchors)}
        >
          <Heading level={nextLevel(headingLevel)} className="fs-workflow__dialog-heading">
            {activeConf.heading}
          </Heading>
          <p>{activeConf.body}</p>
          <div className="fs-workflow__dialog-actions">
              <button
              type="button"
              className={`fs-surface-action-button fs-surface-action-button--${openDialog === 'remove' ? 'danger' : 'primary'}`}
              data-workflow-confirm="true"
              disabled={
                feedback.status === 'pending'
                || (openDialog === 'close' && (!dateValid || !reasonValid))
                || (openDialog === 'remove' && (!canRemove || !reasonValid))
              }
              onClick={() => void (openDialog === 'close' ? executeClose() : executeRemove())}
            >
              {activeConf.confirmLabel}
            </button>
            <button
              type="button"
              className="fs-surface-action-button fs-surface-action-button--secondary"
              data-workflow-cancel="true"
              disabled={feedback.status === 'pending'}
              onClick={() => setOpenDialog(null)}
            >
              {activeConf.cancelLabel}
            </button>
          </div>
        </div>
      )}

      <ActionStatusBanner feedback={feedback} />
    </div>
  );
}

/* ── 4. AuthorizedExport ─────────────────────────────────────────────────── */

function readExportFormats(config: UnknownRecord): AuthorizedExportFormatConfig[] {
  if (!Array.isArray(config.formats)) return [];
  return config.formats.flatMap((raw): AuthorizedExportFormatConfig[] => {
    const fmt = record(raw);
    const id = nonEmptyString(fmt?.id);
    const label = nonEmptyString(fmt?.label);
    if (!fmt || !id || !label) return [];
    return [{
      id,
      label,
      ...(nonEmptyString(fmt.mediaType) ? { mediaType: nonEmptyString(fmt.mediaType)! } : {}),
      ...(record(fmt['x-generation']) ? { 'x-generation': fmt['x-generation'] as Generation } : {}),
    }];
  });
}

export function AuthorizedExport({
  config,
  data,
  actions,
  emitAction,
  headingLevel,
}: SurfaceWidgetProps) {
  const selectId = useId();
  const rootAnchors = generationNeedAnchors(config);
  const heading = nonEmptyString(config.heading);
  const description = nonEmptyString(config.description);
  const formatLabel = nonEmptyString(config.formatLabel) ?? 'Export format';
  const unauthorizedMessage =
    nonEmptyString(config.unauthorizedMessage)
    ?? 'Export is not authorized for the current session.';
  const emptyMessage =
    nonEmptyString(config.emptyMessage) ?? 'No export formats are currently available.';
  const downloadLabel = nonEmptyString(config.downloadLabel) ?? 'Download export';
  const configuredFormats = readExportFormats(config);
  const confirmationAdmission = admitConfirmation(config.confirmation);

  const exportScope = record(data.exportScope);
  const isAuthorized = exportScope?.authorized === true;
  const hostAvailableFormats = Array.isArray(exportScope?.availableFormats)
    ? exportScope.availableFormats.filter((entry): entry is string => typeof entry === 'string')
    : undefined;
  const allowedFormats = hostAvailableFormats
    ? configuredFormats.filter((fmt) => hostAvailableFormats.includes(fmt.id))
    : configuredFormats;
  const hostSubjectId = nonEmptyString(exportScope?.subjectId);
  const scopeLabel = nonEmptyString(exportScope?.scopeLabel);
  const recordCount =
    typeof exportScope?.recordCount === 'number'
    && Number.isInteger(exportScope.recordCount)
    && exportScope.recordCount >= 0
      ? exportScope.recordCount
      : undefined;
  const rawArtifactUrl = nonEmptyString(exportScope?.artifactUrl);
  const safeArtifactUrl = rawArtifactUrl && isSafeArtifactUrl(rawArtifactUrl)
    ? rawArtifactUrl
    : undefined;
  const artifactDigest = nonEmptyString(exportScope?.artifactDigest);
  const rawExportedAt = nonEmptyString(exportScope?.exportedAt);
  const exportedAt = rawExportedAt && isValidIsoDateTime(rawExportedAt) ? rawExportedAt : undefined;

  const exportAction = resolveAction('export', actions);
  const exportLabel = literalActionLabel(exportAction);

  const [selectedFormat, setSelectedFormat] = useState<string>(() => allowedFormats[0]?.id ?? '');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<ActionFeedback>({ status: 'idle' });

  const effectiveFormat = allowedFormats.some((fmt) => fmt.id === selectedFormat)
    ? selectedFormat
    : (allowedFormats[0]?.id ?? '');

  if (!isAuthorized) {
    return (
      <div
        className="fs-workflow fs-workflow-export"
        data-widget="authorized-export"
        data-export-authorized="false"
        {...needTraceAttributes(rootAnchors)}
      >
        {heading && <Heading level={headingLevel} className="fs-workflow__heading">{heading}</Heading>}
        <p className="fs-workflow-export__denied" role="alert">
          {unauthorizedMessage}
        </p>
      </div>
    );
  }

  const canExport =
    allowedFormats.length > 0
    && effectiveFormat.length > 0
    && confirmationAdmission.status !== 'invalid'
    && Boolean(exportAction && exportLabel);

  const executeExport = async () => {
    if (!canExport || !exportAction) return;
    const payload = selectPayload(undefined, {}, {
      format: effectiveFormat,
      ...(hostSubjectId ? { subjectId: hostSubjectId } : {}),
    });
    if (!payload.accepted) return;
    const ok = await runWorkflowEmit(
      emitAction,
      exportAction.outputName,
      payload.input,
      {
        ...(nonEmptyString(config.successMessage) ? { success: nonEmptyString(config.successMessage)! } : {}),
        ...(nonEmptyString(config.failureMessage) ? { failure: nonEmptyString(config.failureMessage)! } : {}),
      },
      setFeedback,
    );
    if (ok) setConfirmOpen(false);
  };

  return (
    <div
      className="fs-workflow fs-workflow-export"
      data-widget="authorized-export"
      data-export-authorized="true"
      {...(hostSubjectId ? { 'data-export-subject': hostSubjectId } : {})}
      {...needTraceAttributes(rootAnchors)}
    >
      {heading && <Heading level={headingLevel} className="fs-workflow__heading">{heading}</Heading>}
      {description && <p className="fs-workflow__description">{description}</p>}

      {(scopeLabel || recordCount !== undefined || hostSubjectId) && (
        <dl className="fs-workflow__facts">
          {scopeLabel && (
            <div className="fs-workflow__fact">
              <dt>Scope</dt>
              <dd>{scopeLabel}</dd>
            </div>
          )}
          {hostSubjectId && (
            <div className="fs-workflow__fact">
              <dt>Subject</dt>
              <dd>{hostSubjectId}</dd>
            </div>
          )}
          {recordCount !== undefined && (
            <div className="fs-workflow__fact">
              <dt>Records</dt>
              <dd>{String(recordCount)}</dd>
            </div>
          )}
        </dl>
      )}

      {allowedFormats.length === 0 ? (
        <WidgetEmptyState>{emptyMessage}</WidgetEmptyState>
      ) : (
        <>
          <div className="fs-workflow__field">
            <label htmlFor={selectId}>{formatLabel}</label>
            <select
              id={selectId}
              value={effectiveFormat}
              disabled={feedback.status === 'pending'}
              onChange={(event) => setSelectedFormat(event.target.value)}
            >
              {allowedFormats.map((fmt) => (
                <option key={fmt.id} value={fmt.id}>
                  {fmt.label}
                </option>
              ))}
            </select>
          </div>
          {canExport && exportAction && exportLabel && (
            <div className="fs-workflow__actions">
              <button
                type="button"
                className="fs-surface-action-button fs-surface-action-button--primary"
                data-action-output={exportAction.outputName}
                disabled={feedback.status === 'pending'}
                onClick={() => {
                  if (confirmationAdmission.status === 'valid') {
                    setConfirmOpen(true);
                  } else {
                    void executeExport();
                  }
                }}
              >
                {feedback.status === 'pending'
                  ? (nonEmptyString(config.pendingLabel) ?? exportLabel)
                  : exportLabel}
              </button>
            </div>
          )}
        </>
      )}

      {confirmOpen && confirmationAdmission.status === 'valid' && (
        <div
          className="fs-workflow__dialog"
          role="region"
          aria-label={confirmationAdmission.confirmation.heading}
          data-workflow-confirmation="open"
          {...needTraceAttributes(confirmationAdmission.confirmation.anchors)}
        >
          <Heading level={nextLevel(headingLevel)} className="fs-workflow__dialog-heading">
            {confirmationAdmission.confirmation.heading}
          </Heading>
          <p>{confirmationAdmission.confirmation.body}</p>
          <div className="fs-workflow__dialog-actions">
            <button
              type="button"
              className="fs-surface-action-button fs-surface-action-button--primary"
              data-workflow-confirm="true"
              disabled={feedback.status === 'pending'}
              onClick={() => void executeExport()}
            >
              {confirmationAdmission.confirmation.confirmLabel}
            </button>
            <button
              type="button"
              className="fs-surface-action-button fs-surface-action-button--secondary"
              data-workflow-cancel="true"
              disabled={feedback.status === 'pending'}
              onClick={() => setConfirmOpen(false)}
            >
              {confirmationAdmission.confirmation.cancelLabel}
            </button>
          </div>
        </div>
      )}

      {safeArtifactUrl && (
        <div className="fs-workflow-export__artifact" data-probe="export-artifact">
          <a
            className="fs-surface-action-link fs-surface-action-link--secondary"
            href={safeArtifactUrl}
            rel="noopener noreferrer"
          >
            {downloadLabel}
          </a>
          {artifactDigest && (
            <p className="fs-workflow__digest">
              <code>{artifactDigest}</code>
            </p>
          )}
          {exportedAt && <p className="fs-workflow__timestamp">{exportedAt}</p>}
        </div>
      )}

      <ActionStatusBanner feedback={feedback} />
    </div>
  );
}
