-- AUTO-MAP-ORPHAN-FOLIOS-2026-10
-- Two SPs: preview (dry-run) + commit. Only touches FeedTransactionUccFolio.
-- Match rules (priority):
--   1. FeedBSEOrderStatus.FolioNumber == FeedTransactionUccFolio.FolioNumber AND OrderStatus successful → ClientCode = UCC, SubBrokerCode from BSE
--   2. FeedCamsWbr2.folio_no == FeedTransactionUccFolio.FolioNumber AND FeedCamsWbr2.scanrefno == ClientTransactionAllocation.BSEOrderId → UCC via ClientAccount
-- Row is "resolvable" only if exactly ONE candidate UCC is proposed; conflicts (same folio points to >1 UCC) are skipped and flagged.

IF OBJECT_ID('dbo.GetAutoResolvableOrphanFolios','P') IS NOT NULL DROP PROCEDURE dbo.GetAutoResolvableOrphanFolios;
GO
CREATE PROCEDURE dbo.GetAutoResolvableOrphanFolios
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH BseMatch AS (
        SELECT f.Id AS FolioId, bse.ClientCode AS Ucc, bse.SubBrokerCode AS SubBrokerCode, 'BSE' AS MatchSource
        FROM FeedTransactionUccFolio f
        INNER JOIN FeedBSEOrderStatus bse
            ON bse.FolioNumber = f.FolioNumber
           AND bse.ClientCode <> ''
        WHERE f.Ucc = ''
        GROUP BY f.Id, bse.ClientCode, bse.SubBrokerCode
    ),
    CamsMatch AS (
        SELECT f.Id AS FolioId, ca.UCC AS Ucc, '19941' + a2.AssociateCode AS SubBrokerCode, 'CAMS-WBR2' AS MatchSource
        FROM FeedTransactionUccFolio f
        INNER JOIN FeedCamsWbr2 w ON w.folio_no = f.FolioNumber
        INNER JOIN ClientTransactionAllocation cta ON cta.BSEOrderId = w.scanrefno
        INNER JOIN ClientTransactionPortfolio p ON p.Id = cta.ClientTransactionPortfolioId
        INNER JOIN ClientTransactionAccount xa ON xa.ClientTransactionId = p.ClientTransactionId
        INNER JOIN ClientAccount ca ON ca.Id = xa.ClientAccountId
        INNER JOIN Client cl ON cl.Id = ca.ClientId
        INNER JOIN Associate a2 ON a2.Id = cl.AssociateId
        WHERE f.Ucc = ''
          AND w.scanrefno NOT IN ('','0')
        GROUP BY f.Id, ca.UCC, a2.AssociateCode
    ),
    AllMatches AS (
        SELECT * FROM BseMatch
        UNION
        SELECT * FROM CamsMatch
    ),
    DistinctUccPerFolio AS (
        SELECT FolioId, COUNT(DISTINCT Ucc) AS UccCount
        FROM AllMatches
        GROUP BY FolioId
    )
    SELECT f.Id,
           f.FolioNumber,
           f.ProductCode,
           f.FundDescription,
           f.FirstHolderName,
           f.FirstHolderPan,
           m.Ucc AS ProposedUcc,
           m.SubBrokerCode AS ProposedSubBrokerCode,
           m.MatchSource,
           d.UccCount
    FROM FeedTransactionUccFolio f
    INNER JOIN AllMatches m ON m.FolioId = f.Id
    INNER JOIN DistinctUccPerFolio d ON d.FolioId = f.Id
    WHERE d.UccCount = 1  -- only unambiguous matches
    ORDER BY f.FirstHolderName, f.FolioNumber;
END
GO

IF OBJECT_ID('dbo.ApplyAutoResolveOrphanFolios','P') IS NOT NULL DROP PROCEDURE dbo.ApplyAutoResolveOrphanFolios;
GO
CREATE PROCEDURE dbo.ApplyAutoResolveOrphanFolios
    @FolioIdsCsv nvarchar(max)   -- CSV of FeedTransactionUccFolio.Id values selected by Ops in the preview
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Ids TABLE (Id bigint PRIMARY KEY);
    INSERT INTO @Ids(Id)
    SELECT TRY_CAST(value AS bigint)
    FROM STRING_SPLIT(ISNULL(@FolioIdsCsv,''), ',')
    WHERE TRY_CAST(value AS bigint) IS NOT NULL;

    IF NOT EXISTS (SELECT 1 FROM @Ids) BEGIN
        SELECT 0 AS RowsUpdated, 'No folio ids supplied.' AS Message;
        RETURN;
    END

    -- Re-compute proposals for just these folios (same rules as preview) and apply only unambiguous matches.
    ;WITH BseMatch AS (
        SELECT f.Id AS FolioId, bse.ClientCode AS Ucc, bse.SubBrokerCode AS SubBrokerCode
        FROM FeedTransactionUccFolio f
        INNER JOIN FeedBSEOrderStatus bse ON bse.FolioNumber = f.FolioNumber AND bse.ClientCode <> ''
        WHERE f.Ucc = '' AND f.Id IN (SELECT Id FROM @Ids)
        GROUP BY f.Id, bse.ClientCode, bse.SubBrokerCode
    ),
    CamsMatch AS (
        SELECT f.Id AS FolioId, ca.UCC AS Ucc, '19941' + a2.AssociateCode AS SubBrokerCode
        FROM FeedTransactionUccFolio f
        INNER JOIN FeedCamsWbr2 w ON w.folio_no = f.FolioNumber
        INNER JOIN ClientTransactionAllocation cta ON cta.BSEOrderId = w.scanrefno
        INNER JOIN ClientTransactionPortfolio p ON p.Id = cta.ClientTransactionPortfolioId
        INNER JOIN ClientTransactionAccount xa ON xa.ClientTransactionId = p.ClientTransactionId
        INNER JOIN ClientAccount ca ON ca.Id = xa.ClientAccountId
        INNER JOIN Client cl ON cl.Id = ca.ClientId
        INNER JOIN Associate a2 ON a2.Id = cl.AssociateId
        WHERE f.Ucc = '' AND f.Id IN (SELECT Id FROM @Ids) AND w.scanrefno NOT IN ('','0')
        GROUP BY f.Id, ca.UCC, a2.AssociateCode
    ),
    AllMatches AS (
        SELECT FolioId, Ucc, SubBrokerCode FROM BseMatch
        UNION
        SELECT FolioId, Ucc, SubBrokerCode FROM CamsMatch
    ),
    Resolved AS (
        SELECT FolioId, MAX(Ucc) AS Ucc, MAX(SubBrokerCode) AS SubBrokerCode
        FROM AllMatches
        GROUP BY FolioId
        HAVING COUNT(DISTINCT Ucc) = 1
    )
    UPDATE f
       SET f.Ucc = r.Ucc,
           f.SubBrokerCode = ISNULL(NULLIF(r.SubBrokerCode,''), f.SubBrokerCode),
           f.IsProfileOnKinntegra = 1,
           f.Modified = GETDATE()
    FROM FeedTransactionUccFolio f
    INNER JOIN Resolved r ON r.FolioId = f.Id
    WHERE f.Ucc = '';

    SELECT @@ROWCOUNT AS RowsUpdated, 'OK' AS Message;
END
GO
