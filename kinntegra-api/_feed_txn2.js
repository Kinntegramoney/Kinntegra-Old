const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    const folios = [
      {f:'10058003', p:'TEOG', label:'TATA LARGE&MID'},
      {f:'13821797', p:'K104', label:'KOTAK SMALL'},
      {f:'30091056', p:'PAVAP', label:'ICICI AGG HYBRID'},
      {f:'4266337',  p:'G207', label:'BANDHAN LARGE'},
      {f:'91018847733', p:'118EFRG', label:'EDELWEISS'},
    ];
    for (const s of folios) {
      const r = await pool.request().query(`
        SELECT TOP 20 TradeDate, Units, PurchaseAmount, BalanceUnits, CurrentAmount, UniqueRefNo
        FROM FeedTransactions
        WHERE NewFolioNumber='${s.f}' AND ProductCode='${s.p}'
        ORDER BY TradeDate DESC`);
      console.log(`\n=== ${s.label} Folio ${s.f}/${s.p} ===`);
      let totU=0,totB=0;
      r.recordset.forEach(x => {
        totU += Number(x.Units||0); totB += Number(x.BalanceUnits||0);
        console.log(` ${x.TradeDate?x.TradeDate.toISOString().slice(0,10):'?'} | U:${x.Units} | PurAmt:${x.PurchaseAmount} | BalU:${x.BalanceUnits} | CurAmt:${x.CurrentAmount} | Ref:${x.UniqueRefNo}`);
      });
      console.log(` TotU (shown ${r.recordset.length}): ${totU.toFixed(3)} | TotBal: ${totB.toFixed(3)}`);
    }
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
