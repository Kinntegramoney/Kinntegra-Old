CREATE procedure [dbo].[GetFeedTransactionUccFolioTransfer]
	@AppUserId bigint
as
	declare @AssociateId bigint
	declare @AssociateCode varchar(50)
	set @AssociateId = 0
	set @AssociateCode = ''

	if((select UserName from AppUser where Id = @AppUserId) = 'superadmin') begin
		set @AssociateId = 0
	end
	else if((select count(Id) from AppUserEmployee where AppUserId = @AppUserId) > 0) begin
		set @AssociateId = (select AssociateId from Employee where Id = (select EmployeeId from AppUserEmployee where AppUserId = @AppUserId))
	end
	else if((select count(Id) from AppUserAssociate where AppUserId = @AppUserId) > 0) begin
		set @AssociateId = (select AssociateId from AppUserAssociate where AppUserId = @AppUserId)

		if((select count(a.Id) from Associate a inner join AssociateIntroducer ai on a.Id = ai.AssociateId where ai.AssociateId = ai.IntroducerAssociateId and a.Id = @AssociateId) > 0) begin
			set @AssociateId = 0
		end
	end

	set @AssociateCode = (select '19941'+AssociateCode from Associate where Id = @AssociateId)

	select ftuf.*
	from FeedTransactionUccFolio ftuf inner join (
		select max(Id) as Id,Ucc,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,Nominee1FLName,Nominee2FLName,Nominee3FLName
		from FeedTransactionUccFolio
		where Ucc <> ''
			--and ShowInList in (1,2)
			--and CaseCode in (0,4,6)
			and SubBrokerCode <> ''
			and SubBrokerCode = (case @AssociateId when 0 then SubBrokerCode else @AssociateCode end)
		group by Ucc,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,Nominee1FLName,Nominee2FLName,Nominee3FLName
	) as uftuf on ftuf.Id = uftuf.Id
	order by FirstHolderName,SecondHolderName,ThirdHolderName,GuardianName