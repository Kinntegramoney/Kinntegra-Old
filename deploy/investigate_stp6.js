// Verify the fix by running the corrected query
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

  const accountIds = [1101, 1102];
  const portfolios = await pool.request().query(`SELECT Id, Code, Name FROM TransactionPortfolioType WHERE Code<>'A' ORDER BY Id`);

  for (const CAId of accountIds) {
    for (const p of portfolios.recordset) {
      const r = await pool.request()
        .input('CAId', msSql.BigInt, CAId)
        .input('PId', msSql.BigInt, p.Id)
        .query(`
          SELECT ca.UCC,
                 cta.BSEOrderId AS BSEOrderId,
                 cta.StartDate, cta.EndDate,
                 cta.ProductCodeSwitchFrom, sf.ISIN,
                 a.ClientAccountId, tm.SchemeCategory, tm.Portfolio,
                 cta.Amount AS FundAmount, cta.Installments, sf.SchemeName
          FROM ClientTransaction ct
          INNER JOIN ClientTransactionAccount a ON ct.Id = a.ClientTransactionId
          INNER JOIN ClientTransactionSTPSwitchAllocation cta ON ct.Id = cta.ClientTransactionId
          INNER JOIN ClientAccount ca ON a.ClientAccountId = ca.Id
          INNER JOIN (SELECT DISTINCT ChannelPartnerCode, SchemeName, ISIN FROM BSEScheme) sf ON cta.ProductCodeSwitchFrom = sf.ChannelPartnerCode
          INNER JOIN BSESchemeAmfi ba ON sf.ISIN = ba.ISIN
          INNER JOIN TransactionMaster tm ON ba.SchemeCategory = tm.SchemeCategory
          INNER JOIN TransactionPlan tp ON ct.TransactionPlanId = tp.Id
          WHERE a.ClientAccountId = @CAId
            AND tp.Code = 'STP'
            AND cta.TradeStatus = 'Completed'
            AND cta.BSEOrderId IS NOT NULL AND cta.BSEOrderId <> '' AND cta.BSEOrderId <> '0'
            AND (cta.EndDate IS NULL OR cta.EndDate >= CAST(GETDATE() AS DATE))
            AND cta.BSEOrderId NOT IN (
                SELECT STPRegistrationId FROM ClientTransactionCancelSTP WHERE TradeStatus IN ('Completed')
            )
            AND tm.Portfolio = (SELECT Name FROM TransactionPortfolioType WHERE Id = @PId);
        `);
      const total = r.recordset.reduce((s, x) => s + Number(x.FundAmount || 0), 0);
      console.log(`Acc=${CAId} STP ${p.Code}/${p.Name}: rows=${r.recordset.length}, total=${total}`);
    }
  }

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
