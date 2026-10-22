ALTER PROCEDURE [dbo].[GetFeedTransactionUccFolioTransfer]
    @AppUserId bigint,
    @Page int = 1,
    @PageSize int = 100,
    @Search nvarchar(200) = ''
AS
    -- PAGINATION-FIX-2026-10-22: Added server-side paging + search + narrow projection
    -- so this SP no longer dumps all 28k rows x 168 columns into Node (OOM on S1).
    -- Backward-compat: callers that pass only @AppUserId get page 1 of size 100 by
    -- default. The dedup grouping from FOLIO-TRANSFER-DEDUP-FIX-2026-10 is unchanged
    -- (one row per unique Ucc + ProductFolio + holder/nominee tuple).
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

    IF @PageSize IS NULL OR @PageSize <= 0 SET @PageSize = 100
    IF @PageSize > 1000 SET @PageSize = 1000
    IF @Page IS NULL OR @Page <= 0 SET @Page = 1
    IF @Search IS NULL SET @Search = ''

    ;WITH src AS (
        -- Dedup grouping, unchanged from FOLIO-TRANSFER-DEDUP-FIX-2026-10.
        SELECT MAX(Id) AS Id, Ucc, ProductFolio, FirstHolderPan, SecondHolderPan, ThirdHolderPan, GuardianPan,
               Nominee1FLName, Nominee2FLName, Nominee3FLName
        FROM FeedTransactionUccFolio
        WHERE Ucc <> ''
            AND SubBrokerCode <> ''
            AND SubBrokerCode = (CASE @AssociateId WHEN 0 THEN SubBrokerCode ELSE @AssociateCode END)
        GROUP BY Ucc, ProductFolio, FirstHolderPan, SecondHolderPan, ThirdHolderPan, GuardianPan,
                 Nominee1FLName, Nominee2FLName, Nominee3FLName
    ),
    rows AS (
        SELECT
            ftuf.Id,
            ftuf.SubBrokerCode,
            ftuf.FirstHolderName, ftuf.SecondHolderName, ftuf.ThirdHolderName, ftuf.GuardianName,
            ftuf.FirstHolderPan, ftuf.SecondHolderPan, ftuf.ThirdHolderPan, ftuf.GuardianPan,
            ftuf.Ucc, ftuf.FolioNumber, ftuf.FundDescription, ftuf.ProductFolio
        FROM FeedTransactionUccFolio ftuf
        INNER JOIN src uftuf ON ftuf.Id = uftuf.Id
        WHERE @Search = ''
           OR ftuf.SubBrokerCode    LIKE '%' + @Search + '%'
           OR ftuf.FirstHolderName  LIKE '%' + @Search + '%'
           OR ftuf.SecondHolderName LIKE '%' + @Search + '%'
           OR ftuf.ThirdHolderName  LIKE '%' + @Search + '%'
           OR ftuf.GuardianName     LIKE '%' + @Search + '%'
           OR ftuf.FirstHolderPan   LIKE '%' + @Search + '%'
           OR ftuf.SecondHolderPan  LIKE '%' + @Search + '%'
           OR ftuf.ThirdHolderPan   LIKE '%' + @Search + '%'
           OR ftuf.GuardianPan      LIKE '%' + @Search + '%'
           OR ftuf.FolioNumber      LIKE '%' + @Search + '%'
    )
    SELECT *, COUNT(*) OVER() AS TotalCount
    FROM rows
    ORDER BY FirstHolderName, SecondHolderName, ThirdHolderName, GuardianName, Id
    OFFSET (@Page - 1) * @PageSize ROWS FETCH NEXT @PageSize ROWS ONLY;
