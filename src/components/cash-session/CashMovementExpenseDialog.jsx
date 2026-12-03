import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import PropTypes from 'prop-types';

import { parseCashResponse } from '@api/cash-session.js';
import expenseApi from '@api/expense.js';
import ExpenseRecord from '@components/expense/ExpenseRecord.jsx';

function ExpenseDetail({ expenseId }) {
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        const loadExpense = async () => {
            try {
                const { data: response } = await expenseApi.getExpense(expenseId, {
                    signal: controller.signal,
                    transformResponse: parseCashResponse
                });
                if (response?.data?.id !== expenseId) {
                    throw new Error('Invalid expense response');
                }
                if (!controller.signal.aborted) {
                    setResult({
                        revision,
                        record: response.data
                    });
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setResult({
                        revision,
                        record: null,
                        unavailable: error?.status === 404
                    });
                }
            }
        };
        loadExpense();
        return () => controller.abort();
    }, [expenseId, revision]);

    if (result?.revision !== revision) return <p role="status">Memuat detail pengeluaran...</p>;

    if (result.unavailable) return (
        <Alert severity="warning">Pengeluaran yang dirujuk tidak ditemukan.</Alert>
    );

    if (!result.record) return (
        <Alert severity="error" action={ <Button color="inherit" onClick={ () => setRevision(value => value + 1) }>Coba lagi</Button> }>
            Detail pengeluaran gagal dimuat.
        </Alert>
    );

    return <ExpenseRecord record={ result.record } showSessionLink={ false } />;
}

ExpenseDetail.propTypes = { expenseId: PropTypes.number.isRequired };

export default function CashMovementExpenseDialog({ expenseId, onClose }) {
    return (
        <Dialog
            open={ expenseId !== null }
            onClose={ onClose }
            fullWidth
            maxWidth="sm"
            aria-labelledby="cash-movement-expense-heading"
        >
            <DialogTitle id="cash-movement-expense-heading">Detail sumber pergerakan kas</DialogTitle>
            <DialogContent>
                { expenseId !== null && <ExpenseDetail key={ expenseId } expenseId={ expenseId } /> }
            </DialogContent>
            <DialogActions>
                <Button onClick={ onClose } autoFocus sx={ { minHeight: 44 } }>Tutup</Button>
            </DialogActions>
        </Dialog>
    );
}

CashMovementExpenseDialog.propTypes = {
    expenseId: PropTypes.number,
    onClose: PropTypes.func.isRequired
};
