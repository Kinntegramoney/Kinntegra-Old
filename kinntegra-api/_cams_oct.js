const sql = require('mssql');
const cfg = require('./app/configs/db.config');
(async () => {
  const pool = await sql.connect({user:cfg.USERNAME,password:cfg.PASSWORD,server:cfg.SERVER,database:cfg.DATABASE,options:{encrypt:true}});
  const r = await pool.request().query(`
    SELECT ProcessDate, ProcessName, LEFT(ISNULL(ProcessMessage,''),120) as Msg, LEFT(ISNULL(ErrorDescription,''),120) as Err
    FROM AppSchedulerLog
    WHERE ProcessName = 'ProcessCamsWbr2'
      AND Created BETWEEN '2026-10-01' AND '2026-11-17'
    ORDER BY Created DESC`);
  console.log('ProcessCamsWbr2 runs Oct 1 - Nov 17:');
  r.recordset.forEach(x => {
    console.log(` ${x.ProcessDate?x.ProcessDate.toISOString().slice(0,10):'?'} | ${x.Msg} | Err:${x.Err}`);
  });
  pool.close();
})().catch(e=>console.error(e.message));
