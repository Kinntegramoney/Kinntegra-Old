-- Captured on live. Keep for rollback reference.
CREATE procedure [dbo].[GetClientTransactionProfiles]
	@AssociateId bigint
as
	select distinct Name,PANCardNumber,EmployeeId
	from (
		select distinct cf.Name,ckp.PANCardNumber,isnull(cae.EmployeeId,0) as EmployeeId
		from ClientAccount ca inner join ClientAccountHolder cah on ca.Id = cah.ClientAccountId
			inner join ClientKycProfile ckp on cah.ClientKycProfileId = ckp.Id
			inner join ClientKycProfileFamily ckpf on ckp.Id = ckpf.ClientKycProfileId
			inner join ClientFamily cf on ckpf.ClientFamilyId = cf.Id
			inner join Client c on cf.ClientId = c.Id
			left join ClientAssociateEmployee cae on c.Id = cae.ClientId
		where cah.SerialNumber = 1
			and c.AssociateId = (case @AssociateId when 0 then c.AssociateId else @AssociateId end)
			and ca.IsLocked = 0
		union
		select distinct cf.Name,ckp.PANCardNumber,isnull(cae.EmployeeId,0) as EmployeeId
		from ClientAccount ca inner join ClientAccountHolder cah on ca.Id = cah.ClientAccountId
			inner join ClientKycProfile ckp on cah.ClientKycProfileId = ckp.Id
			inner join ClientKycProfileCompany ckpf on ckp.Id = ckpf.ClientKycProfileId
			inner join ClientCompany cf on ckpf.ClientCompanyId = cf.Id
			inner join Client c on cf.ClientId = c.Id
			left join ClientAssociateEmployee cae on c.Id = cae.ClientId
		where cah.SerialNumber = 1
			and c.AssociateId = (case @AssociateId when 0 then c.AssociateId else @AssociateId end)
			and ca.IsLocked = 0
		union
		select t.FirstHolderName as Name,f.FirstHolderPan as PANCardNumber,0 as EmployeeId
		from 
			(
				select FirstHolderPan,max(RecordCount) as RecordCount
				from (
					select FirstHolderName,FirstHolderPan,Count(FirstHolderName) as RecordCount
					from FeedTransactionUccFolioView
					where FirstHolderPan <> ''
						and AssociateCode = (
							case @AssociateId
							when 0 then AssociateCode
							else (select '19941'+AssociateCode from Associate where Id = @AssociateId) end
						)
					group by FirstHolderName,FirstHolderPan
				) as ft
				group by FirstHolderPan
			) as f inner join
			(
				select FirstHolderName,FirstHolderPan,Count(FirstHolderName) as RecordCount
				from FeedTransactionUccFolioView
				where FirstHolderPan <> ''
					and AssociateCode = (
							case @AssociateId
							when 0 then AssociateCode
							else (select '19941'+AssociateCode from Associate where Id = @AssociateId) end
						)
				group by FirstHolderName,FirstHolderPan
			) as t on f.FirstHolderPan = t.FirstHolderPan and f.RecordCount = t.RecordCount
		where f.FirstHolderPan not in (
			select ckp.PANCardNumber
			from ClientAccount ca inner join ClientAccountHolder cah on ca.Id = cah.ClientAccountId
				inner join ClientKycProfile ckp on cah.ClientKycProfileId = ckp.Id
				inner join ClientKycProfileFamily ckpf on ckp.Id = ckpf.ClientKycProfileId
				inner join ClientFamily cf on ckpf.ClientFamilyId = cf.Id
				inner join Client c on cf.ClientId = c.Id
			where cah.SerialNumber = 1
				and c.AssociateId = (case @AssociateId when 0 then c.AssociateId else @AssociateId end)
			union
			select ckp.PANCardNumber
			from ClientAccount ca inner join ClientAccountHolder cah on ca.Id = cah.ClientAccountId
				inner join ClientKycProfile ckp on cah.ClientKycProfileId = ckp.Id
				inner join ClientKycProfileCompany ckpf on ckp.Id = ckpf.ClientKycProfileId
				inner join ClientCompany cf on ckpf.ClientCompanyId = cf.Id
				inner join Client c on cf.ClientId = c.Id
			where cah.SerialNumber = 1
				and c.AssociateId = (case @AssociateId when 0 then c.AssociateId else @AssociateId end)
		)
		union
		select distinct FirstHolderName,GuardianPan as FirstHolderPan,0 as EmployeeId
		from FeedTransactionUccFolioView
		where FirstHolderPan = ''
			and GuardianPan <> ''
			and AssociateCode = (
				case @AssociateId
				when 0 then AssociateCode
				else (select '19941'+AssociateCode from Associate where Id = @AssociateId) end
			)
	) as p
	where PANCardNumber <> ''
	order by Name