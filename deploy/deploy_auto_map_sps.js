// Deploy the two SPs
const fs = require('fs');
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const cfg = require('/app/kinntegra-api/app/configs/db.config');
(async () => {
  const p = await msSql.connect({server:cfg.SERVER, user:cfg.USERNAME, password:cfg.PASSWORD, database:cfg.DATABASE, options:{encrypt:true}, requestTimeout:120000});
  const sql = fs.readFileSync('/app/deploy/auto_map_orphan_folios.sql','utf8');
  // Split on GO (own-line) and run each batch
  const batches = sql.split(/^\s*GO\s*$/im).map(s=>s.trim()).filter(Boolean);
  for (let i=0;i<batches.length;i++) {
    try { await p.request().batch(batches[i]); console.log('Batch',i+1,'OK'); }
    catch (e) { console.log('Batch',i+1,'FAIL:', e.message); console.log(batches[i].slice(0,200)); throw e; }
  }
  // Dry-run count
  const r = await p.request().execute('GetAutoResolvableOrphanFolios');
  console.log('Preview proposals returned:', r.recordset.length);
  const bySource = {};
  for (const x of r.recordset) bySource[x.MatchSource] = (bySource[x.MatchSource]||0)+1;
  console.log('By source:', bySource);
  console.log('First 3 proposals:'); console.table(r.recordset.slice(0,3));
  await p.close();
})().catch(e=>{console.error('Fatal:',e.message); process.exit(1);});
