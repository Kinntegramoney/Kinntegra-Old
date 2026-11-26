const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };

(async () => {
  try {
    const pool = await sql.connect(config);
    const uccs = ['KBS0000154','KBS0000155','KBS0000156'];
    for (const ucc of uccs) {
      console.log('\n=== UCC',ucc,'===');
      try {
        const r = await pool.request()
          .input('UCC', ucc)
          .input('PortfolioTypeCode', 'A')
          .input('PlanTypeCode', 'A')
          .input('AsOnDate', new Date())
          .execute('GetClientAccountPortfolioHoldingRecords');
        console.log('rows:', r.recordset.length);
        let totUnits=0, totInv=0, totCur=0;
        r.recordset.slice(0, 20).forEach(x => {
          totUnits += (x.BalanceUnits||0);
          totInv += (x.InvestmentAmount||0);
          totCur += (x.CurrentAmount||0);
          console.log(`  ${x.SchemeCode||''} | ${(x.SchemeName||'').substring(0,40)} | Folio:${x.NewFolioNumber} | BalUnits:${x.BalanceUnits} | Units(txn):${x.Units} | Inv:${x.InvestmentAmount} | CurNAV:${x.CurrentNAV} | CurAmt:${x.CurrentAmount} | TradeDate:${x.TradeDate}`);
        });
        console.log(`  TOT (first 20) units:${totUnits.toFixed(2)} inv:${totInv.toFixed(2)} curAmt:${totCur.toFixed(2)}`);
      } catch(e) { console.log('  ERR:', e.message); }

      try {
        const a = await pool.request()
          .input('UCC', ucc)
          .input('PortfolioTypeCode', 'A')
          .input('PlanTypeCode', 'A')
          .input('AsOnDate', new Date())
          .execute('GetClientAccountPortfolioAUM');
        console.log('  AUM:', a.recordset[0]);
      } catch(e) { console.log('  AUM ERR:', e.message); }
    }
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
