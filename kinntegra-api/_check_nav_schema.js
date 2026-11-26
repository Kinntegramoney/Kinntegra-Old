const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    console.log('-- Tables with NAV/Scheme --');
    const t = await pool.request().query(`SELECT name FROM sys.tables WHERE name LIKE '%Nav%' OR name LIKE '%NAV%' OR name LIKE '%AmfiNav%' ORDER BY name`);
    t.recordset.forEach(x => console.log(' ', x.name));
    console.log('\n-- BseScheme columns --');
    const c = await pool.request().query(`SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='BseScheme' ORDER BY ORDINAL_POSITION`);
    c.recordset.forEach(x => console.log(' ',x.COLUMN_NAME,x.DATA_TYPE));
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
