const sql = require('/app/kinntegra-api/node_modules/mssql');
(async () => {
  await sql.connect({server:'kinntegra.database.windows.net',user:'kinntegraadmin',password:'#29M21a*04m06C#',database:'kinntegra',options:{encrypt:true}});
  const r = await sql.query(`SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID('dbo.GetClientTransactionPaymentChequeDetails')`);
  console.log(r.recordset[0]?.definition?.slice(0,2200));
  console.log('===');
  const r2 = await sql.query(`SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID('dbo.GetClientTransactionPaymentChequeChallan')`);
  console.log(r2.recordset[0]?.definition?.slice(0,2200));
  sql.close();
})().catch(e => console.error(e.message));
