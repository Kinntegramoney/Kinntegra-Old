/**
 * systemstatus.controller.js — read-only status endpoints for the frontend
 * to show live operational state (e.g. "today's feeds still loading").
 */
const luxon = require('luxon');
const appPool = require('../models/db.model');

// Which scheduler jobs must have succeeded before each module is "ready".
// Keys match ProcessName values in AppSchedulerLog.
const MODULE_FEEDS = {
    sell: {
        processes: ['ProcessKarvy311', 'ProcessCamsWbr9'],  // InvestorMaster feeds — folios
        expectedReadyByIst: '09:00',                        // morning run usually done by 07:30, allow buffer
    },
    buy: {
        processes: [
            'ProcessKarvy307',       // Karvy transactions
            'ProcessCamsWbr2',       // CAMS transactions
            'ProcessKarvy203',       // Karvy folio/UCC maps
            'ProcessFeedTransaction' // final transaction merge
        ],
        expectedReadyByIst: '10:30',                         // ProcessFeedTransaction fires at 09:30 IST
    },
};

/** latest successful run per ProcessName in the last 48h */
async function getLatestSuccesses(processNames) {
    const pool = await appPool.connect();
    const r = pool.request();
    // mssql driver — build an IN clause safely
    const placeholders = processNames.map((_, i) => `@p${i}`).join(',');
    processNames.forEach((n, i) => r.input(`p${i}`, n));
    const q = `
        SELECT ProcessName, MAX(Created) AS LastSuccess
        FROM AppSchedulerLog WITH (NOLOCK)
        WHERE ProcessName IN (${placeholders})
          AND COALESCE(ErrorDescription, '') = ''
          AND ProcessMessage LIKE 'Schedule run successfully%'
          AND Created >= DATEADD(hour, -48, GETDATE())
        GROUP BY ProcessName
    `;
    const result = await r.query(q);
    const map = {};
    for (const row of result.recordset) {
        map[row.ProcessName] = row.LastSuccess; // JS Date
    }
    return map;
}

/** Current IST moment and today-ready boundary (todays 00:30 IST — earliest morning run) */
function istNow() { return luxon.DateTime.now().setZone('Asia/Kolkata'); }

function todayIstBoundary() {
    // "Fresh" means the feed completed after today's 00:30 IST (the first overnight run time).
    return istNow().startOf('day').plus({ minutes: 30 });
}

function toIstIso(d) {
    return luxon.DateTime.fromJSDate(d).setZone('Asia/Kolkata').toISO();
}

function computeModuleStatus(moduleKey, lastSuccessMap) {
    const def = MODULE_FEEDS[moduleKey];
    const boundary = todayIstBoundary();  // DateTime in IST

    const pending = [];
    let oldestSuccess = null;
    for (const p of def.processes) {
        const ts = lastSuccessMap[p];
        if (!ts) {
            pending.push({ process: p, lastSuccess: null });
            continue;
        }
        const istTs = luxon.DateTime.fromJSDate(ts).setZone('Asia/Kolkata');
        if (istTs < boundary) {
            // Last success predates today's cycle — still showing yesterday's data.
            pending.push({ process: p, lastSuccess: istTs.toISO() });
        }
        if (!oldestSuccess || istTs < oldestSuccess) oldestSuccess = istTs;
    }

    const ready = pending.length === 0;
    const now = istNow();
    const [h, m] = def.expectedReadyByIst.split(':').map(Number);
    const todayExpectedReady = now.startOf('day').plus({ hours: h, minutes: m });

    let estimatedReadyBy = null;
    if (!ready) {
        estimatedReadyBy = todayExpectedReady > now
            ? todayExpectedReady.toISO()
            // past the expected time → show "being retried" and expect finish in next 30 min
            : now.plus({ minutes: 30 }).toISO();
    }

    return {
        ready,
        usingYesterdayData: !ready,
        estimatedReadyBy,
        expectedReadyByIst: def.expectedReadyByIst,
        lastFeedSuccess: oldestSuccess ? oldestSuccess.toISO() : null,
        pendingFeeds: pending.map(p => p.process),
    };
}

/**
 * GET /api/system/feedstatus
 * Returns ready/estimate per module. No auth — public operational info only
 * (process names, timestamps). Does NOT expose any client data.
 */
exports.GetFeedStatus = async (req, res) => {
    try {
        const allProcesses = [...new Set(
            Object.values(MODULE_FEEDS).flatMap(m => m.processes)
        )];
        const latest = await getLatestSuccesses(allProcesses);

        res.status(200).send({
            Status: true,
            Message: 'OK',
            Data: {
                now: istNow().toISO(),
                buy:  computeModuleStatus('buy', latest),
                sell: computeModuleStatus('sell', latest),
            },
        });
    } catch (err) {
        console.log('GetFeedStatus error:', err);
        // Fail open: don't block the UI if this diagnostic endpoint errors.
        res.status(200).send({
            Status: true,
            Message: 'Degraded',
            Data: {
                now: istNow().toISO(),
                buy:  { ready: true, usingYesterdayData: false, estimatedReadyBy: null, expectedReadyByIst: '10:30', lastFeedSuccess: null, pendingFeeds: [] },
                sell: { ready: true, usingYesterdayData: false, estimatedReadyBy: null, expectedReadyByIst: '09:00', lastFeedSuccess: null, pendingFeeds: [] },
            },
        });
    }
};
