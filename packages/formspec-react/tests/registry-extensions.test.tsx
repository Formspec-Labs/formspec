/** @filedesc Tests that FormspecProvider and FormspecForm thread extensionFunctions and extensionConstraints to FormEngine. */
import { describe, it, expect, beforeAll } from 'vitest';
import React, { act } from 'react';
import { initFormspecEngine, createDemoSubmitResponseActions } from '@formspec-org/engine';
import type { FormDefinition, RegistryDocument } from '@formspec-org/types';
import { FormspecForm } from '../src/renderer';
import { useFormspecContext, type SubmitResult } from '../src/context';
import { actRenderAsync, settleAct } from './render-utils';

beforeAll(async () => {
    await initFormspecEngine();
});

const registryDoc: RegistryDocument = {
    $formspecRegistry: '1.1',
    publisher: { name: 'Example Registry', url: 'https://example.test' },
    published: '2026-01-01T00:00:00Z',
    entries: [
        {
            name: 'x-example-tag-check',
            category: 'constraint',
            version: '1.0.0',
            status: 'stable',
            description: 'Requires values to start with TAG-.',
            compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
            parameters: [{ name: 'value', type: 'string' }],
        },
        {
            name: 'x-example-double',
            category: 'function',
            version: '1.0.0',
            status: 'stable',
            description: 'Concatenates a string with itself.',
            compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
            parameters: [{ name: 'value', type: 'string' }],
            returns: 'string',
        },
    ],
};

const extensionDef: FormDefinition = {
    $formspec: '1.0',
    url: 'https://test.example/extensions-form',
    version: '1.0.0',
    title: 'Extensions Form',
    items: [
        {
            key: 'tag',
            type: 'field',
            dataType: 'string',
            label: 'Tag',
            extensions: { 'x-example-tag-check': true },
        },
        {
            key: 'doubled',
            type: 'field',
            dataType: 'string',
            label: 'Doubled Tag',
        },
    ],
    binds: [
        { path: 'tag', required: 'true' },
        { path: 'doubled', calculate: 'x_example_double($tag)', readonly: 'true' },
    ],
};

const responseActions = createDemoSubmitResponseActions({
    definitionUrl: extensionDef.url,
});

function ProbeControls({ onReady }: { onReady: (api: { setTag: (value: string) => void; doubled: () => unknown }) => void }) {
    const { engine } = useFormspecContext();
    onReady({
        setTag: (value: string) => engine.setValue('tag', value),
        doubled: () => engine.signals.doubled?.value,
    });
    return null;
}

describe('FormspecProvider & FormspecForm registry extensions forwarding', () => {
    it('evaluates custom extensionConstraints and extensionFunctions passed to FormspecForm', async () => {
        const submits: SubmitResult[] = [];
        const container = await actRenderAsync(
            <FormspecForm
                definition={extensionDef}
                registryEntries={registryDoc.entries}
                initialData={{ tag: 'bad' }}
                responseActionsDocument={responseActions}
                onSubmit={(res) => submits.push(res)}
                extensionConstraints={{
                    'x-example-tag-check': (value) =>
                        typeof value === 'string' && value.startsWith('TAG-')
                            ? { valid: true }
                            : { valid: false, message: 'Must start with TAG-' },
                }}
                extensionFunctions={{
                    x_example_double: {
                        minArgs: 1,
                        maxArgs: 1,
                        implementation: (value: unknown) => `${String(value ?? '')}:${String(value ?? '')}`,
                    },
                }}
            />,
        );

        const doubledInput = container.querySelector<HTMLInputElement>('input[name="doubled"]');
        expect(doubledInput?.value).toBe('bad:bad');

        const submitButton = container.querySelector<HTMLButtonElement>('button[data-action-ref]');
        expect(submitButton).toBeTruthy();
        await act(async () => {
            submitButton!.click();
            await Promise.resolve();
        });

        expect(container.textContent).toContain('Must start with TAG-');
        expect(submits).toHaveLength(1);
        expect(submits[0]!.validationReport?.valid).toBe(false);
        expect(submits[0]!.validationReport?.results).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    path: 'tag',
                    message: 'Must start with TAG-',
                }),
            ]),
        );
    });

    it('accepts valid extensionConstraints and submits computed extensionFunctions values', async () => {
        const submits: SubmitResult[] = [];

        const container = await actRenderAsync(
            <FormspecForm
                definition={extensionDef}
                registryEntries={registryDoc.entries}
                initialData={{ tag: 'TAG-42' }}
                responseActionsDocument={responseActions}
                onSubmit={(res) => submits.push(res)}
                extensionConstraints={{
                    'x-example-tag-check': (value) =>
                        typeof value === 'string' && value.startsWith('TAG-')
                            ? { valid: true }
                            : { valid: false, message: 'Must start with TAG-' },
                }}
                extensionFunctions={{
                    x_example_double: {
                        minArgs: 1,
                        maxArgs: 1,
                        implementation: (value: unknown) => `${String(value ?? '')}:${String(value ?? '')}`,
                    },
                }}
            />,
        );

        const submitButton = container.querySelector<HTMLButtonElement>('button[data-action-ref]');
        await act(async () => {
            submitButton!.click();
            await Promise.resolve();
        });

        expect(container.textContent).not.toContain('Must start with TAG-');
        expect(submits).toHaveLength(1);
        expect(submits[0]!.validationReport?.valid).toBe(true);
        expect(submits[0]!.response.data).toMatchObject({
            tag: 'TAG-42',
            doubled: 'TAG-42:TAG-42',
        });
    });

    it('updates evaluated output when extensionFunctions runs after field edit via FormspecProvider', async () => {
        let api: { setTag: (value: string) => void; doubled: () => unknown } | undefined;
        const { FormspecProvider } = await import('../src/context');
        await actRenderAsync(
            <FormspecProvider
                definition={extensionDef}
                registryEntries={registryDoc.entries}
                initialData={{ tag: 'TAG-2' }}
                extensionFunctions={{
                    x_example_double: {
                        minArgs: 1,
                        maxArgs: 1,
                        implementation: (value: unknown) => `[${String(value ?? '')}]`,
                    },
                }}
                extensionConstraints={{
                    'x-example-tag-check': (value) => typeof value === 'string' && value.startsWith('TAG-'),
                }}
            >
                <ProbeControls onReady={(ready) => { api = ready; }} />
            </FormspecProvider>,
        );
        expect(api?.doubled()).toBe('[TAG-2]');
        await act(async () => {
            api!.setTag('TAG-99');
            await Promise.resolve();
        });
        expect(api?.doubled()).toBe('[TAG-99]');
    });
});
