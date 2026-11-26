# Feed Replay Kit — Oct/Nov 2026 CAMS + Karvy Resends

## Step 1 — Request the files (done by Shashikant)
- `EMAIL_TO_CAMS.txt` → forward to feeds@camsonline.com (or your registered CAMS feeds contact). Fill in the ARN and email ID placeholders before sending.
- `EMAIL_TO_KFIN.txt` → forward to the KFin MFSD support alias. Same placeholders to fill.

## Step 2 — Once the files arrive in the shared mailbox
Each AMC's feed scheduler on our server polls the INBOX on a schedule. For a resend, the quickest way to re-ingest is to **mark the resent emails as UNSEEN and trigger the scheduler endpoints manually**. Once an email is seen, `readCamsWbr2Email` / `readkarvy307Email` skip it.

### 2a. Mark the resend emails as unread
Use any IMAP client logged into the feed mailbox:
- Sender filter: `feeds@camsonline.com` (or similar) for CAMS resends
- Sender filter: `KFintech` / `Karvy` / `kfintech.com` for Karvy resends
- Flag as "Unread" / "Unseen"

### 2b. Manually invoke the ingestion endpoints (one per resend)
They return HTTP 202 immediately and process in background. Run each 5 minutes apart so the retries + DB work don't collide.

```bash
API=https://api.kinntegra.co.in

# CAMS WBR2 — picks up oldest unseen CAMS email, processes it
curl -X POST "$API/api/appscheduler/camswbr2" -H "Content-Type: application/json" -d '{}'
sleep 300

# Repeat the above once per resend email you expect — i.e. 5 times for CAMS Oct 26-30.

# Karvy 307 (transactions)
curl -X POST "$API/api/appscheduler/karvy307" -H "Content-Type: application/json" -d '{}'
sleep 300
# Repeat once per Karvy resend (Oct 28 + Nov 23 → 2 times)
```

### 2c. Confirm each run succeeded
```sql
SELECT TOP 10 ProcessDate, ProcessName, ProcessMessage, ErrorDescription
FROM dbo.AppSchedulerLog
WHERE ProcessName IN ('ProcessCamsWbr2','ProcessKarvy307')
ORDER BY Id DESC;
```
Thanks to this session's fix, each run now logs:
- `"Schedule run successfully: ProcessCamsWbr2 (rows=N)"` — N > 0 means data landed ✓
- `"ProcessCamsWbr2: no new source email in INBOX"` — mailbox was empty (mark more emails unseen and rerun)
- `"Error while running schedule..."` — real failure, inspect `ErrorDescription`

### 2d. Validate Rajesh specifically
After the replays complete, run:
```sql
SELECT ftu.UCC, ft.NewFolioNumber AS Folio, CAST(ft.TradeDate AS DATE) AS TradeDate,
       ft.PurchaseRedemptionType AS Type, ft.Units, ft.Amount, ft.BalanceUnits
FROM FeedTransactions ft WITH (NOLOCK)
INNER JOIN FeedTransactionUccFolioView ftu WITH (NOLOCK)
   ON ftu.NewFolioNumber = ft.NewFolioNumber AND ftu.ProductCode = ft.ProductCode
WHERE ftu.UCC IN ('KBS0000154','KBS0000155','KBS0000156')
  AND ft.TradeDate >= '2026-10-01'
ORDER BY ftu.UCC, ft.NewFolioNumber, ft.TradeDate;
```
You should now see Rajesh's Oct SIP installments (he was missing 2026-10-15 SIP in the Tata TEOG folio, among others). His portal MV should rise from ~₹44k to ~₹53k for UCC KBS0000154 within 5 minutes of the Karvy replay completing.

## Step 3 — Trigger BSE reconciler (auto; nothing to do)
After each successful ProcessCamsWbr2, this session's new `onSuccess` hook auto-runs `ReconcileFeedTransactionUccFolioFromBSE` so any UCC/folio mapping drift gets corrected the same night. No manual step.

## Rollback plan (if a replay goes wrong)
No destructive ops. Each replay only INSERTs rows into FeedTransactions / FeedTransactionRawData. If a duplicate row lands, the unique constraint (UniqueRefNo) rejects it — safe to re-run.

## Contact for Shashikant
If CAMS or KFin pushes back asking for proof of lost data, share these dates and the symptom: "WBR-2 / WBTRN emails for these dates never arrived at our registered inbox (confirmed with our mail provider logs)."
