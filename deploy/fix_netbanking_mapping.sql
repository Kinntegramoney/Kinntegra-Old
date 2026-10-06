-- NB-ELIGIBILITY-FIX-2026-02
-- Changes:
--  1. ALTER PROC GetClientAccountBank: also return b.BSECode and b.BSEMode (additive, backward-compatible)
--  2. Correct Bank master: YES Bank (YBK) must be BSEMode='DIRECT' per BSE API file (pg 183-185),
--     currently NODAL in our master so YES Bank Net-Banking payments were failing at BSE with
--     "INVALID BANK MAPPING" (never surfaced because no one has tried recently).
-- Fully reversible. Changes stored in /app/deploy/fix_netbanking_mapping.sql.

ALTER procedure [dbo].[GetClientAccountBank]
	@ClientAccountId bigint
as
	select cab.Id,ClientAccountId,ClientKycBankId,ckb.ClientKycProfileId,IsDefault,
		ckb.IFSC,BankName,BankBranch,MICR,BankAccountTypeId,bat.Name as BankAccountTypeName,bat.Code as BankAccountTypeCode,AccountNumber,UPIId,FileTag,IsActive,
		isnull(bp.FileName,'') as BankProofFileName,
		isnull(Address,'') as Address,isnull(City,'') as City,isnull(District,'') as District,isnull(State,'') as State,
		isnull(b.RBIId, '') as RBIId,
		isnull(b.BSECode, '') as BSECode,
		isnull(b.BSEMode, '') as BSEMode
	from ClientAccountBank cab inner join ClientKycBank ckb on cab.ClientKycBankId = ckb.Id
		inner join BankAccountType bat on ckb.BankAccountTypeId = bat.Id
		left join Bank b on b.IFSC = ckb.IFSC
		left join (
			select ClientKycProfileId,Name,FileName
			from ClientKycProfileDocument
			where Name = 'Bank Proof'
		) as bp on ckb.ClientKycProfileId = bp.ClientKycProfileId and bp.FileName like FileTag+'%'
	where ClientAccountId = @ClientAccountId
		and ckb.IsActive = 1
GO

-- Correct YES Bank from NODAL -> DIRECT (per BSE API file pg 183-185)
UPDATE Bank SET BSEMode = 'DIRECT' WHERE BSECode = 'YBK' AND BSEMode = 'NODAL';
GO
