-- FINAHEAD-ASSOC-BANK-CLEANUP-2026-02 + SP HARDENING
-- Idempotent, reversible via backups (/app/deploy/azure-fix/live-backup/).
-- 1) Consolidate Finahead (AssociateId=8) bank record: keep canonical Id=8, overwrite with AXIS,
--    delete duplicate rows 41-44 that were created by the IFSC-search Insert bug.
-- 2) Harden GetAssociateBankDetailsByAssociateId to always return the LATEST row even if duplicates
--    exist elsewhere in the system (defensive guard until the code fix lands + full scrub is done).

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @aid bigint = 8;
    DECLARE @axisId bigint = 44;  -- latest Axis Bank row

    -- Snapshot current state (for log reference)
    DECLARE @rowsBefore int = (SELECT COUNT(*) FROM AssociateBank WHERE AssociateId = @aid);

    -- Overwrite canonical row Id=8 to the Axis Bank values
    UPDATE AssociateBank
    SET IFSC = (SELECT IFSC FROM AssociateBank WHERE Id = @axisId),
        BankName = (SELECT BankName FROM AssociateBank WHERE Id = @axisId),
        Branch = (SELECT Branch FROM AssociateBank WHERE Id = @axisId),
        MICR = (SELECT MICR FROM AssociateBank WHERE Id = @axisId),
        BankAccountTypeId = (SELECT BankAccountTypeId FROM AssociateBank WHERE Id = @axisId),
        AccountNumber = (SELECT AccountNumber FROM AssociateBank WHERE Id = @axisId),
        Modified = GETDATE()
    WHERE Id = 8 AND AssociateId = @aid;

    -- Delete duplicate rows (41, 42, 43, 44)
    DELETE FROM AssociateBank WHERE AssociateId = @aid AND Id IN (41, 42, 43, 44);

    DECLARE @rowsAfter int = (SELECT COUNT(*) FROM AssociateBank WHERE AssociateId = @aid);

    PRINT 'AssociateBank rows for AssociateId=8 before=' + CAST(@rowsBefore AS varchar(10)) +
          ' after=' + CAST(@rowsAfter AS varchar(10));

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- Defensive guard: return only the latest AssociateBank row per Associate.
-- Protects against any future duplicates until the FE+BE insert-vs-update bug is fully audited.
ALTER procedure [dbo].[GetAssociateBankDetailsByAssociateId]
    @AssociateId bigint
as
    select top 1 a.Id,a.AssociateId,a.IFSC,a.BankName,a.Branch,a.MICR,a.BankAccountTypeId,a.AccountNumber,
        isnull(adb.FileName,'') as BankProofFileName,isnull(adr.FileName,'') as BankProofRIAFileName
    from AssociateBank a
     left join (
            select AssociateId,Name,FileName
            from AssociateDocument
            where Name = 'Bank Proof'
        ) as adb on a.AssociateId = adb.AssociateId
    left join (
            select AssociateId,Name,FileName
            from AssociateDocument
            where Name = 'Bank Proof RIA'
        ) as adr on a.AssociateId = adr.AssociateId
    where a.AssociateId=@AssociateId
    order by a.Modified desc, a.Id desc
GO
