// Slice the mismatch audit into more useful buckets
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');

const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 120000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // Bucket A: mandate bank exists in this account's ClientAccountBank list (legitimate secondary bank)
  const A = await pool.request().query(`
    WITH DefaultBank AS (
      SELECT ClientAccountId, ClientKycBankId AS DefBankId FROM ClientAccountBank WHERE IsDefault=1
    )
    SELECT COUNT(*) AS Cnt FROM ClientAccountMandate m
    JOIN DefaultBank d ON d.ClientAccountId=m.ClientAccountId
    JOIN ClientAccountBank cab ON cab.ClientAccountId=m.ClientAccountId AND cab.ClientKycBankId=m.ClientKycBankId
    WHERE m.Status='APPROVED' AND m.BSEMandateId NOT IN ('','0') AND m.BSEMandateId IS NOT NULL
      AND d.DefBankId <> m.ClientKycBankId
  `);

  // Bucket B: mandate bank is NOT among the account's linked banks (orphan)
  const B = await pool.request().query(`
    SELECT COUNT(*) AS Cnt FROM ClientAccountMandate m
    LEFT JOIN ClientAccountBank cab ON cab.ClientAccountId=m.ClientAccountId AND cab.ClientKycBankId=m.ClientKycBankId
    WHERE m.Status='APPROVED' AND m.BSEMandateId NOT IN ('','0') AND m.BSEMandateId IS NOT NULL
      AND cab.Id IS NULL
  `);

  // Bucket C: mandate bank matches default bank
  const C = await pool.request().query(`
    WITH DefaultBank AS (
      SELECT ClientAccountId, ClientKycBankId AS DefBankId FROM ClientAccountBank WHERE IsDefault=1
    )
    SELECT COUNT(*) AS Cnt FROM ClientAccountMandate m
    JOIN DefaultBank d ON d.ClientAccountId=m.ClientAccountId
    WHERE m.Status='APPROVED' AND m.BSEMandateId NOT IN ('','0') AND m.BSEMandateId IS NOT NULL
      AND d.DefBankId = m.ClientKycBankId
  `);

  // Bucket D: account has NO default bank set
  const D = await pool.request().query(`
    SELECT COUNT(*) AS Cnt FROM ClientAccountMandate m
    LEFT JOIN ClientAccountBank cab ON cab.ClientAccountId=m.ClientAccountId AND cab.IsDefault=1
    WHERE m.Status='APPROVED' AND m.BSEMandateId NOT IN ('','0') AND m.BSEMandateId IS NOT NULL
      AND cab.Id IS NULL
  `);

  // Look specifically at mandate 2326588
  const check = await pool.request().query(`
    WITH DefaultBank AS (
      SELECT ClientAccountId, ClientKycBankId AS DefBankId FROM ClientAccountBank WHERE IsDefault=1
    )
    SELECT m.BSEMandateId, m.ClientAccountId, ca.UCC,
           m.ClientKycBankId AS MBankId, kbm.BankName AS MBank, kbm.AccountNumber AS MAcc,
           d.DefBankId, kbd.BankName AS DBank, kbd.AccountNumber AS DAcc,
           CASE WHEN EXISTS (SELECT 1 FROM ClientAccountBank cab WHERE cab.ClientAccountId=m.ClientAccountId AND cab.ClientKycBankId=m.ClientKycBankId) 
                THEN 'LinkedToAccount' ELSE 'Orphan' END AS Attachment
    FROM ClientAccountMandate m
    JOIN ClientAccount ca ON ca.Id=m.ClientAccountId
    LEFT JOIN ClientKycBank kbm ON kbm.Id=m.ClientKycBankId
    LEFT JOIN DefaultBank d ON d.ClientAccountId=m.ClientAccountId
    LEFT JOIN ClientKycBank kbd ON kbd.Id=d.DefBankId
    WHERE m.BSEMandateId IN ('2326588', '2560680', '55431508')
  `);
  console.log('=== Buckets ===');
  console.log('MatchesDefault:', C.recordset[0].Cnt);
  console.log('MismatchButLinked (legitimate secondary):', A.recordset[0].Cnt);
  console.log('MismatchAndOrphan (bank not on account):', B.recordset[0].Cnt);
  console.log('AccountHasNoDefault:', D.recordset[0].Cnt);
  console.log('\n=== Oscar Noronha family mandates (test cases) ===');
  console.table(check.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
