// Verify no duplicates and current state
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  const bseIds = ['8690481','20018877','3708747','6200857','6396642'];
  const q = await pool.request().query(`
    SELECT m.Id, m.BSEMandateId, m.Status, m.ClientAccountId, m.ClientKycBankId, kb.BankName, kb.AccountNumber, m.Created
    FROM ClientAccountMandate m LEFT JOIN ClientKycBank kb ON kb.Id=m.ClientKycBankId
    WHERE m.BSEMandateId IN ('${bseIds.join("','")}')
    ORDER BY m.BSEMandateId, m.Id
  `);
  console.log('Verification of inserted 5:'); console.table(q.recordset);

  // Sanity: check for any duplicate BSEMandateIds across the entire table
  const dup = await pool.request().query(`
    SELECT BSEMandateId, COUNT(*) AS Cnt FROM ClientAccountMandate
    WHERE BSEMandateId IS NOT NULL AND BSEMandateId NOT IN ('','0')
    GROUP BY BSEMandateId HAVING COUNT(*)>1
  `);
  console.log(`\nDuplicate BSEMandateIds in DB (${dup.recordset.length}):`);
  console.table(dup.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
