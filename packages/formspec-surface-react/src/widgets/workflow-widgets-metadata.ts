/**
 * @filedesc React-free metadata and Registry widget shapes for the four
 * standard domain-neutral multi-actor workflow widgets:
 *
 * 1. `ReviewQueue` — multi-actor review queue with status filter, inspection,
 *    approve/return/reopen actions, required rationale capture, and confirmation.
 * 2. `DesignationConfirmation` — official designation/certification confirmation
 *    with explicit preimage statement, summary facts, and unchecked attestation.
 * 3. `EntityClosureGuard` — safe child-entity close/removal guard blocking hard
 *    removal when references exist and requiring ISO `closedOn` + confirmation.
 * 4. `AuthorizedExport` — authorized record/notice export gated on explicit
 *    `exportScope.authorized === true`, format allowlist intersection, and
 *    host-pinned subject scope.
 */
import type { Generation } from '@formspec-org/types';

export interface WorkflowGeneratedNode {
  'x-generation'?: Generation;
}

export interface WorkflowActionConfirmationConfig extends WorkflowGeneratedNode {
  heading: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
}

export interface WorkflowPayloadSelector {
  /** Dot-separated safe path relative to the item/data object; '' selects the object. */
  path: string;
}

export type WorkflowPayloadConfig = Readonly<Record<string, WorkflowPayloadSelector>>;

export interface ReviewQueueColumnConfig extends WorkflowGeneratedNode {
  id: string;
  key: string;
  label: string;
  numeric?: boolean;
}

export interface ReviewQueueStatusOptionConfig extends WorkflowGeneratedNode {
  value: string;
  label: string;
}

export interface ReviewQueueRowActionConfig extends WorkflowGeneratedNode {
  id: string;
  outputName: string;
  emphasis?: 'primary' | 'secondary' | 'danger';
  allowedStatuses?: readonly string[];
  requireComment?: boolean;
  commentField?: string;
  payload?: WorkflowPayloadConfig;
  pendingLabel?: string;
  successMessage?: string;
  failureMessage?: string;
  confirmation?: WorkflowActionConfirmationConfig;
}

export interface ReviewQueueConfig extends WorkflowGeneratedNode {
  heading?: string;
  caption?: string;
  emptyMessage?: string;
  filterLabel?: string;
  allStatusesLabel?: string;
  commentLabel?: string;
  commentPlaceholder?: string;
  rowKey?: string;
  rowHeaderKey?: string;
  statusKey?: string;
  columns: readonly ReviewQueueColumnConfig[];
  statuses?: readonly ReviewQueueStatusOptionConfig[];
  rowActions: readonly ReviewQueueRowActionConfig[];
}

export interface ReviewQueueData {
  items?: readonly Readonly<Record<string, unknown>>[];
  rows?: readonly Readonly<Record<string, unknown>>[];
}

export interface DesignationSummaryFieldConfig extends WorkflowGeneratedNode {
  id: string;
  label: string;
  path: string;
}

export interface DesignationConfirmationConfig extends WorkflowGeneratedNode {
  heading: string;
  statement: string;
  acknowledgementLabel: string;
  confirmOutputName?: string;
  declineOutputName?: string;
  summaryFields?: readonly DesignationSummaryFieldConfig[];
  requireNoteOnDecline?: boolean;
  noteLabel?: string;
  unavailableMessage?: string;
  pendingLabel?: string;
  successMessage?: string;
  failureMessage?: string;
  confirmation?: WorkflowActionConfirmationConfig;
}

export interface DesignationConfirmationRecord {
  subjectId: string;
  designeeName?: string;
  designeeRole?: string;
  authorityReference?: string;
  effectiveDate?: string;
  status?: string;
  authorityVerified?: boolean;
  [key: string]: unknown;
}

export interface DesignationConfirmationData {
  designation: DesignationConfirmationRecord;
  actor: {
    id: string;
    displayName?: string;
  };
}

export interface EntityClosureGuardConfig extends WorkflowGeneratedNode {
  heading: string;
  referencedGuardMessage: string;
  closedOnLabel: string;
  reasonLabel?: string;
  requireReason?: boolean;
  alreadyClosedMessage?: string;
  unavailableMessage?: string;
  closeConfirmation: WorkflowActionConfirmationConfig;
  removeConfirmation?: WorkflowActionConfirmationConfig;
  pendingLabel?: string;
  successMessage?: string;
  failureMessage?: string;
}

export interface EntityClosureGuardRecord {
  id: string;
  name: string;
  status?: string;
  referenceCount: number;
  referencedBy?: readonly string[];
  closedOn?: string;
}

export interface EntityClosureGuardData {
  entity: EntityClosureGuardRecord;
}

export interface AuthorizedExportFormatConfig extends WorkflowGeneratedNode {
  id: string;
  label: string;
  mediaType?: string;
}

export interface AuthorizedExportConfig extends WorkflowGeneratedNode {
  heading: string;
  description?: string;
  formatLabel: string;
  unauthorizedMessage: string;
  emptyMessage?: string;
  downloadLabel?: string;
  formats: readonly AuthorizedExportFormatConfig[];
  confirmation?: WorkflowActionConfirmationConfig;
  pendingLabel?: string;
  successMessage?: string;
  failureMessage?: string;
}

export interface AuthorizedExportScope {
  authorized: boolean;
  scopeLabel?: string;
  subjectId?: string;
  availableFormats?: readonly string[];
  recordCount?: number;
  exportedAt?: string;
  artifactUrl?: string;
  artifactDigest?: string;
}

export interface AuthorizedExportData {
  exportScope: AuthorizedExportScope;
}

const text = { type: 'string', minLength: 1 } as const;
const id = { type: 'string', pattern: '^[a-zA-Z][a-zA-Z0-9_-]*$' } as const;
const safePath = {
  type: 'string',
  pattern: '^(?!.*(?:^|\\.)(?:__proto__|prototype|constructor)(?:\\.|$))[a-zA-Z0-9_-]+(\\.[a-zA-Z0-9_-]+)*$',
} as const;
const selectorPath = { anyOf: [{ const: '' }, safePath] } as const;
const generation = { $ref: 'https://formspec.org/schemas/common/1.0#/$defs/Generation' } as const;
const generated = { 'x-generation': generation } as const;
const emphasis = { enum: ['primary', 'secondary', 'danger'] } as const;

const confirmationSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['heading', 'body', 'confirmLabel', 'cancelLabel'],
  properties: {
    heading: text,
    body: text,
    confirmLabel: text,
    cancelLabel: text,
    ...generated,
  },
} as const;

const payloadSchema = {
  type: 'object',
  propertyNames: id,
  additionalProperties: {
    type: 'object',
    additionalProperties: false,
    required: ['path'],
    properties: { path: selectorPath },
  },
} as const;

const stateViewAction = {
  oneOf: [
    {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'label'],
      properties: { kind: { const: 'retry' }, label: text, emphasis, ...generated },
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'outputName'],
      properties: { kind: { const: 'output' }, outputName: text, emphasis, ...generated },
    },
  ],
} as const;

const stateView = {
  type: 'object',
  additionalProperties: false,
  properties: {
    heading: text,
    body: text,
    ...generated,
    actions: { type: 'array', items: stateViewAction },
  },
} as const;

const sharedStateProperties = {
  emptyWhen: {
    type: 'object',
    additionalProperties: false,
    required: ['inputName'],
    properties: { inputName: text, path: selectorPath },
  },
  stateViews: {
    type: 'object',
    additionalProperties: false,
    properties: {
      loading: stateView,
      empty: stateView,
      unavailable: stateView,
      error: stateView,
    },
  },
} as const;

const STATE_VIEW_RENDERED_NODES = [
  { pointerPattern: '/stateViews/*', kind: 'module-widget-state-view' },
  { pointerPattern: '/stateViews/*/actions/*', kind: 'module-widget-state-action' },
] as const;

export const REVIEW_QUEUE_DELIVERY_CONTRACT_ID =
  '@formspec-org/surface-react/ReviewQueue@0.1';
export const DESIGNATION_CONFIRMATION_DELIVERY_CONTRACT_ID =
  '@formspec-org/surface-react/DesignationConfirmation@0.1';
export const ENTITY_CLOSURE_GUARD_DELIVERY_CONTRACT_ID =
  '@formspec-org/surface-react/EntityClosureGuard@0.1';
export const AUTHORIZED_EXPORT_DELIVERY_CONTRACT_ID =
  '@formspec-org/surface-react/AuthorizedExport@0.1';

export const REVIEW_QUEUE_RENDERED_CONFIG_NODES = [
  { pointerPattern: '', kind: 'review-queue' },
  { pointerPattern: '/columns/*', kind: 'review-queue-column' },
  { pointerPattern: '/statuses/*', kind: 'review-queue-status' },
  { pointerPattern: '/rowActions/*', kind: 'review-queue-row-action' },
  { pointerPattern: '/rowActions/*/confirmation', kind: 'review-queue-action-confirmation' },
  ...STATE_VIEW_RENDERED_NODES,
] as const;

export const DESIGNATION_CONFIRMATION_RENDERED_CONFIG_NODES = [
  { pointerPattern: '', kind: 'designation-confirmation' },
  { pointerPattern: '/summaryFields/*', kind: 'designation-confirmation-field' },
  { pointerPattern: '/confirmation', kind: 'designation-confirmation-dialog' },
  ...STATE_VIEW_RENDERED_NODES,
] as const;

export const ENTITY_CLOSURE_GUARD_RENDERED_CONFIG_NODES = [
  { pointerPattern: '', kind: 'entity-closure-guard' },
  { pointerPattern: '/closeConfirmation', kind: 'entity-closure-close-confirmation' },
  { pointerPattern: '/removeConfirmation', kind: 'entity-closure-remove-confirmation' },
  ...STATE_VIEW_RENDERED_NODES,
] as const;

export const AUTHORIZED_EXPORT_RENDERED_CONFIG_NODES = [
  { pointerPattern: '', kind: 'authorized-export' },
  { pointerPattern: '/formats/*', kind: 'authorized-export-format' },
  { pointerPattern: '/confirmation', kind: 'authorized-export-confirmation' },
  ...STATE_VIEW_RENDERED_NODES,
] as const;

export const REVIEW_QUEUE_CONFIG_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['columns', 'rowActions'],
  properties: {
    heading: text,
    caption: text,
    emptyMessage: text,
    filterLabel: text,
    allStatusesLabel: text,
    commentLabel: text,
    commentPlaceholder: text,
    rowKey: safePath,
    rowHeaderKey: safePath,
    statusKey: safePath,
    columns: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'key', 'label'],
        properties: {
          id,
          key: safePath,
          label: text,
          numeric: { type: 'boolean' },
          ...generated,
        },
      },
    },
    statuses: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['value', 'label'],
        properties: {
          value: text,
          label: text,
          ...generated,
        },
      },
    },
    rowActions: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'outputName'],
        properties: {
          id,
          outputName: text,
          emphasis,
          allowedStatuses: { type: 'array', minItems: 1, items: text },
          requireComment: { type: 'boolean' },
          commentField: id,
          payload: payloadSchema,
          pendingLabel: text,
          successMessage: text,
          failureMessage: text,
          confirmation: confirmationSchema,
          ...generated,
        },
      },
    },
    ...sharedStateProperties,
    ...generated,
  },
} as const;

export const DESIGNATION_CONFIRMATION_CONFIG_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['heading', 'statement', 'acknowledgementLabel'],
  properties: {
    heading: text,
    statement: text,
    acknowledgementLabel: text,
    confirmOutputName: text,
    declineOutputName: text,
    summaryFields: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'label', 'path'],
        properties: {
          id,
          label: text,
          path: safePath,
          ...generated,
        },
      },
    },
    requireNoteOnDecline: { type: 'boolean' },
    noteLabel: text,
    unavailableMessage: text,
    pendingLabel: text,
    successMessage: text,
    failureMessage: text,
    confirmation: confirmationSchema,
    ...sharedStateProperties,
    ...generated,
  },
} as const;

export const ENTITY_CLOSURE_GUARD_CONFIG_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['heading', 'referencedGuardMessage', 'closedOnLabel', 'closeConfirmation'],
  properties: {
    heading: text,
    referencedGuardMessage: text,
    closedOnLabel: text,
    reasonLabel: text,
    requireReason: { type: 'boolean' },
    alreadyClosedMessage: text,
    unavailableMessage: text,
    closeConfirmation: confirmationSchema,
    removeConfirmation: confirmationSchema,
    pendingLabel: text,
    successMessage: text,
    failureMessage: text,
    ...sharedStateProperties,
    ...generated,
  },
} as const;

export const AUTHORIZED_EXPORT_CONFIG_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['heading', 'formatLabel', 'unauthorizedMessage', 'formats'],
  properties: {
    heading: text,
    description: text,
    formatLabel: text,
    unauthorizedMessage: text,
    emptyMessage: text,
    downloadLabel: text,
    formats: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'label'],
        properties: {
          id,
          label: text,
          mediaType: text,
          ...generated,
        },
      },
    },
    confirmation: confirmationSchema,
    pendingLabel: text,
    successMessage: text,
    failureMessage: text,
    ...sharedStateProperties,
    ...generated,
  },
} as const;

export const REVIEW_QUEUE_WIDGET_SHAPE = {
  widgetName: 'ReviewQueue',
  props: REVIEW_QUEUE_CONFIG_SCHEMA,
  dataInputs: [{ name: 'items', required: true }],
  actionOutputs: [
    { name: 'inspect' },
    { name: 'approve' },
    { name: 'return' },
    { name: 'reopen' },
  ],
  childrenPolicy: 'none',
  deliveryContractId: REVIEW_QUEUE_DELIVERY_CONTRACT_ID,
  renderedConfigNodes: REVIEW_QUEUE_RENDERED_CONFIG_NODES,
} as const;

export const DESIGNATION_CONFIRMATION_WIDGET_SHAPE = {
  widgetName: 'DesignationConfirmation',
  props: DESIGNATION_CONFIRMATION_CONFIG_SCHEMA,
  dataInputs: [
    { name: 'designation', required: true },
    { name: 'actor', required: true },
  ],
  actionOutputs: [
    { name: 'confirm' },
    { name: 'decline' },
  ],
  childrenPolicy: 'none',
  deliveryContractId: DESIGNATION_CONFIRMATION_DELIVERY_CONTRACT_ID,
  renderedConfigNodes: DESIGNATION_CONFIRMATION_RENDERED_CONFIG_NODES,
} as const;

export const ENTITY_CLOSURE_GUARD_WIDGET_SHAPE = {
  widgetName: 'EntityClosureGuard',
  props: ENTITY_CLOSURE_GUARD_CONFIG_SCHEMA,
  dataInputs: [{ name: 'entity', required: true }],
  actionOutputs: [
    { name: 'close' },
    { name: 'remove' },
  ],
  childrenPolicy: 'none',
  deliveryContractId: ENTITY_CLOSURE_GUARD_DELIVERY_CONTRACT_ID,
  renderedConfigNodes: ENTITY_CLOSURE_GUARD_RENDERED_CONFIG_NODES,
} as const;

export const AUTHORIZED_EXPORT_WIDGET_SHAPE = {
  widgetName: 'AuthorizedExport',
  props: AUTHORIZED_EXPORT_CONFIG_SCHEMA,
  dataInputs: [{ name: 'exportScope', required: true }],
  actionOutputs: [{ name: 'export' }],
  childrenPolicy: 'none',
  deliveryContractId: AUTHORIZED_EXPORT_DELIVERY_CONTRACT_ID,
  renderedConfigNodes: AUTHORIZED_EXPORT_RENDERED_CONFIG_NODES,
} as const;

export const WORKFLOW_WIDGET_SHAPES = [
  REVIEW_QUEUE_WIDGET_SHAPE,
  DESIGNATION_CONFIRMATION_WIDGET_SHAPE,
  ENTITY_CLOSURE_GUARD_WIDGET_SHAPE,
  AUTHORIZED_EXPORT_WIDGET_SHAPE,
] as const;
