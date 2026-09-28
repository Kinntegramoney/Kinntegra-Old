// Find all bank records for this client (via ClientKycProfile)
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');

const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // ClientKycProfile columns
  const kp = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='ClientKycProfile' ORDER BY ORDINAL_POSITION`);
  console.log('[ClientKycProfile]:', kp.recordset.map(x=>x.COLUMN_NAME).join(', '));

  // Find profile 369
  const p369 = await pool.request().query(`SELECT * FROM ClientKycProfile WHERE Id=369`);
  console.log('\n=== ClientKycProfile 369 ==='); console.dir(p369.recordset, { depth: 3 });

  // Trace this profile back to Client. Look at profiles for ClientId=204
  const profiles = await pool.request().query(`SELECT TOP 30 * FROM ClientKycProfile WHERE ClientId=204`).catch(()=>({recordset:[]}));
  console.log(`\n=== Profiles for Client 204 (${profiles.recordset.length}): ===`);
  console.dir(profiles.recordset.map(p => ({Id:p.Id, ClientId:p.ClientId, FirstName:p.FirstName, LastName:p.LastName, PAN:p.PANCardNumber})), { depth: 3 });

  // Now all banks for each such profile
  if (profiles.recordset.length) {
    const ids = profiles.recordset.map(p=>p.Id).join(',');
    const banks = await pool.request().query(`
      SELECT kb.Id, kb.ClientKycProfileId, kb.BankName, kb.IFSC, kb.BankBranch, kb.AccountNumber, kb.IsActive, kb.Modified
      FROM ClientKycBank kb WHERE kb.ClientKycProfileId IN (${ids})
      ORDER BY kb.ClientKycProfileId, kb.Id
    `);
    console.log(`\n=== All banks linked to Client 204's profiles (${banks.recordset.length}) ===`);
    console.dir(banks.recordset, { depth: 3 });
  }

  // Also — does ClientAccountBank hold a different bank tied to this account?
  console.log('\n[ClientAccountBank] cols');
  const cab = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='ClientAccountBank' ORDER BY ORDINAL_POSITION`);
  console.log(cab.recordset.map(x=>x.COLUMN_NAME).join(', '));
  const cabRows = await pool.request().query(`SELECT * FROM ClientAccountBank WHERE ClientAccountId=375`);
  console.log('=== ClientAccountBank for acc 375 ==='); console.dir(cabRows.recordset, { depth: 3 });

  // History of edits to bank 460 (would need audit log if any). Just print modified.
  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
