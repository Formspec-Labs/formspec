/** @filedesc Host extension constraint evaluators (Core §8.1) registered on an engine and handed to WASM. */

import { parseJsonExact } from '@formspec-org/integrity-canonical';
import type { ExtensionConstraintHost } from './wasm-bridge-runtime.js';

export type ExtensionConstraintEvaluationResult =
    | boolean
    | { valid: boolean; message?: string };

export type ExtensionConstraintEvaluatorFn = (
    value: unknown,
    config: unknown,
    itemPath: string,
) => ExtensionConstraintEvaluationResult;

export interface ExtensionConstraintRegistration {
    evaluate: ExtensionConstraintEvaluatorFn;
}

/**
 * Host extension constraint evaluators in the shape Rust's evaluator calls (`ExtensionConstraintHost`).
 */
export class ExtensionConstraintEvaluators implements ExtensionConstraintHost {
    private readonly evaluators = new Map<string, ExtensionConstraintEvaluatorFn>();

    /** Register or replace a host constraint evaluator for `name`. */
    public register(
        name: string,
        registration: ExtensionConstraintRegistration | ExtensionConstraintEvaluatorFn,
    ): void {
        const fn = typeof registration === 'function' ? registration : registration.evaluate;
        this.evaluators.set(name, fn);
    }

    public supports(extensionName: string): boolean {
        return this.evaluators.has(extensionName);
    }

    public evaluate(
        extensionName: string,
        valueJson: string,
        configJson: string | undefined,
        itemPath: string,
    ): string {
        const fn = this.evaluators.get(extensionName);
        if (!fn) {
            return JSON.stringify({ status: 'unsupported' });
        }
        const value = parseJsonExact(valueJson);
        const config = configJson !== undefined ? parseJsonExact(configJson) : undefined;
        const result = fn(value, config, itemPath);
        if (typeof result === 'boolean') {
            return JSON.stringify({ status: result ? 'pass' : 'fail' });
        }
        if (result && typeof result === 'object' && typeof result.valid === 'boolean') {
            return JSON.stringify({
                status: result.valid ? 'pass' : 'fail',
                ...(result.message !== undefined ? { message: result.message } : {}),
            });
        }
        throw new Error(
            `extension constraint '${extensionName}' evaluator must return boolean or { valid, message? }`,
        );
    }
}
