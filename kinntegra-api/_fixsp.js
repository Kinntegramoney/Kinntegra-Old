require('dotenv').config();
const sql = require('mssql');
const cfg = require('./app/configs/db.config');
const config = { user: cfg.USERNAME, password: cfg.PASSWORD, server: cfg.SERVER, database: cfg.DATABASE, options: { encrypt: true, trustServerCertificate: false, connectTimeout: 30000 }, requestTimeout: 300000 };

const DROP = `IF OBJECT_ID('dbo.ReconcileFeedTransactionUccFolioFromBSE','P') IS NOT NULL DROP PROCEDURE dbo.ReconcileFeedTransactionUccFolioFromBSE;`;

const CREATE = `
CREATE PROCEDURE dbo.ReconcileFeedTransactionUccFolioFromBSE
    @ApplyChanges BIT = 0
AS
BEGIN
    SET NOCOUNT ON;

    CREATE TABLE #Candidates (
        Id bigint PRIMARY KEY,
        FolioNumber varchar(50),
        FundDescription varchar(500),
        CurrentUcc varchar(50),
        ProposedUcc varchar(50),
        ProposedSubBrokerCode varchar(250),
        CurClientId bigint NULL,
        NewClientId bigint NULL,
        IsSameClient bit
    );

    ;WITH BseByFolio AS (
        SELECT bse.FolioNumber, bse.ClientCode AS Ucc, MAX(bse.SubBrokerCode) AS SubBrokerCode
        FROM FeedBSEOrderStatus bse
        WHERE bse.OrderStatus = 'VALID' AND bse.ClientCode <> '' AND bse.FolioNumber <> ''
        GROUP BY bse.FolioNumber, bse.ClientCode
    ),
    CountsPerFolio AS (SELECT FolioNumber, COUNT(*) AS c FROM BseByFolio GROUP BY FolioNumber),
    BseResolved AS (
        SELECT b.FolioNumber, b.Ucc AS ProposedUcc, b.SubBrokerCode AS ProposedSubBrokerCode
        FROM BseByFolio b INNER JOIN CountsPerFolio c ON c.FolioNumber=b.FolioNumber WHERE c.c = 1
    )
    INSERT INTO #Candidates (Id, FolioNumber, FundDescription, CurrentUcc, ProposedUcc, ProposedSubBrokerCode, CurClientId, NewClientId, IsSameClient)
    SELECT f.Id, f.FolioNumber, f.FundDescription,
           f.Ucc, b.ProposedUcc, b.ProposedSubBrokerCode,
           TRY_CAST(caCur.ClientId AS bigint), TRY_CAST(caNew.ClientId AS bigint),
           CASE WHEN caCur.ClientId IS NOT NULL AND caNew.ClientId IS NOT NULL AND caCur.ClientId=caNew.ClientId THEN 1 ELSE 0 END
    FROM FeedTransactionUccFolio f
    INNER JOIN BseResolved b ON b.FolioNumber = f.FolioNumber
    LEFT JOIN ClientAccount caCur ON caCur.UCC = f.Ucc
    LEFT JOIN ClientAccount caNew ON caNew.UCC = b.ProposedUcc
    WHERE f.Ucc <> '' AND f.Ucc <> b.ProposedUcc;

    SELECT @ApplyChanges AS ApplyChanges,
           (SELECT COUNT(*) FROM #Candidates) AS TotalMismatches,
           (SELECT COUNT(*) FROM #Candidates WHERE IsSameClient=1) AS SameClientSafe,
           (SELECT COUNT(*) FROM #Candidates WHERE IsSameClient=0) AS NeedsReview;

    IF @ApplyChanges = 1
    BEGIN
        DECLARE @NewUCC varchar(50), @OldUcc varchar(50), @SubBrokerCode varchar(250),
                @FolioNumber varchar(50), @FundDescription varchar(500);
        DECLARE cur CURSOR LOCAL FAST_FORWARD FOR
            SELECT ProposedUcc, CurrentUcc,
                   ISNULL(NULLIF(ProposedSubBrokerCode,''), '1994108'),
                   FolioNumber, FundDescription
            FROM #Candidates WHERE IsSameClient = 1;
        OPEN cur;
        FETCH NEXT FROM cur INTO @NewUCC, @OldUcc, @SubBrokerCode, @FolioNumber, @FundDescription;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            EXEC dbo.UpdateFeedTransactionUccFolioFolioTransfer
                @NewUCC = @NewUCC, @OldUcc = @OldUcc, @SubBrokerCode = @SubBrokerCode,
                @FolioNumber = @FolioNumber, @FundDescription = @FundDescription;
            FETCH NEXT FROM cur INTO @NewUCC, @OldUcc, @SubBrokerCode, @FolioNumber, @FundDescription;
        END
        CLOSE cur; DEALLOCATE cur;
    END

    DROP TABLE #Candidates;
END
`;

(async () => {
  try {
    const pool = await sql.connect(config);
    await pool.request().batch(DROP);
    await pool.request().batch(CREATE);
    console.log('SP recreated.');

    console.log('\n--- PREVIEW ---');
    let r = await pool.request().input('ApplyChanges', sql.Bit, 0).execute('[dbo].[ReconcileFeedTransactionUccFolioFromBSE]');
    console.log(JSON.stringify(r.recordset, null, 2));

    console.log('\n--- APPLY backfill ---');
    r = await pool.request().input('ApplyChanges', sql.Bit, 1).execute('[dbo].[ReconcileFeedTransactionUccFolioFromBSE]');
    console.log(JSON.stringify(r.recordset, null, 2));

    console.log('\n--- VERIFY (SameClientSafe should now be 0) ---');
    r = await pool.request().input('ApplyChanges', sql.Bit, 0).execute('[dbo].[ReconcileFeedTransactionUccFolioFromBSE]');
    console.log(JSON.stringify(r.recordset, null, 2));

    pool.close();
  } catch (e) { console.error('ERR:', e.message); }
})();
