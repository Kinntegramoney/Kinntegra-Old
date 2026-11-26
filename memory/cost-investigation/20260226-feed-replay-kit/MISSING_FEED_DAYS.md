# Missing CAMS/Karvy feed days — Oct/Nov 2026 (from AppSchedulerLog)

Analysis window: 01-Oct-2026 → 26-Nov-2026
Source: `dbo.AppSchedulerLog`, weekdays only

## CAMS WBR-2 (transaction feed)
Days where the save failed (data never landed in `FeedTransactions`):

| Date | Day | What happened |
|---|---|---|
| **2026-10-28** | Wed | No run entry at all (scheduler skipped) |
| **2026-10-29** | Thu | Ran once — `Error while saving feed transaction record...` |
| **2026-10-30** | Fri | Ran twice — both `Error while saving feed transaction record...` |
| **2026-11-07** | Sat | `Error while saving feed transaction record...` |
| **2026-11-15** | Sun | `Error while saving feed transaction record...` |

Days where there was a connection flap but a same-day retry succeeded (data OK):
`2026-10-02, 2026-10-12, 2026-10-26, 2026-11-08`.

## KFin / Karvy 307 (transaction feed)
Full dark days (no success anywhere on the day):

| Date | Day |
|---|---|
| **2026-10-28** | Wed |
| **2026-11-23** | Mon |

## KFin / Karvy 311 (folio master + closing balance)
Lower priority — folio metadata, not SIP transactions:
`2026-10-28, 2026-11-10, 2026-11-11, 2026-11-18, 2026-11-23, 2026-11-24, 2026-11-25, 2026-11-26`

## KFin / Karvy 203 (UCC/folio map)
Has been failing many days with `Wrong password : MFSD310_WBCUM21248914_...`. The 203 feed password at CAMS/KFin side likely rotated — ask them to confirm the current ZIP password when they send the resend bundle.

## Why we are asking for a full Oct-1→today resend (not just the bad days)
- Some of the "success" days above might have been partial (small row counts) due to the same underlying save path — easier for CAMS/KFin to just re-send the full range.
- Our ingestion is idempotent on `UniqueRefNo`, so replaying a day that already landed is a no-op.

## Visible client impact (example)
**Rajesh Narayan Salgaonkar — UCC KBS0000154** (one of ~50+ affected UCCs)

| Scheme | Portal Units | CAMS Units | Portal Mkt | CAMS Mkt |
|---|---:|---:|---:|---:|
| TEOG Tata L&M | 3.127 | 6.200 | ₹1,546 | ₹3,019 |
| K104 Kotak SmallCap | 31.387 | 38.870 | ₹8,461 | ₹10,376 |
| PAVAP ICICI AgHyb | 6.757 | 19.973 | ₹1,597 | ₹4,664 |
| G207 Bandhan Large | 27.394 | 45.607 | ₹2,293 | ₹3,752 |
| 118EFRG Edelweiss L&M | 85.354 | 101.720 | ₹7,863 | ₹9,348 |
| IFIFCRG 360 ONE | 572.529 ✓ | 572.529 | ₹9,582 | ₹9,524 |
| 116MPRG BOI Flexi | 328.570 ✓ | 328.570 | ₹12,735 | ₹12,988 |
| **TOTAL** | **1,055** | **1,113** | **₹44,078** | **₹53,672** |

Gap: **58 units, ₹9,594 of MV** — exactly ~2 months of Rajesh's SIPs (Oct + Nov 2026).

## Going forward
The silent-feed fix in `feed.controller.js` (deployed 2026-02-13) + `runFeedWithRetry` now records real failures to `AppSchedulerLog.ErrorDescription`, so this type of silent gap will not accumulate again. The Oct/Nov failures above are historical from before the fix went live.
