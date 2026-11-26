const sql = require('mssql');
const cfg = require('./app/configs/db.config');
(async () => {
  const pool = await sql.connect({user:cfg.USERNAME,password:cfg.PASSWORD,server:cfg.SERVER,database:cfg.DATABASE,options:{encrypt:true}});
  const r = await pool.request().query(`
    SELECT TOP 80 ProcessDate, ProcessName, LEFT(ISNULL(ProcessMessage,''),120) as Msg, LEFT(ISNULL(ErrorDescription,''),120) as Err, Created
    FROM AppSchedulerLog
    WHERE ProcessName IN ('ProcessCamsWbr2','ProcessKarvy307','ProcessKarvy311','ProcessCamsInvestorMaster','ProcessKarvyInvestorMaster','ProcessKarvy203')
      AND Created >= DATEADD(DAY,-50,GETDATE())
    ORDER BY Created DESC`);
  r.recordset.forEach(x => {
    console.log(`${x.Created.toISOString().slice(0,16)} | ${(x.ProcessName||'').padEnd(24)} | PD:${x.ProcessDate?x.ProcessDate.toISOString().slice(0,10):''} | Msg:${x.Msg} | Err:${x.Err}`);
  });
  pool.close();
})().catch(e=>console.error(e.message));
