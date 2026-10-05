// Fix GetFeedTransactionUccFolioTransfer: group by ProductFolio too so every unique folio survives.
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const cfg = require('/app/kinntegra-api/app/configs/db.config');
const fs = require('fs');
(async () => {
  const p = await msSql.connect({server:cfg.SERVER, user:cfg.USERNAME, password:cfg.PASSWORD, database:cfg.DATABASE, options:{encrypt:true}, requestTimeout:60000});

  // Snapshot current definition
  const before = await p.request().query(`SELECT OBJECT_DEFINITION(OBJECT_ID('GetFeedTransactionUccFolioTransfer')) AS D`);
  const bkPath = `/app/deploy/azure-fix/live-backup/GetFeedTransactionUccFolioTransfer.pre-foliogroup-${new Date().toISOString().replace(/[:.]/g,'-')}.sql`;
  fs.writeFileSync(bkPath, before.recordset[0].D || '');
  console.log('Backup:', bkPath);

  const sql = `
ALTER PROCEDURE [dbo].[GetFeedTransactionUccFolioTransfer]
    @AppUserId bigint
AS
    DECLARE @AssociateId bigint
    DECLARE @AssociateCode varchar(50)
    SET @AssociateId = 0
    SET @AssociateCode = ''

    IF ((SELECT UserName FROM AppUser WHERE Id = @AppUserId) = 'superadmin') BEGIN
        SET @AssociateId = 0
    END
    ELSE IF ((SELECT COUNT(Id) FROM AppUserEmployee WHERE AppUserId = @AppUserId) > 0) BEGIN
        SET @AssociateId = (SELECT AssociateId FROM Employee WHERE Id = (SELECT EmployeeId FROM AppUserEmployee WHERE AppUserId = @AppUserId))
    END
    ELSE IF ((SELECT COUNT(Id) FROM AppUserAssociate WHERE AppUserId = @AppUserId) > 0) BEGIN
        SET @AssociateId = (SELECT AssociateId FROM AppUserAssociate WHERE AppUserId = @AppUserId)
        IF ((SELECT COUNT(a.Id) FROM Associate a INNER JOIN AssociateIntroducer ai ON a.Id = ai.AssociateId WHERE ai.AssociateId = ai.IntroducerAssociateId AND a.Id = @AssociateId) > 0) BEGIN
            SET @AssociateId = 0
        END
    END

    SET @AssociateCode = (SELECT '19941'+AssociateCode FROM Associate WHERE Id = @AssociateId)

    -- FOLIO-TRANSFER-DEDUP-FIX-2026-10: include ProductFolio in the GROUP BY so EACH unique
    -- product-folio row survives the de-duplication (previously two folios with identical PAN
    -- tuple + nominee tuple collapsed into one by MAX(Id), hiding real folios like 9109529195).
    SELECT ftuf.*
    FROM FeedTransactionUccFolio ftuf
    INNER JOIN (
        SELECT MAX(Id) AS Id, Ucc, ProductFolio, FirstHolderPan, SecondHolderPan, ThirdHolderPan, GuardianPan,
               Nominee1FLName, Nominee2FLName, Nominee3FLName
        FROM FeedTransactionUccFolio
        WHERE Ucc <> ''
            AND SubBrokerCode <> ''
            AND SubBrokerCode = (CASE @AssociateId WHEN 0 THEN SubBrokerCode ELSE @AssociateCode END)
        GROUP BY Ucc, ProductFolio, FirstHolderPan, SecondHolderPan, ThirdHolderPan, GuardianPan,
                 Nominee1FLName, Nominee2FLName, Nominee3FLName
    ) AS uftuf ON ftuf.Id = uftuf.Id
    ORDER BY FirstHolderName, SecondHolderName, ThirdHolderName, GuardianName;
`;
  await p.request().batch(sql);
  console.log('ALTER PROCEDURE applied.');

  // Verify Kishor Kanji Thakkar's folios now surface
  const r = await p.request().input('AppUserId', msSql.BigInt, 1).execute('GetFeedTransactionUccFolioTransfer');
  const kishor = r.recordset.filter(x => x.Ucc === 'KBS0001381');
  console.log(`Kishor rows returned (${kishor.length}):`);
  for (const x of kishor) console.log(` Id=${x.Id} Folio=${x.FolioNumber} Product=${x.ProductFolio}`);
  const target = kishor.find(x => x.FolioNumber === '9109529195');
  console.log(target ? '✔ 9109529195 is now visible' : '✗ Still missing');
  await p.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
