const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    for (const ucc of ['KBS0000154','KBS0000155','KBS0000156']) {
      try {
        const r = await pool.request()
          .input('UCC', ucc)
          .input('PortfolioTypeCode', 'A')
          .input('PlanTypeCode', 'A')
          .input('AsOnDate', new Date())
          .execute('GetClientAccountPortfolioAumSummary');
        console.log(ucc,'Summary:', r.recordset[0]);
      } catch(e) { console.log(ucc,'SUMMARY ERR:',e.message); }

      try {
        const r = await pool.request()
          .input('UCC', ucc)
          .execute('GetClientAccountAumSummary');
        console.log(ucc,'AccountAum:', r.recordset[0]);
      } catch(e) { console.log(ucc,'AC-AUM ERR:',e.message); }
    }
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
