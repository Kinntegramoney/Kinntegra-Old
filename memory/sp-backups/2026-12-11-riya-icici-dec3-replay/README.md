# Riya Ayush Parekh — ICICI Liquid (P1565) folio 44055595/80 — one-time Dec 3, 2026 purchase replay

## Why
The CAMS WBR2 daily feed that would have carried URN 1742032735 (Additional Purchase +19.46 units / ₹8,199.59 on 2026-12-03) never arrived into our mailbox. The corresponding WBR9 (holdings) snapshot on 2026-12-04 did arrive, so FeedDailyHolding correctly showed 19.756 units, but FeedTransactions was missing the row, so the sum of BalanceUnits remained 0.296 (only the April 14 lot remnant after 27 SIP switch-outs).

User sent the CAMS statement from inception as a .dbf for this folio. Source hash in `source_dbf.sha256`.

## What was done
1. Inserted the missing row into `FeedCamsWbr2` via SP `InsertFeedCamsWbr2` (upsert on unique_ref_no).
2. Seeded `TransactionTypeCams` with (PEE1019, 'Additional Purchase', 'Buy', 'P') — mapping was present for other `Px` codes but not PEE1019 specifically.
3. Inserted the FT row via SP `InsertFeedTransactions` with URN `C-N-1742032735-3243365090-47064377100`.
4. Set `PurchaseRedemptionType='P'` on the new FT row (direct UPDATE on that URN only — avoided the heavy bulk updater).
5. Set `CurrentNAV=421.8152`, `CurrentNAVDate=2026-12-09`, `CurrentAmount=19.46 × 421.8152`, `ProfitLoss`, `ExitFreeCurrentAmount` on the new FT row to match the sibling April 14 row's valuation date.

## Verification
- Sum of BalanceUnits for folio 44055595/P1565 = **19.756** (matches CAMS/user expectation).
- `GetClientTransactionSTPSwitchAllocationFeedById` for Riya's STP Alloc 1165: AvailableUnits=19.756, AvailableAmount=₹8,333.38.
- Live API endpoint `/api/transaction/getstpswitchportfolioallocation/{txn}/{alloc}` returns matching values. HTTP 200, 18s latency.

## Rollback
```sql
DELETE FROM FeedTransactions   WHERE UniqueRefNo  = 'C-N-1742032735-3243365090-47064377100';
DELETE FROM FeedCamsWbr2       WHERE unique_ref_no = 'C-N-1742032735-3243365090-47064377100';
-- Optional: DELETE FROM TransactionTypeCams WHERE CamsTransactionType='PEE1019' AND CamsTransactionNature='Additional Purchase';
```
