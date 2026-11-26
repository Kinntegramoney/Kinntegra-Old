# Feed Replay Kit — CAMS + Karvy resend from 01 Oct 2026

## What happened
- CAMS WBR-2 failed on **28, 29, 30 Oct 2026** and **07, 15 Nov 2026** (`AppSchedulerLog.ErrorDescription = "Error while saving feed transaction record..."`).
- Karvy 307 missed **28 Oct 2026** and **23 Nov 2026**; Karvy 311 also missed **10, 11, 18, 23, 24, 25, 26 Nov 2026**.
- CAMS *holdings* (WBR-10/daily) kept flowing, so `FeedDailyHolding` is up-to-date — but `FeedTransactions` is short of ~2 months of SIP/purchase rows for every affected client.
- Rajesh Salgaonkar (KBS0000154) is one visible example: last portal txn 2026-09-15, ~58 units / ₹9.6k short vs CAMS daily holding.

## Step 1 — Call CAMS + KFin (do this now)
- `EMAIL_TO_CAMS.txt` — forward to **feeds@camsonline.com** (or your usual CAMS feeds POC). It requests a full WBR-2 resend for **every business day from 01 Oct 2026 up to today**. This is safer than cherry-picking error days.
- `EMAIL_TO_KFIN.txt` — forward to your KFin MFSD support alias. Same window, asks for **307 + 311 + 203** from 01 Oct 2026 onwards.

No placeholders left to fill — the ARN and feed mailbox are already baked in.

## Step 2 — When the resend emails land in feeds@kinntegra.co.in
Each file gets picked up by marking the email **Unseen** in the mailbox and hitting the scheduler endpoint. The in-code ingestion is idempotent (UniqueRefNo on `FeedTransactions`) — days that were already captured won't duplicate.

### 2a. Mark the resent emails as Unread
Use Gmail web / any IMAP client logged into `feeds@kinntegra.co.in`:
- CAMS resends: sender filter `feeds@camsonline.com`
- KFin resends: sender filter `kfintech.com` / `karvymfs` / similar
- Select resent emails → mark Unread.

### 2b. Hit the scheduler endpoints (one call per unseen email)
Each call returns HTTP 202 immediately and processes in background. Space them 5 min apart so retries + DB writes don't collide.

```bash
API=https://api.kinntegra.co.in

# CAMS WBR-2 — picks up oldest unseen CAMS email, processes it
curl -X POST "$API/api/appscheduler/camswbr2" -H "Content-Type: application/json" -d '{}'
sleep 300
# Repeat once for each resent CAMS email (~20 business days from 01 Oct to today).

# KFin 307 (transactions)
curl -X POST "$API/api/appscheduler/karvy307" -H "Content-Type: application/json" -d '{}'
sleep 300
# Repeat for each KFin 307 resend.

# KFin 311 (folio + balance)
curl -X POST "$API/api/appscheduler/karvy311" -H "Content-Type: application/json" -d '{}'
sleep 300
# Repeat for each KFin 311 resend.

# KFin 203 (UCC/folio map) — only needed if KFin resends that too
curl -X POST "$API/api/appscheduler/karvy203" -H "Content-Type: application/json" -d '{}'
```

Alternative (simpler for ~20+ resends): mark **all** resent CAMS emails Unread in one go, then let the next normal nightly scheduler cycles work through them. Each nightly run processes the oldest unseen email. 20 days of CAMS = ~20 nights. Not urgent, but slower.

### 2c. Confirm each run
```sql
SELECT TOP 20 ProcessDate, ProcessName, ProcessMessage, ErrorDescription, Created
FROM dbo.AppSchedulerLog
WHERE ProcessName IN ('ProcessCamsWbr2','ProcessKarvy307','ProcessKarvy311','ProcessKarvy203')
ORDER BY Id DESC;
```

Expected patterns (post this session's fix):
- `"Schedule run successfully: ProcessCamsWbr2 (rows=N)"` — N > 0 = data landed ✓
- `"ProcessCamsWbr2: no new source email in INBOX"` — mailbox empty, mark more unread and rerun
- `"Error while running schedule..."` — real failure, inspect `ErrorDescription`

### 2d. Validate Rajesh (KBS0000154) specifically
```sql
SELECT ftu.UCC, ft.NewFolioNumber AS Folio, CAST(ft.TradeDate AS DATE) AS TradeDate,
       ft.PurchaseRedemptionType AS Type, ft.Units, ft.Amount, ft.BalanceUnits
FROM FeedTransactions ft WITH (NOLOCK)
INNER JOIN FeedTransactionUccFolioView ftu WITH (NOLOCK)
   ON ftu.NewFolioNumber = ft.NewFolioNumber AND ftu.ProductCode = ft.ProductCode
WHERE ftu.UCC = 'KBS0000154'
  AND ft.TradeDate >= '2026-10-01'
ORDER BY ft.NewFolioNumber, ft.TradeDate;
```
You should see the missing SIP rows for Oct 15 and Nov 17 (approx) appear across TEOG, K104, PAVAP, G207, 118EFRG. Portal MV for KBS0000154 should rise from ~₹44,078 to ~₹53,672 within a few minutes of the replay completing.

## Step 3 — BSE reconciler (automatic, nothing to do)
After every successful `ProcessCamsWbr2`, this session's `onSuccess` hook auto-runs `dbo.ReconcileFeedTransactionUccFolioFromBSE`, so any UCC/folio mapping drift gets corrected on the same night. No manual action.

## Rollback
Pure inserts into `FeedTransactions` / `FeedTransactionRawData`. Duplicate rows are rejected by the `UniqueRefNo` unique constraint. Nothing is overwritten or deleted. Safe to re-run.

## If CAMS / KFin push back
Share these exact dates and the symptom: "WBR-2 / WBTRN emails for these dates either never arrived or the transaction save failed at our back-office — confirmed from our `AppSchedulerLog` error entries on the days listed above."
