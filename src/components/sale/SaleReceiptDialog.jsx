import { useId } from 'react';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Typography
} from '@mui/material';
import PropTypes from 'prop-types';

import { formatCashSessionDate } from '@components/cash-session/cash-session-date.js';
import { formatRupiah } from '@components/cash-session/cash-session-money.js';
import { formatQuantity } from '@utils/quantity-utils.js';

const money = value => value == null ? '—' : formatRupiah(value);
const PAYMENT_LABELS = {
    CASH: 'Tunai (CASH)',
    QRIS: 'QRIS'
};

export function SaleReceiptAmounts({ sale }) {
    return (
        <dl className="cashier-checkout__receipt" aria-label="Nilai resmi penjualan dari server">
            <div>
                <dt>Subtotal</dt>
                <dd>{ money(sale.subtotalAmount) }</dd>
            </div>
            <div>
                <dt>Diskon</dt>
                <dd>{ money(sale.discountAmount) }</dd>
            </div>
            <div className="cashier-checkout__receipt-total">
                <dt>Total</dt>
                <dd>{ money(sale.totalAmount) }</dd>
            </div>
            <div>
                <dt>Dibayar · { PAYMENT_LABELS[sale.paymentType] || sale.paymentType || '—' }</dt>
                <dd>{ money(sale.paidAmount) }</dd>
            </div>
            <div>
                <dt>Kembalian</dt>
                <dd>{ money(sale.changeAmount) }</dd>
            </div>
        </dl>
    );
}

export default function SaleReceiptDialog({ sale, onClose }) {
    const titleId = useId();
    const itemsId = useId();

    return (
        <Dialog open onClose={ onClose } maxWidth="xs" fullWidth aria-labelledby={ titleId }>
            <DialogTitle id={ titleId }>Struk penjualan</DialogTitle>
            <DialogContent dividers>
                <Stack spacing={ 2 } sx={ { overflowWrap: 'anywhere' } }>
                    <div>
                        <Typography fontWeight={ 700 }>{ sale.code }</Typography>
                        { sale.createdAt && <Typography variant="body2">{ formatCashSessionDate(sale.createdAt) }</Typography> }
                    </div>
                    <section aria-labelledby={ itemsId }>
                        <Typography id={ itemsId } component="h3" variant="subtitle2">Barang terjual</Typography>
                        { sale.saleItems?.length ? (
                            <ul className="divide-y">
                                { sale.saleItems.map(line => (
                                    <li key={ `${ line.item?.sku }-${ line.stockLocation }` } className="py-2">
                                        <Typography fontWeight={ 600 }>{ line.item?.name || line.item?.sku || 'Barang' }</Typography>
                                        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
                                            <span>{ formatQuantity(line.quantity, line.item?.baseUnitOfMeasure) } × { money(line.unitPrice) }</span>
                                            <strong>{ money(line.subtotal) }</strong>
                                        </div>
                                    </li>
                                )) }
                            </ul>
                        ) : (
                            <Typography variant="body2" color="text.secondary">Rincian barang tidak tersedia.</Typography>
                        ) }
                    </section>
                    <SaleReceiptAmounts sale={ sale } />
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button autoFocus onClick={ onClose }>Tutup struk</Button>
            </DialogActions>
        </Dialog>
    );
}

SaleReceiptAmounts.propTypes = {
    sale: PropTypes.object.isRequired
};

SaleReceiptDialog.propTypes = {
    sale: PropTypes.object.isRequired,
    onClose: PropTypes.func.isRequired
};
