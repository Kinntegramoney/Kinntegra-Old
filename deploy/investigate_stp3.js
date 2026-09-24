// Find the exact reason Q1 filter fails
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
  const q = await pool.request().query(`
    SELECT TOP 100 a.ClientAccountId, cta.Id, cta.Amount, cta.ProductCodeSwitchFrom, cta.TradeStatus,
      cta.BSEFromOrderNo, cta.BSEToOrderNo, cta.StartDate, cta.EndDate,
      CASE WHEN cta.EndDate IS NULL THEN 'NULL' WHEN cta.EndDate >= CAST(GETDATE() AS DATE) THEN 'FUTURE' ELSE 'PAST' END AS EndDateStatus,
      GETDATE() AS ServerNow
    FROM ClientTransaction ct
    INNER JOIN ClientTransactionAccount a ON ct.Id = a.ClientTransactionId
    INNER JOIN ClientTransactionSTPSwitchAllocation cta ON ct.Id = cta.ClientTransactionId
    INNER JOIN TransactionPlan tp ON ct.TransactionPlanId = tp.Id
    WHERE a.ClientAccountId IN (1101, 1102) AND tp.Code='STP' AND cta.TradeStatus='Completed'
    ORDER BY a.ClientAccountId, cta.Id
  `);
  console.log(`rows=${q.recordset.length}`);
  console.table(q.recordset);
  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
