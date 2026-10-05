// Deep compare CT 133084 vs 133114 with correct joins
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = { server:dbConfig.SERVER, user:dbConfig.USERNAME, password:dbConfig.PASSWORD, database:dbConfig.DATABASE, options:{encrypt:true}, requestTimeout:60000 };

async function dumpTxn(pool, ctId, label) {
  console.log(`\n################# ${label} (CT ${ctId}) #################`);
  const ct = await pool.request().input('Id', msSql.BigInt, ctId).query(`SELECT * FROM ClientTransaction WHERE Id=@Id`);
  console.log('ClientTransaction:'); console.dir(ct.recordset[0], {depth:4});

  // Portfolio-level rows
  const ptfCols = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='ClientTransactionPortfolio' ORDER BY ORDINAL_POSITION`);
  console.log('[ClientTransactionPortfolio cols]:', ptfCols.recordset.map(x=>x.COLUMN_NAME).join(', '));

  const ptf = await pool.request().input('Id', msSql.BigInt, ctId).query(`SELECT * FROM ClientTransactionPortfolio WHERE ClientTransactionId=@Id`);
  console.log(`\nClientTransactionPortfolio (${ptf.recordset.length}):`); 
  for (const r of ptf.recordset) console.log(' ', JSON.stringify(r));

  // Allocations tied to portfolio rows
  if (ptf.recordset.length) {
    const ptfIds = ptf.recordset.map(r=>r.Id).join(',');
    const alloc = await pool.request().query(`SELECT * FROM ClientTransactionAllocation WHERE ClientTransactionPortfolioId IN (${ptfIds})`);
    console.log(`\nClientTransactionAllocation (${alloc.recordset.length}):`);
    for (const r of alloc.recordset) console.log(' ', JSON.stringify(r));

    const sa = await pool.request().query(`SELECT TOP 50 Id, ClientTransactionPortfolioId, AssociateCode, FolioNumber, ProductCode, SchemeName, Units, Amount, PurchaseAmount, PurchaseNAV, PurchaseRedemptionType, SellPriority, LongTermUnits, LongTermAmount, ShortTermUnits, ShortTermAmount, DaysCount, YearsCompleted, IsLockIn FROM ClientTransactionSellAllocation WHERE ClientTransactionPortfolioId IN (${ptfIds})`);
    console.log(`\nClientTransactionSellAllocation (${sa.recordset.length}):`);
    for (const r of sa.recordset) console.log(' ', JSON.stringify(r));
  }

  const sat = await pool.request().input('Id', msSql.BigInt, ctId).query(`SELECT TOP 50 Id, ClientTransactionId, ProductCode, SchemeName, Units, Amount, PurchaseRedemptionType, LongTermUnits, LongTermAmount, ShortTermUnits, ShortTermAmount, TaxFreeAmount, TaxFreeUnits, PortfolioName, PortfolioCode FROM ClientTransactionSellTaxFreeAllocation WHERE ClientTransactionId=@Id`);
  console.log(`\nClientTransactionSellTaxFreeAllocation (${sat.recordset.length}):`);
  for (const r of sat.recordset) console.log(' ', JSON.stringify(r));

  const log = await pool.request().input('Id', msSql.BigInt, ctId).query(`SELECT * FROM ClientTransactionLog WHERE ClientTransactionId=@Id ORDER BY Id`);
  console.log(`\nClientTransactionLog (${log.recordset.length}):`);
  for (const r of log.recordset) {
    console.log(`  [${new Date(r.Created).toISOString()}] AppUser=${r.AppUserId} Status=${r.Status||''} :: ${(r.LogMessage||'').replace(/\s+/g,' ')}`);
  }
}

(async () => {
  const pool = await msSql.connect(config);
  await dumpTxn(pool, 133084, 'KAVITA BOTHRA 3-Oct');
  await dumpTxn(pool, 133114, 'RAHUL CHAVAN 5-Oct');
  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
