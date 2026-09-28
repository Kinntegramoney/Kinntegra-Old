// Audit: mandates whose linked bank differs from the account's default bank
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');

const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 120000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // 1) How many mandates total (all statuses) + how many where the mandate's bank <> the account's default bank
  const total = await pool.request().query(`
    SELECT COUNT(*) AS TotalMandates,
           SUM(CASE WHEN m.Status='APPROVED' THEN 1 ELSE 0 END) AS Approved,
           SUM(CASE WHEN m.BSEMandateId IS NOT NULL AND m.BSEMandateId NOT IN ('','0') THEN 1 ELSE 0 END) AS WithBSEId
    FROM ClientAccountMandate m
  `);
  console.log('Total mandates:'); console.table(total.recordset);

  // 2) Mandate rows where the linked ClientKycBankId is NOT the account's default bank
  const mismatch = await pool.request().query(`
    WITH DefaultBank AS (
      SELECT ClientAccountId, ClientKycBankId AS DefBankId
      FROM ClientAccountBank
      WHERE IsDefault = 1
    )
    SELECT m.Id AS MandateRowId, m.BSEMandateId, m.Status, m.Amount,
           m.ClientAccountId, ca.UCC,
           l.FirstName + ' ' + l.LastName AS ClientName,
           m.ClientKycBankId AS MandateBankId, kbm.BankName AS MandateBank, kbm.IFSC AS MandateIFSC, kbm.AccountNumber AS MandateAccNo,
           d.DefBankId AS DefaultBankId, kbd.BankName AS DefaultBank, kbd.IFSC AS DefaultIFSC, kbd.AccountNumber AS DefaultAccNo
    FROM ClientAccountMandate m
    JOIN ClientAccount ca ON ca.Id = m.ClientAccountId
    LEFT JOIN Client c ON c.Id = ca.ClientId
    LEFT JOIN Lead l ON l.Id = c.LeadId
    LEFT JOIN ClientKycBank kbm ON kbm.Id = m.ClientKycBankId
    LEFT JOIN DefaultBank d ON d.ClientAccountId = m.ClientAccountId
    LEFT JOIN ClientKycBank kbd ON kbd.Id = d.DefBankId
    WHERE m.Status = 'APPROVED'
      AND m.BSEMandateId IS NOT NULL AND m.BSEMandateId NOT IN ('','0')
      AND d.DefBankId IS NOT NULL
      AND d.DefBankId <> m.ClientKycBankId
    ORDER BY ca.UCC, m.BSEMandateId
  `);
  console.log(`\n=== APPROVED BSE mandates where mandate bank <> account default bank (${mismatch.recordset.length}) ===`);
  // Print short version for readability
  console.table(mismatch.recordset.map(r => ({
    UCC: r.UCC,
    Client: r.ClientName,
    BSEMandate: r.BSEMandateId,
    Amount: r.Amount,
    MandateBank: r.MandateBank,
    MandateAcc: r.MandateAccNo,
    DefaultBank: r.DefaultBank,
    DefaultAcc: r.DefaultAccNo,
  })));

  // 3) Also flag mandates where the linked bank isn't on ClientAccountBank at all (i.e. bank was removed)
  const orphan = await pool.request().query(`
    SELECT m.Id AS MandateRowId, m.BSEMandateId, m.Status, m.Amount,
           m.ClientAccountId, ca.UCC,
           m.ClientKycBankId AS MandateBankId, kbm.BankName AS MandateBank, kbm.AccountNumber AS MandateAccNo
    FROM ClientAccountMandate m
    JOIN ClientAccount ca ON ca.Id = m.ClientAccountId
    LEFT JOIN ClientKycBank kbm ON kbm.Id = m.ClientKycBankId
    LEFT JOIN ClientAccountBank cab ON cab.ClientAccountId = m.ClientAccountId AND cab.ClientKycBankId = m.ClientKycBankId
    WHERE m.Status='APPROVED' AND m.BSEMandateId IS NOT NULL AND m.BSEMandateId NOT IN ('','0')
      AND cab.Id IS NULL
  `);
  console.log(`\n=== APPROVED mandates whose linked bank is no longer attached to the account (${orphan.recordset.length}) ===`);
  console.table(orphan.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
