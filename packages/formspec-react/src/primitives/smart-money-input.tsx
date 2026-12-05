/** @filedesc SmartMoneyInput: text amount entry that never refuses a keystroke and reads shorthand on blur. */
import React, { forwardRef, useId, useState } from 'react';
import { ledgerFigure, parseShorthandNumber } from '@formspec-org/layout';

type NativeInputProps = Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'inputMode' | 'value' | 'defaultValue' | 'onChange'
>;

export interface SmartMoneyInputProps extends NativeInputProps {
    /** Controlled text. Omit for an uncontrolled input seeded by `defaultValue`. */
    value?: string;
    defaultValue?: string;
    /** Every keystroke, verbatim. Also called with the reformatted text after a readable blur. */
    onTextChange?: (text: string) => void;
    /** On blur: the amount as displayed (rounded to `decimals`) and its ledger text; `null` and `''` when cleared. */
    onParsedChange?: (value: number | null, formatted: string) => void;
    /** On blur, when the text can't be read. The text stays exactly as typed. */
    onUnreadable?: (raw: string, hint: string) => void;
    /** Currency or unit mark, attached to the control. Default `$`; `''` for none. */
    currencySymbol?: string;
    /** Default `prefix`; `suffix` suits `%` and units. */
    markPosition?: 'prefix' | 'suffix';
    /** Fixed decimals for the reformatted text. Default 0: whole units. */
    decimals?: number;
    locale?: string;
    allowNegative?: boolean;
    /** Extra class on the affixed control (e.g. a width class). */
    controlClassName?: string;
}

/**
 * `type="text"` with `inputMode="decimal"`: `type="number"` drops characters it dislikes and hides what was
 * typed. On blur `650k` becomes `650,000`; text that can't be read is kept verbatim, marked invalid, and
 * described by a plain sentence saying what would work (design-system §4.1, rule 5).
 */
export const SmartMoneyInput = forwardRef<HTMLInputElement, SmartMoneyInputProps>(function SmartMoneyInput({
    value,
    defaultValue = '',
    onTextChange,
    onParsedChange,
    onUnreadable,
    currencySymbol = '$',
    markPosition = 'prefix',
    decimals = 0,
    locale,
    allowNegative,
    controlClassName,
    className,
    onBlur,
    'aria-describedby': describedBy,
    'aria-invalid': ariaInvalid,
    ...rest
}, ref) {
    const [ownText, setOwnText] = useState(defaultValue);
    const [hint, setHint] = useState('');
    const [seenValue, setSeenValue] = useState(value);
    // A host that corrects the controlled text (e.g. resets it to `7,000`) has answered the hint: drop it in the
    // same render, so aria-invalid never outlives the text it described.
    if (value !== seenValue) {
        setSeenValue(value);
        if (hint) setHint('');
    }
    const text = value ?? ownText;
    const hintId = useId();
    const markId = useId();

    const setText = (next: string) => {
        if (value === undefined) setOwnText(next);
        onTextChange?.(next);
    };

    const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
        onBlur?.(event);
        const result = parseShorthandNumber(text, { currencySymbol, locale, allowNegative });
        if (result.ok) {
            // Report the figure as shown: rounded to `decimals`, so a second blur reports the same value.
            const figure = ledgerFigure(result.value, { decimals, locale });
            setHint('');
            if (figure.text !== text) setText(figure.text);
            onParsedChange?.(figure.value, figure.text);
        } else if (result.empty) {
            setHint('');
            onParsedChange?.(null, '');
        } else {
            setHint(result.hint);
            onUnreadable?.(result.raw, result.hint);
        }
    };

    const mark = currencySymbol
        ? <span id={markId} className="formspec-money-currency">{currencySymbol}</span>
        : null;
    const describedByIds = [describedBy, mark ? markId : undefined, hint ? hintId : undefined].filter(Boolean).join(' ');

    return (
        <div className={className ? `formspec-money-input-field ${className}` : 'formspec-money-input-field'}>
            <div className={controlClassName ? `formspec-money formspec-money-input ${controlClassName}` : 'formspec-money formspec-money-input'}>
                {markPosition === 'prefix' && mark}
                <input
                    {...rest}
                    ref={ref}
                    type="text"
                    inputMode="decimal"
                    className="formspec-input formspec-money-amount"
                    value={text}
                    onChange={event => {
                        if (hint) setHint('');
                        setText(event.currentTarget.value);
                    }}
                    onBlur={handleBlur}
                    aria-invalid={hint ? true : ariaInvalid}
                    aria-describedby={describedByIds || undefined}
                />
                {markPosition === 'suffix' && mark}
            </div>
            {/* Always mounted, so the hint is announced when a blur fills it. */}
            <p id={hintId} className="formspec-money-input-hint" role="status" aria-live="polite">{hint}</p>
        </div>
    );
});
