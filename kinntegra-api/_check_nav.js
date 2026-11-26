const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };

(async () => {
  try {
    const pool = await sql.connect(config);
    // Check the ISINs/schemes for Rajesh's holdings and their latest NAV in the system vs latest date we have NAV
    const codes = ['TEOG','K104M-GR','ICICIAVAP-GR','IIIFCRG-GR','IDFC207-GR','EDEFRG-GR','BOI116MPRG-GR'];
    for (const c of codes) {
      console.log('\n--',c,'--');
      // Try to find scheme in SchemeMaster/BseMfScheme
      let r = await pool.request().query(`
        SELECT TOP 5 Code, SchemeName, ISIN, LastNav, LastNavDate
        FROM BseScheme WHERE Code LIKE '${c.replace(/'/g,"''")}%'`);
      r.recordset.forEach(x => console.log('  BseScheme:', x.Code, '|', (x.SchemeName||'').substring(0,45), '| LastNav:', x.LastNav, '| LastNavDate:', x.LastNavDate));
    }
    // Check a table that likely stores NAV history
    console.log('\n--- Schema: tables with NAV ---');
    const t = await pool.request().query(`SELECT name FROM sys.tables WHERE name LIKE '%Nav%' OR name LIKE '%NAV%' OR name LIKE '%Scheme%' ORDER BY name`);
    t.recordset.forEach(x => console.log(' ', x.name));
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
