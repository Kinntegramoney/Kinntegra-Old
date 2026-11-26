const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // For each scheme showing a unit gap, list FeedTransaction rows chronologically
    // Known gaps from our comparison:
    //   TEOG | 10058003 : CAMS 6.2, portal 3.127 => diff ~3.07
    //   K104 | 13821797 : CAMS 38.87, portal 31.387 => diff ~7.48
    //   PAVAP | 30091056 : CAMS 19.973, portal 6.757 => diff ~13.22
    //   G207 | 4266337 : CAMS 45.607, portal 27.394 => diff ~18.21
    //   118EFRG | 91018847733 : CAMS 101.72, portal 85.354 => diff ~16.37
    const folios = ['10058003','13821797','30091056','4266337','91018847733'];
    for (const f of folios) {
      const r = await pool.request().query(`
        SELECT TOP 30 TradeDate, ProductCode, SchemeCode, TransactionCode, Units, PurchaseAmount,
                      BalanceUnits, FeedType, UniqueRefNo
        FROM FeedTransactions
        WHERE NewFolioNumber='${f}' AND Ucc='KBS0000154'
        ORDER BY TradeDate DESC`);
      console.log(`\n=== Folio ${f} - FeedTransactions (latest 30) ===`);
      r.recordset.forEach(x => {
        console.log(` ${x.TradeDate ? x.TradeDate.toISOString().slice(0,10):''} | Prod:${x.ProductCode} | Scheme:${x.SchemeCode} | TC:${x.TransactionCode} | Units:${x.Units} | PurAmt:${x.PurchaseAmount} | BalU:${x.BalanceUnits} | Feed:${x.FeedType} | Ref:${x.UniqueRefNo}`);
      });
    }
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
