const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true } };
(async () => {
  try {
    const pool = await sql.connect(config);
    const r = await pool.request().query(`SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.GetClientAccountListPaged')) as body`);
    const body = r.recordset[0].body || '';
    console.log('LEN:', body.length);
    // Just print SELECT list area
    const idx = body.search(/select\s+ca\.|select\s+\s*\[?Id/i);
    console.log('SELECT start at:', idx);
    console.log(body.substring(0, 3000));
    console.log('---CONTAINS IsLocked:', body.includes('IsLocked'));
    console.log('---CONTAINS IsTran:', body.search(/IsTran/i));
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
