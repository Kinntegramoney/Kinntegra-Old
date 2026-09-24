// Final verification: pull updated SP definition + list which clients now benefit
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
  const def = await pool.request().query(`SELECT OBJECT_DEFINITION(OBJECT_ID('GetActiveSTPAmount')) AS Def`);
  console.log('=== CURRENT GetActiveSTPAmount definition ===');
  console.log(def.recordset[0].Def);

  console.log('\n=== Sample: STP totals per portfolio for top affected accounts ===');
  const r = await pool.request().query(`
    SELECT TOP 10 a.ClientAccountId, ca.UCC, tm.Portfolio, SUM(cta.Amount) AS STPAmount, COUNT(*) AS Regs
    FROM ClientTransaction ct
    JOIN ClientTransactionAccount a ON a.ClientTransactionId=ct.Id
    JOIN ClientTransactionSTPSwitchAllocation cta ON cta.ClientTransactionId=ct.Id
    JOIN ClientAccount ca ON ca.Id=a.ClientAccountId
    JOIN (SELECT DISTINCT ChannelPartnerCode,ISIN FROM BSEScheme) sf ON sf.ChannelPartnerCode=cta.ProductCodeSwitchFrom
    JOIN BSESchemeAmfi ba ON ba.ISIN=sf.ISIN
    JOIN TransactionMaster tm ON tm.SchemeCategory=ba.SchemeCategory
    JOIN TransactionPlan tp ON tp.Id=ct.TransactionPlanId
    WHERE tp.Code='STP' AND cta.TradeStatus='Completed'
      AND cta.BSEOrderId NOT IN ('','0') AND cta.BSEOrderId IS NOT NULL
      AND (cta.EndDate IS NULL OR cta.EndDate>=CAST(GETDATE() AS DATE))
      AND cta.BSEOrderId NOT IN (SELECT STPRegistrationId FROM ClientTransactionCancelSTP WHERE TradeStatus='Completed')
    GROUP BY a.ClientAccountId, ca.UCC, tm.Portfolio
    ORDER BY STPAmount DESC
  `);
  console.table(r.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
