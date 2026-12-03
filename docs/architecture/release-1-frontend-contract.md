# Bloom Release 1 Frontend Contract

Last updated: 2026-11-30

## 1. Purpose

This document defines the Release 1 frontend behavior and frontend/backend boundaries for Bloom UI. It is a guardrail for small, reviewable React PRs; it is not a replacement for the backend domain contract.

When sources disagree, use this order:

1. Confirmed product decisions in this document.
2. The backend Release 1 domain contract for business invariants and authoritative calculations.
3. Implemented backend controller, request DTO, response DTO, validation, and service behavior.
4. Current frontend behavior.

A confirmed product decision is not automatically an implemented API contract. Any mismatch between this document and backend code remains a backend gate for the affected frontend PR.

## 2. Current implementation versus Release 1 target

### 2.1 Verified current baseline

Bloom UI is currently a JavaScript React application:

- React 19 and Vite 6.
- JavaScript and JSX source files; no TypeScript application baseline.
- React Router for client-side routing.
- Axios through the existing shared API wrapper.
- Zustand feature stores for shared client and server-derived state.
- Material UI, Sass, and existing utility styles.
- Vitest, React Testing Library, and jsdom for frontend tests.
- PropTypes and existing ESLint rules for current runtime/static checks.
- UXI-01 appearance foundation is implemented: first use renders in light mode; operators can choose
  `Terang`, `Gelap`, or `Ikuti sistem`; the explicit browser/device-local choice resolves before
  application paint; system mode follows later operating-system changes; and shared Operational Blue,
  semantic state, focus, surface, text, border, and disabled tokens drive both MUI and existing shell
  styles without an account preference or backend endpoint.
- The Bloom brand mark is implemented as a calm blue flower in the browser tab and the back-office
  sidebar brand slot, replacing the Vite placeholder and the temporary letter mark without changing
  navigation or business-domain behavior.
- FE-04 cashier-focused layout is implemented: `/cashier` uses a focused shell with a clear back-office escape while preserving the route and shared theme.
- FE-05 back-office navigation accessibility is implemented: current destinations are semantically grouped, route-active, keyboard accessible, and usable as a responsive drawer without adding or changing routes.
- FE-03 cross-tab logout follow-up (Round 11, R11-E4N7) is implemented. A confirmed server logout
  broadcasts a credential-free signal on the Bloom origin. Receiving tabs clear their authenticated user,
  discard pending auth responses, and unmount protected content before redirecting to sign-in. A page
  restored from the browser back/forward cache verifies its session before rendering protected content.
  Sign-in retains the requested path, query, and hash. Tab-local drafts and recovery keep their existing
  account ownership checks. Live two-tab verification used read-only detail for closed cash session #19
  and covered automatic redirect, Back, reload, and sign-in return.
- FE-06 item-category reliability is implemented: active-category list/create/edit/deactivate flows match the current backend contract and cover explicit async, validation, conflict, pending, success, confirmation, and focus behavior.
- UXI-04 approved item-category UX is implemented: the paged active list groups name, code, and description; presents separate update actor/time facts with explicit fallbacks; provides 44-pixel named icon actions and labelled narrow records; links create/edit breadcrumbs back to the list; and preserves validated input, conflict recovery, safe cascade-aware deactivation, and deliberate result focus. Category barcode printing resolves up to 100 active items through the backend-supported category filter before sending their SKUs to the existing bulk-barcode PDF endpoint; empty, loading, failed, and over-limit results stay explicit without inventing a category-print contract.
- UXI-05 approved cash-session current/history/opening UX is implemented: `/cash-sessions` is the single `Sesi kas` destination, composes the separately verified current-session read above the separately requested server-paged history, preserves the backend-confirmed no-session meaning, accepts Indonesian-formatted opening cash while sending only canonical `openingCash`, exposes explicit range/total/page/navigation context, and keeps every history fact available in labelled narrow records without predicting reconciliation.
- UXI-06 approved cash-session close/reconciliation/detail UX is implemented: the close dialog requests its expected-cash preview after closing starts; Indonesian actual-cash input is frozen into a cancel-first review before one locked close; uncertain outcomes require status recovery; final expected cash, actual cash, variance, audit facts, and conflict replacement come from server responses; and a fresh current-session read must verify no open session before the next open action appears. Current, history, and detail use one Jakarta/WIB timestamp pattern, while narrow actions and detail sections preserve an explicit non-wrapping hierarchy.
- The UXI-06 cash-entry shortcut is implemented. When the physical count matches a usable server preview, `Salin ke kas aktual` copies the exact whole-rupiah amount into the editable actual-cash field. The field starts blank, the operator still reviews and confirms the close, and the server determines the final reconciliation.
- UXI-07 approved cashier discovery/cart UX is implemented: the session-gated workspace uses the approved continuous catalog/transaction split, moves full session management behind a compact header control, keeps category-aware manual/scanner discovery beside one persistent transaction panel, uses compact UOM-aware quantity rows and advisory STORE checks, and offers one-step undo after removing a line. Whole-rupiah line/subtotal/discount/estimated-total and live cash-change hints remain non-authoritative; existing sale fields prepare CASH/QRIS tender with practical cash shortcuts, cart cancellation stays confirmed, and narrow desktop stacks into one document flow while keeping stock visible. Scanner wording reports capability without claiming a connected device; FE-19 physical store-laptop verification remains outstanding.
- UXI-08 approved checkout/durable-recovery UX is implemented: `Tinjau pembayaran` replaces only the transaction panel with a compact frozen review; CASH sends tendered cash while QRIS sends the externally confirmed exact settlement; and one account-bound exact request/idempotency key is verified in tab storage before POST. Definitive rejection restores editable intent and focused guidance, while ambiguous outcomes survive navigation/reload and permit only same-key status checks or exact replay without mutating the cart or navigating away.
- UXI-08 checkout appearance and QRIS-entry follow-up is implemented: preparation, review,
  retained-cart, and recovery surfaces use the shared light/dark semantic tokens. Choosing QRIS
  prefills the editable settlement field from the explicitly advisory displayed estimate, and cart
  or discount changes refresh that prefill; the backend still recalculates the official total and
  rejects any QRIS settlement that is not an exact match. Focused checkout coverage passes 17 tests;
  the full single-worker suite passes 491 tests across 71 files, followed by targeted lint and the
  production build.
- UXI-09 approved sale-result/printing UX is implemented: the completed sale replaces the cart with
  the server-returned reference, subtotal, discount, total, tender, payment method, and change before
  a separate sale-reference-only print operation begins. Pending printing locks duplicate requests;
  failure leaves the confirmed sale intact and retryable; success reports only print-service
  acknowledgement and directs the operator to check the printer. The result preserves encoded sale
  detail access and requires an explicit new-sale reset before cashier entry resumes.
- UXI-10 approved sales-history/detail/reprint UX is implemented: the history keeps only the
  backend-supported code, creator, start-date, and end-date filters; uses the shared Bloom-themed
  Indonesian calendar-range control while retaining canonical URL/backend dates; exposes stable
  server page/range context; and switches from labelled wide rows to
  grouped narrow records without page-level horizontal panning. Detail has one page heading and
  separate transaction/status, server-value, persisted-line, and reprint sections. Statuses, money,
  UOM, and location remain backend-returned facts, while reprint stays a duplicate-locked,
  sale-reference-only operation whose failure never changes the recorded sale.
- UXI-11 approved item-list/detail/location-inventory UX is implemented: the active list uses the
  backend-supported name-or-SKU and category filters, stable server paging, grouped item identity,
  whole-rupiah prices, explicit UOM/fraction policy, and separate STORE/WAREHOUSE balances.
  Detail preserves the server-reported movement locks and exposes item-scoped stock history, barcode,
  and edit access. Compact named 44-pixel actions and labelled narrow records retain every fact without
  page-level horizontal panning or frontend stock aggregation. Bulk barcode selection is opt-in so
  checkboxes appear only after `Pilih untuk cetak`; selected rows may request per-item copies while
  enforcing the backend's 100-label PDF limit and preserving pending, failure, and success feedback.
- Round 10 single-item barcode download is implemented. `Unduh PDF` in the item barcode dialog
  reads one label from `GET /api/items/{encodedSku}/barcode`. The preview and explicit `Cetak`
  action remain available. Bulk uses one SKU entry per requested copy, and the category workflow
  uses the active item list with one copy per item.
- UXI-12 approved item-create/edit/deactivation UX is implemented: create groups identity and sales,
  quantity rules, and optional location-specific opening balances while preserving exact decimal edit
  strings for the backend's atomic request. Whole/fractional guidance, first-invalid-field focus,
  retained validation/conflict input, and duplicate-submit protection remain explicit. Edit separates
  mutable metadata from backend-reported UOM/fraction locks and read-only STORE/WAREHOUSE balances.
  Deactivation uses cancel-first confirmation, retains history and balances, blocks duplicate requests,
  preserves retry context on failure, and focuses the returned result without implying deletion.
- Item duplicate-SKU validation follow-up is implemented: create and edit recognize only HTTP 409
  with backend code `item_sku_already_exists`, show `SKU [<submitted SKU>] sudah digunakan. Gunakan
  SKU lain.` beside the accessibly associated SKU field, and focus it after submission unlocks.
  Rejection preserves every entered value, including exact opening-quantity strings, without success
  navigation or automatic retry. Other conflicts retain their existing generic/refresh handling;
  unrecognized failures retain the normalized fallback. See the
  [contract and verification record](../plans/fe-10-11-duplicate-sku-validation.md).
- UXI-13 approved stock-movement history/detail UX is implemented: the backend-paged ledger retains
  exact SKU, direction, and location filters with URL state, page-one reset, result announcements, and
  focus recovery. Wide columns and labelled narrow records group item/SKU/UOM, direction/signed exact
  quantity/source, location, before-to-after balance, and actor/time without page-level horizontal
  panning. One named 44-pixel action opens an accessible in-context modal using only the selected row's
  server-returned facts; it links only to already-supported source routes and never requests or invents
  a stock-movement detail endpoint. `Buat transfer stok` remains the primary action under the combined
  `Pergerakan stok` destination.
- UXI-14 approved stock-adjustment UX is implemented: history retains backend-supported reference and
  date filters with URL state through the shared Bloom-themed calendar-range control, explicit server
  paging/order context, filtered-empty recovery, named
  detail actions, and grouped narrow records. Creation uses keyboard-searchable active-item selection
  with SKU/category/UOM/fraction policy, explicit ADD/REMOVE positive-delta versus CORRECTION
  absolute-target meaning, UOM-aware exact quantities, frozen cancel-first confirmation, one durable
  exact-request quarantine, retained definitive rejection, and server-confirmed result/movement facts.
  Detail and result views keep backend-reported previous/new balances together without page-level
  horizontal panning; the browser never calculates final stock authoritatively.
- UXI-15 approved stock-transfer UX is implemented: creation discovers active items across every
  backend page through keyboard-searchable name/SKU selection, keeps explicit opposite source and
  destination locations with a labelled swap, presents advisory source availability, and accepts
  item-bound UOM/fraction-aware exact quantities plus an optional description. A cancel-first frozen
  confirmation repeats the complete intent before one duplicate-locked POST. Definitive rejection
  refreshes server item facts while preserving editable input; ambiguous outcomes retain only the
  exact account-bound request/key for safe replay, quarantine other-account recovery, and fail closed
  on key conflict. The result replaces the form with backend-confirmed transfer facts and an existing
  stock-movement route, while wide and narrow layouts preserve reading order without frontend stock
  calculations or new endpoints.
- Stock-transfer QA extension is implemented (2026-11-09): one or more distinct item lines share
  opposite source/destination locations and an optional note. Every line has exact quantity,
  UOM/fraction policy, advisory source stock, indexed validation, and frozen confirmation.
  Definitive batch rejection retains editing strings and returned field errors; pending locks
  duplicates, while unknown outcomes retain the exact account-owned payload/key and permit only
  an explicitly requested same-key replay. All returned lines must match before success is shown.
  Persisted `/stock-transfers` history and `/stock-transfers/:code` detail use the verified backend
  reads, immutable line snapshots, audit facts, and associated OUT/IN movements. Transfer movement
  references now navigate to their parent. Historical single-item records remain readable, including
  an explicit missing-movement state on older responses. See the
  [contract, QA evidence, and running-server limitation](../plans/stock-transfer-qa-extension.md).
- UXI-16 approved supplier list/detail UX is implemented: the URL-backed read model retains the
  backend-supported name/code/contact/address search, active/inactive filtering, explicit range/page
  controls, and stale-response protection. Wide columns become labelled grouped records before the
  audited 768-pixel overflow boundary; each row keeps contact, lifecycle, updater/time, a named
  44-pixel detail action, and an independently recoverable balance read returned by the existing
  server aggregate. Detail groups immutable identity, complete contact and audit facts, explicit
  inactive meaning, and the server-returned total/paid/outstanding summary without calculating debt.
- UXI-17 approved supplier maintenance UX is implemented: create explains the backend's trim-and-
  uppercase code normalization before the permanent identity is committed, retains every field on a
  duplicate conflict, and explains that inactive suppliers continue to reserve their codes. Edit
  keeps the code disabled and outside keyboard order while changing only supported master data.
  Deactivation remains a separate duplicate-locked, history-preserving lifecycle action with
  cancel-first focus, Escape restoration, retryable failure, and a focused backend-confirmed inactive
  result. The complete form stays single-column through the approved narrow-desktop boundary.
- Supplier reactivation QA extension is implemented (2026-11-18). Authenticated users can confirm
  `Aktifkan pemasok` on inactive supplier detail through the existing activation endpoint.
  The saved supplier response updates status and invalidates list reads while preserving immutable
  code/contact/history. Dedicated browser QA verified inactive-to-active search and receipt selection.
- UXI-18 approved goods-receipt history/detail UX is implemented: receipt code, exact supplier code,
  supplier name, received-date range, page, and page size remain URL-backed and map only to supported
  backend filters. The shared themed range picker removes manual date entry without changing those
  canonical calendar-date parameters. History renders backend-returned `UNPAID`, `PARTIALLY_PAID`, and `PAID` states plus
  total, paid, and outstanding values without client inference; no unsupported cross-page payment-
  status filter is added. Wide rows become labelled grouped records before the audited narrow-
  desktop overflow boundary. Detail presents one page heading, receipt/audit and financial facts,
  then exact received item/UOM/location/price/subtotal lines before the separately owned supplier-
  payment action. History paging uses the same numbered control with icon-only previous/next actions
  as the item and item-category lists.
- Unpaid receipt cancellation QA extension is implemented (2026-11-18). Detail reached from receipts
  or payables exposes `Batalkan penerimaan` only when the backend returns `canCancel: true`.
  The reasoned confirmation explains original-location stock reversal and payable removal. Pending
  requests lock duplicates. Confirmed rejections retain the reason with Indonesian constraint copy.
  Unknown outcomes require a fresh detail read before cancellation or payment actions resume.
  Success renders saved audit facts, original lines/totals, zero server outstanding, and a filtered
  reversal ledger link. Cancelled receipts expose no payment or cancellation action. The query
  endpoint supports slash-containing references. Backend Flyway V23 must precede this frontend.
  See the [contract and dedicated QA results](../plans/supplier-reactivation-receipt-cancellation.md).
- UXI-19 approved goods-receipt creation/recovery UX is implemented: explicit Indonesian
  `DD-MM-YYYY`, 24-hour time, and WIB/WITA/WIT inputs map to the existing receipt Instant contract;
  compact two-column-to-single-column lines preserve repeated SKU/location entries and exact decimal
  strings. The browser presents only a clearly advisory input estimate. Cancel-first review, one
  locked pending request, definitive rejection, and tab-durable ambiguous recovery retain the exact
  payload and idempotency key. Success renders only backend-confirmed receipt, item, total, paid,
  outstanding, and payment-status facts. The November receipt-creation extension adds optional
  custom codes and atomic initial payments, with automatic codes and no payment as defaults.
  Ambiguous submissions now resolve only through the original-key read-only submission lookup;
  a missing result stays locked. See the [extension contract and verification](../plans/receipt-initial-payment-custom-code.md).
- UXI-20 approved payable-discovery/receipt-debt-detail UX is implemented: `/payables` retains only
  the approved receipt-reference and supplier-name discovery choices plus URL-backed server paging,
  explicit range/page controls, filtered-empty recovery, and stale-response protection. Wide rows
  become labelled grouped records before the audited narrow-desktop overflow boundary while keeping
  supplier, receipt, received time, receipt/payment statuses, total, paid, outstanding, and one named
  detail action visible. Payable-context detail uses a receipt-first page heading and return path,
  presents backend financial facts and received lines, then pages the slash-safe query-parameter
  payment-history read model before the separately owned payment mutation. Active/voided history and
  all balances/statuses are rendered from backend responses without browser debt calculation.
- The R9-YH36 payables ordering fix is implemented. Every `/payables` page requests
  `GET /api/goods-receipts` with `sort=createdAt,id,desc`. The backend paginates by creation time,
  newest first, with descending receipt ID for ties. The list preserves the response order and
  labels the displayed `receivedDate` as `Diterima`. Payable detail returns to the same filters,
  page and page size through the back action and breadcrumb.
- UXI-21 approved one-receipt supplier-payment/recovery UX is implemented: exact whole-rupiah amount,
  method, optional reference/note, confirmation-time `paidAt`, receipt, supplier, last-known
  outstanding, and method-specific drawer meaning are frozen behind a cancel-first review. The
  corrected query-parameter POST persists one account-owned request and idempotency key before
  mutation. CASH additionally freezes the reviewed cash-session ID in recovery metadata and freshly
  verifies that same open session before initial submit and every retry; a later session is never
  substituted. Pending, definitive rejection, ambiguous recovery, and confirmed payment states are
  distinct. Success renders the returned payment record, then separately refreshed backend paid,
  outstanding, payment-status, and history facts without frontend balance/status calculation.
- UXI-22 approved expense-history/creation UX is implemented: `/expenses` renders the fixed newest-
  first backend page as labelled records with an explicit result range and paging controls, preserves
  active versus voided status and backend-returned void eligibility, and groups every required fact
  before narrow layouts overflow. Creation validates one positive whole-rupiah amount, the backend category
  vocabulary, and the conditional `OTHER` note; binds the request to the one freshly verified open
  cash-session ID; then freezes those facts behind a cancel-first confirmation. Pending, definitive
  rejection, exact account-owned ambiguous recovery, and confirmed-result states remain distinct.
  Recovery never substitutes a later cash session, and the result renders only the backend-confirmed
  expense record without inferring drawer impact, balances, totals, or reconciliation.
- UXI-23 approved expense-void/reversal UX is implemented: every history record opens audit-rich
  detail before any destructive action, while only fresh backend-eligible records expose the void
  control. Confirmation requires and repeats the retained reason with a cancel-first focus path;
  pending locks the exact original expense, session, amount, and reason. Definitive rejection remains
  distinct from account-owned ambiguous recovery, which can only verify or replay that same operation.
  Confirmed results retain immutable original and server audit facts in separate groups and display
  only the explicitly refreshed server session status and expected cash, without calculating reversal
  effects, balances, or session totals in the browser.
- UXI-24 approved operational dashboard UX is implemented after both backend gates were verified.
  One operational-overview response supplies four compact server-owned summaries, the authoritative
  seven-day daily sales series and period totals, STORE-only stock-attention counts/previews, current
  cash-session detail, semantic drill-downs, and freshness. The screen distinguishes zero values from
  no open session, retains the last successful response through refresh failure and stale states,
  exposes every chart day and a shell-level content bypass to keyboard users, and reflows through
  one-, two-, and three-column layouts. It neither aggregates sales/stock nor ships placeholder
  business data, unsupported filters, or legacy overview values.
- UXI-25 cross-domain verification is complete for the implemented UX rework. The CI-defined
  single-worker suite passes all 483 tests across 70 files; lint, production build, and diff checks
  pass. Read-only browser checks confirm protected-entry context, explicit light/dark/system
  resolution, and no page-level horizontal overflow at 760 CSS pixels or the 720-CSS-pixel reflow
  equivalent of 200% zoom on a 1440-pixel display. No dashboard backend gate remains. Physical
  E81W scanner behavior on the store laptop and physical printer paper/feed/cut output remain
  hardware-only checks; a print-service acknowledgement is not evidence that paper was produced.
  The literal default parallel `npm test` command can still hit cross-domain five-second timeouts
  under local contention, so CI remains pinned to `npm test -- --maxWorkers=1`.
- FE-07 backend receipt reprint is implemented: sale detail calls the backend print endpoint for the existing sale reference with pending, duplicate-click prevention, success, failure, and same-reference retry behavior.
- FE-08 current dashboard reliability is implemented: the existing backend overview metrics have explicit accessible loading, error/retry, zero/empty, refresh, and last-successful-data behavior without frontend aggregation.
- FE-10 item creation is implemented: `/items/new` sends item metadata, the Release 1 UOM/fractional policy, and optional decimal STORE/WAREHOUSE openings through the backend's single atomic create operation, with explicit category, validation, pending, conflict, failure-recovery, success, and focus behavior.
- FE-11 item editing is implemented: `/items/:sku/edit` separates editable metadata from backend-reported UOM/fraction locks, excludes stock mutation, and covers explicit loading, validation, pending, conflict-refresh, success, duplicate-submit, focus, and responsive behavior.
- FE-12 stock movement history is implemented: `/stock-movements` renders the paged backend ledger directly, supports item/direction/location filters, and has an item-scoped entry point without posting or reconstructing stock movements.
- FE-13 stock adjustment is implemented: `/stock-adjustments` and its create/detail routes use decimal editing strings, explicit STORE/WAREHOUSE and ADD/REMOVE/CORRECTION semantics, backend-reported whole/fractional item policy, one frozen confirmation, durable ambiguous-outcome quarantine, and backend-confirmed adjustment/movement results. Active items are read across every backend page instead of through a fixed inventory ceiling. Bulk CSV is not exposed in the Release 1 UI, and the browser never calculates resulting stock.
- FE-14 stock transfer is implemented: `/stock-transfers/new` posts one single-item decimal transfer through the backend's atomic idempotent operation, renders its confirmed reference, and refreshes the affected item data without frontend stock calculations.
- FE-15 current/open cash session is implemented: the cashier workspace consumes a successful `data: null` response as the verified no-session state, keeps HTTP failures separate, and opens one session with backend-confirmed opening cash, identity, timestamp, status, and conflict refresh behavior.
- FE-16 cash-session close and reconciliation is implemented: the current-session surface previews server-calculated expected cash, posts only actual counted cash, renders the final server reconciliation, recovers already-closed conflicts, and locks shared drawer actions until session state is verified.
- FE-17 cash-session history and detail is implemented: back-office users can page and filter the backend session read model, open one session, and review backend-stored reconciliation and audit fields without ledger aggregation or mutation.
- The FE-17 cash-movement history extension is implemented. Session detail shows server-returned
  opening cash, cash in, cash out, and expected drawer cash alongside the paged cash-only audit
  ledger. Reversals appear as separate entries alongside the original history. The QA1123-C5R
  source-navigation follow-up opens existing sale detail by encoded sale code and returns to the
  same session, movement page, and page size. Expenses and their reversals open read-only detail
  by the original expense ID. Available supplier payments and reversals open the encoded receipt
  detail and focus its payment history. The return action restores the same cash session and
  movement pagination. Missing identifiers, missing records, and unsupported source types have
  explicit explanations. The movement API supports page and size, with fixed newest-first order.
  QA1123-C5N2 reported that an existing supplier-payment movement still showed the unavailable
  explanation. The running API's OpenAPI schema exposes the enriched movement fields, and
  isolated route tests confirm the frontend accepts those fields from a serialized response.
  Live acceptance for the reported movement requires verifying its authenticated response and
  the browser round trip.
- FE-18 cashier search and cart is implemented: the focused cashier workspace gates interaction on a verified open session, searches the active backend item read model, handles stale results, and supports duplicate-add, remove, UOM/fraction-aware decimal quantity editing, advisory STORE availability, and deliberate keyboard focus without local totals.
- FE-19's E81W keyboard-wedge adapter and device-informed automated coverage are implemented, but FE-19 remains in progress until the same physical input, focus, feedback, and rapid-scan checks pass on the store laptop.
- FE-20 sale checkout is implemented: the cashier submits only STORE cart-line intent, CASH/QRIS input, and one stable `Idempotency-Key`; it blocks duplicate actions, preserves the exact request/key across safe replay, resolves ambiguous outcomes through the backend status lookup, and clears the cart only after a backend-confirmed sale while rendering backend totals/change.
- FE-21 post-checkout printing is implemented: the cashier first renders and focuses the backend-confirmed sale/reference, then separately calls backend-controlled printing with that reference. A sale-reference-scoped coordinator preserves the completed sale and the same pending print operation across checkout, sale-detail navigation, success, failure, retry, and reprint.
- FE-22 sales history alignment is implemented: list/detail render backend-confirmed decimal lines, totals, payment/lifecycle/correction statuses, tender/change, session/reference, and supported filters without inferring paid state; FE-07 reprint remains separate and available.
- FE-23 supplier list and detail are implemented: back-office users can search and page the backend supplier read model, switch between its supported active/inactive filters, and inspect one supplier by stable immutable code with explicit async, empty, retry, and stale-response behavior.
- FE-24 supplier maintenance is implemented: back-office users can create and edit supplier master data while the stable code remains immutable, handle validation and duplicate-code conflicts without losing input, and deactivate suppliers through a separate accessible confirmation that preserves the record and its history.
- FE-25 goods-receipt history and detail are implemented: back-office users can filter and page the backend receipt read model, inspect supplier identity and persisted decimal UOM/location lines, and review server-returned total, paid, outstanding, receipt status, payment status, references, and timestamps without enrichment or frontend financial calculations. Date filters send `YYYY-MM-DD` calendar dates unchanged; the backend interprets them in the system-wide `bloom.store-zone-id` (default `Asia/Jakarta`) as start-inclusive and next-day-start-exclusive Instants.

Release 1 work must preserve this baseline unless a narrowly scoped PR proves that a dependency change is necessary for its immediate domain. TypeScript migration, TanStack Query adoption, global store replacement, router restructuring, and a global design-system rewrite are not Release 1 prerequisites.

- FE-26 goods-receipt creation is implemented: stable supplier code/item SKU, decimal-string UOM-aware quantities and numeric whole-rupiah purchase prices, explicit per-line location and received time/UTC offset, one confirmed idempotent atomic POST, account-owned tab-persisted draft/recovery, and server-confirmed receipt/payment results. An optional custom code and optional CASH/BANK_TRANSFER/QRIS initial payment are included in that same atomic request. Automatic generation and no payment remain defaults. Unknown outcomes use GET submission lookup with the original key and never repost; 404 remains unresolved. Ownerless legacy attempts remain quarantined. Shared `BloomQuantityField` mechanics are used by receipt entry and the FE-18 cashier wrapper; workflow validation and FE-13 direction/zero rules remain local. Source and isolated browser verification are complete; live verification of the updated backend awaits an authorized rollout. See [extension evidence](../plans/receipt-initial-payment-custom-code.md).
- QA1119-G4P initial-payment input correction is implemented: shared money entry retains negative signs and malformed drafts instead of filtering them into valid positive amounts. Indonesian negative-amount feedback appears before review, and receipt submission separately validates the prepared payment. Blank, zero, malformed, and excess-precision initial payments remain invalid. Whole-rupiah drafts, locale grouping, payment methods, overpayment handling, and retained unknown-outcome recovery are covered. See [correction and isolated verification](../plans/qa1119-negative-initial-payment.md).
- FE-27 supplier payable views are implemented: `/payables` pages the backend goods-receipt read model and renders its receipt/payment statuses and financial values directly; supplier detail reads exactly one backend aggregate for that supplier. The workflow links supplier and receipt detail without per-row enrichment or browser-side debt aggregation. It intentionally omits a payment-status filter because the backend does not expose one, and omits calendar date filtering so it does not expand FE-25's unresolved store-timezone boundary.
- FE-28 single-receipt supplier payment is implemented: receipt detail accepts partial/full CASH, BANK_TRANSFER, or QRIS payments with confirmation, durable same-request/key recovery, duplicate prevention, conflict handling, and focused success. Only CASH requires the verified current session. Recovery is owned by the exact backend `accountId`; username-only or ownerless legacy state remains quarantined. Receipt amounts/status are refreshed from the backend after posting; failed refreshes cannot trigger another payment. See [transaction plan and gate evidence](../plans/fe-28-supplier-payment.md).
- FE-29 expense history and creation are implemented: `/expenses` renders paged backend audit records across all sessions; `/expenses/new` accepts a whole-rupiah amount, one of six backend categories, and the supported description field labelled “Alasan / catatan”. New posting requires a verified open session, confirmation, and a fresh session check. The confirmed `expectedCashSessionId`, exact request/key, and immutable backend `accountId` owner are persisted; retries never retarget another session. Legacy username-only, ownerless, or pre-session attempts remain locked for manual reconciliation. No edit/delete/void or drawer calculation is included; see the [contract evidence and history/create review split](../plans/fe-29-expenses.md).
- FE-30 expense void/reversal is implemented: backend eligibility, reasoned confirmation, durable recovery, audit rendering, and refresh behavior remain intact, while selected records/attempts/results are now bound to the exact authenticated `accountId`. Username-only or ownerless legacy recovery is quarantined and a recreated account with the same username cannot render, replay, acknowledge, or refresh the earlier account's operation.
- Rounds 6–8 expense follow-up is implemented. After a confirmed void, an open-session detail
  response with no `expectedClosingCash` uses the original session's ledger reconciliation read.
  The read accepts PostgreSQL microsecond precision for void timestamps from older POST responses.
  A successful `Muat detail terbaru` clears the warning. The retry uses only GET requests.
  Choosing `Catat pengeluaran` from history clears the current account's confirmed create result
  and opens a fresh form. Pending and unresolved submissions retain their original recovery data.
- Rounds 6–8 supplier-payment follow-up is implemented. A confirmed result links to `Pilih penerimaan
  lain`. When another payable is opened, the result is described as recorded and `Bayar penerimaan
  ini` opens a fresh form. A failed refresh remains retryable on the original receipt. An unresolved
  payment still requires recovery before paying another receipt. Supplier-payment void stays gated
  on frontend approval and a confirmed eligibility contract.
- FE-31 Release 1 operational dashboard is implemented: one backend operational-overview request supplies today's persisted sales, an authoritative seven-day sales series/period total, STORE-only stock attention, the current cash-session summary and active expense count/amount, and supplier payables. The screen distinguishes zero metrics from no open session, derives staleness from backend `freshUntil`, preserves last-successful data on refresh failure, formats exact values in Indonesian, and maps only approved semantic drill-downs to completed routes. No profitability claim, reporting suite, legacy overview data, or cross-endpoint frontend aggregation is included; see the [widget and request plan](../plans/fe-31-dashboard.md).

### 2.2 Current implemented routes

The current application includes the implemented Release 1 routes for login, dashboard, cashier, items, item categories, stock operations, cash sessions, sales, suppliers, goods receipts/payables/payments, and expenses. FE-19 code is present, but physical scanner verification on the store laptop is still outstanding.

### 2.3 Release 1 target

Release 1 adds or aligns these domains:

- STORE and WAREHOUSE inventory with decimal quantities.
- Item UOM and fractional-quantity rules.
- Stock receipts, adjustments, transfers, and movement history.
- Cashier sale, cash session, QRIS/CASH checkout, and backend receipt printing.
- Unexpected drawer expenses and void/reversal behavior.
- Suppliers, goods receipts, supplier debt, and partial supplier payments.

The target must be delivered incrementally. Existing routes and reusable components remain in place unless a domain PR has a concrete reason to change them.

### 2.4 Local integration verification

For the seeded local development environment only:

- Frontend origin: `http://localhost:5173`.
- Backend API: `http://localhost:8080`.
- Username: `admin`.
- Password: `admin`.

These credentials are test fixtures for local development and browser verification. They must not be reused as production credentials or copied into frontend runtime code.

### 2.5 UX rework status

A domain-by-domain live UX audit and Figma rework is planned in
[`release-1-ux-rework-roadmap.md`](../plans/release-1-ux-rework-roadmap.md).
No proposed screenshot, audit finding, or Figma frame changes this contract until
the repository owner approves the design and the corresponding small frontend PR
is implemented and verified.

## 3. Confirmed product direction

| Decision | Release 1 direction | Contract status |
| --- | --- | --- |
| Primary client | React web application | Confirmed |
| Future mobile client | React Native may later cover cashier/session/expense workflows | Deferred; not Release 1 scope |
| Working modes | Focused cashier workspace and back-office workspace | Confirmed; validate details through usable flows |
| Inventory locations | `STORE` and `WAREHOUSE` | Confirmed |
| Negative stock | Prohibited | Confirmed; backend-enforced |
| Quantity precision | Decimal quantities with up to four fractional digits | Confirmed |
| Base UOM vocabulary | `PIECE`, `METER`, `KILOGRAM`, `LITER` | Product-confirmed; backend contract/code alignment required |
| Fractional behavior | Each item has `fractionalQuantityAllowed` | Confirmed |
| Item rule mutability | Base UOM and fractional policy become immutable after the first stock movement | Product-confirmed; backend enforcement required |
| Opening inventory | Creating opening stock creates `OPENING_BALANCE` movements | Confirmed; requires an atomic backend contract |
| Sale payments | `CASH` and `QRIS` | Confirmed |
| Sale calculations | Totals and cash change are returned by the server | Confirmed |
| Duplicate sale protection | `Idempotency-Key` on sale create and checkout-status lookup | Confirmed and implemented |
| Receipt output | Backend-controlled printer flow | Confirmed |
| Scanner | A physical barcode scanner is intended | Confirmed; device transport/terminator behavior still requires verification |
| Cash session | At most one globally open session | Confirmed |
| Expense correction | Posted expenses are voided/reversed, not deleted | Confirmed |
| Supplier payment allocation | One payment applies to one goods receipt; partial payment allowed; overpayment rejected | Confirmed; verified against current payment service and database enforcement for FE-28 |
| Supplier credit/prepayment | Not supported | Confirmed |
| Multi-receipt allocation | Not supported | Confirmed; deferred beyond Release 1 |
| Customer credit | Not supported | Confirmed |

The UOM vocabulary is intentionally small. It means the permitted base measurement choices shown to the user: piece/count, meter/length, kilogram/weight, and liter/volume. Release 1 does not include conversions such as box-to-piece or kilogram-to-gram.

A stock movement means any posted event that changes or records item stock, including opening balance, goods receipt, adjustment, transfer, sale, return, or reversal. Once the first such event exists, changing the item's base UOM or whether it allows fractions would make historical quantities ambiguous; the frontend must therefore display those fields as locked when the backend reports that state, and the backend must reject invalid changes.

## 4. Authority boundary

### 4.1 Backend-owned decisions and calculations

The frontend must not be authoritative for:

- stock on hand or stock availability;
- whether a stock movement may be posted;
- sale subtotal, total, amount due, or cash change;
- goods-receipt total, paid amount, outstanding amount, or payment status;
- supplier debt balances or payment allocation;
- expected drawer cash or closing variance;
- whether a cash session is open or closed;
- whether an expense or payment affects drawer cash;
- idempotency and duplicate-transaction detection;
- document status transitions, reversals, or void eligibility.

The frontend may calculate transient presentation hints, such as a non-authoritative line preview, only when clearly labelled and replaced by the server response before confirmation. It must never persist or present a local preview as the posted result.

### 4.2 Frontend-owned responsibilities

The frontend owns:

- input collection and accessible interaction;
- client-side checks that improve usability without weakening backend validation;
- request lifecycle, retry affordances, and duplicate-click prevention;
- rendering backend-confirmed values and statuses;
- locale-aware display formatting;
- navigation, focus management, and responsive layout;
- preserving enough request context to explain conflicts and recover safely.

### 4.3 Contract inspection rule

Before implementing a backend-integrated PR, inspect the corresponding backend controller, request DTO, response DTO, validation, service behavior, and domain contract. Do not infer an endpoint or field from a JPA entity or from an old frontend shape.

If the API lacks a required field or invariant, mark the frontend PR blocked. Do not add a frontend workaround that becomes the source of truth.

## 5. Quantity, UOM, money, and localization behavior

### 5.1 Quantity input

- Quantities support up to four decimal places when the item allows fractions.
- Whole-unit items accept only integral quantities.
- Inputs should retain the user's editing string while focused so values such as `0,5` or `0.50` are not corrupted mid-entry.
- Normalize the accepted decimal separator at the API boundary according to the agreed DTO format.
- Never use binary floating-point arithmetic as the authoritative quantity calculation.
- Validation must identify the affected field and explain whether the problem is precision, range, availability, or the item's fractional policy.
- Stock location must be explicit wherever the operation affects a location.
- A shared quantity control may own editing-string preservation, comma/dot input, UOM display, accessible increment/decrement controls, and exact decimal stepping. The consuming workflow still owns domain rules such as whether zero is allowed, direction/action semantics, location, advisory availability, request mapping, and error copy.
- Do not reuse the legacy `BloomInputNumber` for a Release 1 decimal workflow unless it is first replaced or rewritten to avoid binary `Number` arithmetic, digit-only sanitization, and silent clamping.

### 5.2 Quantity display

- Display the item UOM beside quantities where the unit is otherwise ambiguous.
- Preserve meaningful fractional digits without forcing four trailing zeros in ordinary tables.
- Detail/audit views may show normalized precision when it helps reconciliation.
- Never merge STORE and WAREHOUSE into a single legacy `stockQuantity` value.

### 5.3 Money

- **Flyway V24 frontend alignment — implemented.** Catalog, checkout, receiving, supplier payments,
  expenses, and drawer opening and closing validate whole rupiah up to `999999999999999`. Allow
  trailing zero decimals and submit new monetary inputs as JSON numbers. Reject negative inputs and
  nonzero fractions. Purchase prices, supplier payments, and expenses require positive amounts.
- Display monetary values in Indonesian rupiah with zero decimals and preserve the sign of variances.
  Keep report amounts beyond JavaScript's safe integer range exact through JSON decoding and formatting.
  Quantity inputs and stock display continue to support four decimal places.
- Checkout combines lines by SKU and stock location before rounding each line with `HALF_UP`. It
  sums the rounded lines, subtracts the discount, and requires a positive estimate. Cash tender must
  cover the estimate, and QRIS must match it exactly. Receipt previews round each submitted line with
  `HALF_UP`, flag lines that round to zero, and use the rounded sum for initial-payment guidance.
- Focus supplier-payment amount errors using the response's `validationCode` and `field`, and show the
  server's `maximumAmount` for overpayment while retaining the draft. Server responses govern
  recorded totals, change, debt, payments, expected cash, actual cash, and variance. Ambiguous
  submissions keep their exact saved request and idempotency key for the existing recovery path.
- Verification against a running Flyway V24 deployment remains open.

### 5.4 Dates, times, and language

- User-facing copy is Bahasa Indonesia unless a product decision says otherwise.
- Dates and times use Indonesian locale conventions and the agreed store timezone.
- API timestamps remain machine-readable; formatting happens at the display boundary.
- Status labels should be translated consistently while preserving the backend enum value internally.

## 6. Domain behavior

### 6.1 Items and inventory

Item list and detail experiences must expose, when the backend supports them:

- SKU/barcode and item name;
- category;
- base UOM;
- whether fractional quantities are allowed;
- STORE stock;
- WAREHOUSE stock;
- active/inactive state;
- whether UOM/fractional rules are locked.

Creating an item with opening inventory must use an atomic backend operation that creates the item and its `OPENING_BALANCE` movements. The frontend must not create an item and then simulate opening stock through unrelated requests.

Editing must distinguish editable item metadata from locked stock semantics. Stock is changed only through a stock operation, never by editing an item quantity field.

Movement history must be based on a backend read model and support the context required to understand quantity, location, movement type, reference, actor, and time.

### 6.2 Stock operations

- Receipt adds stock through a posted goods receipt.
- Adjustment requires location, signed or directionally explicit quantity semantics, reason, and server confirmation.
- Transfer requires source and destination, rejects identical locations, and is posted atomically by the backend.
- Negative stock is prohibited and must be rejected by the backend at posting time.
- Failed/conflicting stock operations must not optimistically alter displayed authoritative stock.
- After success, the frontend refreshes the affected backend-derived views.

### 6.3 Cash sessions

- The application must establish the globally open session state before enabling drawer transactions.
- Opening captures opening cash and renders the server-created session.
- Closing renders server-calculated expected cash, captures actual cash, and displays the returned variance.
- CASH sales, CASH supplier payments, and expenses affect drawer cash according to backend rules.
- QRIS sales and non-cash supplier payments do not affect physical cash.
- A closed or conflicting session response disables further drawer submission and guides the user to refresh the session state.

### 6.4 Cashier and checkout

- The cashier workspace minimizes unrelated navigation and keeps search/scanning, cart, totals, and payment actions visible.
- Product search and scanner input converge on the same backend item lookup and cart-add behavior.
- Cart quantity editing respects the item's UOM and fractional policy.
- Availability shown before checkout is advisory; the server revalidates stock during submission.
- CASH and QRIS have distinct payment interactions.
- The frontend sends only contract-approved inputs and renders the server-created sale and server-calculated totals/change.
- Checkout has a pending state that prevents repeated local actions, but true duplicate resistance depends on the backend idempotency contract.
- On an ambiguous timeout, do not silently resubmit with a new idempotency key. Offer a safe status/retry path defined by the backend contract.
- FE-20 creates the key only for a confirmed attempt. `POST /api/sales` and `GET /api/sales/checkout-status` reuse that key; `UNKNOWN` keeps the frozen request/key recoverable and is never presented as proof that the sale failed.
- A known validation, stock, cash-session, or idempotency conflict preserves actionable input. A changed payload starts a new attempt; an unchanged safe replay keeps the existing key.
- Checkout success requires the backend sale record. The client then displays its sale code, total, paid amount, payment type, and change and clears the submitted cart; no print request is part of FE-20.

### 6.5 Receipt printing

- Printing calls the backend-controlled print endpoint; browser printing is not the primary path.
- Sale posting and printing are separate outcomes: a print failure must not imply that the sale failed.
- Rounds 6–8 checkout follow-up is implemented. `Lihat struk` displays the server-confirmed CASH or
  QRIS sale, persisted lines, and amounts. A confirmed result replaces the unresolved attempt in
  account-bound tab storage. Viewing the receipt, reloading, and choosing `Penjualan baru` never
  post checkout. Reloading a completed result does not queue another automatic print.
- Start the QA cashier with `npm run dev -- --mode qa` or build it with `npm run build -- --mode qa`.
  QA mode posts sales to the configured backend and sends no print request from cashier checkout.
  Default builds print automatically after confirmation and retain explicit reprint on the cashier
  result and sale detail. Explicit reprint from sale detail remains a separate action.
- After a successful sale, show the confirmed sale reference before attempting or reporting print status.
- Support retry/reprint without recreating the sale.
- Render useful printer errors and preserve a path back to the completed sale.
- Round 10 saved-sale receipt preview is implemented. `Lihat struk` uses the existing sale-detail
  response to show the reference, persisted lines, payment method, and server amounts in a read-only
  dialog. `Cetak ulang struk` alone requests the print service from that section. A downloadable
  saved-sale receipt, sales export controls, and stock-adjustment file controls await Release 1
  scope approval. Stock import also needs a structured row-validation contract before integration.

### 6.6 Suppliers, goods receipts, and debt

- Supplier management uses a stable supplier identifier, not a free-text name as the relationship key.
- Supplier activation changes use the authenticated-session backend policy and preserve the reserved,
  read-only supplier code.
- A goods receipt captures supplier, destination location per contract, and received item quantities/prices.
- The backend returns receipt total, paid/outstanding values, and payment status.
- Supplier debt views render backend-calculated receipt-level outstanding amounts.
- One Release 1 supplier payment applies to one receipt.
- Partial payment is allowed; overpayment is rejected.
- Payment methods are `CASH`, `BANK_TRANSFER`, and `QRIS`; only CASH affects drawer cash.
- No supplier credit balance, prepayment, or automatic multi-receipt allocation is represented in the UI.
- Posted receipt/payment corrections follow backend reversal rules; the frontend must not delete financial history.
- Receipt cancellation eligibility comes from `canCancel`, which requires POSTED with no payment
  records, including voided payments. The command checks stock at each original location atomically.
  The UI sends only the exact receipt code and required reason and displays returned financial/audit
  facts. Network, timeout, 5xx, and incomplete responses remain unknown until detail is refreshed.

### 6.7 Unexpected expenses

- Creating an expense requires an open cash session.
- Capture amount, category or reason according to the API, and optional explanatory text where supported.
- Render the server-posted expense and updated session-derived data.
- Posted expenses are corrected through void/reversal, not deletion or silent editing.
- Conflict responses caused by a closed session must preserve entered data while preventing unsafe resubmission.

### 6.8 Sales and dashboard

- Sale history and detail render backend-confirmed payment, totals, status, and print/reprint actions.
- The frontend must not infer payment status solely by comparing locally available totals.
- Dashboard figures are backend read models. Widgets may link to operational workflows, but must not recompute business balances from multiple frontend requests.

## 7. Information architecture and routing

Release 1 should present two recognizable working contexts:

- Cashier: focused sale, current cash-session status, and essential transaction recovery.
- Back office: dashboard, inventory, suppliers, goods receipts, debt/payments, expenses, sales history, cash-session history, and reporting/read models that actually exist.

This is a navigation grouping, not permission to replace the router or migrate all URLs. Existing paths should be preserved while each domain is aligned. A route change requires a domain-specific reason, explicit compatibility/redirect behavior, and a small reviewable scope.

Navigation must not expose placeholder destinations as working features. Actions that depend on an unavailable backend contract should be omitted or visibly unavailable with a useful explanation.

## 8. State and API architecture

### 8.1 Preserve the current architecture

Use the existing Axios wrapper, Zustand stores, component state, and React Router unless the touched domain demonstrates a concrete limitation. Release 1 does not require a new server-state library or a global state rewrite.

State ownership should remain explicit:

- component state for temporary interaction and form editing;
- feature stores for genuinely shared workflow state;
- backend responses as the source of truth for domain records and calculations;
- URL state for shareable filters or selected identifiers when useful.

Expense and supplier-payment consistency alignment (2026-09-11): both API modules
use the existing default API-object export and centralized endpoint definitions.
Expense reads accept `(params, config, options)`; creates accept the payload,
idempotency key, and loader options (plus receipt code for supplier payment).
Their 15-second timeouts remain enforced. Pure request mapping and validation live
in domain-specific `src/utils` files; Zustand stores own posting, recovery, and
server refresh, using shared API error-code constants. Expense history retains
page-local read state and URL paging because that state is not shared. Existing
storage keys, persisted payloads, session binding, and backend authority remain
unchanged by the 2026-09-13 identity migration. `/api/auth/login` and
`/api/auth/current` now expose `accountId`, the string form of the generated user
primary key that operations treat as a non-reusable account-lifecycle identifier. Every protected
backend request revalidates that exact ID before controller work. FE-28, FE-29, and FE-30 require
an exact match for recovery. Legacy username-only/ownerless state is retained but
quarantined for manual reconciliation; it is never adopted by matching username.

Identity completion verification (2026-09-13): 91 tests across 5 focused
auth/payment/expense workflow files passed, including duplicate/recovery/session,
same-username account recreation, legacy quarantine, and late-response coverage.
The full frontend suite passed 64 files / 384 tests; touched-file ESLint and the
production build passed. Existing Browserslist-data and large-bundle warnings
remain. No live expense or supplier payment was posted.

FE-13 review-correction verification (2026-09-13): ambiguous requests and malformed
HTTP-success responses remain durably quarantined until explicit manual-reconciliation
acknowledgement. Conflict and confirmed-success refresh failures keep stale interaction locked.
Focused FE-13 coverage passed 6 files / 30 tests; the full suite passed 64 files / 395 tests,
followed by the production build and touched-file ESLint.

### 8.2 Request lifecycle

Each touched workflow must define:

- initial/loading state;
- success state using the returned backend record;
- empty state where applicable;
- validation errors;
- authorization/session errors;
- conflict/stale-state errors;
- network or unexpected errors;
- pending submission behavior;
- safe retry behavior;
- refresh of affected server-derived views after mutation.

Protect screens from stale responses when filters or identifiers change quickly, using the smallest solution compatible with the existing stack. Do not add a global request abstraction without an immediate consumer and focused tests.

### 8.3 Error shape

The shared API boundary should normalize enough information for screens to distinguish validation, authentication, authorization, not-found, conflict, and unexpected failures. User-facing messages remain domain-specific; raw backend or Axios errors should not leak into the UI.

## 9. Interaction quality contract

### 9.1 Standard states

Every touched screen or major panel must deliberately cover:

- loading;
- error with a relevant recovery action;
- empty with a useful next action;
- pending submission;
- success confirmation;
- conflict/stale state;
- confirmation for irreversible posting, closing, voiding, or reversal actions.

### 9.2 Accessibility

- All actions are keyboard reachable and have visible focus.
- Forms have programmatically associated labels, descriptions, and errors.
- Dialog focus is trapped and returned to the invoking control.
- Status, error, and success updates are announced appropriately.
- Icon-only controls have accessible names.
- Color is not the only status indicator.
- Tables retain meaningful headers and provide a usable narrow-screen alternative when needed.
- Cashier shortcuts must not override normal text editing or assistive-technology behavior.

### 9.3 Keyboard and scanner behavior

- Search and primary cashier quantity/payment actions need deliberate focus order.
- Scanner handling must be tested with the actual device before timing, prefix, suffix, or terminator assumptions become contract requirements.
- A scan must not trigger checkout or another destructive action.
- Duplicate scans follow a documented cart rule and provide immediate feedback.
- Manual search remains available when the scanner is unavailable.

#### FE-19 observed Release 1 scanner profile

The physical Release 1 scanner was observed on 2026-08-27 before FE-19 implementation:

- Model/variant: E81W, 1D wireless, no stand, non-Bluetooth, using its USB dongle.
- Windows identity: `SI USB`, USB `VID_0483` / `PID_0115`; the receiver exposes a HID keyboard and a serial `COM4` interface. FE-19 uses only the keyboard-wedge input.
- Observed barcode: EAN-13 `8998824554842`; every capture delivered the complete 13 digits in order.
- Prefix/modifiers: none observed.
- Suffix/terminator: one `Enter` / carriage-return key after every scan; no Tab or additional suffix was observed.
- Six captured scan durations, including the terminator, ranged from 16.825 ms to 21.651 ms. The largest observed gap between characters within a scan was 13.223 ms.
- In the deliberate rapid-scan run, three scans remained separate and complete. The observed terminator-to-next-scan gaps were 443.197 ms and 435.157 ms.
- The measurements were captured on the `VR-PC` workstation. Store-laptop CPU/RAM specifications are not an FE-19 input, but the same physical-input, focus, browser, and rapid-scan checks must still pass on the store laptop before FE-19 is marked fully verified.
- A live `/cashier` check on `VR-PC` confirmed that the physical E81W sequence uses the exact item-detail lookup, renders normalized not-found feedback for unregistered `8998824554842`, preserves the focused manual-search field, leaves the cart unchanged, and exposes no checkout action.
- After registering active zero-stock test item `8998824554842` (`Tes Scanner E81W`), five consecutive physical scans on `VR-PC` produced one cart line at quantity `5`, announced the FE-18 duplicate increment rule, kept search focused and empty, rendered STORE zero only as advisory availability, and exposed no checkout action.
- Recognized scans are queued in physical order before the item-detail lookup and FE-18 add path, so a slow lookup for one distinct SKU cannot make later cart lines appear first.

The adapter may use a 30 ms maximum inter-key gap for this Release 1 device profile. This is a device-informed tolerance above the observed 13.223 ms maximum, not a value inferred from the seller's unrelated `100 scans/sec` decoding specification. Supporting a different transport or device profile requires new observations rather than widening this threshold speculatively.

### 9.4 Responsive desktop behavior

Release 1 prioritizes the store laptop while remaining usable at narrower desktop/tablet widths. Domain PRs must test their touched layout at representative wide and narrow widths. Avoid global responsive sweeps unrelated to the workflow.

## 10. Reuse guidance

Preserve and improve useful existing assets where their behavior fits the contract:

- shared Axios API wrapper;
- feature-oriented Zustand stores;
- route protection and layout building blocks;
- reusable dialogs, inputs, buttons, tables, alerts/snackbars, and loading indicators;
- current Indonesian formatters and theme tokens where correct;
- Vitest/React Testing Library render utilities.

Reuse is not mandatory when an existing component encodes a legacy contract, inaccessible interaction, or unsafe transaction behavior. Prefer local extraction after a repeated pattern is proven over creating a global abstraction in advance.

FE-26 completed the quantity-entry reuse checkpoint. `BloomQuantityField` preserves controlled editing strings, accepts comma/dot drafts, labels UOM, and performs exact decimal-string/BigInt ±1 stepping. Receipt, FE-18, and FE-13 use it with their own validation, minimum/zero policy, commit/focus behavior, and request mapping. FE-13 CORRECTION permits zero and owns absolute-target/direction/location semantics. The legacy `BloomInputNumber` is not used for receipt or adjustment creation.

## 11. Explicit Release 1 exclusions

- TypeScript migration or mixed JavaScript/TypeScript conversion program.
- Zustand replacement or global state-management migration.
- Mandatory TanStack Query adoption or query-key architecture.
- Router or URL restructuring without a domain need.
- Whole-application shell rewrite.
- Global design-system, lint, formatting, accessibility, or responsive sweep.
- UOM conversion, packaging hierarchies, or configurable UOM vocabulary.
- Customer credit.
- Supplier prepayment/credit or multi-receipt payment allocation.
- React Native implementation.
- Frontend-owned financial or inventory calculations.

TypeScript and broader infrastructure changes may be evaluated after Release 1 based on measured maintenance value. They are not hidden prerequisites for feature delivery.

## 12. Known backend gates and decisions

The following gates are tracked here; completed entries document the contract that the frontend consumes:

- Decimal quantity DTOs and services across item, sale, receipt, adjustment, transfer, and movement APIs.
- Removal or explicit deprecation plan for legacy aggregate `stockQuantity`.
- UOM vocabulary alignment: the current backend enum also exposes `GRAM`, `MILLILITER`, `CENTIMETER`, and `ROLL`, while the confirmed Release 1 frontend vocabulary remains `PIECE`, `METER`, `KILOGRAM`, and `LITER`.
- Atomic item opening-balance contract.
- Stock movement history endpoint/read model is available at `GET /api/stock-movements`; its response includes item/UOM, decimal quantity, location, movement/source type, reference, actor, timestamp, and paging/filter semantics.
- Stock transfer is available at `POST /api/stock-transfers`; it atomically records source/destination movements, enforces decimal UOM/fraction and availability rules, accepts `Idempotency-Key`, and returns a stable transfer code and line result.
- Cash-session current/open endpoints are available at `GET /api/cash-sessions/current` and `POST /api/cash-sessions/open`; the agreed current-session contract returns HTTP 200 with `data: null` when no session is open, while the backend enforces global single-open uniqueness with a transaction lock and partial unique index and maps concurrent opening to a conflict.
- Cash-session close is available at `GET /api/cash-sessions/{sessionId}/expected-cash` and `POST /api/cash-sessions/{sessionId}/close`; close recalculates expected cash under the session transition lock, returns final actual/variance/status, and maps an already-closed race to a conflict. Read-only history is available at `GET /api/cash-sessions` with one-based paging, optional exact `OPEN`/`CLOSED` status filtering, fixed newest-first ordering, and detail at `GET /api/cash-sessions/{sessionId}`.
- Session detail reads the cash movement ledger from `GET /api/cash-sessions/{sessionId}/movements`
  with one-based `page` and `size`, fixed `recordedAt DESC, id DESC` order, and no movement filters.
  `GET /api/cash-sessions/{sessionId}/expected-cash` returns the four session-wide amounts. Opening
  cash is a session fact and noncash payments are outside the drawer ledger. For rows with
  `sourceType: SUPPLIER_PAYMENT` and `movementType: SUPPLIER_PAYMENT` or
  `SUPPLIER_PAYMENT_REVERSAL`, the backend matches integer `sourceId` to the payment in the
  movement's cash session and uses that payment's persisted receipt relationship. The enriched
  response includes `sourceStatus` (`AVAILABLE` or `UNAVAILABLE`), `sourceUrl` (API-relative
  string or null), `paymentId` (integer or null), `paymentReference` (string or null),
  `receiptId` (integer or null), `receiptCode` (raw string or null), and `originalMovementId`
  (integer or null, populated for a reversal with a matching original movement). The UI displays
  the recorded `referenceNo` as the link label. When status is `AVAILABLE` and the receipt code
  is usable, it encodes the code in the receipt route and focuses the payment history. Receipt
  detail and payment history use the existing authenticated GETs with that code. An explicit
  `UNAVAILABLE` status shows the unresolved receipt explanation.
  Missing source status or an unusable receipt code in an `AVAILABLE` row shows an
  incomplete-navigation explanation.
  Older closed sessions may predate the ledger. Their official closing values remain in the
  persisted reconciliation section.
- Sale checkout is available at `POST /api/sales` with decimal STORE lines, `CASH`/`QRIS`, and required `Idempotency-Key`; the backend enforces an open session, owns prices/totals/change, replays an identical request, and conflicts on a changed same-key payload. `GET /api/sales/checkout-status` uses the same key and returns `COMPLETED` with the sale or `UNKNOWN` without mutating sale state.
- Store-laptop verification of the observed E81W scanner's physical input, focus, feedback, and rapid-scan behavior remains unresolved.
- Printer endpoint success/error semantics in the target environment.
- Goods-receipt creation is available at `POST /api/goods-receipts` with required `Idempotency-Key`, stable `supplierCode`, `receivedDate` Instant, decimal item quantities, whole-rupiah purchase prices, and stock locations, optional `code`, and optional `initialPayment`. The service computes totals and posts receipt, movements, and initial payment atomically. The response expands the saved initial payment with stable `paymentReference`; subsequent detail uses payment history. CASH requires an open session and valid payment time; noncash does not affect the drawer. Custom codes preserve case, strip Java outer whitespace, reject internal whitespace/control characters, and stay reserved after cancellation. History and payables support `exactCode`; encoded query values and frontend route segments preserve `/+%?#`. Unknown outcomes use only `GET /api/goods-receipts/submission` with the original key; a 404 does not prove rollback and cannot unlock or repost the attempt. The form requires an explicitly selected UTC offset rather than assuming a fixed store timezone. These extension endpoints/fields must be deployed before frontend rollout; current-runtime integration remains unverified under the instruction to preserve running services and database.
- Goods-receipt read fields and date semantics are implemented. `receivedDateFrom` and `receivedDateTo` are calendar dates; the backend uses the canonical system-wide `bloom.store-zone-id` IANA zone (default `Asia/Jakarta`) and queries `[from at start-of-day, day-after-to at start-of-day)`. The browser sends dates unchanged and performs no device-timezone conversion.
- Single-receipt payment is available at `POST /api/goods-receipts/payments?code={receiptCode}` with required `Idempotency-Key`. It serializes identical replay, rejects changed payloads/overpayment, and links only CASH to the globally open session. Its response is the payment record; the existing receipt detail GET supplies updated paid/outstanding/status. CASH paidAt cannot predate session opening. Recovery ownership uses the authenticated `accountId`; CASH recovery also retains and revalidates its original session ID in browser recovery metadata so a later open session cannot retarget the request. Legacy username-only, ownerless, or CASH attempts without an original session identity remain quarantined. Reversal UI remains outside FE-28.
- Expense list/create contracts are verified: authenticated `GET /api/expenses` reads all sessions with one-based paging and fixed newest-first ordering, without filters; `POST /api/expenses` requires positive `expectedCashSessionId`, positive whole-rupiah `amount`, fixed `category`, optional `description` (required for OTHER), and `Idempotency-Key`. The service atomically records the expense and movement against that specified open session, replays identical requests before session eligibility checks, and conflicts on changed same-key content or session. FE-29 uses exact-request/key POST recovery with its original session ID and authenticated `accountId`. Old uncertain recovery without either identity or confirmed session ID remains quarantined. Detail/void UI remains outside FE-29.
- FE-30 expense void/reversal is implemented. Expense responses expose `canVoid` and `voidBlockReason` (`ALREADY_VOIDED` / `CASH_SESSION_CLOSED`); history displays those decisions, and a fresh detail read precedes an accessible reasoned confirmation. One expense/reason is retained for duplicate-safe recovery across navigation/reload and exact `accountId` changes cannot cross the recovery boundary. Stored void audit and original-session cash values come from backend responses; refresh failures retain confirmed results. No deletion, posted-fact editing, local drawer calculation, sale correction, or supplier-payment correction is included. See [FE-30 contract and verification](../plans/fe-30-expense-reversal.md).
- Future post-close correction workflows remain outside Release 1; the implemented supplier-payment rule rejects voiding CASH payments from closed sessions.
- The Release 1 operational dashboard read model is implemented and consumed by FE-31.

Any unresolved gate must remain named in the frontend roadmap; the frontend must not invent its contract.

## 13. Definition of done for a frontend domain PR

Recovery identity audit (2026-09-13): `/api/auth/login` and `/api/auth/current` expose the immutable user primary key as string `accountId`. Existing sessions missing that field are invalidated and must authenticate again; current-session refresh looks up the exact ID rather than username. FE-28, FE-29, and FE-30 now require that exact ID before display, edit, replay, acknowledgement, or refresh. Same-username account recreation and legacy ownerless/username-only quarantine are covered by focused tests. See [FE-30 evidence and disposition](../plans/fe-30-expense-reversal.md#review-disposition-and-identity-gate-resolution).

A Release 1 frontend PR is done when:

- it changes one business domain and stays within the agreed review size;
- current behavior and target behavior are not conflated;
- relevant backend contracts were inspected and match the implementation;
- no authoritative business calculation was moved into the frontend;
- loading, error, empty, conflict, pending, success, retry, and confirmation states are covered where relevant;
- keyboard, focus, accessibility, and touched responsive behavior are verified;
- Indonesian money, quantity, date, and status display is correct for the touched workflow;
- targeted tests cover critical interaction and request behavior;
- the existing test suite and production build pass;
- targeted lint checks pass for touched code, or existing unrelated failures are documented;
- no unrelated dependency, formatting, routing, state-management, or migration work is included.
