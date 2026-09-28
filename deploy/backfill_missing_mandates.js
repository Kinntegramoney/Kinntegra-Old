// Step 3a: attempt to insert missing BSE-approved mandates into DB where all references exist
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const fs = require('fs');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

// Reload the BSE report to get full row detail
const openpyxlDump = require('fs').readFileSync('/tmp/bse_approved.json', 'utf8');
const bse = JSON.parse(openpyxlDump);

function normAcc(s){ return String(s||'').replace(/^0+/, '').replace(/\D/g,''); }

(async () => {
  const missing = JSON.parse(fs.readFileSync('/tmp/missing_mandates.json', 'utf8'));
  const pool = await msSql.connect(config);

  // Get MandateType XSP (BSE code) mapping
  const mt = await pool.request().query(`SELECT Id, Code, Name FROM MandateType`);
  console.log('MandateType:'); console.table(mt.recordset);
  const xspType = mt.recordset.find(r => (r.Code||'').toUpperCase()==='XSP') || mt.recordset[0];
  console.log(`Using MandateTypeId=${xspType.Id} for BSE XSP mandates.`);

  const results = { inserted: [], skipped: [] };

  for (const m of missing) {
    // Resolve ClientAccountId via UCC
    const ca = await pool.request().input('ucc', msSql.VarChar, String(m.UCC||'')).query(`
      SELECT TOP 1 Id, ClientId FROM ClientAccount WHERE UCC=@ucc
    `);
    if (!ca.recordset.length) {
      results.skipped.push({ ...m, reason: `No ClientAccount for UCC=${m.UCC}` });
      continue;
    }
    const acc = ca.recordset[0];

    // Find KycBank for this client that matches BSE account number
    const kb = await pool.request().input('cid', msSql.BigInt, acc.ClientId).query(`
      SELECT kb.Id, kb.BankName, kb.AccountNumber
      FROM ClientKycBank kb JOIN ClientKycProfile p ON p.Id=kb.ClientKycProfileId
      WHERE p.ClientId=@cid
    `);
    const target = kb.recordset.find(r => normAcc(r.AccountNumber) === normAcc(m.AccountNumber));
    if (!target) {
      results.skipped.push({ ...m, reason: `No ClientKycBank matches acc=${m.AccountNumber} for client ${acc.ClientId}`, availableBanks: kb.recordset });
      continue;
    }

    // Skip if a mandate row already exists for this ClientAccount + KycBank + BSEMandateId (shouldn't happen since we filtered)
    const exists = await pool.request().input('bse', msSql.VarChar, m.BSEMandateId).query(`
      SELECT Id FROM ClientAccountMandate WHERE BSEMandateId=@bse
    `);
    if (exists.recordset.length) {
      results.skipped.push({ ...m, reason: 'DB row already exists (double-check)' });
      continue;
    }

    // Insert with defaults reflecting a BSE-approved mandate
    const req = pool.request();
    req.input('ClientAccountId', msSql.BigInt, acc.Id);
    req.input('ClientKycBankId', msSql.BigInt, target.Id);
    req.input('Amount', msSql.Decimal(18,2), 0); // amount unknown here; keep 0 since original mandate was outside our system
    req.input('MandateTypeId', msSql.BigInt, xspType.Id);
    req.input('BSEMandateId', msSql.VarChar, m.BSEMandateId);
    const r = await req.query(`
      INSERT INTO ClientAccountMandate
        (ClientAccountId, ClientKycBankId, Amount, MandateTypeId, Status, BSEMandateId, StartDate, EndDate,
         IsMandateCreatedAtBSE, BSEMandateCreatedDate, IsMandateScanUploadedToBSE, BSEMandateScanUploadedDate,
         MMRN, MFUUniqueRefNo, MFUApproveLink, MFUStartDate, MFUEndDate, MFUPRN, MMRNRegStatus, MMRNAggrStatus,
         Created, Modified, BSERemarks)
      VALUES
        (@ClientAccountId, @ClientKycBankId, @Amount, @MandateTypeId, 'APPROVED', @BSEMandateId, GETDATE(), '2099-12-31',
         1, GETDATE(), 1, GETDATE(),
         '', '', '', NULL, NULL, '', '', '',
         GETDATE(), GETDATE(), 'Backfilled from BSE mandate report');
      SELECT SCOPE_IDENTITY() AS NewId;
    `);
    results.inserted.push({ BSEMandateId: m.BSEMandateId, NewMandateRowId: r.recordset[0].NewId, UCC: m.UCC, ClientName: m.ClientName, BankName: target.BankName, AccountNumber: target.AccountNumber });
  }

  console.log(`\n=== Inserted (${results.inserted.length}) ===`);
  console.table(results.inserted);
  console.log(`\n=== Skipped (${results.skipped.length}) ===`);
  console.log(JSON.stringify(results.skipped, null, 2));

  fs.writeFileSync(`/app/deploy/missing_mandate_backfill_result_${new Date().toISOString().replace(/[:.]/g,'-')}.json`, JSON.stringify(results, null, 2));

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
