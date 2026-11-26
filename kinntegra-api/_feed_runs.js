const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // Check AppSchedulerLog for CamsWbr2 & Karvy307/311 recent runs (last 60 days)
    const r = await pool.request().query(`
      SELECT TOP 100 ProcessName, Status, Created, LEFT(ISNULL(Message,''),200) as Msg
      FROM AppSchedulerLog
      WHERE ProcessName IN ('ProcessCamsWbr2','ProcessKarvy307','ProcessKarvy311')
        AND Created >= DATEADD(DAY,-50,GETDATE())
      ORDER BY Created DESC`);
    console.log('Recent scheduler runs:');
    r.recordset.forEach(x => {
      console.log(` ${x.Created.toISOString().slice(0,16)} | ${x.ProcessName.padEnd(18)} | ${x.Status} | ${x.Msg}`);
    });
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
