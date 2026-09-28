// Step 2 + 3 audits: list cosmetic name variants and missing/status-drift rows
const fs = require('fs');
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 180000, connectionTimeout: 30000,
};

function normBank(s){ return String(s||'').toUpperCase().replace(/[.,]/g,'').replace(/\s+/g,' ').trim(); }
function normAcc(s){ return String(s||'').replace(/^0+/, '').replace(/\D/g,''); }

(async () => {
  const bse = JSON.parse(fs.readFileSync('/tmp/bse_approved.json', 'utf8'));
  const pool = await msSql.connect(config);
  const db = await pool.request().query(`
    SELECT m.Id AS MandateRowId, m.BSEMandateId, m.Status AS DbStatus, m.ClientAccountId, ca.UCC,
           m.ClientKycBankId, kb.BankName AS DbBank, kb.AccountNumber AS DbAcc
    FROM ClientAccountMandate m
    JOIN ClientAccount ca ON ca.Id=m.ClientAccountId
    LEFT JOIN ClientKycBank kb ON kb.Id=m.ClientKycBankId
    WHERE m.BSEMandateId IS NOT NULL AND m.BSEMandateId NOT IN ('','0')
  `);
  const dbMap = new Map(db.recordset.map(r => [String(r.BSEMandateId), r]));

  const cosmetic = [];   // account matches, bank name differs only
  const missing = [];    // BSE approved but no DB row
  const statusDrift = []; // DB row exists but not APPROVED

  for (const b of bse) {
    const d = dbMap.get(String(b.BSEMandateId));
    if (!d) { missing.push(b); continue; }
    if (d.DbStatus !== 'APPROVED') statusDrift.push({ ...b, DbStatus: d.DbStatus, MandateRowId: d.MandateRowId });
    if (normBank(b.BankName) === normBank(d.DbBank)) continue;
    if (normAcc(b.AccountNumber) !== normAcc(d.DbAcc)) continue; // that's a real bug, already handled
    cosmetic.push({
      BSEMandateId: b.BSEMandateId, UCC: b.UCC, ClientName: b.ClientName,
      BSE_Bank: b.BankName, DB_Bank: d.DbBank, Acc: d.DbAcc, MandateRowId: d.MandateRowId,
    });
  }

  // Group cosmetic pairs
  const pairs = new Map();
  for (const c of cosmetic) {
    const key = `${normBank(c.BSE_Bank)}  ↔  ${normBank(c.DB_Bank)}`;
    pairs.set(key, (pairs.get(key) || 0) + 1);
  }
  console.log(`\n=== Cosmetic bank-name variants (${cosmetic.length}) — account numbers identical, only bank display name differs ===`);
  console.log('DB name is the current, correct institution name — BSE report just uses old / channel-partner label.');
  console.log('No action required. Distinct pairs:');
  console.table([...pairs.entries()].map(([k,v]) => ({ Pair:k, Count:v })));

  console.log(`\n=== BSE-approved mandates missing from our DB (${missing.length}) ===`);
  console.table(missing);
  fs.writeFileSync('/tmp/missing_mandates.json', JSON.stringify(missing, null, 2));

  console.log(`\n=== Status drift (BSE says APPROVED but DB says something else) (${statusDrift.length}) ===`);
  console.table(statusDrift);
  fs.writeFileSync('/tmp/status_drift.json', JSON.stringify(statusDrift, null, 2));

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
