-- GetClientAccountListPaged
-- Server-side pagination + search + sort wrapper around the same data shape as GetClientAccountList.
-- Returns two result sets:
--   1. Page rows (same columns as GetClientAccountList + IsLocked)
--   2. TotalCount (single row / single column)
-- Params:
--   @AssociateId  0 = all associates, otherwise filter.
--   @Page         1-based page number.
--   @PageSize     rows per page (clamped 1..200 in caller).
--   @Search       free-text match (nvarchar). Empty string = no filter. Matches:
--                   FirstAccountHolderName, AccountHolderName, UCC, MFUCAN, FamilyName, City, NomineeName.
--   @SortBy       one of: ClientName|AssociateName|City|AccountCreatedDate (fallback: FirstAccountHolderName).
--   @SortDir      'asc' or 'desc'.
--   @EmployeeId   0 = no filter; otherwise filter to that employee's clients (server-side version of
--                 the client-side filter in GetClientAccountListByAssociateId).
CREATE OR ALTER procedure [dbo].[GetClientAccountListPaged]
	@AssociateId bigint,
	@Page int = 1,
	@PageSize int = 50,
	@Search nvarchar(200) = N'',
	@SortBy nvarchar(50) = N'ClientName',
	@SortDir nvarchar(4) = N'asc',
	@EmployeeId bigint = 0
as
begin
	set nocount on;

	if @Page is null or @Page < 1 set @Page = 1;
	if @PageSize is null or @PageSize < 1 set @PageSize = 50;
	if @PageSize > 200 set @PageSize = 200;
	if @Search is null set @Search = N'';
	if @SortDir is null or (@SortDir <> N'desc' and @SortDir <> N'asc') set @SortDir = N'asc';

	declare @Offset int = (@Page - 1) * @PageSize;
	declare @Like nvarchar(210) = N'%' + @Search + N'%';

	-- Build the full result set once into a table variable so we can paginate+count
	-- without running the heavy CTE twice.
	-- NOTE: Id is NOT a primary key here because the left join on ClientAssociateEmployee
	-- can duplicate rows per account (same pre-existing behavior as GetClientAccountList).
	declare @Rows table (
		RowSeq int identity(1,1) primary key,
		Id bigint,
		ClientId bigint,
		AccountTypeId bigint,
		UCCSerialNumber nvarchar(50),
		UCC nvarchar(50),
		MFUCAN nvarchar(50),
		MFUCANStatus nvarchar(50),
		LBUserId nvarchar(50),
		HasNominee bit,
		CreateBSEAccount bit,
		CreateMFUAccount bit,
		CreateP2PAccount bit,
		IsSelfVerified bit,
		SelfVerifiedDate datetime,
		IsAccountCreatedAtBSE bit,
		BSEAccountCreatedDate datetime,
		ISAOFFileUploadedToBSE bit,
		BSEAOFFileUploadedDate datetime,
		IsAccountCreatedAtMFU bit,
		MFUAccountCreatedDate datetime,
		IsAccountCreatedAtLB bit,
		LBAccountCreatedDate datetime,
		AccountHolderName nvarchar(4000),
		NomineeName nvarchar(500),
		FirstAccountHolderName nvarchar(500),
		GaurdianName nvarchar(500),
		IsTranasctionComplteted int,
		IsLocked bit,
		AssociateName nvarchar(500),
		AssociateCode nvarchar(50),
		ARN nvarchar(50),
		EUIN nvarchar(50),
		City nvarchar(200),
		FamilyName nvarchar(500),
		TaxStatusName nvarchar(200),
		AccountCreatedDate date,
		AccountModifiedDate date,
		LeadId bigint,
		IsWelcomeEmailSent bit,
		EmployeeId bigint
	);

	insert into @Rows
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
		and (@EmployeeId = 0 or isnull(cae.EmployeeId,0) = @EmployeeId);

	-- Filter by search (keep surrogate RowSeq so we can preserve duplicates from the left join).
	declare @Filtered table (
		RowSeq int primary key
	);

	if (@Search = N'')
	begin
		insert into @Filtered select RowSeq from @Rows;
	end
	else
	begin
		insert into @Filtered
		select RowSeq from @Rows
		where FirstAccountHolderName like @Like
		   or AccountHolderName like @Like
		   or UCC like @Like
		   or MFUCAN like @Like
		   or FamilyName like @Like
		   or City like @Like
		   or NomineeName like @Like;
	end;

	-- Result set 1: page of rows, sorted
	;with Sorted as (
		select r.*,
			row_number() over (
				order by
					case when @SortBy = N'ClientName'          and @SortDir = N'asc'  then r.FirstAccountHolderName end asc,
					case when @SortBy = N'ClientName'          and @SortDir = N'desc' then r.FirstAccountHolderName end desc,
					case when @SortBy = N'AssociateName'       and @SortDir = N'asc'  then r.AssociateName end asc,
					case when @SortBy = N'AssociateName'       and @SortDir = N'desc' then r.AssociateName end desc,
					case when @SortBy = N'City'                and @SortDir = N'asc'  then r.City end asc,
					case when @SortBy = N'City'                and @SortDir = N'desc' then r.City end desc,
					case when @SortBy = N'AccountCreatedDate'  and @SortDir = N'asc'  then r.AccountCreatedDate end asc,
					case when @SortBy = N'AccountCreatedDate'  and @SortDir = N'desc' then r.AccountCreatedDate end desc,
					r.FirstAccountHolderName asc,
					r.RowSeq asc
			) as rn
		from @Rows r
		inner join @Filtered f on r.RowSeq = f.RowSeq
	)
	select Id,ClientId,AccountTypeId,UCCSerialNumber,UCC,MFUCAN,MFUCANStatus,LBUserId,HasNominee,CreateBSEAccount,CreateMFUAccount,
		CreateP2PAccount,IsSelfVerified,SelfVerifiedDate,IsAccountCreatedAtBSE,BSEAccountCreatedDate,
		ISAOFFileUploadedToBSE,BSEAOFFileUploadedDate,IsAccountCreatedAtMFU,MFUAccountCreatedDate,IsAccountCreatedAtLB,LBAccountCreatedDate,
		AccountHolderName,NomineeName,FirstAccountHolderName,GaurdianName,IsTranasctionComplteted,IsLocked,
		AssociateName,AssociateCode,ARN,EUIN,City,FamilyName,TaxStatusName,
		AccountCreatedDate,AccountModifiedDate,LeadId,IsWelcomeEmailSent,EmployeeId
	from Sorted
	where rn > @Offset and rn <= (@Offset + @PageSize)
	order by rn;

	-- Result set 2: total count (after search filter)
	select count(*) as TotalCount from @Filtered;
end
