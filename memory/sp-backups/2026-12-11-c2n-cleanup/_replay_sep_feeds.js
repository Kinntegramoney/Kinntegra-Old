// One-time Sep-Dec 2026 replay.
// Input: /tmp/sep-replay/wbr2.dbf  (CAMS WBR2 since 1-Sep + all historical)
//        /tmp/sep-replay/mfsd201.csv (KFin MFSD201 since 1-Sep)
// Output: FeedCamsWbr2 + FeedKarvy307 + FeedTransactions upserted idempotently
//         using the DAILY URN prefix (C-N-... for CAMS, K-... for KFin).
// After ingestion runs UpdateFeedTransactionsPurchaseRedemptionType once.
//
// Safe to re-run: all SPs are idempotent on their unique_ref_no / UniqueRefNo.

require('dotenv/config');
const path = require('path');
const dbf = require('dbffile');
const date = require('date-and-time');
const sql = require('mssql');
const cfg = require('./app/configs/db.config');

const feed = require('./app/controllers/feed.controller.js');
const { saveCamsWbr2Record, saveFeedTransaction } = feed.__replayInternal__;
const readKarvyMfsd201CsvFile = feed.__replayInternal__.readKarvyMfsd201CsvFile;

const WBR2 = '/app/kinntegra-api/public/downloads/replay-sep-2026/wbr2.dbf';
const MFSD201 = '/app/kinntegra-api/public/downloads/replay-sep-2026/mfsd201.csv';
const LOG = '/tmp/sep-replay/replay.log';
const RESUME_FROM = parseInt(process.env.RESUME_FROM || '0', 10);
const SKIP_WBR2 = process.env.SKIP_WBR2 === '1';
const SKIP_MFSD201 = process.env.SKIP_MFSD201 === '1';
const SKIP_PRT_UPDATE = process.env.SKIP_PRT_UPDATE === '1';
const fs = require('fs');

// Keep node alive on any transient error instead of silently exiting.
process.on('uncaughtException', (err) => log('uncaughtException: ' + (err && err.stack || err)));
process.on('unhandledRejection', (reason) => log('unhandledRejection: ' + (reason && reason.stack || reason)));

function log(msg) {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    fs.appendFileSync(LOG, line + '\n');
}

async function replayWbr2() {
    log('=== WBR2 START ===');
    const d = await dbf.DBFFile.open(WBR2);
    log(`WBR2 records: ${d.recordCount}`);
    const cutoff = new Date('2026-09-01T00:00:00Z');
    const CONCURRENCY = 10;

    // Preload the post-cutoff rows into memory (small, ~20MB) so we can drive batches.
    const kept = [];
    let seen = 0, skipOld = 0;
    for await (const row of d) {
        seen++;
        if (row.TRADDATE && row.TRADDATE instanceof Date && row.TRADDATE < cutoff) { skipOld++; continue; }
        kept.push(row);
    }
    log(`WBR2 scan done. total=${seen}, skipOld=${skipOld}, toProcess=${kept.length}, resumeFrom=${RESUME_FROM}`);

    let okSave = 0, okFt = 0, errSave = 0, errFt = 0, processed = RESUME_FROM;
    for (let b = RESUME_FROM; b < kept.length; b += CONCURRENCY) {
        const slice = kept.slice(b, b + CONCURRENCY);
        await Promise.all(slice.map(async (row) => {
            let traddate = null, postdate = null, rep_date = null, ticob_post = null, sys_regn_d = null, ca_initiat = null;
            if (row.TRADDATE instanceof Date) traddate = date.format(row.TRADDATE, 'YYYY-MM-DD');
            if (row.POSTDATE instanceof Date) postdate = date.format(row.POSTDATE, 'YYYY-MM-DD');
            if (row.REP_DATE instanceof Date) rep_date = date.format(row.REP_DATE, 'YYYY-MM-DD');
            if (row.TICOB_POST instanceof Date) ticob_post = date.format(row.TICOB_POST, 'YYYY-MM-DD');
            if (row.SYS_REGN_D instanceof Date) sys_regn_d = date.format(row.SYS_REGN_D, 'YYYY-MM-DD');
            if (row.CA_INITIAT instanceof Date) ca_initiat = date.format(row.CA_INITIAT, 'YYYY-MM-DD');

            const dataItem = {
                recno: row.RECNO || 0,
                amc_code: row.AMC_CODE || '', folio_no: row.FOLIO_NO || '', prodcode: row.PRODCODE || '',
                scheme: row.SCHEME || '', inv_name: row.INV_NAME || '',
                trxntype: row.TRXNTYPE || '', trxnno: row.TRXNNO || '', trxnmode: row.TRXNMODE || '',
                trxnstat: row.TRXNSTAT || '', usercode: row.USERCODE || '', usrtrxno: row.USRTRXNO || '',
                traddate, postdate,
                purprice: row.PURPRICE || 0, units: row.UNITS || 0, amount: row.AMOUNT || 0,
                brokcode: row.BROKCODE || '', subbrok: row.SUBBROK || '',
                brokperc: row.BROKPERC || 0, brokcomm: row.BROKCOMM || 0,
                altfolio: row.ALTFOLIO || '', rep_date, time1: row.TIME1 || '',
                trxnsubtyp: row.TRXNSUBTYP || '', applicatio: row.APPLICATIO || '',
                trxn_natur: row.TRXN_NATUR || '',
                tax: row.TAX || 0, total_tax: row.TOTAL_TAX || 0,
                te_15h: row.TE_15H || '', micr_no: row.MICR_NO || '',
                remarks: row.REMARKS || '', swflag: row.SWFLAG || '',
                old_folio: row.OLD_FOLIO || '', seq_no: row.SEQ_NO || '',
                reinvest_f: row.REINVEST_F || '', mult_brok: row.MULT_BROK || '',
                stt: row.STT || 0, location: row.LOCATION || '',
                scheme_typ: row.SCHEME_TYP || '', tax_status: row.TAX_STATUS || '',
                eload: row.LOAD || 0, scanrefno: row.SCANREFNO || '',
                pan: row.PAN || '', inv_iin: row.INV_IIN || 0,
                targ_src_s: row.TARG_SRC_S || '', trxn_type: row.TRXN_TYPE_ || '',
                ticob_trty: row.TICOB_TRTY || '', ticob_trno: row.TICOB_TRNO || '',
                ticob_post,
                dp_id: row.DP_ID || '', trxn_charg: row.TRXN_CHARG || 0,
                eligib_amt: row.ELIGIB_AMT || 0, src_of_txn: row.SRC_OF_TXN || '',
                trxn_suffi: row.TRXN_SUFFI || '', siptrxnno: row.SIPTRXNNO || '',
                ter_locati: row.TER_LOCATI || '',
                euin: row.EUIN || '', euin_valid: row.EUIN_VALID || '', euin_opted: row.EUIN_OPTED || '',
                sub_brk_ar: row.SUB_BRK_AR || '', exch_dc_fl: row.EXCH_DC_FL || '',
                src_brk_co: row.SRC_BRK_CO || '', sys_regn_d,
                ac_no: row.AC_NO || '', bank_name: row.BANK_NAME || '',
                reversal_c: row.REVERSAL_C || 0, exchange_f: row.EXCHANGE_F || '',
                ca_initiat,
                gst_state: row.GST_STATE || '',
                igst_amoun: row.IGST_AMOUN || 0, cgst_amoun: row.CGST_AMOUN || 0,
                sgst_amoun: row.SGST_AMOUN || 0,
                rev_remark: row.REV_REMARK || '', original_t: row.ORIGINAL_T || '',
                stamp_duty: row.STAMP_DUTY || 0,
                folio_old: row.FOLIO_OLD || '', scheme_fol: row.SCHEME_FOL || '',
                amc_ref_no: row.AMC_REF_NO || '', request_re: row.REQUEST_RE || '',
                RecordDate: date.format(new Date(), 'YYYY-MM-DD'),
                RecordSession: 'REPLAY-SEP-2026-12-11',
                trxn_natur_new: (row.TRXN_NATUR || '').trim(),
                unique_ref_no: 'C-' + (row.TRXNMODE || '').toString().trim() + '-' + (row.TRXNNO || '').toString().trim() + '-' + (row.USRTRXNO || '').toString().trim() + '-' + (row.SEQ_NO || '').toString().trim()
            };

            try { await saveCamsWbr2Record(dataItem); okSave++; }
            catch (e) {
                const m = String(e && e.message || '');
                if (/duplicate|unique_ref_no|UNIQUE/i.test(m)) okSave++;
                else { errSave++; if (errSave <= 3) log('WBR2 save err: ' + m.slice(0, 180)); }
            }

            const transactionType = (dataItem.trxn_type || dataItem.trxntype || '');
            const recordItem = {
                FolioNumber: dataItem.folio_no, ProductCode: dataItem.prodcode,
                TradeDate: dataItem.traddate || '', TransactionNumber: dataItem.scanrefno,
                TransactionType: transactionType, AMCTransactionNumber: dataItem.trxnno ? 'CAMS-' + dataItem.trxnno : '',
                Units: dataItem.units, NAV: dataItem.purprice, Amount: dataItem.amount,
                UniqueRefNo: dataItem.unique_ref_no
            };
            try { await saveFeedTransaction(recordItem); okFt++; }
            catch (e) {
                const m = String(e && e.message || '');
                if (/duplicate|UniqueRefNo|unique_ref_no|UNIQUE/i.test(m)) okFt++;
                else { errFt++; if (errFt <= 3) log('WBR2 FT err: ' + m.slice(0, 180)); }
            }
        }));
        processed += slice.length;
        if (processed % 200 === 0 || processed === kept.length) {
            log(`WBR2 progress: ${processed}/${kept.length}  saveOK=${okSave} ftOK=${okFt} saveErr=${errSave} ftErr=${errFt}`);
        }
    }
    log(`=== WBR2 END ===  Processed=${processed}  saveOK=${okSave} ftOK=${okFt} saveErr=${errSave} ftErr=${errFt}`);
}

async function replayMfsd201() {
    log('=== MFSD201 START ===');
    const recordDate = date.format(new Date(), 'YYYY-MM-DD');
    const recordSession = 'REPLAY-SEP-2026-12-11';
    const res = await readKarvyMfsd201CsvFile(MFSD201, recordDate, recordSession);
    log(`=== MFSD201 END === RecordCount=${res.RecordCount} ErrorCount=${res.ErrorCount}`);
}

(async () => {
    try { fs.writeFileSync(LOG, ''); } catch (_) {}
    if (!SKIP_WBR2) {
        try { await replayWbr2(); } catch (e) { log('FATAL WBR2: ' + (e.message || e)); }
    } else { log('WBR2 skipped (SKIP_WBR2=1)'); }
    if (!SKIP_MFSD201) {
        try { await replayMfsd201(); } catch (e) { log('FATAL MFSD201: ' + (e.message || e)); }
    } else { log('MFSD201 skipped (SKIP_MFSD201=1)'); }

    if (!SKIP_PRT_UPDATE) {
        log('=== POST-INGEST: updateFeedTransactionsPurchaseRedemptionType ===');
        try {
            const pool = await sql.connect({ user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 1800000 });
            await pool.request().execute('UpdateFeedTransactionsPurchaseRedemptionType');
            await pool.close();
            log('UpdateFeedTransactionsPurchaseRedemptionType -> OK');
        } catch (e) { log('PRT update err: ' + (e.message || e)); }
    } else { log('PRT update skipped (SKIP_PRT_UPDATE=1)'); }

    log('=== DONE ===');
    process.exit(0);
})();
