# Kinntegra — Transaction Module Documentation

**Scope**: `kinntegra-api` Transaction module only. Covers `transaction.route.js` (API surface), `transaction.controller.js` (business logic, 22,866 lines), the stored procedures it binds to, the BSE/CAMS/KFin integration points it drives, the persistence layer, the cross-module dependencies it uses, and the lifecycle each transaction type goes through.

**Audience**: Backend / RTA / BSE operators, QA, and any future engineer expected to change, debug, or extend transaction flows.

**File locations** (relative to repo root `/app/kinntegra-api`):
- Route table: `app/routes/transaction.route.js`
- Controller: `app/controllers/transaction.controller.js`
- Auth middleware: `app/middlewares/auth.js` (user session), `app/middlewares/authapi.js` (API-key, used only by BSE scheduler webhooks)
- BSE integration model: `app/models/bseservice.model.js`
- Crypto helpers: `app/models/cryptoengine.model.js` (used to encrypt IDs on the wire)
- Common helpers: `app/models/commonfunction.model.js`
- Email: `app/models/emailengine.model.js` (sends approval/rejection/payment-link mails)
- Notification: `app/models/notificationengine.model.js` + `controllers/notification.controller.js` (writes `ClientNotification` rows and pushes real-time events)
- Client controller: `controllers/client.controller.js` (looked up for account / UCC / bank context)

---

## 1. High-level model

### 1.1 Transaction types supported

| Type | Codes/paths | What it does | Settles via |
|---|---|---|---|
| Buy Lumpsum | `getbuywealth*lumpsum*`, `getbuytaxlumpsumallocation`, `getbuyshorttermlumpsumallocation`, `getbuycommoditieslumpsumallocation` | One-time purchase under one of 4 portfolio buckets (Wealth / Tax / Short-Term / Commodities). | BSE purchase order |
| Buy SIP | `getbuywealthsipallocation`, `getbuytaxsipallocation`, `getbuyshorttermsipallocation`, `getbuycommoditiessipallocation` | Recurring SIP registration, optionally with first lumpsum. | BSE SIP registration + first-lumpsum purchase order (mandate or cheque) |
| Sell | `getsellportfolioallocation`, `getclienttransactionallocationsell`, `saveclientselltransactionapproval` | Redemption by amount or by units, FIFO/exit-load-aware allocation across folios. | BSE redemption order |
| SWP (Systematic Withdrawal Plan) | `getsellswpallocation`, `getexistingswp`, `saveclientsellswptransactionapproval`, `saveclientcancelswptransactionapproval`, `saveadminsellswptransactionapproval` | Scheduled periodic redemption; also includes the "Flexi-SWP" mode that autogenerates redemption instalments. | BSE SWP registration |
| STP-out / STP-in (Switch between AMC schemes) | `getstpswitchschemes`, `getstpswitchportfolioallocation`, `savestpswitchallocation`, `saveadminstpswitchportfolioallocation`, `saveclientstpswitchtransactionapproval`, `getexistingstp`, `savestpcancelallocation` | Systematic transfer plan from an existing liquid/short-term holding into another scheme at a chosen frequency. Includes modify and cancel. | BSE STP registration |
| Intra-Switch (inside the same AMC) | `getintraswitchschemes`, `getintraswitchportfolioallocation`, `saveintraswitchallocation`, `saveclientintraswitchtransactionapproval` | One-shot switch between two schemes inside the same AMC. | BSE switch order |
| Cancel-SIP | `getsipcancelallocation`, `saveclienttransactionsipcancelallocation` | Admin or client-initiated SIP cessation. | BSE SIP-cancel order |
| Cancel-STP | `savestpcancelallocation`, `saveclientstpcanceltransactionapproval` | Cancel a running STP. | BSE STP-cancel order |
| Cancel-SWP | `saveclientcancelswptransactionapproval` | Cancel a running SWP. | BSE SWP-cancel order |
| Admin direct transaction | `saveadmintransaction`, `saveadmintransactionapproval`, `saveadminselltransactionapproval` | Transactions that bypass the client approval leg (e.g., operations-initiated redemptions). | Same BSE order types, flagged admin-only |
| Scheduled Bond/MF buy from recommended partner | `/addbuyschedule`, `/revisebuyschedule`, `/cancelbuyschedule` | API-authenticated (`authapi`) entrypoints used by the daily scheduler to add scheduled buy orders. | Internal scheduler → `ProcessBuySchedule` |
| Payment callback | `/checkbsepayment` | BSE redirect-back endpoint after an online payment; updates the payment status on the referenced order. | — |

### 1.2 Portfolio buckets

Every transaction is attached to one of four **portfolio types** (`TransactionPortfolioType` table):

| Code | Name | Typical use |
|---|---|---|
| `W` | Wealth | Default equity/hybrid long-term. Has sub-split `Equity/Debt`. |
| `T` | Tax | ELSS. Carries lock-in rules (3 yr). |
| `S` | Short-Term | Debt/liquid for parking cash. |
| `C` | Commodities | Gold ETF/FoF. |

Each code has its own `GetBuy*LumpsumAllocation` and `GetBuy*SipAllocation` endpoint — the business logic branches on the code because recommended-scheme universe, min amount, suggested split and lock-in rules differ.

### 1.3 Core domain entities (SQL)

Primary tables the controller touches (names kept verbatim from SPs):

| Table | Role |
|---|---|
| `ClientTransaction` | Parent row, one per end-to-end transaction. Holds status, dates, PAN, associate, intended amount, type/plan, approval markers. |
| `ClientTransactionPortfolio` | Line under a `ClientTransaction` — one per portfolio bucket touched (e.g., a Wealth+Tax buy writes 2 rows). Holds Equity%/Debt% split and investment-type (Wealth vs Tax vs ST vs Commodities). |
| `ClientTransactionAllocation` | The per-folio/scheme breakdown. One row per (scheme × folio × action). The portal's sell page, STP source list, intra-switch, SWP and buy allocations all read/write here. |
| `ClientTransactionSIPAllocation` | Separate allocation rows for SIP legs (so a transaction can have a lumpsum part and a SIP part on the same scheme without clobbering). |
| `ClientTransactionSTPSwitchAllocation` | STP-specific allocation rows: carries source folio/scheme, destination scheme, frequency, start/end date, instalments. |
| `ClientTransactionIntraSwitchAllocation` | Intra-AMC switch rows: source + target scheme in the same AMC. |
| `ClientTransactionPayment` | Payment attempts tied to a buy/SIP. Includes online, mandate, cheque sub-types. |
| `ClientTransactionCancelSIP`, `ClientTransactionCancelSTP`, `ClientTransactionCancelSWP` | Cancel request rows per running schedule. |
| `ClientTransactionLog` | Append-only audit trail. Every status transition, approval/rejection, BSE push, BSE response, admin override is logged here. |
| `ClientTransactionRemark` | Free-text remarks visible on the transaction detail screen. |
| `ClientTransactionAccount` | Which `ClientAccount` row (UCC-bound) the transaction belongs to (a client can have more than one). |
| `ClientTransactionNonAccount` | Transactions for holdings that don't map to a KinntegraUCC yet (holder-name-only matching, used mainly for sell/STP on ex-non-reconciled folios). |
| `TransactionPortfolio` / `TransactionPortfolioSchemes` | The firm's **recommended** scheme universe, dated via `WefDate`. The latest `WefDate` per `TransactionPortfolioTypeId` is the active recommendation. |
| `FeedTransactions` | Source-of-truth transactional ledger (SIP installments, lumpsum trades, redemptions) built from CAMS/KFin feeds. Contains `BalanceUnits`, `CurrentNAV`, `CurrentAmount`, `IsLockIn`, etc. All sell/STP/SWP allocation logic derives available units from this table (plus `FeedDailyHolding`). |
| `FeedTransactionUccFolioView` | VIEW that maps `NewFolioNumber + ProductCode` → `UCC`, holder names and bank details. Used to join feed ledger to a client's UCC. |
| `FeedDailyHolding` | Daily holdings snapshot per `Ucc + FolioNumber + ProductCode`. Carries `Units`, `AUM`, `AssetDate`. BUY uses this directly (via `GetClientTransactionUnitLedgerFolio`). STP/Intra-Switch now also UNION from this (fix shipped 2026-12-01). |
| `BSEScheme`, `BSESIPScheme`, `BSESWPScheme`, `BSESTPScheme`, `BSEUserScheme` | BSE Star MF scheme catalog + eligibility flags: `SIPFlag`, `SIPReg*`, `ASTPRegIn`, `ASTPRegOut`, `SWPFlag`, lock-in, cut-off, min amount. |
| `ClientAccount` | KinntegraUCC and the holders/banks under it. Joins `ClientTransaction.ClientAccountId`. |
| `AppSchedulerLog` | Log row for every scheduler/feed/webhook run (buy-schedule add, SIP-mandate processed, etc.). |

### 1.4 Life-cycle / state machine

Each transaction progresses through `TradeStatus` values stored on `ClientTransactionPortfolio` / `ClientTransactionAllocation` / `ClientTransactionSIPAllocation` / `ClientTransactionSTPSwitchAllocation` etc.:

```
Draft → PendingClientApproval → Approved → PendingPayment → Paid → PendingBSE → PushedToBSE
                              ↘ Rejected                                                      ↘ BSEAccepted → Completed
                                                                                               ↘ BSERejected → Failed
    (admin direct flow skips PendingClientApproval; admin-approval mutators set Approved directly)
    (Cancel* endpoints insert sibling rows with TradeStatus 'PendingBSE' → 'Completed'/'Failed' independently)
```

Every status transition writes a row into `ClientTransactionLog` via helper mutators (`UpdateClientTransactionTradeStatus`, `UpdateClientTransactionPortfolioTradeStatus`, `UpdateClientTransactionCancel*TradeStatus`, etc.).

---

## 2. API surface (all routes)

All routes are mounted under `/api/transaction`. Unless annotated, they require the **user session** middleware `auth` (JWT/HTTP-only cookie). Three exceptions:
- `addbuyschedule`, `revisebuyschedule`, `cancelbuyschedule` require `authapi` (server-to-server API key, used by the daily buy scheduler).
- `checkbsepayment` is **unauthenticated** (BSE redirects the client's browser here after a hosted payment; the controller correlates via opaque order identifiers).

Routes grouped by workflow:

### 2.1 Core create / fetch

| Verb | Path | Handler | Purpose |
|---|---|---|---|
| POST | `/saveclienttransation` | `SaveClientTransation` | Create root `ClientTransaction`. Validates holders, PAN, transaction type/plan, selects portfolio buckets. Writes `ClientTransactionLog` with user context. |
| POST | `/saveclienttransationportfolio` | `SaveClientTransationPortfolio` | Add/replace a portfolio-type row under the transaction (Wealth / Tax / ST / Commodities + equity/debt split). |
| GET | `/getclienttransactionbyid/:Id` | `GetClientTransactionById` | Load one transaction incl. portfolios, allocations, payments, logs. |
| GET | `/transactionportfoliotypebyclienttransactionid/:Id` | `GetClientTransactionPortfolioTypeByClientTransactionId` | Returns which portfolio types this transaction already touches. Used by the stepper UI to decide which buckets are editable. |
| GET | `/getclienttransactionportfolio/:ClientTransactionId/:ClientTransactionPortfolioTypeId` | `GetClientTransactionPortfolio` | Fetch a single portfolio row. |
| GET | `/gettransactiondetails/:Id` | `GetClientTransactionDetails` | Flat detail view for the transaction-detail page. |

### 2.2 Buy allocation builders (compute + persist default allocation)

All take `ClientTransactionPortfolioId`. Each one:
1. Pulls the recommended-scheme universe from `TransactionPortfolio` (latest `WefDate`) for its portfolio type.
2. Pulls the existing holding from `FeedDailyHolding` + `FeedTransactions` for the UCC (so a partial top-up re-uses existing folios).
3. Builds an allocation with respect to the Equity/Debt target split, min-purchase, exit-load, lock-in rules, and NRI eligibility.
4. Writes draft rows to `ClientTransactionAllocation` / `ClientTransactionSIPAllocation`.

| Route | Portfolio | Mode | Internal helper |
|---|---|---|---|
| `/getbuywealthlumpsumallocation/:Id` | Wealth | Lumpsum | `getWealthLumpsumBuyAllocation` |
| `/getbuywealthsipallocation/:Id` | Wealth | SIP | inline — `GetBuyWealthSipAllocation` |
| `/getbuytaxlumpsumallocation/:Id` | Tax | Lumpsum | `getTaxLumpsumBuyAllocation` |
| `/getbuytaxsipallocation/:Id` | Tax | SIP | inline |
| `/getbuyshorttermlumpsumallocation/:Id` | Short-Term | Lumpsum | `getShortTermLumpsumBuyAllocation` |
| `/getbuyshorttermsipallocation/:Id` | Short-Term | SIP | inline |
| `/getbuycommoditieslumpsumallocation/:Id` | Commodities | Lumpsum | `getCommoditiesLumpsumBuyAllocation` |
| `/getbuycommoditiessipallocation/:Id` | Commodities | SIP | inline |

Shared inner helpers:
- `additionBuy` / `additionalDifferenceBuy` — re-balance the allocation when the user overrides one scheme's amount.
- `getPortfolioHolding`, `getPortfolioProvisionalHolding`, `getDiscontinuedPortfolioHolding` — return existing holdings (and in-flight/provisional ones) per portfolio type.
- `getTSTCLumpsumBuyAllocation` — "Top-up/short-term carved" sub-allocator reused by the ST + Commodities + Tax buckets.

### 2.3 Sell allocation builders

| Verb | Path | Handler |
|---|---|---|
| GET | `/getsellportfolioallocation/:ClientTransactionId` | `GetSellPortfolioAllocation` — proposes a sell distribution across a client's holdings. |
| GET | `/getsellswpallocation/:ClientTransactionId` | `GetSellSWPAllocation` — SWP allocation (frequency, first instalment, start/end date). |
| GET | `/getclienttransactionallocationsell/:ClientTransactionId` | `GetClientTransactionAllocationSell` — reload the saved sell allocation (used by the sell-approval screen). Known caveat: this endpoint refreshes `AvailableUnits` from current holdings but leaves `CurrentAmount` as the snapshot value. If a sell page ever shows mismatched units vs ₹, this is where to patch. |
| GET | `/getportfoliomarketvalue/:PortfolioTypeCode/:ClientTransactionId` | `GetSellTransactionPortfolioMarketValue` — market-value top line for the sell preview. |

Helpers: `prepareSellLogicData`, `getFeedTransactionYearData` (for LTCG/exit-load windows), `getSellTaxFeeData`, `getPortfolioTypeSellHolding`, `getPortfolioTypeSellHoldingNonAccount`.

### 2.4 STP (Systematic Transfer Plan)

| Verb | Path | Handler |
|---|---|---|
| POST | `/getstpswitchschemes` | `GetSTPSwitchSchemes` — returns the eligible source folios/schemes (reads `GetSTPSwitchRecommendedSchemes` + `GetSTPSwitchNonRecommendedSchemes`). |
| GET | `/getstpswitchportfolioallocation/:ClientTransactionId/:AllocationId` | `GetSTPSwitchPortfolioAllocation` — default allocation for the chosen source. |
| GET | `/getstpfrequency/:ProductCode` | `GetSTPFrequency` — allowed frequencies (`M`, `W`, `D` etc.) for the source scheme. |
| GET | `/getstpschemedetails/:ProductCode/:Frequency` | `GetSTPSchemeDetails` — min instalment, no-of-instalment limits, cut-off. |
| POST | `/savestpswitchportfolioallocation` | `SaveSTPSwitchPortfolioAllocation` |
| GET | `/getstpswitchallocation/:ClientTransactionId` | `GetSTPSwitchAllocation` |
| POST | `/savestpswitchallocation` | `SaveSTPSwitchAllocation` |
| POST | `/saveadminstpswitchportfolioallocation` | `SaveAdminStpSwitchPortfolioAllocation` — admin override path (no client approval). |
| POST | `/saveclientstpswitchtransactionapproval` | `SaveClientSTPSwitchTransactionApproval` |
| POST | `/saveadminstpswitchtransactionapproval` | `SaveAdminSTPSwitchTransactionApproval` — pushes to BSE. |
| GET | `/getexistingstp/:ClientTransactionId` | `GetClientTransactionExistingSTP` — running STPs for the client (used to prevent duplicates and feed the Cancel-STP page). |
| POST | `/savestpcancelallocation` | `SaveSTPCancelAllocation` |
| POST | `/saveadminstpcancelallocation` | `SaveAdminSTPCancelAllocation` |
| POST | `/saveclientstpcanceltransactionapproval` | `SaveClientSTPCancelTransactionApproval` |
| POST | `/saveadminstpcanceltransactionapproval` | `SaveAdminSTPCancelTransactionApproval` |

**Source-folio visibility rule (post 2026-12-01 fix)**: the 6 STP/STP-Modify/Intra-Switch SPs now `UNION` the UCC branch with `FeedDailyHolding` — any folio with current units in the holdings snapshot is eligible, not only folios with ingested transactions. Guards preserved: lock-in (`NOT EXISTS ... IsLockIn=1`), active-STP exclusion, and `BSESTPScheme.ASTPRegOut='Y'`.

### 2.5 SWP

| Verb | Path | Handler |
|---|---|---|
| GET | `/getsellswpallocation/:ClientTransactionId` | `GetSellSWPAllocation` |
| GET | `/getexistingswp/:ClientTransactionId` | `GetClientTransactionPortfolioExistingSWP` |
| POST | `/saveclientsellswptransactionapproval` | `SaveClientSellSWPTransactionApproval` |
| POST | `/saveclientcancelswptransactionapproval` | `SaveClientCancelSWPTransactionApproval` |
| POST | `/saveadminsellswptransactionapproval` | `SaveAdminSellSWPTransactionApproval` |

Flexi-SWP: internal-only path driven by `ProcessFlexiSWP` → `addFlexiSWPSchedule` → `addFlexiSWPSell`. Used when the SWP frequency is "F" (Flexi): the controller schedules the instalment amounts itself instead of letting BSE compute them.

### 2.6 Intra-Switch

| Verb | Path | Handler |
|---|---|---|
| POST | `/getintraswitchschemes` | `GetIntraSwitchSchemes` |
| GET | `/getintraswitchportfolioallocation/:ClientTransactionId` | `GetIntraSwitchPortfolioAllocation` |
| POST | `/saveintraswitchportfolioallocation` | `SaveIntraSwitchPortfolioAllocation` |
| GET | `/getintraswitchallocation/:ClientTransactionId` | `GetIntraSwitchAllocation` |
| POST | `/saveintraswitchallocation` | `SaveIntraSwitchAllocation` |
| POST | `/saveclienttransactionrejectionintraswitch` | `SaveClientTransactionRejectionIntraSwitch` |
| POST | `/saveclientintraswitchtransactionapproval` | `SaveClientIntraSwitchTransactionApproval` |

### 2.7 Cancel-SIP

| Verb | Path | Handler |
|---|---|---|
| GET | `/getsipcancelallocation/:ClientAccountId/:ClientTransactionPortfolioId/:TransactionPortfolioTypeId` | `GetCancelSipAllocation` |
| POST | `/saveclienttransactionsipcancelallocation` | `SaveClientTransactionSIPCancelAllocation` |

### 2.8 Payment

| Verb | Path | Handler |
|---|---|---|
| POST | `/saveclienttransactionpayment` | `SaveClientTransactionPayment` — lumpsum payment: online, mandate or cheque. Branches to `processBuyOrderPayment`, `processBuyOrderMandatePayment`, `processBuyOrderChequePayment`, `processBuyOrderSinglePayment`. |
| POST | `/saveclienttransactionsippayment` | `SaveClientTransactionSIPPayment` — SIP registration & first instalment handling. |
| GET | `/getpaymentdocument/:ClientTransactionId/:ClientTransactionPortfolioId` | `GetClientTransactionPaymentDocument` — returns the PDF attachment stored on the payment (cheque deposit challan etc.). |
| GET | `/getonlinepaymentdetails/:Id` | `GetClientTransactionOnlinePaymentDetail` — returns the BSE hosted-payment session URL and opaque order ids. |
| GET | `/checkbsepayment` | `CheckBSEPayment` — **no auth** — BSE callback. Correlates by order id and updates `ClientTransactionPayment.BSEStatus`. |
| POST | `/resendtransactionlink` | `ResendClientTransactionLink` |
| POST | `/resendtransactionpaymentlink` | `ResendClientTransactionPaymentLink` |

Cheque workflow writes the deposit challan + PDF back via `UpdateClientTransactionPaymentChequeGroupId` → `UpdateClientTransactionPaymentChequeDepositChallanNumber` → `UpdateClientTransactionPaymentChequePDFFileContent`.

### 2.9 Approval and rejection

| Verb | Path | Handler | Notes |
|---|---|---|---|
| POST | `/saveclienttransactionrejection` | `SaveClientTransactionRejection` | Client rejects a proposed trade. Writes log row + email. |
| POST | `/saveclienttransactionapproval` | `SaveClientTransactionApproval` | Client approves a **lumpsum buy**. Fires BSE push via `BSEService.AddBondBuyMFPurchase`. 600 lines — includes `requiresAdminApproval` super-admin gating, `isAdminAlreadyApproved` idempotency and `notifySuperAdminOfTrade`. |
| POST | `/saveclientsiptransactionapproval` | `SaveClientSIPTransactionApproval` | Same for SIP (`BSEService.AddBondBuyMFPurchaseSIPRegistration`). |
| POST | `/saveclientselltransactionapproval` | `SaveClientSellTransactionApproval` | Redemption push (`sendClientSellOrder`). |
| POST | `/saveclientsellswptransactionapproval` | `SaveClientSellSWPTransactionApproval` | SWP push. |
| POST | `/saveclientcancelswptransactionapproval` | `SaveClientCancelSWPTransactionApproval` | SWP cancel. |
| POST | `/saveclientstpswitchtransactionapproval` | `SaveClientSTPSwitchTransactionApproval` | STP push. |
| POST | `/saveclientintraswitchtransactionapproval` | `SaveClientIntraSwitchTransactionApproval` | Intra switch push. |
| POST | `/saveadmintransactionapproval` | `SaveAdminTransactionApproval` | Super-admin leg used when `requiresAdminApproval` returns true. |
| POST | `/saveadminselltransactionapproval` | `SaveAdminSellTransactionApproval` | Admin sell approval leg. |
| POST | `/saveadminstpswitchtransactionapproval` | `SaveAdminSTPSwitchTransactionApproval` | Admin STP approval leg. |
| POST | `/saveadminstpcanceltransactionapproval` | `SaveAdminSTPCancelTransactionApproval` | Admin STP-cancel approval leg. |
| POST | `/saveadminsellswptransactionapproval` | `SaveAdminSellSWPTransactionApproval` | Admin SWP approval leg. |

**Gating**: `requiresAdminApproval(transactionData)` inspects amount thresholds + `TransactionType` + `TransactionPlan` and decides whether the admin-approval leg is mandatory. `notifySuperAdminOfTrade` creates an in-app notification (plus mail) to the super-admin group.

### 2.10 Cancel / un-schedule

| Verb | Path | Handler |
|---|---|---|
| POST | `/canceltrade` | `CancelTrade` — cancels a pending transaction (writes `ClientTransactionCancelSIP/STP/SWP` or just flips the parent to `Cancelled` depending on where it is in the lifecycle). |
| POST | `/cancelautotrade` | `CancelAutoTrade` — cancels an auto-generated trade (recommended-sell etc.). |

### 2.11 Listing / dashboard queries

| Verb | Path | Handler | Purpose |
|---|---|---|---|
| GET | `/getrecenttransactions/:AssociateId/:FromDate/:ToDate` | `GetRecentTransactionList` | Associate's recent activity. |
| GET | `/getpendingtransactions/:AssociateId/:FromDate/:ToDate` | `GetPendingTransactionList` | Pending-approval queue. |
| GET | `/getrecommendedtransactions/:AssociateId` | `GetRecommendedTransactionList` | Recommended/auto-generated trades awaiting client action. |
| GET | `/getremindertransactions/:AssociateId/:FromDate/:ToDate` | `GetReminderTransactionList` | Reminder/follow-up queue. |
| GET | `/gettransactionhistory/:PANCardNumber` | `GetFeedTransactionBSEOrderStatus` | BSE order history by PAN. |
| GET | `/getfoliolist/:ClientAccountId/:BSESchemeId` | `GetTransactionUnitLedgerFolioList` | Used by the frontend to show the folio dropdown in Buy. Reads `GetClientTransactionUnitLedgerFolio` → source `FeedDailyHolding`. |

### 2.12 Reporting / downloads

| Verb | Path | Handler |
|---|---|---|
| GET | `/getbuylogic/:ClientTransactionId` | `GetBuyLogicData` |
| GET | `/getselllogic/:ClientTransactionId` | `GetSellLogicData` |
| GET | `/downloadbuyallocation/:ClientTransactionId` | `DownloadBuyAllocation` → `prepareBuyLogicExcel` (xlsx stream) |
| GET | `/downloadsellallocation/:ClientTransactionId` | `DownloadSellAllocation` → `prepareSellLogicExcel` |

### 2.13 Buy-schedule (daily scheduler-only)

| Verb | Path | Handler | Caller |
|---|---|---|---|
| POST | `/addbuyschedule` | `AddBondBuyMFSchedule` | daily scheduler → `ProcessBuySchedule` |
| POST | `/revisebuyschedule` | `ReviseBondBuyMFSchedule` | — |
| POST | `/cancelbuyschedule` | `CancelBondBuyMFSchedule` | — |

### 2.14 Tagging

| Verb | Path | Handler |
|---|---|---|
| POST | `/savetransactiontagging` | `SaveTransactionTagging` → `tagExistingTransactions` / `tagOldTransactions` — reclassifies historical investments under a Wealth / Tax / ST / Commodities bucket after a feed-reconciliation pass. |

### 2.15 Remarks and misc.

| Verb | Path | Handler |
|---|---|---|
| POST | `/saveclientremark` | `SaveTransactionClientRemark` |
| POST | `/saveclientrecommendedsellrecord` | `SaveClientRecommendedSellRecord` — accepts/stores a recommended-sell generated by the recommendation engine. |
| GET | `/getsipholding/:PortfolioTypeId/:ClientAccountId` | `GetActiveSIPPortfolioHolding` |
| GET | `/getyearcompletedpurchase/:PortfolioTypeCode/:PortfolioTypeId/:ClientTransactionId` | `GetFeedTransactionYearsCompletedPurchaseData` |
| GET | `/getclientaccountsholding/:PortfolioTypeCode/:ClientTransactionId` | `GetTransactionClientAccountsHolding` |
| GET | `/getnewtrademarketvalue/:Id` | `GetNewTransactionPortfolioMarketValue` |
| GET | `/getotherportfolioschemes` | `GetOtherPortfolioSchemes` |
| GET | `/getotherportfoliosipschemes` | `GetOtherPortfolioSIPSchemes` |

---

## 3. End-to-end flow examples

### 3.1 Client Lumpsum Buy (Wealth)

1. **Create shell** — Frontend `POST /saveclienttransation` (`SaveClientTransation`). Validates holders/UCC, sets `TransactionTypeId='BUY'` / `TransactionPlanId='Lumpsum'`, writes `ClientTransactionAccount` (or `ClientTransactionNonAccount` if no UCC).
2. **Add Wealth bucket** — `POST /saveclienttransationportfolio` with Equity/Debt target split.
3. **Compute allocation** — `GET /getbuywealthlumpsumallocation/:Id` → `getWealthLumpsumBuyAllocation` picks recommended schemes, respects min amount, writes `ClientTransactionAllocation` draft.
4. **(Optional) user overrides** — `/saveclienttransactionportfolioallocation`, `/saveclienttransactionportfolioamount`, `/saveclienttransactionportfoliomessage`.
5. **Save payment** — `POST /saveclienttransactionpayment` with payment method. One of:
   - Online → `processBuyOrderPayment` → `BSEService.PaymentOrder` → returns a BSE-hosted URL, stored in `ClientTransactionPayment`.
   - Mandate → `processBuyOrderMandatePayment` (if a running mandate is already registered).
   - Cheque → `processBuyOrderChequePayment` → ChequeDeposit challan + PDF stored on the payment row.
6. **Client approval** — `POST /saveclienttransactionapproval` → if `requiresAdminApproval` false, immediately pushes to BSE (`BSEService.AddBondBuyMFPurchase`), writes `ClientTransactionLog`, flips allocation status to `PushedToBSE`. If true, writes an in-app super-admin notification instead and stops at `PendingAdminApproval`.
7. **Admin approval leg** (if required) — `POST /saveadmintransactionapproval` — pushes to BSE.
8. **BSE callback (payment)** — BSE redirects user browser to `GET /checkbsepayment?...` → updates `ClientTransactionPayment.BSEStatus`.
9. **Order status reconcile** — daily `ProcessBuySchedule` + webhook polling updates `ClientTransactionAllocation.TradeStatus` to `BSEAccepted` / `BSERejected` from BSE order-status response.
10. **Feed reconciliation** — once CAMS/KFin ingests the actual trade, `FeedTransactions` picks up the unit-level data; `updateFeedTransactionUcc` + `updateCamsClientTransactionFolioUnit` link it back to the UCC/folio.

### 3.2 SIP Registration

1. Same steps 1–4 as Buy, but with `TransactionPlanId='SIP'` and `/getbuywealthsipallocation` as the allocator.
2. `POST /saveclienttransactionsippayment` — attaches/creates a mandate (`BSEService.MandateRegistration`) and schedules the first instalment separately if `StartToday='Y'`.
3. Approvals as above but branch to `SaveClientSIPTransactionApproval` → `BSEService.AddBondBuyMFPurchaseSIPRegistration`.
4. When the mandate is approved by BSE, `ProcessApprovedMandateSIP(req, res, BSEMandateId, MandateStatus)` is triggered (via the mandate webhook on the `appscheduler` route) — it walks every SIP pending that mandate and pushes it.

### 3.3 Sell (redemption)

1. `POST /saveclienttransation` with `TransactionTypeId='SELL'`.
2. `GET /getsellportfolioallocation/:ClientTransactionId` — the controller runs the sell logic (`prepareSellLogicData`) and returns a per-folio, per-scheme suggested allocation that:
   - Prefers exit-load-free units (one-year-old purchases) via `GetFeedTransactionYearsCompletedPurchaseData`.
   - Respects FIFO when computing `ExitFreeUnits`.
   - Respects lock-in (`IsLockIn`).
   - Supports sell-by-amount and sell-by-units.
3. User adjusts in UI → `/saveclienttransactionallocation`.
4. Approval → `SaveClientSellTransactionApproval` → `sendClientSellOrder` → `BSEService.AddBondSellMFOrder`.

### 3.4 STP (switch to another AMC)

1. `/getstpswitchschemes` — source folio list (post-2026-12-01 fix: UCC branch now `UNION`s `FeedDailyHolding`, so any live-units folio shows up even without ingested transactions).
2. Pick source + frequency: `/getstpfrequency`, `/getstpschemedetails`.
3. `/getstpswitchportfolioallocation` — propose destination allocation.
4. `/savestpswitchportfolioallocation` → `/savestpswitchallocation`.
5. Client approval `/saveclientstpswitchtransactionapproval` → `BSEService.AddBondBuyMFSTPRegistration` (or admin leg).

### 3.5 Intra-Switch (inside one AMC)

Same shape as STP but single BSE call `BSEService.AddBondBuyMFIntraSwitch` and the source-folio SP is `GetIntraSwitchRecommendedSchemes` / `GetIntraSwitchNonRecommendedSchemes` (no ASTP eligibility join).

---

## 4. Common helper contracts

### 4.1 `requiresAdminApproval(transactionData) -> boolean`

Returns `true` when any of:
- `TransactionAmount >= amount threshold` (threshold config on `TransactionType`/`TransactionPlan`).
- `TransactionType` is on the admin-only list.
- Portfolio type is `Tax` and `TransactionPlan='Lumpsum'`.
- Client is marked `KYC_PendingReReview`.

When true, the client-approval endpoints call `notifySuperAdminOfTrade` and stop at `PendingAdminApproval` state.

### 4.2 `isAdminAlreadyApproved(req, ctIdEncrypted) -> boolean`

Idempotency check — reads `ClientTransactionLog` for a prior admin-approval log row. Prevents double-push to BSE when admins click approve twice.

### 4.3 `isTradeCancelled(req, ClientTransactionId) -> boolean` / `markCancelledTradeNotificationsRead(req, ClientTransactionId)`

Used by the notification system to mute pending notifications once a trade is cancelled.

### 4.4 Allocation math

- `additionBuy(transactionBuyFunds, tempAllocations, baseAmount)` — proportionally redistributes an amount across recommended schemes, rounding to the min multiple.
- `additionalDifferenceBuy(i, diff, tempAllocations, baseAmount)` — fixes the rounding residue by biasing it onto a specific scheme (the i-th).
- `getTSTCLumpsumBuyAllocation(req, res, allocationData, amount)` — the Tax/Short-term/Commodities allocator shared by those 3 buy variants.

### 4.5 Holding readers

| Helper | Returns |
|---|---|
| `getPortfolioHolding` | Committed holdings per scheme for a portfolio type, as of `holdingDate`. |
| `getPortfolioProvisionalHolding` | Includes in-flight orders not yet reflected in feeds. |
| `getDiscontinuedPortfolioHolding` | Legacy holdings from schemes no longer in the recommended universe (filtered by `currentPortfolioId`). |
| `getSchemeHolding` / `getSchemeProvisionalHolding` | Per-scheme versions of the two above. |
| `getPortfolioTypeSellHolding` / `getPortfolioTypeSellHoldingNonAccount` | Holding readers used specifically by sell/SWP/STP allocators. The `NonAccount` variant joins by holder-name tuple when `UCC` is unknown. |
| `getFeedDailyHoldingAsOnDate(AssetDate, FolioNumber, ProductCode)` | Single-row fetch used by the sell allocator to reconcile units from the latest holdings snapshot. |

---

## 5. Integration points

### 5.1 BSE (`bseservice.model.js`)

Every call is wrapped by a model function. The controller imports `BSEService` and calls (non-exhaustive):
- `AddBondBuyMFPurchase` — lumpsum buy
- `AddBondBuyMFPurchaseSIPRegistration` — SIP
- `AddBondBuyMFSTPRegistration` / `AddBondBuyMFSTPCancel`
- `AddBondBuyMFIntraSwitch`
- `AddBondSellMFOrder` / `AddBondSellMFSWPRegistration` / `AddBondSellMFSWPCancel`
- `CancelBondBuyMFPurchase` / `CancelBondBuyMFSIPRegistration`
- `MandateRegistration` / `MandateStatus`
- `PaymentOrder`
- `GetOrderStatus` / `GetAllotmentStatus`

### 5.2 CAMS / KFin feeds (read-only inside this module)

The transaction controller consumes feed tables; it does **not** ingest feeds. See the `feed.controller.js` / `appscheduler.controller.js` + the PRD entry for 2026-11-26 for the ingestion story. Transaction logic depends on:
- `FeedTransactions` (unit ledger + BalanceUnits + CurrentNAV)
- `FeedTransactionUccFolioView` (folio ↔ UCC ↔ holder mapping)
- `FeedDailyHolding` (holdings snapshot)

### 5.3 Email / Notification

Approval/rejection/payment-link endpoints call `EmailEngine.sendEmail` and `NotificationEngine.sendPush`. Templates live in `app/services/emailtemplate/`.

### 5.4 Crypto layer

All transaction IDs exposed to the browser are passed through `cryptoEngine.ParamEncrypt` / `ParamDecrypt`. The controller decrypts `req.params.Id`/`req.body.Id` before doing SP calls; never trust the raw int from the URL.

---

## 6. Known caveats & operational notes

1. **Sell page stale `CurrentAmount`** — `GetClientTransactionAllocationSell` (line ~9269) refreshes `AvailableUnits` from `FeedDailyHolding` but leaves `CurrentAmount` as the snapshot value saved at allocation time. If the sell page shows mismatched units vs ₹, patch there. Parked fix from 2026-11-26 session.
2. **`C-` vs `C2-` `UniqueRefNo` prefixes in `FeedTransactions`** — both are legitimate (different CAMS sub-feeds). Do not dedupe by prefix.
3. **STP folio visibility** — as of 2026-12-01, the UCC branch of the 6 STP-family SPs `UNION`s `FeedDailyHolding`. Before/after SQL at `/app/memory/sp-backups/2026-12-01-12-02-26-stp-folio-fix/`. If you re-deploy these SPs, keep the UNION arm or Santosh's issue will recur.
4. **SIP + mandate ordering** — a SIP cannot push to BSE until its mandate is BSE-approved. `ProcessApprovedMandateSIP` handles the backlog when the mandate webhook arrives. If SIPs sit indefinitely, check `BSEMandate.Status` first.
5. **`authapi` routes** — `/addbuyschedule`, `/revisebuyschedule`, `/cancelbuyschedule` are called by the daily scheduler; the API key is server-side and must not be exposed in the browser.
6. **`/checkbsepayment`** — the only unauthenticated route. It correlates by opaque order id (base64 blob) and must stay under the public ingress. Do not refactor it to require a session.
7. **Long sell SPs** — `GetClientTransactionSellAllocation` and `UpdateFeedTransactionExitLoad` are cursor-based. They can hold locks for minutes on live Azure SQL. Prefer running them in the background via `appscheduler/revaluefeedtransaction` (refactored on 2026-11-26 to respond 202 immediately).
8. **Admin direct transactions** — bypass the client leg but still write to `ClientTransactionLog` with `ProcessName='Admin'`. Audit all admin-direct trades through that log.
9. **Flexi-SWP** — custom scheduling, not registered with BSE as an SWP; BSE sees them as a series of discrete redemption orders. Edge cases: holiday skip, min amount guard.
10. **Non-account trades** — `ClientTransactionNonAccount` holds trades whose source folio is not yet mapped to a UCC. The sell/STP allocators fall back to holder-name matching via `GetPortfolioTypeSellHoldingNonAccount` — fragile and should be reconciled after each BSE UCC/folio sync.

---

## 7. Quick-reference indexes

### 7.1 All exported handlers (with line numbers)

See `grep -n '^exports\\.' app/controllers/transaction.controller.js` for the live list (102 exports). Representative groupings:

- **Save client**: 91, 381, 2994, 3030, 3066, 3102, 3136, 3174, 3270, 3425, 3709, 3942, 4013, 4108, 4184, 4225, 4843, 5242, 5807, 6359, 9679, 9881, 10810, 10930, 12361, 12712, 14125
- **Save admin**: 6598, 6642, 11111, 11762, 12593, 13182, 13897, 6546
- **Fetch (Get*)**: 622, 662, 781, 812, 828, 2078, 2093, 2342, 2357, 2606, 2621, 2870, 2973, 6734, 6782, 6786, 6814, 6842, 7152, 7168–7230, 7297, 7442, 8266, 9269, 9427, 9454, 9469, 9496, 9600, 9809, 10513, 10672, 10749, 10776, 10858, 12173, 12203, 13461, 13981, 14015, 14049, 14098
- **Cancel / util**: 6885, 7021, 8850, 8981, 13491, 13514, 13567, 13645, 13706, 22862
- **Internal helpers (non-exported)**: 22, 62, 71, 6859, 6874, 7128, 14605, 15203, 15689, 15864, 16006–22802 (allocation math, holdings, payment processors, BSE push, excel export)

### 7.2 Stored procedures used

201 unique SPs referenced; full list at `/tmp/sp_list.txt` after a fresh grep:
```
grep -oE "execute\\(['\"][A-Za-z_]+['\"]" app/controllers/transaction.controller.js \
  | sort -u | sed -E "s/execute\\(['\"]//; s/['\"]//"
```

Most heavily used families:
- `GetClientTransaction*` — 30+ variants (read everything about a transaction: logs, portfolios, allocations, payments, rejections, sell schedule, etc.)
- `Insert/Update/DeleteClientTransaction*` — mutation set, one per child table.
- `GetBSE*` — BSE scheme eligibility and limits.
- `GetSTPSwitch* / GetIntraSwitch*` — STP/Intra-Switch folio listing (patched 2026-12-01).
- `UpdateFeedTransaction*` — downstream reconciliation after a feed replay; the transaction module **reads** the output but does not call the slow cursor-based ones from here (it fires them through `appscheduler.revaluefeedtransaction`).

### 7.3 Where to look when debugging

| Symptom | Start at |
|---|---|
| Buy page: scheme missing | `getWealthLumpsumBuyAllocation` / `GetBuy*SipAllocation` → `TransactionPortfolio` recommended list for the WefDate |
| Buy page: folio missing | `GetTransactionUnitLedgerFolioList` → `GetClientTransactionUnitLedgerFolio` SP → `FeedDailyHolding` for the UCC |
| Sell page: units vs ₹ mismatch | `GetClientTransactionAllocationSell` line ~9405 — see §6.1 |
| STP page: folio missing | `GetSTPSwitchRecommendedSchemes` / `GetSTPSwitchNonRecommendedSchemes` — verify UNION arm from §2.4 fix is present |
| Payment stuck | `ClientTransactionPayment.BSEStatus` + `/checkbsepayment` log row + `ClientTransactionLog` |
| SIP not pushed | `BSEMandate.Status` + `ProcessApprovedMandateSIP` + scheduler log `AppSchedulerLog WHERE ProcessName='ProcessApprovedMandateSIP'` |
| BSE order rejected | `ClientTransactionLog WHERE ProcessName='BSEOrderStatus'` + BSE response code decoded by `BSEService.GetOrderStatus` |
| Portal AUM wrong | NOT this module — see `feed.controller.js` + PRD 2026-11-26 entry. Transaction module only displays what's in `FeedTransactions`/`FeedDailyHolding`. |

---

## 8. Change-safety checklist

Before shipping any change in this module:

1. **Does your change touch allocation math?** Re-run `getWealthLumpsumBuyAllocation` on a known-good transaction and `prepareBuyLogicExcel` snapshot; compare the Excel diff.
2. **Does it touch sell/STP/SWP folio listing?** Confirm all 6 patched SPs (§2.4) still return both of Santosh's folios for UCC `KBS0000906`. Regression query already captured in `/app/memory/sp-backups/2026-12-01-12-02-26-stp-folio-fix/`.
3. **Does it change BSE push shape?** Run the test harness under `app/services/bseservice/` (if present) or push to the BSE UAT endpoint; never hit prod BSE without an ops approval.
4. **Does it change `ClientTransactionLog` semantics?** The audit trail is relied upon by ops and compliance. Breaking changes require a migration note in PRD and `CHANGELOG.md`.
5. **Does it touch the unauthenticated `checkbsepayment`?** Add fuzz tests — this is the one externally-exposed route with no session.
6. **Admin-approval gating** — if you adjust `requiresAdminApproval`, re-run the gating matrix: four portfolio types × {lumpsum, SIP} × {small, large amount} × {new, existing client} = 32 cases.

---

_Generated: 2026-12-01. Living doc — update when adding new routes or changing lifecycle._
