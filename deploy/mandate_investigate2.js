// Deep dive on mandate 2326588 - trace bank association
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');

const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // 1) The mandate row and the bank pointed to by ClientKycBankId=460
  console.log('=== ClientKycBank cols ===');
  const c = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='ClientKycBank' ORDER BY ORDINAL_POSITION`);
  console.log(c.recordset.map(x=>x.COLUMN_NAME).join(', '));

  const bank = await pool.request().query(`SELECT * FROM ClientKycBank WHERE Id=460`);
  console.log('\n=== ClientKycBank Id=460 ===');
  console.dir(bank.recordset, { depth: 3 });

  // 2) find all client kyc banks for the client account 375
  const acc = await pool.request().query(`SELECT * FROM ClientKycBank WHERE ClientId=(SELECT ClientId FROM ClientAccount WHERE Id=375) OR ClientAccountId=375`).catch(async () => {
    // Handle if columns differ - try common variations
    return pool.request().query(`SELECT TOP 20 * FROM ClientKycBank WHERE Id IN (SELECT ClientKycBankId FROM ClientAccountMandate WHERE ClientAccountId=375)`);
  });
  console.log('\n=== Related ClientKycBanks (via mandates for acc 375) ===');
  console.dir(acc.recordset, { depth: 3 });

  // 3) What client + which acc is this? Show client info
  const ca = await pool.request().query(`
    SELECT ca.Id, ca.ClientId, ca.UCC, c.FamilyName, l.FirstName, l.LastName
    FROM ClientAccount ca 
    JOIN Client c ON c.Id=ca.ClientId 
    JOIN Lead l ON l.Id=c.LeadId
    WHERE ca.Id=375
  `);
  console.log('\n=== Client account 375 ===');
  console.dir(ca.recordset, { depth: 3 });

  // 4) List all banks/mandates the client has - possibly show state bank of india
  const other = await pool.request().query(`
    SELECT kb.Id, kb.ClientId, kb.BankName, kb.BankAccountNumber, kb.IsPrimary, kb.IsActive
    FROM ClientKycBank kb
    WHERE kb.ClientId=(SELECT ClientId FROM ClientAccount WHERE Id=375)
  `).catch(() => ({ recordset: [] }));
  console.log('\n=== All ClientKycBanks for this ClientId ===');
  console.dir(other.recordset, { depth: 3 });

  // 5) The 'Bank Name' column shown on UI in mandate - is it derived from ClientKycBank.BankName or another table?
  console.log('\n=== BankMaster/Bank tables ===');
  const t = await pool.request().query(`SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE '%Bank%' ORDER BY TABLE_NAME`);
  console.log(t.recordset.map(x=>x.TABLE_NAME).join(', '));

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
