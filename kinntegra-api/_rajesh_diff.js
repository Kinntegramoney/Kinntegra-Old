const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true }, requestTimeout: 120000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // Build per-scheme comparison for KBS0000154
    const portal = await pool.request()
      .input('UCC','KBS0000154').input('PortfolioTypeCode','A')
      .input('PlanTypeCode','A').input('AsOnDate', new Date())
      .execute('GetClientAccountPortfolioHoldingRecords');
    const cams = await pool.request().query(`
      WITH ranked AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY NewFolioNumber, ProductCode ORDER BY AssetDate DESC) rn
        FROM FeedDailyHolding WHERE Ucc='KBS0000154'
      )
      SELECT AssetDate, ProductCode, NewFolioNumber as Folio, LEFT(FundDescription,40) as Fund, Units, NAV, AUM
      FROM ranked WHERE rn=1`);

    const portalMap = {};
    portal.recordset.forEach(x => {
      const k = `${x.ProductCode}|${x.NewFolioNumber}`;
      if (!portalMap[k]) portalMap[k] = {units:0, cur:0, inv:0, nav:x.CurrentNAV, name:(x.SchemeName||'').substring(0,35)};
      portalMap[k].units += Number(x.BalanceUnits||0);
      portalMap[k].cur += Number(x.CurrentAmount||0);
      portalMap[k].inv += Number(x.InvestmentAmount||0);
    });

    console.log('\nRAJESH KBS0000154 - Per-Scheme: Portal vs CAMS');
    console.log('='.repeat(130));
    console.log('Scheme'.padEnd(37), '|', 'ProductCode/Folio'.padEnd(22), '|', 'Portal Units'.padEnd(13), '|', 'CAMS Units'.padEnd(11), '|', 'Portal MktVal'.padEnd(13), '|', 'CAMS MktVal (@CAMS NAV)'.padEnd(23), '|', 'CAMS AsOf');
    console.log('-'.repeat(130));
    let totPU=0,totPV=0,totCU=0,totCV=0;
    cams.recordset.forEach(c => {
      const k = `${c.ProductCode}|${c.Folio}`;
      const p = portalMap[k] || {units:0, cur:0, inv:0, name:c.Fund};
      totPU += p.units; totPV += p.cur;
      totCU += Number(c.Units||0); totCV += Number(c.AUM||0);
      console.log(
        p.name.padEnd(37), '|',
        `${c.ProductCode}/${c.Folio}`.padEnd(22), '|',
        p.units.toFixed(3).padEnd(13), '|',
        Number(c.Units||0).toFixed(3).padEnd(11), '|',
        p.cur.toFixed(2).padEnd(13), '|',
        Number(c.AUM||0).toFixed(2).padEnd(23), '|',
        c.AssetDate.toISOString().slice(0,10)
      );
      delete portalMap[k];
    });
    // Any portal-only schemes
    Object.entries(portalMap).forEach(([k,p])=>{
      totPU += p.units; totPV += p.cur;
      console.log((p.name||'?').padEnd(37),'|',k.padEnd(22),'|',p.units.toFixed(3).padEnd(13),'|','(not in CAMS)'.padEnd(11),'|',p.cur.toFixed(2).padEnd(13),'|','-');
    });
    console.log('-'.repeat(130));
    console.log(`TOTAL Portal: ${totPU.toFixed(3)} units, ₹${totPV.toFixed(2)}   |   TOTAL CAMS: ${totCU.toFixed(3)} units, ₹${totCV.toFixed(2)}`);
    console.log(`GAP: ${(totCU-totPU).toFixed(3)} units, ₹${(totCV-totPV).toFixed(2)} missing from portal`);

    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
