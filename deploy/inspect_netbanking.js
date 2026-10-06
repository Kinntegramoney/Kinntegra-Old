// Inspect Usha Gokul Bisani (UCC KWPL000021) latest NetBanking payment
const sql = require('/app/kinntegra-api/node_modules/mssql');
const cfg = {
  server: 'kinntegra.database.windows.net',
  user: 'kinntegraadmin',
  password: '#29M21a*04m06C#',
  database: 'kinntegra',
  options: { encrypt: true, trustServerCertificate: false },
  requestTimeout: 60000, connectionTimeout: 20000,
};
(async () => {
  await sql.connect(cfg);
  // 1) ClientAccount for UCC
  let r = await sql.query(`SELECT TOP 5 ca.Id AS ClientAccountId, ca.UCC
    FROM ClientAccount ca WHERE ca.UCC='KWPL000021'`);
  console.log('ACCOUNT', r.recordset);
  // 2) Latest NetBanking payment
  r = await sql.query(`SELECT TOP 5 ctp.Id, ctp.ClientTransactionId, ctp.PaymentType, ctp.ClientKycBankId,
      ctp.BSEStatus, ctp.BSEResponse, ctp.Created, ctp.Modified
    FROM ClientTransactionPayment ctp
    JOIN ClientTransactionAccount cta ON cta.ClientTransactionId = ctp.ClientTransactionId
    JOIN ClientAccount ca ON ca.Id = cta.ClientAccountId
    WHERE ca.UCC='KWPL000021' AND ctp.PaymentType='Net Banking'
    ORDER BY ctp.Id DESC`);
  console.log('PAYMENT COUNT', r.recordset.length);
  for (const p of r.recordset) {
    console.log('---');
    console.log('CTP.Id', p.Id, 'CTId', p.ClientTransactionId, 'KycBank', p.ClientKycBankId, 'Status', p.BSEStatus, 'Created', p.Created);
    const resp = (p.BSEResponse || '').toString();
    console.log('BSEResponse length:', resp.length);
    console.log('BSEResponse preview (first 800):', resp.slice(0, 800));
    console.log('BSEResponse preview (last 400):', resp.slice(-400));
    console.log('Has <body>:', resp.includes('<body>'), 'Has <form', resp.includes('<form'), 'Has Bankfrm:', resp.toLowerCase().includes('bankfrm'));
  }
  sql.close();
})().catch(e => { console.error('ERR', e.message || e); process.exit(1); });
