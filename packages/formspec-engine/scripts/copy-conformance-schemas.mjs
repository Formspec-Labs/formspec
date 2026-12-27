/** @filedesc Copies the schemas the packaged conformance runner validates suites against into `schemas/`. */
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUITE_SCHEMAS } from '../conformance/suite-schemas.mjs';

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(pkgDir, 'schemas');
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const name of SUITE_SCHEMAS) copyFileSync(resolve(pkgDir, '../../schemas', name), resolve(target, name));
