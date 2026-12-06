/** @filedesc App Manifest version list and minimum-version predicate shared by runtime and resolver. */

/** App Manifest `$formspecBundle` versions, oldest first (App Manifest spec §2.2). */
export const APP_MANIFEST_VERSIONS = ['2.0', '2.1', '2.2', '2.3', '2.4', '2.5'] as const;
export type AppManifestVersion = typeof APP_MANIFEST_VERSIONS[number];

/**
 * Whether `version` is a known App Manifest version at or after `minimum`.
 * Each 2.x minor is additive, so a rule introduced in one minor holds in every later one.
 */
export function appManifestVersionAtLeast(version: unknown, minimum: AppManifestVersion): boolean {
  const index = APP_MANIFEST_VERSIONS.indexOf(version as AppManifestVersion);
  return index >= 0 && index >= APP_MANIFEST_VERSIONS.indexOf(minimum);
}
