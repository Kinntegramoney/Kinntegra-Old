const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // NetAssetValue schema
    let r = await pool.request().query(`SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='NetAssetValue' ORDER BY ORDINAL_POSITION`);
    console.log('NetAssetValue cols:');
    r.recordset.forEach(x => console.log(' ',x.COLUMN_NAME,x.DATA_TYPE));

    // Latest NAV date overall
    r = await pool.request().query(`SELECT TOP 5 NAVDate, COUNT(*) as cnt FROM NetAssetValue GROUP BY NAVDate ORDER BY NAVDate DESC`);
    console.log('\nLast NAV dates:');
    r.recordset.forEach(x => console.log(' ', x.NAVDate, '->', x.cnt));

    // Rajesh's schemes - get ISIN
    const schemes = [
      {code:'TEOG', isinHint:'TATA LARGE'},
      {code:'K104M-GR', isinHint:'KOTAK SMALL'},
      {code:'ICICIAVAP-GR', isinHint:'ICICI AGG'},
      {code:'IIIFCRG-GR', isinHint:'360 ONE FLEX'},
      {code:'IDFC207-GR', isinHint:'BANDHAN LARGE'},
      {code:'EDEFRG-GR', isinHint:'EDELWEISS LARGE'},
      {code:'BOI116MPRG-GR', isinHint:'BANK OF INDIA FLEXI'},
    ];
    for (const s of schemes) {
      const q = await pool.request().query(`
        SELECT TOP 3 b.ChannelPartnerCode, b.SchemeCode, b.ISIN, b.SchemeName,
          (SELECT TOP 1 NAV FROM NetAssetValue WHERE ISIN=b.ISIN ORDER BY NAVDate DESC) as LatestNav,
          (SELECT TOP 1 NAVDate FROM NetAssetValue WHERE ISIN=b.ISIN ORDER BY NAVDate DESC) as LatestNavDate
        FROM BseScheme b
        WHERE b.SchemeName LIKE '${s.isinHint}%' AND b.ChannelPartnerCode LIKE '${s.code}%'`);
      console.log('\n--',s.code,'--');
      q.recordset.forEach(x => console.log(' ', x.ChannelPartnerCode, '|', x.ISIN, '|', (x.SchemeName||'').substring(0,45), '| LatestNav:', x.LatestNav, '@', x.LatestNavDate));
    }
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
