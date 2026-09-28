// Full list of the 10 orphan mandates (bank not linked to account) - most likely real bugs
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 120000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);
  const r = await pool.request().query(`
    SELECT m.Id AS MandateRowId, m.BSEMandateId, m.Amount, ca.UCC,
           l.FirstName + ' ' + l.LastName AS ClientName,
           m.ClientKycBankId AS MandateBankId, kbm.BankName AS MandateBank, kbm.AccountNumber AS MandateAccNo, kbm.IFSC AS MandateIFSC,
           STUFF(( SELECT ', ' + kb2.BankName + '(' + kb2.AccountNumber + ')' 
                   FROM ClientAccountBank cab2 JOIN ClientKycBank kb2 ON kb2.Id=cab2.ClientKycBankId
                   WHERE cab2.ClientAccountId=m.ClientAccountId
                   FOR XML PATH('') ), 1, 2, '') AS BanksAttachedToAccount
    FROM ClientAccountMandate m
    JOIN ClientAccount ca ON ca.Id=m.ClientAccountId
    LEFT JOIN Client c ON c.Id=ca.ClientId
    LEFT JOIN Lead l ON l.Id=c.LeadId
    LEFT JOIN ClientKycBank kbm ON kbm.Id=m.ClientKycBankId
    LEFT JOIN ClientAccountBank cab ON cab.ClientAccountId=m.ClientAccountId AND cab.ClientKycBankId=m.ClientKycBankId
    WHERE m.Status='APPROVED' AND m.BSEMandateId NOT IN ('','0') AND m.BSEMandateId IS NOT NULL
      AND cab.Id IS NULL
    ORDER BY ca.UCC
  `);
  console.log(`Orphan mandates (${r.recordset.length}):`);
  console.table(r.recordset);
  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
