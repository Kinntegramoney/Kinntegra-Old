// Extended cleanup: delete C2-N- rows that duplicate C-N- siblings
// (whether classified or not), with same Units + TradeDate guard.
// Also classifies remaining empty-PRT rows from TransactionTypeCams via raw tables.

require('dotenv/config');
const sql = require('mssql');
const cfg = require('./app/configs/db.config');

(async () => {
    const pool = await sql.connect({
        user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE,
        options: { encrypt: true }, requestTimeout: 1800000
    });

    // ===== 1. Backup the 21,793 still-present C2-N- rows (we already backed up empty-PRT ones) =====
    await pool.request().query("IF OBJECT_ID('FeedTransactions_Backup_20261211_v2','U') IS NOT NULL DROP TABLE FeedTransactions_Backup_20261211_v2");
    const colsRs = await pool.request().query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='FeedTransactions'");
    const list = colsRs.recordset.map(x => 'ft.[' + x.COLUMN_NAME + ']').join(', ');
    await pool.request().query(
        'SELECT ' + list + ", CAST('C2N-cleanup-v2-2026-12-11' AS varchar(50)) AS BackupReason, GETDATE() AS BackedUpAt " +
        "INTO FeedTransactions_Backup_20261211_v2 FROM FeedTransactions ft WHERE UniqueRefNo LIKE 'C2-N-%'"
    );
    const bc = await pool.request().query("SELECT COUNT(*) AS n FROM FeedTransactions_Backup_20261211_v2");
    console.log('Backup rows (v2):', bc.recordset[0].n);

    const before = await pool.request().query(`
      SELECT (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS C2Total,
             (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%' AND (PurchaseRedemptionType IS NULL OR PurchaseRedemptionType='')) AS C2Empty
    `);
    console.log('BEFORE:', JSON.stringify(before.recordset[0]));

    // ===== 2. Delete any C2-N- whose C-N- sibling exists with same Units + TradeDate =====
    //   Covers purchases and redemptions both, regardless of PRT value.
    //   This is strict: identical Units AND identical TradeDate protects against false positives.
    const del = await pool.request().query(`
      DELETE f2
      FROM FeedTransactions f2
      INNER JOIN FeedTransactions f1
        ON f1.UniqueRefNo = REPLACE(f2.UniqueRefNo, 'C2-N-', 'C-N-')
       AND f1.Units = f2.Units
       AND f1.TradeDate = f2.TradeDate
      WHERE f2.UniqueRefNo LIKE 'C2-N-%'
    `);
    console.log('DELETE classified+empty duplicates:', del.rowsAffected[0]);

    // ===== 3. Classify remaining unclassified rows via raw FeedCamsWbr2/2a =====
    const upd1 = await pool.request().query(`
      UPDATE ft
      SET ft.PurchaseRedemptionType = ttc.PurchaseRedemptionType,
          ft.ModifiedDate = GETDATE()
      FROM FeedTransactions ft
      INNER JOIN FeedCamsWbr2 wbr ON wbr.unique_ref_no = ft.UniqueRefNo
      INNER JOIN TransactionTypeCams ttc
        ON ttc.CamsTransactionType = wbr.trxntype
       AND ttc.CamsTransactionNature = ISNULL(wbr.trxn_natur_new, wbr.trxn_natur)
      WHERE ft.UniqueRefNo LIKE 'C2-N-%'
        AND (ft.PurchaseRedemptionType IS NULL OR ft.PurchaseRedemptionType = '')
        AND ttc.PurchaseRedemptionType IN ('P','R')
    `);
    console.log('Classify via FeedCamsWbr2:', upd1.rowsAffected[0]);

    const upd2 = await pool.request().query(`
      UPDATE ft
      SET ft.PurchaseRedemptionType = ttc.PurchaseRedemptionType,
          ft.ModifiedDate = GETDATE()
      FROM FeedTransactions ft
      INNER JOIN FeedCamsWbr2a wbr ON wbr.unique_ref_no = ft.UniqueRefNo
      INNER JOIN TransactionTypeCams ttc
        ON ttc.CamsTransactionType = wbr.trxntype
       AND ttc.CamsTransactionNature = ISNULL(wbr.trxn_natur_new, wbr.trxn_natur)
      WHERE ft.UniqueRefNo LIKE 'C2-N-%'
        AND (ft.PurchaseRedemptionType IS NULL OR ft.PurchaseRedemptionType = '')
        AND ttc.PurchaseRedemptionType IN ('P','R')
    `);
    console.log('Classify via FeedCamsWbr2a:', upd2.rowsAffected[0]);

    const after = await pool.request().query(`
      SELECT (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%') AS StillPresent,
             (SELECT COUNT(*) FROM FeedTransactions WHERE UniqueRefNo LIKE 'C2-N-%' AND (PurchaseRedemptionType IS NULL OR PurchaseRedemptionType='')) AS StillUnclassified
    `);
    console.log('AFTER:', JSON.stringify(after.recordset[0]));

    const bina = await pool.request().query(`
      SELECT SUM(CASE WHEN PurchaseRedemptionType='R' THEN -ABS(Units) ELSE Units END) AS SignedNet,
             COUNT(*) AS RowCount
      FROM FeedTransactions WHERE FolioNumber LIKE '6963738%' AND ProductCode='K190'
    `);
    console.log('Bina Kotak K190 after v2 cleanup:', JSON.stringify(bina.recordset[0]));

    pool.close();
})().catch(e => { console.log('FATAL:', e.message); process.exit(1); });
