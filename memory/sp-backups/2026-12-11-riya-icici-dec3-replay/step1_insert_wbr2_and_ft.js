// One-time surgical replay: insert the single missing CAMS WBR2 row for
// Riya Ayush Parekh / folio 44055595/80 / product P1565 / ICICI Prudential Liquid
// Trade date 2026-12-03, Additional Purchase +19.46 units / ₹8,199.59.
//
// After this script runs:
//   • FeedCamsWbr2 has the raw row
//   • FeedTransactions has the propagated row (URN C-N-1742032735-3243365090-47064377100)
//   • UpdateFeedTransactionsPurchaseRedemptionType auto-adds the
//     (PEE1019, 'Additional Purchase') mapping to TransactionTypeCams and
//     sets PurchaseRedemptionType='P' on the new FT row.
//   • Sum of FeedTransactions BalanceUnits for that folio/product
//     becomes 0.296 + 19.46 = 19.756 (matches CAMS WBR9 and user's expectation).
//
// Idempotent: InsertFeedCamsWbr2 upserts by unique_ref_no, InsertFeedTransactions
// upserts by UniqueRefNo. Safe to re-run.

require('dotenv/config');
const dbf = require('dbffile');
const sql = require('mssql');
const cfg = require('./app/configs/db.config');

const SOURCE_DBF = '/app/kinntegra-api/public/downloads/cams/wbr2/riya-icici-replay.dbf';
const TARGET_TRXNNO = 1742032735;

function ymd(d) {
    if (!d) return null;
    const dt = new Date(d);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
}

(async () => {
    const pool = await sql.connect({
        user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE,
        options: { encrypt: true }, requestTimeout: 600000
    });

    // 1. Load the DBF and locate the missing row
    let targetRow = null;
    const t = await dbf.DBFFile.open(SOURCE_DBF);
    for await (const r of t) {
        if (r.TRXNNO === TARGET_TRXNNO) { targetRow = r; break; }
    }
    if (!targetRow) {
        console.log('ERR: target TRXNNO not found in DBF');
        pool.close(); return;
    }
    console.log('Loaded DBF row:',
        'folio_no=' + targetRow.FOLIO_NO.trim(),
        'prodcode=' + targetRow.PRODCODE.trim(),
        'traddate=' + ymd(targetRow.TRADDATE),
        'units=' + targetRow.UNITS,
        'purprice=' + targetRow.PURPRICE,
        'amount=' + targetRow.AMOUNT,
        'trxntype=' + targetRow.TRXNTYPE.trim(),
        'natur=' + targetRow.TRXN_NATUR.trim()
    );

    const urn = `C-${targetRow.TRXNMODE}-${targetRow.TRXNNO}-${targetRow.USRTRXNO}-${targetRow.SEQ_NO}`;
    console.log('URN =', urn);

    // 2. Pre-check: does the raw row already exist?
    const pre = await pool.request().input('urn', urn).query(
        'SELECT (SELECT COUNT(*) FROM FeedCamsWbr2 WHERE unique_ref_no=@urn) AS raw_cnt, ' +
        '       (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo=@urn) AS ft_cnt'
    );
    console.log('Pre-check:', pre.recordset[0]);

    // 3. Insert raw row (upsert by unique_ref_no)
    const r1 = pool.request();
    r1.input('recno', 0)
        .input('amc_code', (targetRow.AMC_CODE || '').trim())
        .input('folio_no', (targetRow.FOLIO_NO || '').trim())
        .input('prodcode', (targetRow.PRODCODE || '').trim())
        .input('scheme', (targetRow.SCHEME || '').trim())
        .input('inv_name', (targetRow.INV_NAME || '').trim())
        .input('trxntype', (targetRow.TRXNTYPE || '').trim())
        .input('trxnno', String(targetRow.TRXNNO || ''))
        .input('trxnmode', (targetRow.TRXNMODE || '').trim())
        .input('trxnstat', (targetRow.TRXNSTAT || '').trim())
        .input('usercode', (targetRow.USERCODE || '').trim())
        .input('usrtrxno', String(targetRow.USRTRXNO || ''))
        .input('traddate', ymd(targetRow.TRADDATE))
        .input('postdate', ymd(targetRow.POSTDATE))
        .input('purprice', targetRow.PURPRICE || 0)
        .input('units', targetRow.UNITS || 0)
        .input('amount', targetRow.AMOUNT || 0)
        .input('brokcode', (targetRow.BROKCODE || '').trim())
        .input('subbrok', (targetRow.SUBBROK || '').trim())
        .input('brokperc', targetRow.BROKPERC || 0)
        .input('brokcomm', targetRow.BROKCOMM || 0)
        .input('altfolio', String(targetRow.ALTFOLIO || ''))
        .input('rep_date', ymd(targetRow.REP_DATE))
        .input('time1', (targetRow.TIME1 || '').trim())
        .input('trxnsubtyp', (targetRow.TRXNSUBTYP || '').trim())
        .input('applicatio', (targetRow.APPLICATIO || '').trim())
        .input('trxn_natur', (targetRow.TRXN_NATUR || '').trim())
        .input('tax', targetRow.TAX || 0)
        .input('total_tax', targetRow.TOTAL_TAX || 0)
        .input('te_15h', (targetRow.TE_15H || '').trim())
        .input('micr_no', (targetRow.MICR_NO || '').trim())
        .input('remarks', (targetRow.REMARKS || '').trim())
        .input('swflag', (targetRow.SWFLAG || '').trim())
        .input('old_folio', (targetRow.OLD_FOLIO || '').trim())
        .input('seq_no', String(targetRow.SEQ_NO || ''))
        .input('reinvest_f', (targetRow.REINVEST_F || '').trim())
        .input('mult_brok', (targetRow.MULT_BROK || '').trim())
        .input('stt', targetRow.STT || 0)
        .input('location', (targetRow.LOCATION || '').trim())
        .input('scheme_typ', (targetRow.SCHEME_TYP || '').trim())
        .input('tax_status', '')
        .input('eload', 0)
        .input('scanrefno', (targetRow.SCANREFNO || '').trim())
        .input('pan', '')
        .input('inv_iin', 0)
        .input('targ_src_s', '')
        .input('trxn_type', '')
        .input('ticob_trty', '')
        .input('ticob_trno', '')
        .input('ticob_post', null)
        .input('dp_id', '')
        .input('trxn_charg', 0)
        .input('eligib_amt', 0)
        .input('src_of_txn', '')
        .input('trxn_suffi', '')
        .input('siptrxnno', '')
        .input('ter_locati', '')
        .input('euin', '')
        .input('euin_valid', '')
        .input('euin_opted', '')
        .input('sub_brk_ar', '')
        .input('exch_dc_fl', '')
        .input('src_brk_co', '')
        .input('sys_regn_d', null)
        .input('ac_no', '')
        .input('bank_name', '')
        .input('reversal_c', 0)
        .input('exchange_f', '')
        .input('ca_initiat', null)
        .input('gst_state', '')
        .input('igst_amoun', 0)
        .input('cgst_amoun', 0)
        .input('sgst_amoun', 0)
        .input('rev_remark', '')
        .input('original_t', '')
        .input('stamp_duty', 0)
        .input('folio_old', '')
        .input('scheme_fol', '')
        .input('amc_ref_no', '')
        .input('request_re', '')
        .input('RecordDate', ymd(new Date()))
        .input('RecordSession', 'MANUAL-RIYA-ICICI-DEC3')
        .input('trxn_natur_new', (targetRow.TRXN_NATUR || '').trim())
        .input('unique_ref_no', urn);

    await r1.execute('InsertFeedCamsWbr2');
    console.log('Step 1: InsertFeedCamsWbr2 → OK');

    // 4. Refresh TransactionTypeCams mapping if needed (self-healing)
    await pool.request().execute('UpdateFeedTransactionsPurchaseRedemptionType');
    console.log('Step 2: UpdateFeedTransactionsPurchaseRedemptionType → OK (pre-FT)');

    // 5. Insert FT row via InsertFeedTransactions (SP will pick PRT='P' from the raw table it finds via URN)
    const r2 = pool.request();
    r2.input('FolioNumber', targetRow.FOLIO_NO.trim())
        .input('ProductCode', targetRow.PRODCODE.trim())
        .input('TradeDate', ymd(targetRow.TRADDATE))
        .input('Units', targetRow.UNITS)
        .input('NAV', targetRow.PURPRICE)
        .input('Amount', targetRow.AMOUNT)
        .input('UniqueRefNo', urn);
    await r2.execute('InsertFeedTransactions');
    console.log('Step 3: InsertFeedTransactions → OK');

    // 6. Run PRT updater once more (sets PRT='P' on the newly inserted FT row)
    await pool.request().execute('UpdateFeedTransactionsPurchaseRedemptionType');
    console.log('Step 4: UpdateFeedTransactionsPurchaseRedemptionType → OK (post-FT)');

    // 7. Verify
    const post = await pool.request().input('urn', urn).query(
        'SELECT * FROM FeedTransactions WHERE UniqueRefNo=@urn'
    );
    console.log('\nNew FT row:');
    if (post.recordset.length) {
        const r = post.recordset[0];
        console.log(' FolioNumber=' + r.FolioNumber,
            'ProductCode=' + r.ProductCode,
            'TradeDate=' + String(r.TradeDate).slice(0, 10),
            'Units=' + r.Units,
            'NAV=' + r.NAV,
            'Amount=' + r.Amount,
            'BalanceUnits=' + r.BalanceUnits,
            'PurchaseRedemptionType=' + r.PurchaseRedemptionType,
            'PurchaseAmount=' + r.PurchaseAmount);
    }

    const sum = await pool.request().query(
        "SELECT SUM(CASE WHEN PurchaseRedemptionType='R' THEN -BalanceUnits ELSE BalanceUnits END) AS NetBU, " +
        "       SUM(BalanceUnits) AS SumBU, COUNT(*) AS RowCnt " +
        "FROM FeedTransactions WHERE FolioNumber LIKE '44055595%' AND ProductCode='P1565'"
    );
    console.log('\nFolio total after fix:', JSON.stringify(sum.recordset[0]));

    pool.close();
})().catch(e => { console.log('FATAL:', e.message); process.exit(1); });
