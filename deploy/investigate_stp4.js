// Investigate STP cancellation table + verify overall count with relaxed filter
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');

const config = {
  server: dbConfig.SERVER,
  user: dbConfig.USERNAME,
  password: dbConfig.PASSWORD,
  database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false, enableArithAbort: true },
  requestTimeout: 60000,
  connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // Look at ClientTransactionCancelSTP columns
  const cols = await pool.request().query(`
    SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='ClientTransactionCancelSTP' ORDER BY ORDINAL_POSITION
  `);
  console.log('ClientTransactionCancelSTP cols:', cols.recordset.map(c => c.COLUMN_NAME).join(', '));

  // Sample rows
  const s = await pool.request().query(`SELECT TOP 5 * FROM ClientTransactionCancelSTP ORDER BY Id DESC`);
  console.log('Sample rows:'); console.table(s.recordset);

  // 2) Count of STP switch alloc rows with & without BSEFromOrderNo across DB
  const cnt = await pool.request().query(`
    SELECT 
      SUM(CASE WHEN cta.BSEFromOrderNo IS NULL OR cta.BSEFromOrderNo IN ('','0') THEN 1 ELSE 0 END) AS EmptyBSE,
      SUM(CASE WHEN cta.BSEFromOrderNo IS NOT NULL AND cta.BSEFromOrderNo NOT IN ('','0') THEN 1 ELSE 0 END) AS HasBSE
    FROM ClientTransactionSTPSwitchAllocation cta
    WHERE cta.TradeStatus='Completed'
  `);
  console.log('BSEFromOrderNo populated distribution (TradeStatus=Completed):');
  console.table(cnt.recordset);

  // 3) Count of STP switch alloc for the SPECIFIC clients with & without BSEFromOrderNo across DB
  const cnt2 = await pool.request().query(`
    SELECT a.ClientAccountId, 
           SUM(CASE WHEN cta.BSEFromOrderNo IS NULL OR cta.BSEFromOrderNo IN ('','0') THEN 1 ELSE 0 END) AS EmptyBSE,
           SUM(CASE WHEN cta.BSEFromOrderNo IS NOT NULL AND cta.BSEFromOrderNo NOT IN ('','0') THEN 1 ELSE 0 END) AS HasBSE
    FROM ClientTransactionSTPSwitchAllocation cta
    JOIN ClientTransaction ct ON ct.Id = cta.ClientTransactionId
    JOIN ClientTransactionAccount a ON a.ClientTransactionId = ct.Id
    WHERE cta.TradeStatus='Completed'
    GROUP BY a.ClientAccountId
    HAVING SUM(CASE WHEN cta.BSEFromOrderNo IS NOT NULL AND cta.BSEFromOrderNo NOT IN ('','0') THEN 1 ELSE 0 END) > 0
    ORDER BY HasBSE DESC
  `);
  console.log('Accounts that HAVE BSE from-order-no:'); console.table(cnt2.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
