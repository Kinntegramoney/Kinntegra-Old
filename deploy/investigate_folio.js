// Why is folio 9109529195 not showing on folio-transfer?
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const cfg = require('/app/kinntegra-api/app/configs/db.config');
(async () => {
  const p = await msSql.connect({server:cfg.SERVER, user:cfg.USERNAME, password:cfg.PASSWORD, database:cfg.DATABASE, options:{encrypt:true}, requestTimeout:120000});

  // 1) Inspect SP definition
  const def = await p.request().query(`SELECT OBJECT_DEFINITION(OBJECT_ID('GetFeedTransactionUccFolioTransfer')) AS D`);
  console.log('=== GetFeedTransactionUccFolioTransfer definition ===');
  console.log(def.recordset[0].D);

  // 2) Does folio exist in Feed data? Look across common Feed tables
  const sch = await p.request().query(`
    SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE COLUMN_NAME LIKE '%FolioNo%' OR COLUMN_NAME LIKE '%FolioNumber%' OR COLUMN_NAME LIKE 'Folio' 
    ORDER BY TABLE_NAME
  `);
  console.log('\n=== Columns with Folio ==='); console.table(sch.recordset);

  // 3) Direct lookup in FeedTransaction (most likely table) by folio = 9109529195
  for (const t of sch.recordset) {
    if (t.TABLE_NAME.indexOf('Feed') !== 0 && t.TABLE_NAME.indexOf('FeedTransaction') !== 0) continue;
    try {
      const q = await p.request().query(`SELECT TOP 3 Id, UCC, [${t.COLUMN_NAME}] AS Folio FROM ${t.TABLE_NAME} WHERE [${t.COLUMN_NAME}] IN ('9109529195','00009109529195',' 9109529195')`);
      if (q.recordset.length) { console.log(`\nFOUND in ${t.TABLE_NAME}.${t.COLUMN_NAME}:`); console.table(q.recordset); }
    } catch(_){}
  }

  // 4) Specifically FeedTransactionUccFolio
  const main = await p.request().query(`
    SELECT TOP 20 * FROM FeedTransactionUccFolio WHERE Folio='9109529195' OR Folio LIKE '%9109529195%'
  `).catch(e => ({error:e.message}));
  console.log('\n=== FeedTransactionUccFolio matches ==='); console.dir(main.recordset||main, {depth:3});

  await p.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
