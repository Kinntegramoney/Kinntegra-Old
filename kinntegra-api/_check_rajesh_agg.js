const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };

(async () => {
  try {
    const pool = await sql.connect(config);
    const uccs = ['KBS0000154'];
    for (const ucc of uccs) {
      console.log('\n=== UCC',ucc,'===');
      const r = await pool.request()
        .input('UCC', ucc)
        .input('PortfolioTypeCode', 'A')
        .input('PlanTypeCode', 'A')
        .input('AsOnDate', new Date())
        .execute('GetClientAccountPortfolioHoldingRecords');
      console.log('rows:', r.recordset.length);
      // Group by scheme+folio
      const groups = {};
      let gUnits=0,gInv=0,gCur=0;
      r.recordset.forEach(x => {
        const k = `${x.ProductCode}|${x.NewFolioNumber}|${(x.SchemeName||'').substring(0,30)}`;
        if (!groups[k]) groups[k]={BalUnits:0,TxnUnits:0,Inv:0,Cur:0,CurNAV:x.CurrentNAV,rows:0,PurAmt:0};
        groups[k].BalUnits += (x.BalanceUnits||0);
        groups[k].TxnUnits += (x.Units||0);
        groups[k].Inv += (x.InvestmentAmount||0);
        groups[k].Cur += (x.CurrentAmount||0);
        groups[k].PurAmt += (x.PurchaseAmount||0);
        groups[k].rows++;
      });
      console.log('\nAggregated per scheme:');
      Object.entries(groups).forEach(([k,v]) => {
        gUnits += v.BalUnits; gInv += v.Inv; gCur += v.Cur;
        const expectedCur = v.BalUnits * v.CurNAV;
        const diff = expectedCur - v.Cur;
        console.log(`  ${k}`);
        console.log(`    rows:${v.rows} BalUnits:${v.BalUnits.toFixed(3)} TxnUnits:${v.TxnUnits.toFixed(3)} Inv:${v.Inv.toFixed(2)} PurAmt:${v.PurAmt.toFixed(2)} CurNAV:${v.CurNAV} Cur:${v.Cur.toFixed(2)} ExpectedCur(Bal*NAV):${expectedCur.toFixed(2)} diff:${diff.toFixed(2)}`);
      });
      console.log(`\nTOTAL: BalUnits:${gUnits.toFixed(3)} Inv:${gInv.toFixed(2)} Cur:${gCur.toFixed(2)}`);
    }
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
