require('dotenv').config();
const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true, trustServerCertificate: false, connectTimeout: 30000 }, requestTimeout: 60000 };
(async () => {
  try {
    const pool = await sql.connect(config);
    // Fetch the remaining same-client candidates
    const list = await pool.request().query(`
      ;WITH BseByFolio AS (
          SELECT bse.FolioNumber, bse.ClientCode AS Ucc, MAX(bse.SubBrokerCode) AS SubBrokerCode
          FROM FeedBSEOrderStatus bse
          WHERE bse.OrderStatus='VALID' AND bse.ClientCode<>'' AND bse.FolioNumber<>''
          GROUP BY bse.FolioNumber, bse.ClientCode
      ),
      CPF AS (SELECT FolioNumber, COUNT(*) AS c FROM BseByFolio GROUP BY FolioNumber),
      BseResolved AS (SELECT b.FolioNumber, b.Ucc AS ProposedUcc, b.SubBrokerCode FROM BseByFolio b INNER JOIN CPF c ON c.FolioNumber=b.FolioNumber WHERE c.c=1)
      SELECT f.Id, f.FolioNumber, f.FundDescription, f.Ucc AS CurrentUcc, b.ProposedUcc, ISNULL(NULLIF(b.SubBrokerCode,''),'1994108') AS SubBrokerCode
      FROM FeedTransactionUccFolio f
      INNER JOIN BseResolved b ON b.FolioNumber=f.FolioNumber
      INNER JOIN ClientAccount caCur ON caCur.UCC=f.Ucc
      INNER JOIN ClientAccount caNew ON caNew.UCC=b.ProposedUcc
      WHERE f.Ucc<>'' AND f.Ucc<>b.ProposedUcc AND caCur.ClientId=caNew.ClientId
      ORDER BY f.Id`);
    console.log(`Rows to fix: ${list.recordset.length}`);

    let ok=0, fail=0;
    for (const row of list.recordset) {
      try {
        const req = pool.request();
        req.input('NewUCC', sql.VarChar(50), row.ProposedUcc);
        req.input('OldUcc', sql.VarChar(50), row.CurrentUcc);
        req.input('SubBrokerCode', sql.VarChar(250), row.SubBrokerCode);
        req.input('FolioNumber', sql.VarChar(50), row.FolioNumber);
        req.input('FundDescription', sql.VarChar(500), row.FundDescription);
        await req.execute('UpdateFeedTransactionUccFolioFolioTransfer');
        ok++;
      } catch(e) {
        fail++;
        console.log(`FAIL id=${row.Id} folio=${row.FolioNumber}: ${e.message.slice(0,120)}`);
      }
      if ((ok+fail) % 10 === 0) console.log(`  progress ${ok+fail}/${list.recordset.length} ok=${ok} fail=${fail} at ${new Date().toISOString()}`);
    }
    console.log(`DONE ok=${ok} fail=${fail}`);
    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
