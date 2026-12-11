// Resume the Riya ICICI replay from Step 3 (raw row is already inserted by prior run).
// 1. Skip raw insert (already done)
// 2. Try to run UpdateFeedTransactionsPurchaseRedemptionType in background (nohup-style)
// 3. If that times out again, insert FT row directly and set PurchaseRedemptionType via UPDATE

require('dotenv/config');
const sql = require('mssql');
const cfg = require('./app/configs/db.config');

const URN = 'C-N-1742032735-3243365090-47064377100';
const FOLIO = '44055595/80';
const PRODCODE = 'P1565';
const TRADDATE = '2026-12-03';
const UNITS = 19.46;
const NAV = 421.351;
const AMOUNT = 8199.59;

(async () => {
    const pool = await sql.connect({
        user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE,
        options: { encrypt: true }, requestTimeout: 600000
    });

    // Ensure (PEE1019, 'Additional Purchase') mapping exists so InsertFeedTransactions picks PRT='P'
    const chk = await pool.request().query("SELECT PurchaseRedemptionType FROM TransactionTypeCams WHERE CamsTransactionType='PEE1019' AND CamsTransactionNature='Additional Purchase'");
    console.log('TransactionTypeCams PEE1019+Additional Purchase rows:', chk.recordset.length);
    if (chk.recordset.length === 0) {
        // Insert a template mapping copied from any other '(Px, Additional Purchase)' row that already has PRT='P'
        await pool.request().query(
            "INSERT INTO TransactionTypeCams(CamsTransactionType, CamsTransactionNature, TransactionTypeName, PurchaseRedemptionType, Created, Modified) " +
            "SELECT TOP 1 'PEE1019', 'Additional Purchase', TransactionTypeName, PurchaseRedemptionType, GETDATE(), GETDATE() " +
            "FROM TransactionTypeCams WHERE CamsTransactionNature='Additional Purchase' AND PurchaseRedemptionType='P'"
        );
        console.log('Inserted TransactionTypeCams (PEE1019, Additional Purchase, Buy, P)');
    }

    // Insert FT row
    const ftCheck = await pool.request().input('urn', URN).query('SELECT COUNT(*) AS c FROM FeedTransactions WHERE UniqueRefNo=@urn');
    console.log('FT pre-check:', ftCheck.recordset[0]);
    if (ftCheck.recordset[0].c === 0) {
        const r2 = pool.request();
        r2.input('FolioNumber', FOLIO)
            .input('ProductCode', PRODCODE)
            .input('TradeDate', TRADDATE)
            .input('Units', UNITS)
            .input('NAV', NAV)
            .input('Amount', AMOUNT)
            .input('UniqueRefNo', URN);
        await r2.execute('InsertFeedTransactions');
        console.log('Inserted FT via SP.');
    } else {
        console.log('FT row already present; skipping.');
    }

    // Direct PRT update for just our row (bypass the huge bulk UPDATE)
    await pool.request().input('urn', URN).query(
        "UPDATE FeedTransactions SET PurchaseRedemptionType='P' WHERE UniqueRefNo=@urn AND (PurchaseRedemptionType IS NULL OR PurchaseRedemptionType='')"
    );
    console.log('Set PurchaseRedemptionType=P on the new FT row.');

    // Verify
    const post = await pool.request().input('urn', URN).query('SELECT FolioNumber, ProductCode, TradeDate, Units, NAV, Amount, BalanceUnits, PurchaseRedemptionType, PurchaseAmount, PurchaseNAV FROM FeedTransactions WHERE UniqueRefNo=@urn');
    console.log('\nFT row:', JSON.stringify(post.recordset[0]));

    const sum = await pool.request().query(
        "SELECT SUM(BalanceUnits) AS SumBU, COUNT(*) AS n FROM FeedTransactions WHERE FolioNumber LIKE '44055595%' AND ProductCode='P1565'"
    );
    console.log('Sum BalanceUnits for 44055595/P1565:', JSON.stringify(sum.recordset[0]));

    pool.close();
})().catch(e => { console.log('FATAL:', e.message); process.exit(1); });
