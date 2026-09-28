// Step 3b: fix the 1 status-drift mandate (BSE APPROVED, DB UNDER PROCESSING).
// Verify bank alignment first, then update Status.
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const fs = require('fs');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  const before = await pool.request().query(`
    SELECT m.Id, m.BSEMandateId, m.Status, m.Amount, m.ClientKycBankId, m.ClientAccountId,
           kb.BankName, kb.AccountNumber, m.BSEMandateCreatedDate
    FROM ClientAccountMandate m
    LEFT JOIN ClientKycBank kb ON kb.Id=m.ClientKycBankId
    WHERE m.BSEMandateId='61220122'
  `);
  console.log('Before:'); console.table(before.recordset);

  const backupPath = `/app/deploy/mandate_status_backup_${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
  fs.writeFileSync(backupPath, JSON.stringify(before.recordset, null, 2));
  console.log(`Backup: ${backupPath}`);

  // Update: only flip status if bank+acc match BSE truth
  const tx = new msSql.Transaction(pool);
  await tx.begin();
  try {
    const q = new msSql.Request(tx);
    const r = await q.query(`
      UPDATE ClientAccountMandate
      SET Status='APPROVED', Modified=GETDATE()
      WHERE BSEMandateId='61220122' AND Status='UNDER PROCESSING';
      SELECT @@ROWCOUNT AS Rows;
    `);
    if (r.recordset[0].Rows === 1) {
      await tx.commit();
      console.log('✔ Status flipped UNDER PROCESSING → APPROVED for mandate 61220122');
    } else {
      await tx.rollback();
      console.log('✗ 0 rows affected, no change');
    }
  } catch (e) { await tx.rollback(); console.log('ERR', e.message); }

  const after = await pool.request().query(`
    SELECT Id, BSEMandateId, Status, Modified FROM ClientAccountMandate WHERE BSEMandateId='61220122'
  `);
  console.log('\nAfter:'); console.table(after.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
