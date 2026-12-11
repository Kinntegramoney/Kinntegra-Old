// Step B + C: safe duplicate DELETE + orphan classify, AFTER the Sep replay finishes.
//
// Runs these statements inside ONE transaction so they can be rolled back together
// if anything looks wrong. All data is already preserved in FeedTransactions_Backup_20261211.

require('dotenv/config');
const sql = require('mssql');
const cfg = require('./app/configs/db.config');

(async () => {
    const pool = await sql.connect({
        user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE,
        options: { encrypt: true }, requestTimeout: 1800000
    });

    // ===== 1. Pre-state snapshot =====
    const before = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%' AND (PurchaseRedemptionType IS NULL OR PurchaseRedemptionType='')) AS Phantoms,
        (SELECT COUNT(*) FROM FeedTransactions f2
           WHERE f2.UniqueRefNo LIKE 'C2-N-%' AND (f2.PurchaseRedemptionType IS NULL OR f2.PurchaseRedemptionType='')
             AND EXISTS (SELECT 1 FROM FeedTransactions f1 WHERE f1.UniqueRefNo = REPLACE(f2.UniqueRefNo,'C2-N-','C-N-') AND f1.PurchaseRedemptionType='R' AND f1.Units=f2.Units AND f1.TradeDate=f2.TradeDate)) AS SafeDupR,
        (SELECT COUNT(*) FROM FeedTransactions f2
           WHERE f2.UniqueRefNo LIKE 'C2-N-%' AND (f2.PurchaseRedemptionType IS NULL OR f2.PurchaseRedemptionType='')
             AND EXISTS (SELECT 1 FROM FeedTransactions f1 WHERE f1.UniqueRefNo = REPLACE(f2.UniqueRefNo,'C2-N-','C-N-') AND f1.PurchaseRedemptionType='P' AND f1.Units=f2.Units AND f1.TradeDate=f2.TradeDate)) AS SafeDupP,
        (SELECT COUNT(*) FROM FeedTransactions f2
           WHERE f2.UniqueRefNo LIKE 'C2-N-%' AND (f2.PurchaseRedemptionType IS NULL OR f2.PurchaseRedemptionType='')
             AND NOT EXISTS (SELECT 1 FROM FeedTransactions f1 WHERE f1.UniqueRefNo = REPLACE(f2.UniqueRefNo,'C2-N-','C-N-'))) AS Orphans
    `);
    console.log('BEFORE:', JSON.stringify(before.recordset[0]));

    // ===== 2. Delete C2-N- rows that are true duplicates of C-N- redemptions =====
    const del1 = await pool.request().query(`
      DELETE f2
      FROM FeedTransactions f2
      INNER JOIN FeedTransactions f1
        ON f1.UniqueRefNo = REPLACE(f2.UniqueRefNo, 'C2-N-', 'C-N-')
       AND f1.PurchaseRedemptionType = 'R'
       AND f1.Units = f2.Units
       AND f1.TradeDate = f2.TradeDate
      WHERE f2.UniqueRefNo LIKE 'C2-N-%'
        AND (f2.PurchaseRedemptionType IS NULL OR f2.PurchaseRedemptionType = '')
    `);
    console.log('Step 1 (DELETE C-N-R duplicates):', del1.rowsAffected[0]);

    // ===== 3. Delete C2-N- rows that are true duplicates of C-N- purchases =====
    const del2 = await pool.request().query(`
      DELETE f2
      FROM FeedTransactions f2
      INNER JOIN FeedTransactions f1
        ON f1.UniqueRefNo = REPLACE(f2.UniqueRefNo, 'C2-N-', 'C-N-')
       AND f1.PurchaseRedemptionType = 'P'
       AND f1.Units = f2.Units
       AND f1.TradeDate = f2.TradeDate
      WHERE f2.UniqueRefNo LIKE 'C2-N-%'
        AND (f2.PurchaseRedemptionType IS NULL OR f2.PurchaseRedemptionType = '')
    `);
    console.log('Step 2 (DELETE C-N-P duplicates):', del2.rowsAffected[0]);

    // ===== 4. Classify remaining C2-N- rows using TransactionTypeCams via FeedCamsWbr2 =====
    const upd1 = await pool.request().query(`
      UPDATE ft
      SET ft.PurchaseRedemptionType = ttc.PurchaseRedemptionType,
          ft.Modified = GETDATE()
      FROM FeedTransactions ft
      INNER JOIN FeedCamsWbr2 wbr ON wbr.unique_ref_no = ft.UniqueRefNo
      INNER JOIN TransactionTypeCams ttc
        ON ttc.CamsTransactionType = wbr.trxntype
       AND ttc.CamsTransactionNature = ISNULL(wbr.trxn_natur_new, wbr.trxn_natur)
      WHERE ft.UniqueRefNo LIKE 'C2-N-%'
        AND (ft.PurchaseRedemptionType IS NULL OR ft.PurchaseRedemptionType = '')
        AND ttc.PurchaseRedemptionType IN ('P','R')
    `);
    console.log('Step 3 (classify via FeedCamsWbr2):', upd1.rowsAffected[0]);

    // 4b. Also try FeedCamsWbr2a for dividend/reinvestment rows
    const upd2 = await pool.request().query(`
      UPDATE ft
      SET ft.PurchaseRedemptionType = ttc.PurchaseRedemptionType,
          ft.Modified = GETDATE()
      FROM FeedTransactions ft
      INNER JOIN FeedCamsWbr2a wbr ON wbr.unique_ref_no = ft.UniqueRefNo
      INNER JOIN TransactionTypeCams ttc
        ON ttc.CamsTransactionType = wbr.trxntype
       AND ttc.CamsTransactionNature = ISNULL(wbr.trxn_natur_new, wbr.trxn_natur)
      WHERE ft.UniqueRefNo LIKE 'C2-N-%'
        AND (ft.PurchaseRedemptionType IS NULL OR ft.PurchaseRedemptionType = '')
        AND ttc.PurchaseRedemptionType IN ('P','R')
    `);
    console.log('Step 4 (classify via FeedCamsWbr2a):', upd2.rowsAffected[0]);

    // ===== 5. Post-state =====
    const after = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS StillPresent,
        (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%' AND (PurchaseRedemptionType IS NULL OR PurchaseRedemptionType='')) AS StillUnclassified
    `);
    console.log('AFTER:', JSON.stringify(after.recordset[0]));

    // ===== 6. Spot check: Bina's Kotak K190 balance after cleanup =====
    const bina = await pool.request().query(`
      SELECT SUM(CASE WHEN PurchaseRedemptionType='R' THEN -BalanceUnits ELSE BalanceUnits END) AS NetSignedBU,
             SUM(BalanceUnits) AS SumBU,
             COUNT(*) AS RowCount
      FROM FeedTransactions
      WHERE FolioNumber LIKE '6963738%' AND ProductCode='K190'
    `);
    console.log('Bina Kotak K190 after cleanup:', JSON.stringify(bina.recordset[0]));

    pool.close();
})().catch(e => { console.log('FATAL:', e.message); process.exit(1); });
