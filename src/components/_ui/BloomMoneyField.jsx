import {
    useLayoutEffect,
    useRef
} from 'react';
import { InputAdornment, TextField } from '@mui/material';
import PropTypes from 'prop-types';

const MONEY_DRAFT_PATTERN = /^-?\d*(?:\.\d*)?$/;

const countMeaningfulCharacters = (value, groupSeparator) => Array.from(value)
    .filter(character => character !== groupSeparator).length;

const getCaretPosition = (value, meaningfulCharacterCount, groupSeparator) => {
    if (meaningfulCharacterCount <= 0) return 0;

    let seenCharacters = 0;
    for (let index = 0; index < value.length; index += 1) {
        if (value[index] !== groupSeparator) {
            seenCharacters += 1;
        }
        if (seenCharacters === meaningfulCharacterCount) {
            return index + 1;
        }
    }
    return value.length;
};

export const parseGroupedMoney = (
    displayValue,
    groupSeparator = ',',
    decimalSeparator = '.'
) => {
    const [displayInteger, ...displayFractions] = displayValue.split(decimalSeparator);
    const integerGroups = groupSeparator ? displayInteger.split(groupSeparator) : [displayInteger];
    const validGrouping = integerGroups.length > 1
        && /^-?\d{1,3}$/.test(integerGroups[0])
        && integerGroups.slice(1).every(group => /^\d{3}$/.test(group));
    // Commas in canonical drafts represent invalid grouping, never a valid decimal.
    // Preserve signs and other invalid characters so validation sees the entered intent.
    const rawIntegerPart = integerGroups.join(validGrouping ? '' : ',');
    const integerPart = rawIntegerPart.replace(/^(-?)0+(?=\d)/, '$1');
    const fractionParts = displayFractions.map(part => groupSeparator
        ? part.split(groupSeparator).join(',') : part);

    if (!fractionParts.length) {
        return integerPart;
    }

    return [integerPart || '0', ...fractionParts].join('.');
};

export const formatGroupedMoney = (
    value,
    groupSeparator = ',',
    decimalSeparator = '.'
) => {
    if (value === '') return '';

    const canonicalValue = String(value);
    if (!MONEY_DRAFT_PATTERN.test(canonicalValue)) {
        return Array.from(canonicalValue).map(character => character === '.'
            ? decimalSeparator : character === ',' ? groupSeparator : character).join('');
    }

    const [integerPart, ...fractionParts] = canonicalValue.split('.');
    const groupedInteger = groupSeparator
        ? integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, groupSeparator)
        : integerPart;

    return !fractionParts.length
        ? groupedInteger
        : `${ groupedInteger }${ decimalSeparator }${ fractionParts.join(decimalSeparator) }`;
};

export default function BloomMoneyField({
    value,
    onValueChange,
    groupSeparator = ',',
    decimalSeparator = '.',
    currencySymbol = 'Rp',
    inputRef,
    onKeyDown,
    slotProps,
    ...textFieldProps
}) {
    const internalInputRef = useRef(null);
    const pendingCaretRef = useRef(null);
    const pendingCaretSeparatorRef = useRef(groupSeparator);
    const literalDraftRef = useRef(null);
    const literalDraft = literalDraftRef.current?.value === value ? literalDraftRef.current?.display : null;
    const displayValue = literalDraft ?? formatGroupedMoney(value, groupSeparator, decimalSeparator);

    const assignInputRef = node => {
        internalInputRef.current = node;
        if (typeof inputRef === 'function') {
            inputRef(node);
        } else if (inputRef) {
            inputRef.current = node;
        }
    };

    useLayoutEffect(() => {
        if (pendingCaretRef.current === null || !internalInputRef.current) return;

        const caretPosition = getCaretPosition(
            displayValue,
            pendingCaretRef.current,
            pendingCaretSeparatorRef.current
        );
        internalInputRef.current.setSelectionRange(caretPosition, caretPosition);
        pendingCaretRef.current = null;
    }, [displayValue, groupSeparator]);

    const changeValue = event => {
        const { value: enteredValue } = event.target;
        const caretPosition = event.target.selectionStart ?? enteredValue.length;
        const inputType = event.nativeEvent?.inputType;
        if (groupSeparator === '.' && decimalSeparator === ',' && !enteredValue.includes(',')) {
            const appendedDot = enteredValue === `${ displayValue }.`;
            const dotDraft = /^-?\d+\.\d*$/.test(enteredValue);
            const typedAfterAutoGrouping = !literalDraft && appendedDot
                && /^-?\d{1,3}(?:\.\d{3})+$/.test(displayValue);

            if (typedAfterAutoGrouping) {
                literalDraftRef.current = null;
                pendingCaretRef.current = null;
                onValueChange(`${ value }.`, event);
                return;
            }

            if ((literalDraft && enteredValue.includes('.'))
                || (dotDraft && (appendedDot || !inputType || inputType === 'insertFromPaste'))) {
                // Keep a literal dot visible while editing. Valid Indonesian grouping
                // takes precedence, so 1.000 means 1000 and 12500.00 means 12500.
                const grouped = parseGroupedMoney(enteredValue, '.', ',');
                const canonical = dotDraft && grouped.includes(',') ? enteredValue : grouped;
                literalDraftRef.current = {
                    display: enteredValue,
                    value: canonical
                };
                pendingCaretRef.current = null;
                onValueChange(canonical, event);
                return;
            }
        }
        literalDraftRef.current = null;
        const editingDigits = (inputType === 'insertText' && /^\d$/.test(event.nativeEvent.data))
            || ['deleteContentBackward', 'deleteContentForward'].includes(inputType);
        const regroupEdit = editingDigits && MONEY_DRAFT_PATTERN.test(value) && groupSeparator;
        const nextDisplayValue = regroupEdit
            ? enteredValue.split(groupSeparator).join('') : enteredValue;
        const nextValue = parseGroupedMoney(nextDisplayValue, regroupEdit ? '' : groupSeparator, decimalSeparator);
        pendingCaretSeparatorRef.current = MONEY_DRAFT_PATTERN.test(nextValue) ? groupSeparator : '';
        pendingCaretRef.current = countMeaningfulCharacters(
            enteredValue.slice(0, caretPosition),
            pendingCaretSeparatorRef.current
        );

        onValueChange(nextValue, event);
    };

    const handleKeyDown = event => {
        onKeyDown?.(event);
        if (event.defaultPrevented
                || event.key !== 'Backspace'
                || !groupSeparator
                || literalDraft
                || !MONEY_DRAFT_PATTERN.test(value)
                || event.target.selectionStart !== event.target.selectionEnd) {
            return;
        }

        const caretPosition = event.target.selectionStart;
        if (caretPosition < 2 || displayValue[caretPosition - 1] !== groupSeparator) {
            return;
        }

        event.preventDefault();
        const removalIndex = caretPosition - 2;
        const nextDisplayValue = `${ displayValue.slice(0, removalIndex) }${
            displayValue.slice(removalIndex + 1)
        }`;
        pendingCaretRef.current = countMeaningfulCharacters(
            nextDisplayValue.slice(0, removalIndex),
            groupSeparator
        );
        pendingCaretSeparatorRef.current = groupSeparator;
        onValueChange(
            parseGroupedMoney(nextDisplayValue.split(groupSeparator).join(''), '', decimalSeparator),
            event
        );
    };

    return (
        <TextField
            { ...textFieldProps }
            value={ displayValue }
            onChange={ changeValue }
            onKeyDown={ handleKeyDown }
            inputRef={ assignInputRef }
            slotProps={ {
                ...slotProps,
                input: {
                    ...slotProps?.input,
                    startAdornment: slotProps?.input?.startAdornment ?? (currencySymbol ? (
                        <InputAdornment position="start">{ currencySymbol }</InputAdornment>
                    ) : undefined)
                },
                htmlInput: {
                    inputMode: 'decimal',
                    ...slotProps?.htmlInput
                }
            } }
        />
    );
}

BloomMoneyField.propTypes = {
    value: PropTypes.string.isRequired,
    onValueChange: PropTypes.func.isRequired,
    groupSeparator: PropTypes.string,
    decimalSeparator: PropTypes.string,
    currencySymbol: PropTypes.node,
    onKeyDown: PropTypes.func,
    inputRef: PropTypes.oneOfType([
        PropTypes.func,
        PropTypes.shape({ current: PropTypes.any })
    ]),
    slotProps: PropTypes.object
};
