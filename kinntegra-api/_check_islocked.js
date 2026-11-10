const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = {
  user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 30000
};
(async () => {
  try {
    const pool = await sql.connect(config);
    // Check IsLocked distribution overall on ClientAccount
    const r1 = await pool.request().query(`SELECT IsLocked, COUNT(*) as cnt FROM ClientAccount GROUP BY IsLocked`);
    console.log('ClientAccount IsLocked distribution:', JSON.stringify(r1.recordset));
    // Also check IsTransactionCompleted
    const r2 = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='ClientAccount' AND (COLUMN_NAME LIKE '%Transact%' OR COLUMN_NAME LIKE '%Locked%')`);
    console.log('Relevant cols:', JSON.stringify(r2.recordset));
    // Sample first 5 rows for the Super Admin's associate list
    const r3 = await pool.request().query(`SELECT TOP 10 Id, UCC, IsLocked FROM ClientAccount ORDER BY Id DESC`);
    console.log('Sample rows:', JSON.stringify(r3.recordset));
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
