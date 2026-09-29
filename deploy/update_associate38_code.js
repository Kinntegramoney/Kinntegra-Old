// Update Associate 38 (Punit Bisani Huf): AssociateCode '36' -> '01H'
// Effective BSE code: 19941 + 01H = 1994101H (was 19941 + 36 = 1994136).
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const fs = require('fs');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // Backup
  const before = await pool.request().query(`
    SELECT Id, AssociateCode, EntityName, BSEPassword, Modified FROM Associate WHERE Id=38
  `);
  console.log('BEFORE:'); console.table(before.recordset);
  const path = `/app/deploy/associate38_code_backup_${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
  fs.writeFileSync(path, JSON.stringify(before.recordset, null, 2));
  console.log('Backup:', path);

  if (before.recordset[0].AssociateCode !== '36') {
    console.log('Unexpected current AssociateCode — aborting.');
    await pool.close();
    return;
  }

  // Sanity: nobody else has '01H'
  const dup = await pool.request().query(`SELECT Id FROM Associate WHERE AssociateCode='01H'`);
  if (dup.recordset.length) {
    console.log('Someone else already has 01H — aborting.');
    await pool.close();
    return;
  }

  const tx = new msSql.Transaction(pool);
  await tx.begin();
  try {
    const r = await new msSql.Request(tx).query(`
      UPDATE Associate SET AssociateCode='01H', Modified=GETDATE()
      WHERE Id=38 AND AssociateCode='36';
      SELECT @@ROWCOUNT AS Rows;
    `);
    if (r.recordset[0].Rows === 1) {
      await tx.commit();
      console.log('✔ Updated Associate 38: AssociateCode 36 → 01H (BSE code becomes 1994101H)');
    } else {
      await tx.rollback();
      console.log('✗ No rows updated');
    }
  } catch (e) {
    await tx.rollback();
    console.log('ERR:', e.message);
  }

  const after = await pool.request().query(`SELECT Id, AssociateCode, EntityName, Modified FROM Associate WHERE Id=38`);
  console.log('AFTER:'); console.table(after.recordset);

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
