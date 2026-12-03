# QA1119-G4P negative initial-payment correction

Status: **IMPLEMENTED in source**, 2026-11-19.

## Cause and correction

`BloomMoneyField.parseGroupedMoney` discarded every character except digits and the configured decimal separator. This converted `-1` into canonical `1` before the existing positive-payment validator ran. The same filtering could hide alphabetic or other malformed input. It affected receipt initial payments, supplier payments, cashier money fields, expense entry, and cash-session amount entry because they share the component.

The parser now preserves signs and unsupported characters. It removes valid locale grouping only, retaining malformed grouping as invalid canonical draft text that round-trips to the entered display. Valid single-digit editing regroups existing valid amounts; paste is checked as the supplied string. Caret handling treats invalid separators as entered characters so an invalid draft remains editable. No Number conversion or decimal rounding was added.

The shared money validator reports **Nominal pembayaran tidak boleh negatif.** for a negative payment. Existing required, numeric-format, positive-payment, integer-digit, and four-decimal checks remain in effect. Cash opening/counting rules that permit zero remain unchanged.

Receipt review already validates the draft through `validateReceipt` and `validatePayment`. Submission now also checks the exact prepared initial payment before allocating an attempt or sending a request, preventing a stale or invalid prepared amount from bypassing draft validation. Existing retained attempts still use their original read-only recovery path; overpayment remains server-authoritative.

Backend controller, request/response DTOs, validation, goods-receipt service, and supplier-payment service were re-inspected. The nested payment requires a positive amount fitting NUMERIC(19,4), and stock/receipt/payment posting remains atomic. No API or backend change is needed.

## Changed files

- `src/components/_ui/BloomMoneyField.jsx`: preserve invalid intent, locale conversion, and caret behavior.
- `src/components/cash-session/cash-session-money.js`: explicit Indonesian negative-amount message.
- `src/stores/modules/goods-receipt-create.js`: validate the prepared initial payment before submission.
- `src/test/components/_ui/BloomMoneyField.test.jsx`: typing/paste, malformed input, precision, and grouping regressions.
- `src/test/pages/goods-receipt/GoodsReceiptCreateExtensions.test.jsx`: review/submission rejection and valid full-payment regressions.
- `src/test/pages/goods-receipt/SupplierPayment.test.jsx`: shared-field negative input across all payment methods.
- `src/test/components/cashier/CashierCheckout.test.jsx`: negative cash typing/paste cannot reach sale confirmation.
- `docs/architecture/release-1-frontend-contract.md`, `docs/plans/release-1-frontend-roadmap.md`, and this report: correction status and evidence.

## Checks

- Focused regression run passed **101 tests across four files**: shared money field, receipt creation extension, supplier payment, and cashier checkout.
- Both typing and pasting `-1` and `-0,0001` are covered. Tests also reject zero, blank, malformed characters/grouping/repeated decimals, and a fifth decimal place before review and submission.
- Tests verify valid partial and full BANK_TRANSFER, QRIS, and CASH requests, all four fractional digits including trailing zeroes, valid grouping, and existing Backspace behavior. Existing overpayment rejection, session rollover, account isolation, incomplete response, and unknown-result recovery cases remain in the focused run.
- A separate browser harness on port 5175 imports the actual receipt screen and components, with local in-memory reads and financial submission disabled. Its API fallback is directed to an unavailable local port rather than the running backend.
- Browser typing and clipboard paste retained `-1` and `-0,0001`, marked the amount invalid, focused the input, displayed Indonesian feedback, and opened zero dialogs. Valid `4,1234` and `12,5000` amounts opened partial/full payment review with advisory remaining balances 8.3766 and 0. No browser confirmation was submitted.
- Screenshot: `C:/Users/Ambrosius David H/.codex/visualizations/2026/11/17/01a1e9e8-5573-7673-8287-3079c734685f/QA1119-G4P-negative-payment.jpg`.

- Full single-worker suite passed **587 tests across 75 files** (`npm test -- --maxWorkers=1`).
- Production build, targeted ESLint, and Git whitespace checks passed. Existing Browserslist age and large-bundle build warnings remain.
- Logs are retained in ignored `output/qa1119-negative-{focused,full,build,lint}.log` files. The temporary isolated QA server was stopped after browser verification.

## Data protection and limitations

No financial history, database, protected receipt **GR/XI-2026/0001**, or cash session **18** was modified. No running application service was restarted, and no payment service was used. The temporary isolated QA server is separate from existing services. No commit or push was made.

Live financial integration is intentionally excluded from this correction. Browser checks cover receipt entry/review; automated mocked checks cover submission and the other shared payment workflows. Other existing money-field consumers are covered by the full regression suite rather than live financial operations.
