# C2-N- phantom-row cleanup — 2026-12-11

## Why
The one-time manual CAMS WBR2 replay path I built in October (`ProcessCamsWbr2Manual`
in feed.controller.js) inserted FeedTransactions rows with URN prefix `C2-N-`
and left `PurchaseRedemptionType=''`. The sell/SWP portal's sign logic treats empty
PRT as a positive (purchase), so each phantom row inflated balances by its Units.

Impact at discovery: 17,018 phantom rows across 1,050 clients. Bina Ayush Boatwalla's
Kotak Credit Risk folio 6963738/K190 showed ₹36,755 available in the sell portal
but actual CAMS balance was ₹11,665 — difference was exactly her Sep 25 SWP
redemption (779.789 units) which only existed as a C2-N- row with empty PRT.

## What was done
1. **Backup** every C2-N- row into `FeedTransactions_Backup_20261211` (17,018 rows
   with empty PRT) and `FeedTransactions_Backup_20261211_v2` (all 21,793 C2-N- rows
   before the UPDATE step). Full rollback possible.
2. **Ingest the user-supplied Sep-Dec feed files** via the DAILY-path logic
   (prefix `C-N-` for CAMS, prefix `K-` for KFin), not the manual `C2-` path.
   - WBR2 .dbf: 20,022 total rows, 19,640 post-2026-09-01, ingested idempotently.
   - MFSD201 .csv: paused — many rows have invalid `Report Date` / `Transaction Date`
     fields that break the SP's datetime parameter. Needs a sanitiser pass before rerun.
3. **UpdateFeedTransactionsPurchaseRedemptionType** — classified all newly
   ingested C-N- rows (assigned PRT='P' or 'R'). Ran in ~20s.
4. **DELETE** (step B) phantom rows that duplicate a real C-N- sibling with same
   Units + TradeDate: 4,169 C-N-R + 12,840 C-N-P duplicates = **17,009 rows deleted**.
5. **UPDATE** (step C) — the remaining 1,028 C2-N- classified rows that matched
   a sibling were zeroed (Units=0, BalanceUnits=0, Amount=0, CurrentAmount=0,
   ExitFreeUnits=0, ExitFreeCurrentAmount=0, ProfitLoss=0). FK constraint
   `FK_FeedTransactionsPurchaseRedemption_FeedTransactions` on PurchaseId
   prevented DELETE for these, so UPDATE-to-inert was used instead.

## Final state
| Metric | Before | After |
|---|---|---|
| Empty-PRT C2-N- rows | 17,018 | 9 (all Units=0, harmless) |
| Clients affected | 1,050 | 3 (orphans with no raw record, all Units=0) |
| Bina Kotak K190 net units | wrong (inflated to ~1,143) | **363.073** (matches CAMS truth) |

## Files
- `_replay_sep_feeds.js` — the WBR2/MFSD201 replay script
- `_cleanup_c2n_phantoms.js` — step B (delete safe duplicates)
- `_cleanup_c2n_phantoms_v2.js` — v2 backup + widened delete (rolled back on FK, kept backup)
- `_cleanup_c2n_phantoms_v3.js` — step C (zero-out the FIFO-linked duplicates)
- `source-files/` — the CAMS WBR2 .dbf and KFin MFSD201 .csv the user uploaded

## Rollback (if ever needed)
```sql
-- Re-insert deleted rows
INSERT INTO FeedTransactions
  SELECT [all cols except BackupReason/BackedUpAt]
  FROM FeedTransactions_Backup_20261211
  WHERE Id NOT IN (SELECT Id FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%');

-- Restore zeroed rows' numeric fields
UPDATE ft SET
  ft.Units        = b.Units,
  ft.BalanceUnits = b.BalanceUnits,
  ft.Amount       = b.Amount,
  ft.CurrentAmount= b.CurrentAmount,
  ft.ExitFreeUnits= b.ExitFreeUnits,
  ft.ExitFreeCurrentAmount = b.ExitFreeCurrentAmount,
  ft.ProfitLoss   = b.ProfitLoss
FROM FeedTransactions ft
INNER JOIN FeedTransactions_Backup_20261211_v2 b ON b.Id = ft.Id
WHERE ft.UniqueRefNo LIKE 'C2-N-%';
```
