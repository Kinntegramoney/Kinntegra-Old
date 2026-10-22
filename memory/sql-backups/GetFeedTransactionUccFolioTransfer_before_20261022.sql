
CREATE PROCEDURE [dbo].[GetFeedTransactionUccFolioTransfer]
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
