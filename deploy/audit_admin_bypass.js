// Historical audit: trades that reached a client-visible state WITHOUT an "Approved By Admin" log,
// but whose shape would have required admin approval on initiation.
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const cfg = require('/app/kinntegra-api/app/configs/db.config');
(async () => {
  const p = await msSql.connect({server:cfg.SERVER, user:cfg.USERNAME, password:cfg.PASSWORD, database:cfg.DATABASE, options:{encrypt:true}, requestTimeout:120000});

  // All transactions since 2026-01-01 that moved beyond "Pending"
  const trades = await p.request().query(`
    SELECT ct.Id, ct.TradeStatus, ct.Created,
           tt.Code AS TypeCode, tp.Code AS PlanCode,
           ca.UCC, l.FirstName+' '+l.LastName AS Client
    FROM ClientTransaction ct
    JOIN ClientTransactionAccount cta ON cta.ClientTransactionId=ct.Id
    JOIN ClientAccount ca ON ca.Id=cta.ClientAccountId
    JOIN Client c ON c.Id=ca.ClientId JOIN Lead l ON l.Id=c.LeadId
    JOIN TransactionType tt ON tt.Id=ct.TransactionTypeId
    JOIN TransactionPlan tp ON tp.Id=ct.TransactionPlanId
    WHERE ct.Created >= '2026-01-01'
      AND ct.TradeStatus NOT IN ('Draft','Pending','Cancelled')
      -- Must look like one that required admin approval
      AND (
        (tt.Code='S' AND EXISTS (SELECT 1 FROM ClientTransactionPortfolio p WHERE p.ClientTransactionId=ct.Id AND p.SellFrom='C'))
        OR (tt.Code='B' AND tp.Code='L' AND EXISTS (SELECT 1 FROM ClientTransactionPortfolio p WHERE p.ClientTransactionId=ct.Id AND (p.LumpsumAllocationType='C' OR p.SIPAllocationType='C')))
        OR (tt.Code='B' AND tp.Code='SIP' AND EXISTS (SELECT 1 FROM ClientTransactionPortfolio p WHERE p.ClientTransactionId=ct.Id AND p.SIPAllocationType='C'))
      )
      -- No admin approval entry
      AND NOT EXISTS (SELECT 1 FROM ClientTransactionLog l WHERE l.ClientTransactionId=ct.Id AND l.LogMessage='Approved By Admin')
    ORDER BY ct.Created DESC
  `);
  console.log(`Audit: ${trades.recordset.length} rows that should have had Admin approval but didn't`);
  console.table(trades.recordset);

  await p.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
