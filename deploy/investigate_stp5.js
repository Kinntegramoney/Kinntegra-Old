// Deep dive: check where BSE STP registration id is actually stored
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

  // Sample completed STP alloc rows with all BSE fields
  const r = await pool.request().query(`
    SELECT TOP 20 cta.Id, cta.BSETradeOn, cta.BSEURN, cta.BSEOrderId, cta.BSEOrderStatus, cta.BSEFromOrderNo, cta.BSEToOrderNo, cta.TradeStatus,
      LEFT(cta.BSEResponse, 200) AS BSEResponsePreview
    FROM ClientTransactionSTPSwitchAllocation cta
    WHERE cta.TradeStatus='Completed'
    ORDER BY cta.Id DESC
  `);
  console.log('Sample completed STP allocs with BSE fields:');
  console.table(r.recordset);

  // Also check which alloc rows link to Cancel STP's STPRegistrationId
  const r2 = await pool.request().query(`
    SELECT TOP 5 cta.Id, cta.BSETradeOn, cta.BSEURN, cta.BSEOrderId, cta.BSEFromOrderNo, cta.BSEToOrderNo, csp.STPRegistrationId, LEFT(cta.BSEResponse, 200) AS Resp
    FROM ClientTransactionCancelSTP csp
    JOIN ClientTransactionSTPSwitchAllocation cta ON cta.Id = csp.ClientTransactionSTPSwitchAllocationId
  `);
  console.log('\nMatch STP alloc row -> STPRegistrationId (from Cancel STP):');
  console.table(r2.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
