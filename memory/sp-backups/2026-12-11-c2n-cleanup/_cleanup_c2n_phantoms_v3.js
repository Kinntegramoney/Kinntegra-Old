// Neutralize remaining classified C2-N- duplicate rows by zeroing their numeric fields.
// Safer than DELETE because FIFO link rows in FeedTransactionsPurchaseRedemption
// reference these via PurchaseId/RedemptionId. Zero-amount rows contribute 0 to
// every balance/valuation sum without breaking the FK.
//
// Only touches C2-N- rows whose exact C-N- sibling (same URN body) has identical
// Units AND TradeDate — this guarantees the C-N- row is the true duplicate carrier.
//
// Full pre-state is preserved in FeedTransactions_Backup_20261211_v2.

require('dotenv/config');
const sql = require('mssql');
const cfg = require('./app/configs/db.config');

(async () => {
    const pool = await sql.connect({
        user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE,
        options: { encrypt: true }, requestTimeout: 1800000
    });

    const before = await pool.request().query(`
      SELECT (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS C2Total,
             (SELECT SUM(Units) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS C2UnitsSum,
             (SELECT SUM(BalanceUnits) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS C2BUSum
    `);
    console.log('BEFORE:', JSON.stringify(before.recordset[0]));

    // Zero out Units/BalanceUnits/Amount on C2-N- rows that have a true duplicate C-N- sibling
    const upd = await pool.request().query(`
      UPDATE f2
      SET f2.Units = 0,
          f2.BalanceUnits = 0,
          f2.Amount = 0,
          f2.CurrentAmount = 0,
          f2.ExitFreeUnits = 0,
          f2.ExitFreeCurrentAmount = 0,
          f2.ProfitLoss = 0
      FROM FeedTransactions f2
      INNER JOIN FeedTransactions f1
        ON f1.UniqueRefNo = REPLACE(f2.UniqueRefNo, 'C2-N-', 'C-N-')
       AND f1.Units = f2.Units
       AND f1.TradeDate = f2.TradeDate
      WHERE f2.UniqueRefNo LIKE 'C2-N-%'
        AND f2.Units <> 0
    `);
    console.log('Rows neutralized:', upd.rowsAffected[0]);

    const after = await pool.request().query(`
      SELECT (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS C2Total,
             (SELECT SUM(Units) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS C2UnitsSum,
             (SELECT SUM(BalanceUnits) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS C2BUSum
    `);
    console.log('AFTER:', JSON.stringify(after.recordset[0]));

    // Count how many still carry non-zero values (no sibling match, so can't be safely zeroed)
    const left = await pool.request().query(`
      SELECT COUNT(*) AS Remaining
      FROM FeedTransactions
      WHERE UniqueRefNo LIKE 'C2-N-%' AND Units <> 0
    `);
    console.log('C2-N- still carrying Units (no sibling match):', left.recordset[0].Remaining);

    // Bina spot check
    const bina = await pool.request().query(`
      SELECT SUM(CASE WHEN PurchaseRedemptionType='R' THEN -ABS(Units) ELSE Units END) AS SignedNet,
             SUM(BalanceUnits) AS SumBU,
             COUNT(*) AS RowCount
      FROM FeedTransactions WHERE FolioNumber LIKE '6963738%' AND ProductCode='K190'
    `);
    console.log('Bina Kotak K190 after v3 cleanup:', JSON.stringify(bina.recordset[0]));

    pool.close();
})().catch(e => { console.log('FATAL:', e.message); process.exit(1); });
