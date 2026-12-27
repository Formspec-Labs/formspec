import { jsonValueText } from '@formspec-org/engine/render';
/** @filedesc TextInput behavior hook — extracts reactive state for text/textarea fields. */
import { effect } from '@preact/signals-core';
import type { WidthStop } from '@formspec-org/types';
import type { ComponentDescriptor } from '../hub-types.js';
import type { TextInputBehavior, FieldRefs, BehaviorContext } from './types';
import { resolveFieldPath, toFieldId, resolveAndStripTokens, bindSharedFieldEffects, resolveFieldText, warnIfIncompatible, readRegistryMetadata, readRegistryConstraints, markFieldTouched, isControlFocused } from './shared';

/** Field bind and TextInput props are spread onto {@link ComponentDescriptor} at render time. */
type TextInputComp = ComponentDescriptor & {
    bind: string;
    placeholder?: string;
    inputMode?: string;
    maxLines?: number;
    prefix?: string;
    suffix?: string;
    width?: WidthStop;
};

function positiveInteger(value: unknown): number | undefined {
    return Number.isInteger(value) && (value as number) > 0 ? (value as number) : undefined;
}

export function useTextInput(ctx: BehaviorContext, comp: TextInputComp): TextInputBehavior {
    const fieldPath = resolveFieldPath(comp.bind, ctx.prefix);
    const id = comp.id || toFieldId(fieldPath);
    const item = ctx.findItemByKey(comp.bind);
    warnIfIncompatible('TextInput', item?.dataType || 'string');
    const itemDesc = { key: item?.key || comp.bind, type: 'field' as const, dataType: item?.dataType || 'string' };
    const rawPresentation = ctx.resolveItemPresentation(itemDesc);
    const presentation = resolveAndStripTokens(rawPresentation, ctx.resolveToken, comp);
    const widgetClassSlots = ctx.resolveWidgetClassSlots(rawPresentation);

    // Resolve extension-driven input attributes
    const extensionAttrs: Record<string, string> = {};
    let resolvedInputType: string | undefined;
    const exts = item?.extensions;
    if (exts && typeof exts === 'object') {
        for (const [extName, extEnabled] of Object.entries(exts)) {
            if (!extEnabled) continue;
            const entry = ctx.registryEntries.get(extName);
            if (!entry) continue;
            const meta = readRegistryMetadata(entry);
            const constraints = readRegistryConstraints(entry);
            if (meta.inputType) {
                resolvedInputType = String(meta.inputType);
            } else if (meta.inputMode === 'email') {
                resolvedInputType = 'email';
            } else if (meta.inputMode === 'tel') {
                resolvedInputType = 'tel';
            }
            if (meta.inputMode && !comp.inputMode) extensionAttrs.inputMode = String(meta.inputMode);
            if (meta.autocomplete) extensionAttrs.autocomplete = String(meta.autocomplete);
            if (meta.sensitive) extensionAttrs.autocomplete = 'off';
            if (constraints.maxLength != null) extensionAttrs.maxLength = String(constraints.maxLength);
            if (constraints.pattern) extensionAttrs.pattern = String(constraints.pattern);
            if (meta.mask && !comp.placeholder) extensionAttrs.placeholder = String(meta.mask);
        }
    }

    const labelText = item?.label || item?.key || comp.bind;
    const vm = ctx.getFieldVM(fieldPath);

    return {
        fieldPath,
        id,
        label: labelText,
        ...resolveFieldText(item, vm),
        vm,
        presentation,
        widgetClassSlots,
        compOverrides: {
            cssClass: comp.cssClass,
            style: comp.style,
            accessibility: comp.accessibility,
        },
        remoteOptionsState: { loading: false, error: null },
        options: () => [],
        placeholder: comp.placeholder,
        inputMode: comp.inputMode,
        maxLines: comp.maxLines,
        maxLength: positiveInteger(presentation.widgetConfig?.maxLength),
        prefix: comp.prefix ?? item?.prefix,
        suffix: comp.suffix ?? item?.suffix,
        resolvedInputType,
        extensionAttrs,
        width: comp.width,

        setValue(val: string): void {
            ctx.engine.setValue(fieldPath, val);
        },

        touch: () => markFieldTouched(ctx, fieldPath),

        bind(refs: FieldRefs): () => void {
            const disposers = bindSharedFieldEffects(ctx, fieldPath, vm, labelText, refs, presentation);

            // Resolve the actual input element once for both sync directions
            const inputEl = (refs.control.querySelector('input, textarea') ?? refs.control) as HTMLInputElement | HTMLTextAreaElement;

            const showValue = (value: unknown) => {
                const text = jsonValueText(value);
                if (inputEl.value !== text) inputEl.value = text;
            };

            // Value sync: engine → DOM
            disposers.push(effect(() => {
                const sig = ctx.engine.signals[fieldPath];
                if (!sig) return;
                const value = sig.value;
                if (!isControlFocused(inputEl)) showValue(value);
            }));

            // Value sync: DOM → engine
            const storeInput = () => ctx.engine.setValue(fieldPath, inputEl.value);
            const finishEdit = () => {
                const sig = ctx.engine.signals[fieldPath];
                if (sig) showValue(sig.value);
            };
            inputEl.addEventListener('input', storeInput);
            inputEl.addEventListener('blur', finishEdit);
            disposers.push(() => {
                inputEl.removeEventListener('input', storeInput);
                inputEl.removeEventListener('blur', finishEdit);
            });

            return () => disposers.forEach(d => d());
        }
    };
}
