ALTER PROCEDURE [dbo].[GetFeedTransactionUccFolioTransfer]
    @AppUserId bigint,
    @Page int = 1,
    @PageSize int = 100,
    @Search nvarchar(200) = ''
AS
    -- PAGINATION-FIX-2026-10-22b: group by HOLDER tuple (not Ucc+ProductFolio) and
    -- aggregate the matching (FolioNumber, FundDescription) rows into a single
    -- FolioLists JSON column so the UI sees ONE row per unique holder family and
    -- a dropdown of their folios inside — removes the "same folio shown twice"
    -- regression.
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
        SELECT
            SubBrokerCode,
            FirstHolderName, SecondHolderName, ThirdHolderName, GuardianName,
            FirstHolderPan, SecondHolderPan, ThirdHolderPan, GuardianPan,
            MIN(Id) AS Id,
            -- Distinct folios for this holder tuple, as a JSON array string.
            (SELECT DISTINCT x.FolioNumber, x.FundDescription
             FROM FeedTransactionUccFolio x
             WHERE x.Ucc <> '' AND x.SubBrokerCode <> ''
               AND x.SubBrokerCode    = f.SubBrokerCode
               AND x.FirstHolderName  = f.FirstHolderName
               AND ISNULL(x.SecondHolderName,'') = ISNULL(f.SecondHolderName,'')
               AND ISNULL(x.ThirdHolderName,'')  = ISNULL(f.ThirdHolderName,'')
               AND ISNULL(x.GuardianName,'')     = ISNULL(f.GuardianName,'')
               AND ISNULL(x.FirstHolderPan,'')   = ISNULL(f.FirstHolderPan,'')
             FOR JSON PATH) AS FolioLists
        FROM FeedTransactionUccFolio f
        WHERE Ucc <> ''
            AND SubBrokerCode <> ''
            AND SubBrokerCode = (CASE @AssociateId WHEN 0 THEN SubBrokerCode ELSE @AssociateCode END)
        GROUP BY
            SubBrokerCode,
            FirstHolderName, SecondHolderName, ThirdHolderName, GuardianName,
            FirstHolderPan, SecondHolderPan, ThirdHolderPan, GuardianPan
    )
    SELECT *, COUNT(*) OVER() AS TotalCount
    FROM src
    WHERE @Search = ''
       OR SubBrokerCode    LIKE '%' + @Search + '%'
       OR FirstHolderName  LIKE '%' + @Search + '%'
       OR SecondHolderName LIKE '%' + @Search + '%'
       OR ThirdHolderName  LIKE '%' + @Search + '%'
       OR GuardianName     LIKE '%' + @Search + '%'
       OR FirstHolderPan   LIKE '%' + @Search + '%'
       OR SecondHolderPan  LIKE '%' + @Search + '%'
       OR ThirdHolderPan   LIKE '%' + @Search + '%'
       OR GuardianPan      LIKE '%' + @Search + '%'
    ORDER BY FirstHolderName, SecondHolderName, ThirdHolderName, GuardianName
    OFFSET (@Page - 1) * @PageSize ROWS FETCH NEXT @PageSize ROWS ONLY;
