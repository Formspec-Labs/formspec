/** @filedesc Schema files the conformance suite loader needs; the package build copies exactly these. */

export const SUITE_SCHEMA = 'conformance-suite.schema.json';

/** Canonical Response schema graph required to compile `expectedCandidate` in `conformance-suite.schema.json`. */
export const CANONICAL_SCHEMAS = [
  'common.schema.json',
  'issuer.schema.json',
  'validation-result.schema.json',
  'verification-receipt.schema.json',
  'definition.schema.json',
  'response-selection.schema.json',
  'response.schema.json',
];

export const SUITE_SCHEMAS = [...CANONICAL_SCHEMAS, SUITE_SCHEMA];
