const sql = require('mssql');
const cfg = require('./app/configs/db.config');
(async () => {
  try {
    const pool = await sql.connect({user:cfg.USERNAME,password:cfg.PASSWORD,server:cfg.SERVER,database:cfg.DATABASE,options:{encrypt:true}, requestTimeout: 60000});
    const r = await pool.request().query(`SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.GetClientAccountList')) as body`);
    const b = r.recordset[0].body || '';
    // extract IsTranasctionComplteted context
    const idx = b.indexOf('IsTranasctionComplteted');
    console.log('ctx1:', b.substring(Math.max(0,idx-500), idx+200));
    console.log('---');
    const idx2 = b.indexOf('IsTranasctionComplteted', idx+1);
    if (idx2 > -1) console.log('ctx2:', b.substring(Math.max(0,idx2-500), idx2+200));
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
