/*
 * ================================================================
 * Bhattacharya — add missing nominee ONLY to UCC 0000000035.
 *
 * Context:
 *   UCCs 0000000031 and 0000000034 are intentionally left blank by
 *   the business team because Debasis Bhattacharya is an NRI and
 *   those accounts are handled separately.
 *   UCC 0000000035 (Sutapa, PAN APWPB4168B) already has Sutapa as
 *   primary holder; only the nominee row (Debasis) is missing.
 *
 * Insert mirrors the proven good row for UCC KBS0000914:
 *   ClientAccountNominee row:
 *     ClientAccountId = 1146  (UCC 0000000035)
 *     ClientFamilyId  = 1736  (Debasis Bhattacharya)
 *     RelationId      = 63    ("Husband"-direction; matches Debasis's own RelationId in ClientFamily)
 *     Shares          = 100
 * ================================================================
 */
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @now datetime2 = SYSUTCDATETIME();
DECLARE @rc int;

-- Guard: fail fast if the account already has a nominee row (idempotency)
IF EXISTS (SELECT 1 FROM ClientAccountNominee WHERE ClientAccountId = 1146)
BEGIN
    RAISERROR('UCC 0000000035 already has a nominee row — aborting to prevent duplicate.', 16, 1);
END

INSERT INTO ClientAccountNominee (ClientAccountId, ClientFamilyId, RelationId, Shares, Created, Modified)
VALUES (1146, 1736, 63, 100, @now, @now);
SET @rc = @@ROWCOUNT;
IF @rc <> 1 BEGIN RAISERROR('ClientAccountNominee insert rc=%d', 16, 1, @rc); END

-- Post-check: UCC 0000000035 must now have exactly 1 holder + 1 nominee
DECLARE @h int = (SELECT COUNT(*) FROM ClientAccountHolder WHERE ClientAccountId=1146 AND SerialNumber=1);
DECLARE @n int = (SELECT COUNT(*) FROM ClientAccountNominee WHERE ClientAccountId=1146);
IF @h <> 1 OR @n <> 1 BEGIN RAISERROR('post-check holder=%d nominee=%d', 16, 1, @h, @n); END

COMMIT TRANSACTION;

-- Confirmation output
SELECT ca.Id AS AccountId, ca.UCC,
       (SELECT TOP 1 cf.Name FROM ClientAccountHolder cah
          INNER JOIN ClientKycProfile ckp ON cah.ClientKycProfileId = ckp.Id
          INNER JOIN ClientKycProfileFamily ckpf ON ckp.Id = ckpf.ClientKycProfileId
          INNER JOIN ClientFamily cf ON ckpf.ClientFamilyId = cf.Id
         WHERE cah.ClientAccountId = ca.Id AND cah.SerialNumber = 1) AS Holder,
       (SELECT TOP 1 cf.Name FROM ClientAccountNominee can
          INNER JOIN ClientFamily cf ON can.ClientFamilyId = cf.Id
         WHERE can.ClientAccountId = ca.Id ORDER BY can.Id) AS Nominee
FROM ClientAccount ca
WHERE ca.UCC = '0000000035';
