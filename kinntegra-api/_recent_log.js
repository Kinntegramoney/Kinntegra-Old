const sql = require('mssql');
const cfg = require('./app/configs/db.config');
(async () => {
  const pool = await sql.connect({user:cfg.USERNAME,password:cfg.PASSWORD,server:cfg.SERVER,database:cfg.DATABASE,options:{encrypt:true},requestTimeout:60000});
  const r = await pool.request().query(`
    SELECT TOP 15 Created, ProcessDate, ProcessName, LEFT(ISNULL(ProcessMessage,''),180) as Msg, LEFT(ISNULL(ErrorDescription,''),150) as Err
    FROM AppSchedulerLog
    WHERE Created >= DATEADD(MINUTE,-30,GETDATE())
      AND ProcessName IN ('ProcessCamsWbr2','ProcessCamsWbr9','ProcessKarvy203','ProcessKarvy307','ProcessKarvy311')
    ORDER BY Id DESC`);
  console.log('Recent (last 30 min) scheduler log for feed Processes:');
  r.recordset.forEach(x => console.log(` ${x.Created.toISOString().slice(0,19)} | ${(x.ProcessName||'').padEnd(16)} | PD:${x.ProcessDate?x.ProcessDate.toISOString().slice(0,10):''} | Msg:${x.Msg} | Err:${x.Err}`));
  pool.close();
})().catch(e=>console.error(e.message));
