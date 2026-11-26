const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // FeedDailyHolding columns
    let r = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='FeedDailyHolding' ORDER BY ORDINAL_POSITION`);
    console.log('FeedDailyHolding cols:', r.recordset.map(x=>x.COLUMN_NAME).join(', '));

    // Latest for Rajesh KBS0000154
    r = await pool.request().query(`
      SELECT TOP 100 *
      FROM FeedDailyHolding
      WHERE UCC = 'KBS0000154'
      ORDER BY NAVDate DESC, SchemeName`);
    console.log('\nFeedDailyHolding latest rows for KBS0000154:', r.recordset.length);
    let totUnits=0, totValue=0;
    const seen = {};
    r.recordset.forEach(x => {
      if (!seen[x.NAVDate]) seen[x.NAVDate] = {rows:0,units:0,val:0};
      seen[x.NAVDate].rows++;
      seen[x.NAVDate].units += Number(x.ClosingUnits||x.Units||0);
      // find value column
    });
    // print columns for first row
    if (r.recordset.length>0) {
      console.log('\nFirst row sample:', JSON.stringify(r.recordset[0], null, 2));
    }

    // Latest NAVDate for this UCC
    r = await pool.request().query(`
      SELECT NAVDate, COUNT(*) as rows,
        SUM(CAST(ClosingUnits as decimal(20,6))) as totUnits
      FROM FeedDailyHolding WHERE UCC = 'KBS0000154'
      GROUP BY NAVDate ORDER BY NAVDate DESC`);
    console.log('\nDate-wise:');
    r.recordset.slice(0,15).forEach(x=>console.log(' ',x.NAVDate,'rows:',x.rows,'units:',x.totUnits));

    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
