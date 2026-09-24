// Post-fix aggregate: how many client accounts now get STP amounts across all portfolios?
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

  // Broad summary
  const r = await pool.request().query(`
    SELECT COUNT(DISTINCT a.ClientAccountId) AS AccountsWithActiveSTP,
           COUNT(*) AS AllocationRows,
           SUM(cta.Amount) AS TotalAmount
    FROM ClientTransaction ct
    INNER JOIN ClientTransactionAccount a ON ct.Id = a.ClientTransactionId
    INNER JOIN ClientTransactionSTPSwitchAllocation cta ON ct.Id = cta.ClientTransactionId
    INNER JOIN TransactionPlan tp ON ct.TransactionPlanId = tp.Id
    WHERE tp.Code='STP'
      AND cta.TradeStatus='Completed'
      AND cta.BSEOrderId IS NOT NULL AND cta.BSEOrderId NOT IN ('','0')
      AND (cta.EndDate IS NULL OR cta.EndDate >= CAST(GETDATE() AS DATE))
      AND cta.BSEOrderId NOT IN (SELECT STPRegistrationId FROM ClientTransactionCancelSTP WHERE TradeStatus='Completed')
  `);
  console.log('Post-fix aggregate STP:', r.recordset[0]);

  // Sanity: SIP + SWP totals not affected (verify SP still runs)
  const s = await pool.request()
    .input('ClientAccountId', msSql.BigInt, 1101)
    .input('TransactionPortfolioTypeId', msSql.BigInt, 3)
    .execute('GetActiveSIPAmount');
  console.log('SIP Short Term Acc=1101 rows=', s.recordset.length);

  const w = await pool.request()
    .input('ClientAccountId', msSql.BigInt, 1101)
    .input('TransactionPortfolioTypeId', msSql.BigInt, 3)
    .execute('GetActiveSWPAmount');
  console.log('SWP Short Term Acc=1101 rows=', w.recordset.length);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
