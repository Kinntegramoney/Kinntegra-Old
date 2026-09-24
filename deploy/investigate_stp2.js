// Diagnose which join drops rows in GetActiveSTPAmount for Acc=1101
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
  console.log('Connected. GETDATE=', (await pool.request().query('SELECT CAST(GETDATE() AS DATE) d')).recordset[0].d);

  const CAId = 1101;

  // Step through joins one-by-one
  const q1 = await pool.request().input('CAId', msSql.BigInt, CAId).query(`
    SELECT cta.Id, cta.Amount, cta.ProductCodeSwitchFrom, cta.TradeStatus, cta.BSEFromOrderNo, cta.EndDate
    FROM ClientTransaction ct
    INNER JOIN ClientTransactionAccount a ON ct.Id = a.ClientTransactionId
    INNER JOIN ClientTransactionSTPSwitchAllocation cta ON ct.Id = cta.ClientTransactionId
    INNER JOIN TransactionPlan tp ON ct.TransactionPlanId = tp.Id
    WHERE a.ClientAccountId=@CAId AND tp.Code='STP'
      AND cta.TradeStatus='Completed'
      AND cta.BSEFromOrderNo IS NOT NULL AND cta.BSEFromOrderNo<>'' AND cta.BSEFromOrderNo<>'0'
      AND (cta.EndDate IS NULL OR cta.EndDate >= CAST(GETDATE() AS DATE))
  `);
  console.log(`Q1 (base filter) rows=${q1.recordset.length}`);
  console.table(q1.recordset.slice(0, 5));

  // Q2: + BSEScheme join by ProductCodeSwitchFrom -> ChannelPartnerCode
  const q2 = await pool.request().input('CAId', msSql.BigInt, CAId).query(`
    SELECT DISTINCT cta.ProductCodeSwitchFrom, sf.ISIN
    FROM ClientTransaction ct
    INNER JOIN ClientTransactionAccount a ON ct.Id = a.ClientTransactionId
    INNER JOIN ClientTransactionSTPSwitchAllocation cta ON ct.Id = cta.ClientTransactionId
    INNER JOIN TransactionPlan tp ON ct.TransactionPlanId = tp.Id
    LEFT JOIN (SELECT DISTINCT ChannelPartnerCode, SchemeName, ISIN FROM BSEScheme) sf ON cta.ProductCodeSwitchFrom = sf.ChannelPartnerCode
    WHERE a.ClientAccountId=@CAId AND tp.Code='STP'
      AND cta.TradeStatus='Completed'
  `);
  console.log(`Q2 (LEFT JOIN BSEScheme) DISTINCT rows=${q2.recordset.length}`);
  console.table(q2.recordset);

  // Q3: + BSESchemeAmfi
  const q3 = await pool.request().input('CAId', msSql.BigInt, CAId).query(`
    SELECT DISTINCT cta.ProductCodeSwitchFrom, sf.ISIN, ba.SchemeCategory
    FROM ClientTransaction ct
    INNER JOIN ClientTransactionAccount a ON ct.Id = a.ClientTransactionId
    INNER JOIN ClientTransactionSTPSwitchAllocation cta ON ct.Id = cta.ClientTransactionId
    INNER JOIN TransactionPlan tp ON ct.TransactionPlanId = tp.Id
    INNER JOIN (SELECT DISTINCT ChannelPartnerCode, SchemeName, ISIN FROM BSEScheme) sf ON cta.ProductCodeSwitchFrom = sf.ChannelPartnerCode
    LEFT JOIN BSESchemeAmfi ba ON sf.ISIN = ba.ISIN
    WHERE a.ClientAccountId=@CAId AND tp.Code='STP'
      AND cta.TradeStatus='Completed'
  `);
  console.log(`Q3 (LEFT JOIN BSESchemeAmfi) DISTINCT rows=${q3.recordset.length}`);
  console.table(q3.recordset);

  // Q4: + TransactionMaster
  const q4 = await pool.request().input('CAId', msSql.BigInt, CAId).query(`
    SELECT DISTINCT cta.ProductCodeSwitchFrom, sf.ISIN, ba.SchemeCategory, tm.Portfolio
    FROM ClientTransaction ct
    INNER JOIN ClientTransactionAccount a ON ct.Id = a.ClientTransactionId
    INNER JOIN ClientTransactionSTPSwitchAllocation cta ON ct.Id = cta.ClientTransactionId
    INNER JOIN TransactionPlan tp ON ct.TransactionPlanId = tp.Id
    INNER JOIN (SELECT DISTINCT ChannelPartnerCode, SchemeName, ISIN FROM BSEScheme) sf ON cta.ProductCodeSwitchFrom = sf.ChannelPartnerCode
    INNER JOIN BSESchemeAmfi ba ON sf.ISIN = ba.ISIN
    LEFT JOIN TransactionMaster tm ON ba.SchemeCategory = tm.SchemeCategory
    WHERE a.ClientAccountId=@CAId AND tp.Code='STP'
      AND cta.TradeStatus='Completed'
  `);
  console.log(`Q4 (LEFT JOIN TransactionMaster) DISTINCT rows=${q4.recordset.length}`);
  console.table(q4.recordset);

  // Q5: portfolio names
  const q5 = await pool.request().query(`SELECT Id, Code, Name FROM TransactionPortfolioType ORDER BY Id`);
  console.log('=== TransactionPortfolioType ==='); console.table(q5.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
