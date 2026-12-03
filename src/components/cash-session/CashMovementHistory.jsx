import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Alert, Button, Chip, MenuItem, Paper, TextField } from '@mui/material';
import PropTypes from 'prop-types';

import cashSessionApi from '@api/cash-session.js';
import {
    GOODS_RECEIPT_PAYMENT_HISTORY_ID,
    isValidGoodsReceiptReference
} from '@utils/goods-receipt-utils.js';

import { formatCashSessionDate } from './cash-session-date.js';
import { formatRupiah } from './cash-session-money.js';
import CashMovementExpenseDialog from './CashMovementExpenseDialog.jsx';

const PAGE_SIZES = [10, 20, 50];
const SOURCE_LABELS = {
    SALE: 'Penjualan',
    SUPPLIER_PAYMENT: 'Pembayaran pemasok',
    EXPENSE: 'Pengeluaran'
};
const DIRECTION_LABELS = {
    IN: 'Masuk',
    OUT: 'Keluar'
};
const REVERSALS = new Set(['EXPENSE_REVERSAL', 'SUPPLIER_PAYMENT_REVERSAL']);
const TOTAL_FIELDS = [
    ['openingCash', 'Kas awal'],
    ['totalCashIn', 'Kas masuk'],
    ['totalCashOut', 'Kas keluar'],
    ['expectedClosingCash', 'Kas diharapkan']
];
const PAGE_BUTTON_STYLE = {
    minHeight: 44,
    '&[aria-disabled="true"]': { color: 'text.disabled' }
};
const SOURCE_ACTION_CLASS = '!min-h-11 !min-w-0 !justify-start !p-0 !text-left !normal-case';

function MovementReference({ movement, returnTo, onExpenseDetail }) {
    const { sourceType, sourceId, referenceNo, movementType } = movement;
    const reference = typeof referenceNo === 'string' && referenceNo.trim() ? referenceNo : '—';
    let explanation = 'Detail untuk jenis pergerakan ini belum tersedia.';

    if (sourceType === 'SALE' && movementType === 'SALE_PAYMENT') {
        if (reference !== '—') {
            return (
                <Button
                    component={ Link }
                    to={ `/sales/${ encodeURIComponent(referenceNo) }` }
                    state={ { from: returnTo } }
                    aria-label={ `Buka detail penjualan ${ referenceNo }` }
                    className={ `${ SOURCE_ACTION_CLASS } !underline` }
                >
                    { reference }
                </Button>
            );
        }

        explanation = 'Detail penjualan tidak tersedia karena nomor penjualan tidak tercatat.';
    } else if (sourceType === 'EXPENSE' && ['EXPENSE', 'EXPENSE_REVERSAL'].includes(movementType)) {
        if (Number.isSafeInteger(sourceId) && sourceId > 0) {
            const expenseReference = reference === '—' ? `#${ sourceId }` : reference;

            return (
                <Button
                    onClick={ () => onExpenseDetail(sourceId) }
                    aria-label={ `Buka detail pengeluaran ${ expenseReference }` }
                    className={ SOURCE_ACTION_CLASS }
                >
                    { expenseReference }
                </Button>
            );
        }

        explanation = 'Detail pengeluaran tidak tersedia karena ID sumber tidak valid atau tidak tercatat.';
    } else if (sourceType === 'SUPPLIER_PAYMENT'
        && ['SUPPLIER_PAYMENT', 'SUPPLIER_PAYMENT_REVERSAL'].includes(movementType)) {
        const { sourceStatus, receiptCode } = movement;

        if (sourceStatus === 'AVAILABLE' && isValidGoodsReceiptReference(receiptCode)) {
            return (
                <Button
                    component={ Link }
                    to={ `/goods-receipts/${ encodeURIComponent(receiptCode) }#${ GOODS_RECEIPT_PAYMENT_HISTORY_ID }` }
                    state={ { from: returnTo } }
                    aria-label={ `Buka riwayat pembayaran pemasok ${ reference }` }
                    className={ `${ SOURCE_ACTION_CLASS } !underline` }
                >
                    { reference }
                </Button>
            );
        }

        explanation = sourceStatus === 'UNAVAILABLE'
            ? 'Riwayat pembayaran tidak dapat dibuka dari sini karena nomor penerimaan terkait tidak tersedia.'
            : 'Informasi untuk membuka riwayat pembayaran pemasok belum lengkap.';
    }

    return (
        <>
            <span>{ reference }</span>
            <span className="mt-1 block text-xs text-gray-600">{ explanation }</span>
        </>
    );
}

MovementReference.propTypes = {
    movement: PropTypes.object.isRequired,
    returnTo: PropTypes.string.isRequired,
    onExpenseDetail: PropTypes.func.isRequired
};

function MovementRow({ movement, returnTo, onExpenseDetail }) {
    const { direction, amount, sourceType, movementType, recordedAt, actor } = movement;

    return (
        <li className="border-t border-gray-200 py-4">
            <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm [overflow-wrap:anywhere] sm:grid-cols-3 xl:grid-cols-6">
                <div>
                    <dt className="text-gray-600">Arah</dt>
                    <dd className="font-semibold">{ DIRECTION_LABELS[direction] || '—' }</dd>
                </div>
                <div>
                    <dt className="text-gray-600">Nominal</dt>
                    <dd className="font-semibold tabular-nums">{ amount == null ? '—' : formatRupiah(amount) }</dd>
                </div>
                <div>
                    <dt className="text-gray-600">Sumber</dt>
                    <dd>{ SOURCE_LABELS[sourceType] || 'Sumber lain' }</dd>
                    { REVERSALS.has(movementType) && (
                        <dd className="mt-1"><Chip size="small" label="Pembalikan" /></dd>
                    ) }
                </div>
                <div>
                    <dt className="text-gray-600">Referensi</dt>
                    <dd>
                        <MovementReference
                            movement={ movement }
                            returnTo={ returnTo }
                            onExpenseDetail={ onExpenseDetail }
                        />
                    </dd>
                </div>
                <div>
                    <dt className="text-gray-600">Waktu</dt>
                    <dd>{ recordedAt ? <time dateTime={ recordedAt }>{ formatCashSessionDate(recordedAt) }</time> : '—' }</dd>
                </div>
                <div>
                    <dt className="text-gray-600">Dicatat oleh</dt>
                    <dd>{ actor || '—' }</dd>
                </div>
            </dl>
        </li>
    );
}

MovementRow.propTypes = {
    movement: PropTypes.object.isRequired,
    returnTo: PropTypes.string.isRequired,
    onExpenseDetail: PropTypes.func.isRequired
};

export default function CashMovementHistory({ sessionId, closed }) {
    const [searchParams, setSearchParams] = useSearchParams();
    const { pathname, search, hash, state: locationState } = useLocation();
    const [revision, setRevision] = useState(0);
    const [summaryResult, setSummaryResult] = useState(null);
    const [pageResult, setPageResult] = useState(null);
    const [expenseId, setExpenseId] = useState(null);

    const returnTo = `${ pathname }${ search }${ hash }`;
    const requestedPage = Number(searchParams.get('movementPage'));
    const requestedSize = Number(searchParams.get('movementSize'));
    const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 2147483647
        ? requestedPage : 1;
    const size = PAGE_SIZES.includes(requestedSize) ? requestedSize : 20;
    const pageKey = `${ page }/${ size }/${ revision }`;
    const summaryPending = summaryResult?.revision !== revision;
    const pagePending = pageResult?.key !== pageKey;
    const summary = summaryPending ? null : summaryResult.data;
    const ledger = pagePending ? null : pageResult.data;
    const lastPage = Math.max(1, ledger?.totalPages ?? 1);
    const correctingPage = Boolean(ledger && page > lastPage);
    const canGoBack = !pagePending && !correctingPage && page > 1;
    const canGoForward = !pagePending && page < lastPage;
    const refreshing = summaryPending || pagePending || correctingPage;
    let pageMessage = '';

    if (pagePending || correctingPage) {
        pageMessage = 'Memuat pergerakan kas...';
    } else if (ledger?.content.length) {
        pageMessage = `Halaman ${ page } dari ${ lastPage } · ${ ledger.totalElements } pergerakan`;
    } else if (ledger) {
        pageMessage = 'Belum ada pergerakan kas yang tercatat pada sesi ini.';
    }

    useEffect(() => {
        const controller = new AbortController();
        const loadSummary = async () => {
            try {
                const { data: response } = await cashSessionApi.getExpectedCash(sessionId, {
                    signal: controller.signal,
                    timeout: 15000
                });
                const data = response?.data;
                if (data?.sessionId !== sessionId || TOTAL_FIELDS.some(([key]) => data[key] == null)) {
                    throw new Error('Invalid cash reconciliation response');
                }
                if (!controller.signal.aborted) {
                    setSummaryResult({
                        revision,
                        data
                    });
                }
            } catch {
                if (!controller.signal.aborted) {
                    setSummaryResult({
                        revision,
                        data: null
                    });
                }
            }
        };
        loadSummary();
        return () => controller.abort();
    }, [sessionId, revision]);

    useEffect(() => {
        const controller = new AbortController();
        const loadMovements = async () => {
            try {
                const { data: response } = await cashSessionApi.getSessionMovements(sessionId, {
                    page,
                    size
                }, { signal: controller.signal });
                const data = response?.data;
                if (!Array.isArray(data?.content) || !Number.isInteger(data.totalPages)
                    || !Number.isInteger(data.totalElements)) {
                    throw new Error('Invalid cash movement page');
                }
                if (!controller.signal.aborted) {
                    setPageResult({
                        key: pageKey,
                        data
                    });
                }
            } catch {
                if (!controller.signal.aborted) {
                    setPageResult({
                        key: pageKey,
                        data: null
                    });
                }
            }
        };
        loadMovements();
        return () => controller.abort();
    }, [sessionId, page, size, pageKey]);

    useEffect(() => {
        if (!correctingPage) return;

        const next = new URLSearchParams(searchParams);
        next.set('movementPage', String(lastPage));
        setSearchParams(next, {
            replace: true,
            state: locationState,
            preventScrollReset: true
        });
    }, [correctingPage, lastPage, locationState, searchParams, setSearchParams]);

    const updatePage = (nextPage, nextSize = size) => {
        if (nextPage === page && nextSize === size) return;

        const next = new URLSearchParams(searchParams);
        next.set('movementPage', String(nextPage));
        next.set('movementSize', String(nextSize));
        setPageResult(null);
        setSearchParams(next, {
            state: locationState,
            preventScrollReset: true
        });
    };

    return (
        <Paper className="space-y-4 p-4 md:p-5" component="section" aria-labelledby="cash-movement-history-heading">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 id="cash-movement-history-heading" className="text-lg font-bold">Riwayat pergerakan kas</h3>
                    <p className="text-sm text-gray-600">Riwayat uang tunai. Pembayaran nontunai tidak memengaruhi kas di laci.</p>
                </div>
                <Button
                    variant="outlined"
                    aria-disabled={ refreshing }
                    sx={ PAGE_BUTTON_STYLE }
                    onClick={ () => {
                        if (!refreshing) setRevision(value => value + 1);
                    } }
                >
                    Muat ulang riwayat
                </Button>
            </div>

            <section className="rounded-lg border border-gray-200 p-4" aria-labelledby="cash-movement-summary-heading">
                <h4 id="cash-movement-summary-heading" className="mb-3 font-semibold">Ringkasan kas seluruh sesi</h4>
                { closed && (
                    <p className="mb-3 text-sm text-gray-600">
                        Ringkasan memakai pergerakan kas yang tercatat. Hasil resmi tersimpan di Penutupan dan rekonsiliasi.
                    </p>
                ) }
                { summaryPending ? <p role="status">Memuat ringkasan kas...</p> : summary ? (
                    <dl className="grid grid-cols-1 gap-3 [overflow-wrap:anywhere] sm:grid-cols-2 lg:grid-cols-4">
                        { TOTAL_FIELDS.map(([key, label]) => (
                            <div key={ key }>
                                <dt className="text-sm text-gray-600">{ label }</dt>
                                <dd className="text-lg font-semibold tabular-nums">{ formatRupiah(summary[key]) }</dd>
                            </div>
                        )) }
                    </dl>
                ) : <Alert severity="error">Ringkasan kas gagal dimuat. Gunakan Muat ulang riwayat.</Alert> }
            </section>

            <nav aria-label="Navigasi halaman pergerakan kas" className="flex flex-wrap items-center gap-2">
                <TextField
                    select
                    size="small"
                    label="Per halaman"
                    value={ size }
                    className="w-32"
                    onChange={ event => updatePage(1, event.target.value) }
                >
                    { PAGE_SIZES.map(value => <MenuItem key={ value } value={ value }>{ value }</MenuItem>) }
                </TextField>
                <Button
                    aria-disabled={ !canGoBack }
                    sx={ PAGE_BUTTON_STYLE }
                    onClick={ () => {
                        if (canGoBack) updatePage(page - 1);
                    } }
                >
                    Sebelumnya
                </Button>
                <Button
                    aria-disabled={ !canGoForward }
                    sx={ PAGE_BUTTON_STYLE }
                    onClick={ () => {
                        if (canGoForward) updatePage(page + 1);
                    } }
                >
                    Berikutnya
                </Button>
            </nav>

            <p role="status" className="text-sm text-gray-600">{ pageMessage }</p>
            { !pagePending && !ledger && (
                <Alert severity="error">Daftar pergerakan kas gagal dimuat. Gunakan Muat ulang riwayat.</Alert>
            ) }
            { !correctingPage && ledger?.content.length > 0 && (
                <ul aria-label="Daftar pergerakan kas" className="m-0 list-none p-0">
                    { ledger.content.map(movement => (
                        <MovementRow
                            key={ movement.id }
                            movement={ movement }
                            returnTo={ returnTo }
                            onExpenseDetail={ setExpenseId }
                        />
                    )) }
                </ul>
            ) }

            <CashMovementExpenseDialog expenseId={ expenseId } onClose={ () => setExpenseId(null) } />
        </Paper>
    );
}

CashMovementHistory.propTypes = {
    sessionId: PropTypes.number.isRequired,
    closed: PropTypes.bool.isRequired
};
