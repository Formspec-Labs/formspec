/** @filedesc Closed-core Response Action intents shared by Surface transition planning and validation. */

/**
 * Closed-core intents a Surface transition may use as an action selector.
 */
export const CLOSED_RESPONSE_ACTION_INTENTS: ReadonlySet<string> = /*#__PURE__*/ new Set([
  'save-draft',
  'autosave',
  'review',
  'submit',
  'request-evidence',
]);
