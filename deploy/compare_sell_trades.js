// Compare trades: Kavita Bothra 3-Oct vs Rahul Chavan 5-Oct (fixed)
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // Find all sell trades for these clients on the specified dates
  const trades = await pool.request().query(`
    SELECT ct.Id AS CTId, ct.Created, ct.Modified, ct.TradeStatus, ct.TransactionDate,
           ct.SellCriteria, ct.SwitchBy, ct.FirstHolderName,
           tt.Code AS TypeCode, tp.Code AS PlanCode,
           cta.ClientAccountId, ca.UCC, l.FirstName + ' ' + l.LastName AS Client
    FROM ClientTransaction ct
    JOIN ClientTransactionAccount cta ON cta.ClientTransactionId=ct.Id
    JOIN ClientAccount ca ON ca.Id=cta.ClientAccountId
    JOIN Client c ON c.Id=ca.ClientId
    JOIN Lead l ON l.Id=c.LeadId
    JOIN TransactionType tt ON tt.Id=ct.TransactionTypeId
    JOIN TransactionPlan tp ON tp.Id=ct.TransactionPlanId
    WHERE tt.Code='Sell'
      AND (
        (l.FirstName LIKE '%Kavita%' AND l.LastName LIKE '%Bothra%' AND CAST(ct.Created AS DATE)='2026-10-03') OR
        (l.FirstName LIKE '%Rahul%'  AND l.LastName LIKE '%Chavan%' AND CAST(ct.Created AS DATE)='2026-10-05')
      )
    ORDER BY ct.Created
  `);
  console.log('=== Sell trades matched ==='); console.table(trades.recordset);

  for (const t of trades.recordset) {
    console.log(`\n################# CT ${t.CTId} — ${t.Client} UCC=${t.UCC} Plan=${t.PlanCode} SellCriteria=${t.SellCriteria} SwitchBy=${t.SwitchBy} Status=${t.TradeStatus} Created=${new Date(t.Created).toISOString()} #################`);

    const alloc = await pool.request().input('Id', msSql.BigInt, t.CTId).query(`SELECT * FROM ClientTransactionAllocation WHERE ClientTransactionId=@Id`);
    console.log(`Allocation rows (${alloc.recordset.length}):`);
    for (const r of alloc.recordset) console.log(' ', JSON.stringify(r));

    const sell = await pool.request().input('Id', msSql.BigInt, t.CTId).query(`SELECT * FROM ClientTransactionSellAllocation WHERE ClientTransactionId=@Id`);
    console.log(`\nSellAllocation rows (${sell.recordset.length}):`);
    for (const r of sell.recordset.slice(0,15)) console.log(' ', JSON.stringify(r));

    const sellTax = await pool.request().input('Id', msSql.BigInt, t.CTId).query(`SELECT * FROM ClientTransactionSellTaxFreeAllocation WHERE ClientTransactionId=@Id`);
    console.log(`\nSellTaxFreeAllocation rows (${sellTax.recordset.length}):`);
    for (const r of sellTax.recordset.slice(0,15)) console.log(' ', JSON.stringify(r));

    const log = await pool.request().input('Id', msSql.BigInt, t.CTId).query(`SELECT * FROM ClientTransactionLog WHERE ClientTransactionId=@Id ORDER BY Id`);
    console.log(`\nLog (${log.recordset.length} rows):`);
    for (const r of log.recordset) console.log(`  [${new Date(r.Created).toISOString()}] ${r.Status || ''} :: ${r.LogMessage}`);
  }

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
