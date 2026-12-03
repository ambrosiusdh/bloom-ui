const AUTH = {
    currentUser: '/api/auth/current',
    login: '/api/auth/login',
    logout: '/api/auth/logout'
}

const ITEM = {
    list: '/api/items',
    create: '/api/items',
    update: sku => `/api/items/${sku}`,
    detail: sku => `/api/items/${sku}`,
    deactivate: sku => `/api/items/${sku}`,
    auditLog: sku => `/api/items/${sku}/audit-log`,
    barcode: sku => `/api/items/${ encodeURIComponent(sku) }/barcode`,
    bulkBarcode: '/api/items/barcode/bulk',
}

const ITEM_CATEGORY = {
    list: '/api/item-categories',
    create: '/api/item-categories',
    detail: code => `/api/item-categories/${code}`,
    update: code => `/api/item-categories/${code}`,
    deactivate: code => `/api/item-categories/${code}`,
    itemCount: code => `/api/item-categories/${code}/items/count`,
}

const SALE = {
    list: '/api/sales',
    detail: '/api/sales/details',
    create: '/api/sales',
    checkoutStatus: '/api/sales/checkout-status',
    print: '/api/print'
}

const GOODS_RECEIPT = {
    list: '/api/goods-receipts',
    create: '/api/goods-receipts',
    detail: '/api/goods-receipts/details',
    submission: '/api/goods-receipts/submission',
    cancel: '/api/goods-receipts/cancel'
}

const STOCK_ADJUSTMENT = {
    list: '/api/stock-adjustments',
    create: '/api/stock-adjustments',
    detail: `/api/stock-adjustments/details`,
    csvParse: '/api/stock-adjustments/csv-parse',
    template: '/api/stock-adjustments/template'
}

const STOCK_MOVEMENT = {
    list: '/api/stock-movements'
}

const STOCK_TRANSFER = {
    create: '/api/stock-transfers',
    list: '/api/stock-transfers',
    details: '/api/stock-transfers/details'
}

const CASH_SESSION = {
    list: '/api/cash-sessions',
    current: '/api/cash-sessions/current',
    open: '/api/cash-sessions/open',
    detail: sessionId => `/api/cash-sessions/${ sessionId }`,
    movements: sessionId => `/api/cash-sessions/${ sessionId }/movements`,
    expectedCash: sessionId => `/api/cash-sessions/${ sessionId }/expected-cash`,
    close: sessionId => `/api/cash-sessions/${ sessionId }/close`
}

const DASHBOARD = {
    overview: '/api/dashboard/overview',
    operationalOverview: '/api/dashboard/operational-overview'
}

const SUPPLIER = {
    list: '/api/suppliers',
    create: '/api/suppliers',
    detail: code => `/api/suppliers/${ encodeURIComponent(code) }`,
    update: code => `/api/suppliers/${ encodeURIComponent(code) }`,
    activation: code => `/api/suppliers/${ encodeURIComponent(code) }/activation`,
    outstandingBalance: code => `/api/suppliers/${ encodeURIComponent(code) }/outstanding-balance`
}

const EXPENSE = {
    list: '/api/expenses',
    create: '/api/expenses',
    detail: expenseId => `/api/expenses/${ expenseId }`,
    void: expenseId => `/api/expenses/${ expenseId }/void`
}

const SUPPLIER_PAYMENT = {
    create: '/api/goods-receipts/payments',
    history: '/api/goods-receipts/payments'
}

export {
    AUTH,
    ITEM,
    ITEM_CATEGORY,
    SALE,
    GOODS_RECEIPT,
    EXPENSE,
    SUPPLIER_PAYMENT,
    STOCK_ADJUSTMENT,
    STOCK_MOVEMENT,
    STOCK_TRANSFER,
    CASH_SESSION,
    DASHBOARD,
    SUPPLIER
}
