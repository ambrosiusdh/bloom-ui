import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { describe, expect, it, vi } from 'vitest';

import BloomMoneyField from '@components/_ui/BloomMoneyField.jsx';
import { render, screen } from '@/test/render.jsx';

function ControlledMoneyField({ onRawValue = () => {}, ...props }) {
    const [value, setValue] = useState('');
    const changeValue = (nextValue, event) => {
        setValue(nextValue);
        onRawValue(nextValue, event);
    };

    return (
        <BloomMoneyField
            label="Nominal"
            value={ value }
            onValueChange={ changeValue }
            { ...props }
        />
    );
}

ControlledMoneyField.propTypes = {
    onRawValue: PropTypes.func,
    groupSeparator: PropTypes.string,
    decimalSeparator: PropTypes.string
};

describe('BloomMoneyField', () => {
    it('adds grouping while keeping a canonical decimal string', async () => {
        const user = userEvent.setup();
        const onValueChange = vi.fn();
        render(
            <ControlledMoneyField onRawValue={ onValueChange } />
        );
        const input = screen.getByLabelText('Nominal');

        await user.type(input, '1000000.50');

        expect(input).toHaveValue('1,000,000.50');
        expect(onValueChange).toHaveBeenLastCalledWith('1000000.50', expect.anything());
    });

    it('supports reusable Indonesian separator options without Number conversion', async () => {
        const user = userEvent.setup();
        render(
            <ControlledMoneyField
                groupSeparator="."
                decimalSeparator=","
            />
        );
        const input = screen.getByLabelText('Nominal');

        await user.type(input, '1000000,50');

        expect(input).toHaveValue('1.000.000,50');
    });

    it('preserves multiple decimal separators so validation cannot miss a changed amount', async () => {
        const user = userEvent.setup();
        const onValueChange = vi.fn();
        render(<ControlledMoneyField onRawValue={ onValueChange } />);
        const input = screen.getByLabelText('Nominal');

        await user.type(input, '500.50.1');

        expect(input).toHaveValue('500.50.1');
        expect(onValueChange).toHaveBeenLastCalledWith('500.50.1', expect.anything());
    });

    it.each([
        ['-1', '-1'],
        ['-0,0001', '-0.0001'],
        ['1e2', '1e2'],
        ['1,,2', '1..2'],
        ['1.2', '1.2'],
        ['0,00001', '0.00001']
    ])('preserves invalid Indonesian input %s when typed or pasted', async (display, canonical) => {
        const user = userEvent.setup();
        const onRawValue = vi.fn();
        render(
            <ControlledMoneyField
                groupSeparator="."
                decimalSeparator=","
                onRawValue={ onRawValue }
            />
        );
        const input = screen.getByLabelText('Nominal');

        await user.type(input, display);
        expect(input).toHaveValue(display);
        expect(onRawValue).toHaveBeenLastCalledWith(canonical, expect.anything());

        await user.clear(input);
        await user.paste(display);
        expect(input).toHaveValue(display);
        expect(onRawValue).toHaveBeenLastCalledWith(canonical, expect.anything());
    });

    it.each(['type', 'paste'])('keeps dot-decimal input exact when entered by %s', async method => {
        const user = userEvent.setup();
        const onRawValue = vi.fn();
        render(
            <ControlledMoneyField
                groupSeparator="."
                decimalSeparator=","
                onRawValue={ onRawValue }
            />
        );
        const input = screen.getByLabelText('Nominal');
        await user.click(input);

        for (const draft of ['12500.00', '12500.01', '1.00001', '1.00']) {
            await user.clear(input);
            if (method === 'type') {
                await user.type(input, draft);
            } else {
                await user.paste(draft);
            }
            expect(onRawValue).toHaveBeenLastCalledWith(draft, expect.anything());
        }
    });

    it('preserves negative and malformed drafts with the default separators too', async () => {
        const user = userEvent.setup();
        const onRawValue = vi.fn();
        render(<ControlledMoneyField onRawValue={ onRawValue } />);
        const input = screen.getByLabelText('Nominal');

        for (const value of ['-1', '-0.0001', '1e2', '1,2', 'Rp 1']) {
            await user.clear(input);
            await user.paste(value);
            expect(input).toHaveValue(value);
            expect(onRawValue).toHaveBeenLastCalledWith(value, expect.anything());
        }
    });

    it('retains all four decimal places when valid grouped amounts are pasted', async () => {
        const user = userEvent.setup();
        const onRawValue = vi.fn();
        render(
            <ControlledMoneyField
                groupSeparator="."
                decimalSeparator=","
                onRawValue={ onRawValue }
            />
        );
        const input = screen.getByLabelText('Nominal');
        await user.click(input);
        await user.paste('1.234.567,1200');

        expect(input).toHaveValue('1.234.567,1200');
        expect(onRawValue).toHaveBeenLastCalledWith('1234567.1200', expect.anything());
    });

    it('deletes the preceding digit when Backspace is pressed after a group separator', async () => {
        const user = userEvent.setup();
        render(<ControlledMoneyField />);
        const input = screen.getByLabelText('Nominal');
        await user.type(input, '12345');
        expect(input).toHaveValue('12,345');

        input.setSelectionRange(3, 3);
        await user.keyboard('{Backspace}');

        expect(input).toHaveValue('1,345');
        expect(input.selectionStart).toBe(1);
    });
});
