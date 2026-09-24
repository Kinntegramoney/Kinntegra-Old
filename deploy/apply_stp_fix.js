// Apply the ALTER PROCEDURE fix and verify against Kanwaljit's account
const fs = require('fs');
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
  console.log('Connected.');

  const sql = fs.readFileSync('/app/deploy/FIX_GetActiveSTPAmount.sql', 'utf8');
  await pool.request().batch(sql);
  console.log('ALTER PROCEDURE applied.');

  // Verify by executing SP for Kanwaljit's accounts and portfolio types
  const portfolios = await pool.request().query(`SELECT Id, Code, Name FROM TransactionPortfolioType WHERE Code<>'A' ORDER BY Id`);
  for (const CAId of [1101, 1102, 1103, 1104, 1105, 2365]) {
    for (const p of portfolios.recordset) {
      const r = await pool.request()
        .input('ClientAccountId', msSql.BigInt, CAId)
        .input('TransactionPortfolioTypeId', msSql.BigInt, p.Id)
        .execute('GetActiveSTPAmount');
      const total = r.recordset.reduce((s, x) => s + Number(x.FundAmount || 0), 0);
      if (total > 0)
        console.log(`Acc=${CAId} STP ${p.Code}/${p.Name}: rows=${r.recordset.length}, total=${total}`);
    }
  }

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
