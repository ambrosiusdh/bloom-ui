const CASH_FIELDS = new Set([
    'openingCash',
    'totalCashIn',
    'totalCashOut',
    'expectedClosingCash',
    'actualClosingCash',
    'difference',
    'amount'
]);
const MONEY_FIELDS = [
    ...CASH_FIELDS,
    'maximumAmount',
    'price',
    'unitPrice',
    'purchasePrice',
    'subtotal',
    'lineTotal',
    'subtotalAmount',
    'discountAmount',
    'totalAmount',
    'paidAmount',
    'changeAmount',
    'outstandingAmount',
    'totalPostedAmount',
    'salesAmount',
    'totalSalesAmount',
    'activeExpenseAmount',
    'revenue'
];

// Consume full JSON strings so text inside a message cannot be mistaken for a field.
const MONEY_TOKEN = new RegExp(
    String.raw`("(${ MONEY_FIELDS.join('|') })"\s*:\s*)(-?(?:0|[1-9]\d*)(?:\.\d+)?)(?=\s*[,}])|"(?:[^"\\]|\\.)*"`,
    'g'
);

export const preserveMoneyTokens = (body, preserveCash = false) => {
    if (typeof body !== 'string') return body;

    return body.replace(MONEY_TOKEN, (token, prefix, field, amount) => {
        // Any whole amount longer than 15 digits can only come from a read.
        if (amount !== undefined && ((preserveCash && CASH_FIELDS.has(field)) || /^-?\d{16}/.test(amount))) {
            return `${ prefix }"${ amount }"`;
        }
        return token;
    });
};
