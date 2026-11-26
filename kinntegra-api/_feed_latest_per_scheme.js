const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // Latest row per (folio, scheme) from FeedDailyHolding
    const r = await pool.request().query(`
      WITH ranked AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY NewFolioNumber, ProductCode ORDER BY AssetDate DESC) rn
        FROM FeedDailyHolding WHERE Ucc='KBS0000154'
      )
      SELECT AssetDate, ProductCode, NewFolioNumber as Folio, ISIN, LEFT(FundDescription,40) as Fund, Units, NAV, AUM
      FROM ranked WHERE rn=1 ORDER BY FundDescription`);
    console.log('Latest per-scheme snapshot from CAMS (FeedDailyHolding) for KBS0000154:');
    let totU=0,totA=0;
    r.recordset.forEach(x=>{
      totU+=Number(x.Units||0); totA+=Number(x.AUM||0);
      console.log(' ', x.AssetDate.toISOString().slice(0,10),'|',x.ProductCode,'|',x.Folio,'|',x.Fund,'|',x.Units,'@',x.NAV,'=',x.AUM);
    });
    console.log('  TOTAL units:',totU.toFixed(3),'AUM:',totA.toFixed(2));
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
