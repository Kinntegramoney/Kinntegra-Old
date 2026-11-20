require('dotenv').config();
const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true, trustServerCertificate: false, connectTimeout: 30000 }, requestTimeout: 900000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    console.log(new Date().toISOString(), 'APPLY start');
    const r = await pool.request().input('ApplyChanges', sql.Bit, 1).execute('[dbo].[ReconcileFeedTransactionUccFolioFromBSE]');
    console.log(new Date().toISOString(), 'APPLY done');
    console.log(JSON.stringify(r.recordset, null, 2));
    pool.close();
  } catch (e) { console.error(new Date().toISOString(), 'ERR:', e.message); }
})();
