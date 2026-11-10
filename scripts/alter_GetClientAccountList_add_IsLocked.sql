-- Add ca.IsLocked column to existing GetClientAccountList SP output.
-- Safe, additive change. Frontend uses spread operator so untouched clients ignore it.
ALTER procedure [dbo].[GetClientAccountList]
	@AssociateId bigint
as
	select ca.Id,ca.ClientId,ca.AccountTypeId,UCCSerialNumber,UCC,MFUCAN,MFUCANStatus,LBUserId,HasNominee,CreateBSEAccount,CreateMFUAccount,
		CreateP2PAccount,ca.IsSelfVerified,SelfVerifiedDate,IsAccountCreatedAtBSE,BSEAccountCreatedDate,
		ISAOFFileUploadedToBSE,BSEAOFFileUploadedDate,IsAccountCreatedAtMFU,MFUAccountCreatedDate,IsAccountCreatedAtLB,LBAccountCreatedDate,
		ch.AccountHolderName,isnull(n.NomineeName,'') as NomineeName,chf.FirstAccountHolderName,chf.GaurdianName, 0 as IsTranasctionComplteted,
		isnull(ca.IsLocked, 0) as IsLocked,
		(case a.EntityName when '' then a.Name else a.EntityName end) as AssociateName,a.AssociateCode,a.ARN,a.EUIN,chf.City,c.FamilyName,chf.TaxStatusName,
		cast(ca.Created as date) as AccountCreatedDate,cast(ca.Modified as date) as AccountModifiedDate,c.LeadId,IsWelcomeEmailSent,
		isnull(cae.EmployeeId,0) as EmployeeId
	from ClientAccount ca inner join Client c on ca.ClientId = c.Id
		inner join Associate a on c.AssociateId = a.Id
		inner join AccountType at on ca.AccountTypeId = at.Id
		inner join (
			select  ca.Id,
			rtrim(ltrim(stuff(
				(
					select ' | ' + cf1.Name
					from ClientAccount ca1 inner join ClientAccountHolder cah1 on ca1.Id = cah1.ClientAccountId
						inner join ClientKycProfile ckp1 on cah1.ClientKycProfileId = ckp1.Id
						inner join ClientKycProfileFamily ckpf1 on ckp1.Id = ckpf1.ClientKycProfileId
						inner join ClientFamily cf1 on ckpf1.ClientFamilyId = cf1.Id
					where ca1.Id = ca.Id
					order by cah1.SerialNumber
					for xml path('')
				),1,2,''))) as AccountHolderName
			from  ClientAccount ca inner join ClientAccountHolder cah on ca.Id = cah.ClientAccountId
						inner join ClientKycProfile ckp on cah.ClientKycProfileId = ckp.Id
						inner join ClientKycProfileFamily ckpf on ckp.Id = ckpf.ClientKycProfileId
						inner join ClientFamily cf on ckpf.ClientFamilyId = cf.Id
			group by ca.Id
			union all
			select ca.Id,
			rtrim(ltrim(stuff(
				(
					select ' | ' + cf1.Name
					from ClientAccount ca1 inner join ClientAccountHolder cah1 on ca1.Id = cah1.ClientAccountId
						inner join ClientKycProfile ckp1 on cah1.ClientKycProfileId = ckp1.Id
						inner join ClientKycProfileCompany ckpf1 on ckp1.Id = ckpf1.ClientKycProfileId
						inner join ClientCompany cf1 on ckpf1.ClientCompanyId = cf1.Id
					where ca1.Id = ca.Id
					order by cah1.SerialNumber
					for xml path('')
				),1,2,''))) as AccountHolderName
			from  ClientAccount ca inner join ClientAccountHolder cah on ca.Id = cah.ClientAccountId
						inner join ClientKycProfile ckp on cah.ClientKycProfileId = ckp.Id
						inner join ClientKycProfileCompany ckpf on ckp.Id = ckpf.ClientKycProfileId
						inner join ClientCompany cf on ckpf.ClientCompanyId = cf.Id
			group by ca.Id
		) as ch on ca.Id = ch.Id
		inner join (
			select  ca.Id,cf.Name as FirstAccountHolderName,isnull(cfgn.Name,'') as GaurdianName,ckla.City,ts.Name as TaxStatusName
			from  ClientAccount ca inner join ClientAccountHolder cah on ca.Id = cah.ClientAccountId
						inner join ClientKycProfile ckp on cah.ClientKycProfileId = ckp.Id
						inner join ClientKycProfileFamily ckpf on ckp.Id = ckpf.ClientKycProfileId
						inner join ClientFamily cf on ckpf.ClientFamilyId = cf.Id
						inner join ClientKycLocalAddress ckla on ckp.Id = ckla.ClientKycProfileId
						inner join TaxStatus ts on cf.TaxStatusId = ts.Id
						left join ClientKycProfileGuardian ckpgn on cah.ClientKycProfileId = ckpgn.ClientKycProfileId
						left join ClientFamily cfgn on ckpgn.ClientFamilyId = cfgn.Id
			where cah.SerialNumber = 1
			union all
			select  ca.Id,cf.Name as FirstAccountHolderName,'' as GaurdianName,ckla.City,ts.Name as TaxStatusName
			from  ClientAccount ca inner join ClientAccountHolder cah on ca.Id = cah.ClientAccountId
						inner join ClientKycProfile ckp on cah.ClientKycProfileId = ckp.Id
						inner join ClientKycProfileCompany ckpf on ckp.Id = ckpf.ClientKycProfileId
						inner join ClientCompany cf on ckpf.ClientCompanyId = cf.Id
						inner join ClientKycLocalAddress ckla on ckp.Id = ckla.ClientKycProfileId
						inner join TaxStatus ts on cf.TaxStatusId = ts.Id
			where cah.SerialNumber = 1
		) as chf on ca.Id = chf.Id
		left join (
			select can.ClientAccountId,cf.Name as NomineeName
			from ClientAccountNominee can inner join ClientFamily cf on can.ClientFamilyId = cf.Id
				inner join (
					select min(Id) as Id,ClientAccountId
					from ClientAccountNominee
					group by ClientAccountId
				) can1 on can.Id = can1.Id and can.ClientAccountId = can1.ClientAccountId
		) as n on ca.Id = n.ClientAccountId
		left join ClientAssociateEmployee cae on c.Id = cae.ClientId
	where (ca.IsAccountCreatedAtBSE = 1 or ca.IsAccountCreatedAtMFU = 1 or ca.IsAccountCreatedAtLB = 1)
		and c.AssociateId = (case @AssociateId when 0 then c.AssociateId else @AssociateId end)
	order by chf.FirstAccountHolderName
