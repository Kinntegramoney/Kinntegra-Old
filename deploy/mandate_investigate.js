// Investigate mandate 2326588 - bank displayed vs actual
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');

const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // 1) find mandate table(s)
  const t = await pool.request().query(`
    SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES 
    WHERE TABLE_NAME LIKE '%Mandate%' OR TABLE_NAME LIKE '%mandate%' ORDER BY TABLE_NAME
  `);
  console.log('Mandate tables:', t.recordset.map(x=>x.TABLE_NAME).join(', '));

  // 2) columns on each candidate
  for (const tbl of t.recordset.map(x=>x.TABLE_NAME)) {
    const c = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='${tbl}' ORDER BY ORDINAL_POSITION`);
    console.log(`[${tbl}]`, c.recordset.map(x=>x.COLUMN_NAME).join(', '));
  }

  // 3) search for mandate id 2326588
  console.log('\n=== Search for mandate 2326588 across mandate tables ===');
  for (const tbl of t.recordset.map(x=>x.TABLE_NAME)) {
    // Look up columns to find ones that might store the mandate id
    const c = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='${tbl}' AND (COLUMN_NAME LIKE '%MandateId%' OR COLUMN_NAME LIKE '%RegistrationId%' OR COLUMN_NAME LIKE '%OrderId%')`);
    for (const col of c.recordset) {
      try {
        const q = await pool.request().query(`SELECT TOP 5 * FROM ${tbl} WHERE ${col.COLUMN_NAME}='2326588' OR ${col.COLUMN_NAME} LIKE '%2326588%'`);
        if (q.recordset.length) {
          console.log(`\n>>> ${tbl}.${col.COLUMN_NAME} match (${q.recordset.length}):`);
          console.dir(q.recordset, { depth: 3 });
        }
      } catch (e) { /* skip */ }
    }
  }

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
