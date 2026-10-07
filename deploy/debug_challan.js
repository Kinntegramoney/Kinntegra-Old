const sql = require('/app/kinntegra-api/node_modules/mssql');
(async () => {
  await sql.connect({server:'kinntegra.database.windows.net',user:'kinntegraadmin',password:'#29M21a*04m06C#',database:'kinntegra',options:{encrypt:true}});
  // Discover client cols
  const r = await sql.query(`SELECT TOP 1 * FROM Client`);
  const cols = Object.keys(r.recordset[0]||{});
  console.log('CLIENT cols:', cols.filter(c=>/name|first|last/i.test(c)).join(','));

  const ccols = await sql.query(`SELECT TOP 1 * FROM Client`);
  console.log('CLIENT ALL cols:', Object.keys(ccols.recordset[0]||{}).join(','));
  const acols = await sql.query(`SELECT TOP 1 * FROM ClientAccount`);
  console.log('ACC ALL cols:', Object.keys(acols.recordset[0]||{}).join(','));

  // Challan cheque for 499353
  const r3 = await sql.query(`SELECT TOP 1 name FROM sys.columns WHERE object_id=OBJECT_ID('ClientTransactionPaymentCheque')`);
  // dump columns
  const r4 = await sql.query(`SELECT TOP 1 * FROM ClientTransactionPaymentCheque`);
  console.log('CHEQUE cols:', Object.keys(r4.recordset[0]||{}).join(','));

  // Discover ClientTransactionPaymentCheque for Meet Dhiresh Shah by amount 15000
  const r5 = await sql.query(`SELECT TOP 15 ctpc.*, LEN(ctpc.PDFFileContent) AS PDFSize
    FROM ClientTransactionPaymentCheque ctpc
    JOIN ClientTransactionPayment ctp ON ctp.Id = ctpc.ClientTransactionPaymentId
    WHERE ctp.ChequeNumber='499353' OR ctpc.DepositChallanNumber='499353' OR ctpc.UniqueId='499353'
    ORDER BY ctpc.Id DESC`);
  console.log('CHEQUE rows:'); r5.recordset.forEach(x => { const c={...x}; delete c.PDFFileContent; console.log(JSON.stringify(c)); });

  // Also replay the challan log SP
  const r6 = await sql.query(`SELECT name FROM sys.procedures WHERE name IN ('GetClientTransactionPaymentChequeDetails','GetClientTransactionPaymentChequeChallan')`);
  console.log('SPs:', r6.recordset.map(x=>x.name).join(','));

  sql.close();
})().catch(e => console.error('ERR',e.message));
