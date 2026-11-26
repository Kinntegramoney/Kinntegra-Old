# Missing CAMS/Karvy feed days — Oct/Nov 2026

Analysis window: 1-Oct-2026 → 26-Nov-2026
Source: dbo.AppSchedulerLog, weekdays only

## CAMS (WBR2 — transaction feed)
3 lost days that need file resend:

| Date | Day | What happened |
|---|---|---|
| **2026-10-28** | Wed | Scheduler never ran that day (0 attempts) |
| **2026-10-29** | Thu | Ran but errored out |
| **2026-10-30** | Fri | Ran twice, both errored |

## Karvy / KFin (307 — transaction feed)
2 lost days:

| Date | Day |
|---|---|
| **2026-10-28** | Wed |
| **2026-11-23** | Mon |

## Karvy / KFin (311 — folio master)
Lower priority (folio metadata, not transactions). 8 days missing but not required for Rajesh's SIP recovery:
`2026-10-28, 2026-11-10, 2026-11-11, 2026-11-18, 2026-11-23, 2026-11-24, 2026-11-25, 2026-11-26`

## Likely client impact
Any client whose CAMS or Karvy SIP settled between **26-Oct and 30-Oct 2026** (CAMS) or on **28-Oct / 23-Nov 2026** (Karvy) would be missing from `FeedTransactions`. Rajesh Narayan Salgaonker's TEOG folio shows the symptom — CAMS daily holdings say 6.20 units, FeedTransactions says only 3.13 units.

## Going forward
Session 2026-02-13's fix in `feed.controller.js` (ProcessKarvy307/311/CamsWbr2) now **throws** on silent errors so AppSchedulerLog captures real failures and runFeedWithRetry triggers backoff. This gap will not accumulate again.
