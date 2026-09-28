// Compare BSE approved mandates (source of truth) against our DB linkage.
// For each BSE row we look up the DB row by BSEMandateId and check whether
// the ClientKycBank linked in DB has the same BankName + AccountNumber as BSE.
const fs = require('fs');
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');

const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 180000, connectionTimeout: 30000,
};

function normBank(s) {
  if (!s) return '';
  return String(s).toUpperCase().replace(/[.,]/g,'').replace(/\s+/g,' ').trim();
}
function normAcc(s) {
  if (!s) return '';
  return String(s).replace(/^0+/, '').replace(/\D/g,'');
}

(async () => {
  const bse = JSON.parse(fs.readFileSync('/tmp/bse_approved.json', 'utf8'));

  const pool = await msSql.connect(config);

  // Pull ALL DB mandates joined with linked bank in one query
  const db = await pool.request().query(`
    SELECT m.Id AS MandateRowId, m.BSEMandateId, m.Status AS DbStatus, m.ClientAccountId, ca.UCC,
           m.ClientKycBankId AS DbKycBankId, kb.BankName AS DbBankName, kb.AccountNumber AS DbAcc, kb.IFSC AS DbIfsc
    FROM ClientAccountMandate m
    JOIN ClientAccount ca ON ca.Id=m.ClientAccountId
    LEFT JOIN ClientKycBank kb ON kb.Id=m.ClientKycBankId
    WHERE m.BSEMandateId IS NOT NULL AND m.BSEMandateId NOT IN ('','0')
  `);
  const dbMap = new Map();
  for (const r of db.recordset) dbMap.set(String(r.BSEMandateId), r);

  const mismatches = [];
  const notFound = [];
  const okCount = { n: 0 };
  const wrongStatus = [];
  for (const b of bse) {
    const d = dbMap.get(String(b.BSEMandateId));
    if (!d) { notFound.push(b); continue; }
    if (d.DbStatus !== 'APPROVED') wrongStatus.push({ ...b, DbStatus: d.DbStatus });
    const okBank = normBank(b.BankName) === normBank(d.DbBankName);
    const okAcc  = normAcc(b.AccountNumber) === normAcc(d.DbAcc);
    if (okBank && okAcc) { okCount.n++; continue; }
    mismatches.push({
      BSEMandateId: b.BSEMandateId,
      UCC: b.UCC,
      ClientName: b.ClientName,
      BSE_Bank: b.BankName, BSE_Acc: b.AccountNumber,
      DB_Bank: d.DbBankName, DB_Acc: d.DbAcc,
      DB_MandateRowId: d.MandateRowId,
    });
  }
  console.log('=== Comparison Summary ===');
  console.log('BSE approved mandates:', bse.length);
  console.log('OK (bank+acc match):', okCount.n);
  console.log('MISMATCH (bank or acc differs):', mismatches.length);
  console.log('Not found in DB by BSEMandateId:', notFound.length);
  console.log('DB status not APPROVED for BSE-approved id:', wrongStatus.length);

  fs.writeFileSync('/tmp/mandate_mismatches.json', JSON.stringify(mismatches, null, 2));
  console.log('\nSaved mismatches to /tmp/mandate_mismatches.json');

  console.log('\n=== Top 30 mismatches ===');
  console.table(mismatches.slice(0, 30));

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
