const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // Date wise summary
    let r = await pool.request().query(`
      SELECT AssetDate, COUNT(*) as rows,
        SUM(CAST(Units as decimal(20,6))) as totUnits,
        SUM(CAST(AUM as decimal(20,2))) as totAUM
      FROM FeedDailyHolding WHERE Ucc = 'KBS0000154'
      GROUP BY AssetDate ORDER BY AssetDate DESC`);
    console.log('KBS0000154 FeedDailyHolding date-wise:');
    r.recordset.slice(0,20).forEach(x=>console.log(' ', x.AssetDate, '| rows:',x.rows,'| units:',x.totUnits,'| AUM:',x.totAUM));

    // Latest-date rows for KBS0000154 - compare with portfolio holdings units
    r = await pool.request().query(`
      WITH latest as (SELECT MAX(AssetDate) as d FROM FeedDailyHolding WHERE Ucc='KBS0000154')
      SELECT f.ProductCode, f.NewFolioNumber as Folio, f.ISIN, LEFT(f.FundDescription,40) as Fund, f.Units, f.NAV, f.AUM, f.AssetDate
      FROM FeedDailyHolding f, latest l WHERE f.Ucc='KBS0000154' AND f.AssetDate = l.d
      ORDER BY f.FundDescription`);
    console.log('\nLatest-date FeedDailyHolding rows for KBS0000154:', r.recordset.length);
    let totU=0,totA=0;
    r.recordset.forEach(x=>{
      totU+=Number(x.Units||0); totA+=Number(x.AUM||0);
      console.log(' ', x.ProductCode,'|',x.Folio,'|',x.Fund,'|',x.Units,'@',x.NAV,'=',x.AUM);
    });
    console.log('  TOTAL units:',totU.toFixed(3),'AUM:',totA.toFixed(2));
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
