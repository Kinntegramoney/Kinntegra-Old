const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // Find columns across tables that have "Nav" in name
    const r = await pool.request().query(`
      SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE COLUMN_NAME LIKE '%Nav%'
      ORDER BY TABLE_NAME, ORDINAL_POSITION`);
    const byTbl = {};
    r.recordset.forEach(x => { (byTbl[x.TABLE_NAME] = byTbl[x.TABLE_NAME] || []).push(x.COLUMN_NAME); });
    for (const [t,cols] of Object.entries(byTbl)) {
      console.log(t, '|', cols.join(','));
    }
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
