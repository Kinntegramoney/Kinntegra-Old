// Step 1: apply 6 targeted UPDATEs, with backup + transactional safety
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const fs = require('fs');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

// Row id -> new ClientKycBankId (target verified by find_correct_bankids.js)
const fixes = [
  { MandateRowId: 543,  BSE: '2326588',  From: 460,  To: 459,  Client: 'Oscar Noronha (OSCARNORON)', TargetBank: 'SBI 11031503961' },
  { MandateRowId: null, BSE: '5932275',  From: 1298, To: 1297, Client: 'Ali Haji (KBS0000499)',      TargetBank: 'IndusInd 100075708408' },
  { MandateRowId: null, BSE: '26200024', From: 2057, To: 2056, Client: 'Charlene Farrell (KBS0001352)', TargetBank: 'ICICI 001501534873' },
  { MandateRowId: null, BSE: '3956525',  From: 930,  To: 929,  Client: 'Siddhi Shetye (KBS0000167)',    TargetBank: 'Kotak 5512926442' },
  { MandateRowId: null, BSE: '6537944',  From: 492,  To: 491,  Client: 'George Dlima (GEORGEDLI)',      TargetBank: 'BoI 102211100006864' },
  { MandateRowId: null, BSE: '6669518',  From: 1479, To: 1478, Client: 'Sunil Pednekar (KBS0000660)',   TargetBank: 'Axis 913010050281680' },
];

(async () => {
  const pool = await msSql.connect(config);

  // Resolve row ids
  for (const f of fixes) {
    const r = await pool.request().input('bse', msSql.VarChar, f.BSE).query(`
      SELECT Id, ClientKycBankId, Modified FROM ClientAccountMandate WHERE BSEMandateId=@bse
    `);
    if (r.recordset.length !== 1) { console.log(`Mandate ${f.BSE}: expected 1 row, got ${r.recordset.length}, SKIPPING`); f.skip = true; continue; }
    f.MandateRowId = r.recordset[0].Id;
    f.PreviousKycBankId = r.recordset[0].ClientKycBankId;
    if (String(f.PreviousKycBankId) !== String(f.From)) {
      console.log(`Mandate ${f.BSE}: expected From=${f.From} but DB has ${f.PreviousKycBankId}, SKIPPING`);
      f.skip = true;
    }
  }

  // Backup snapshot of the six rows (pre-change)
  const ids = fixes.filter(f => !f.skip).map(f => f.MandateRowId).join(',');
  const snap = await pool.request().query(`SELECT * FROM ClientAccountMandate WHERE Id IN (${ids || 0})`);
  const backupPath = `/app/deploy/mandate_relink_backup_${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
  fs.writeFileSync(backupPath, JSON.stringify(snap.recordset, null, 2));
  console.log(`Backup written to ${backupPath} (${snap.recordset.length} rows)`);

  // Apply updates one by one, each in its own transaction
  for (const f of fixes) {
    if (f.skip) continue;
    const tx = new msSql.Transaction(pool);
    await tx.begin();
    try {
      const q = new msSql.Request(tx);
      const res = await q
        .input('id', msSql.BigInt, f.MandateRowId)
        .input('to', msSql.BigInt, f.To)
        .input('from', msSql.BigInt, f.From)
        .query(`
          UPDATE ClientAccountMandate
          SET ClientKycBankId=@to, Modified=GETDATE()
          WHERE Id=@id AND ClientKycBankId=@from;
          SELECT @@ROWCOUNT AS Rows;
        `);
      const rows = res.recordset[0].Rows;
      if (rows === 1) {
        await tx.commit();
        console.log(`✔ Mandate ${f.BSE} (rowId=${f.MandateRowId}): ClientKycBankId ${f.From} → ${f.To} — ${f.Client} → ${f.TargetBank}`);
      } else {
        await tx.rollback();
        console.log(`✗ Mandate ${f.BSE}: 0 rows affected (guard failed), no change`);
      }
    } catch (e) {
      await tx.rollback();
      console.log(`✗ Mandate ${f.BSE}: ${e.message}`);
    }
  }

  // Verify
  console.log('\n=== Post-update verification ===');
  const verify = await pool.request().query(`
    SELECT m.Id AS RowId, m.BSEMandateId, kb.BankName, kb.AccountNumber
    FROM ClientAccountMandate m LEFT JOIN ClientKycBank kb ON kb.Id=m.ClientKycBankId
    WHERE m.BSEMandateId IN ('2326588','5932275','26200024','3956525','6537944','6669518')
    ORDER BY m.BSEMandateId
  `);
  console.table(verify.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
