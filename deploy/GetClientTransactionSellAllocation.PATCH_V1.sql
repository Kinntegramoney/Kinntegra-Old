CREATE OR ALTER procedure [dbo].[GetClientTransactionSellAllocation]
	@ClientTransactionId bigint,
	@PortfolioTypeCode varchar(5),
	@TradeDate date,
	@CalculationType varchar(5) = ''
as
	declare @Id bigint,
		@NewFolioNumber varchar(50),
		@XIRR numeric(18, 2),
		@YearsCompleted int,
		@SellPriority int,
		@RecordCount int,
		@OldRecordCount int,
		@ClientTransactionPortfolioId bigint,
		@RetryCount int

	set @SellPriority = 0
	set @RetryCount = 50

	declare @SellAllocationTable table(
		SerialNumber int,
		Id bigint,
		AssociateCode varchar(50),
		UCC varchar(50),
		FirstHolderName varchar(250),
		SecondHolderName varchar(250),
		ThirdHolderName varchar(250),
		GuardianName varchar(250),
		FirstHolderPan varchar(50),
		SecondHolderPan varchar(50),
		ThirdHolderPan varchar(50),
		GuardianPan varchar(50),
		Nominee1Name varchar(250),
		Nominee2Name varchar(250),
		Nominee3Name varchar(250),
		BankIFSC varchar(50),
		BankName varchar(250),
		BankAccountType varchar(50),
		BankAccountNumber varchar(250),
		FolioNumber varchar(50),
		ProductCode varchar(50),
		TradeDate date,
		TransactionNumber varchar(50),
		TransactionType varchar(150),
		AMCTransactionNumber varchar(50),
		Units numeric(18, 4),
		NAV numeric(18, 4),
		Amount numeric(18, 4),
		PurchaseRedemptionType varchar(5),
		DaysCount int,
		BalanceUnits numeric(18, 4),
		ExitFreeUnits numeric(18, 4),
		ExitFreePurchaseAmount numeric(18, 4),
		ExitFreeCurrentAmount numeric(18, 4),
		ExitFreeProfit numeric(18, 4),
		ExitLoadUnits numeric(18, 4),
		ExitLoadPurchaseAmount numeric(18, 4),
		ExitLoadCurrentAmount numeric(18, 4),
		ExitLoadProfit numeric(18, 4),
		ExitLoadAmount numeric(18, 4),
		ExitLoadGSTAmount numeric(18, 4),
		ExitLoadNetAmount numeric(18, 4),
		ProfitLoss numeric(18, 4),
		IsLockIn bit,
		CurrentAmount numeric(18, 4),
		YearsCompleted int,
		XIRR numeric(18, 2),
		LongTermUnits numeric(18, 4),
		LongTermAmount numeric(18, 4),
		ShortTermUnits numeric(18, 4),
		ShortTermAmount numeric(18, 4),
		PurchaseNAV numeric(18, 4),
		PurchaseAmount numeric(18, 4),
		CurrentNAV numeric(18,4),
		CurrentNAVDate date null,
		NewFolioNumber varchar(50),
		SellPriority int,
		INDEX ix_pending_working NONCLUSTERED (SellPriority, YearsCompleted, SerialNumber, XIRR),
		INDEX ix_folio_pending NONCLUSTERED (NewFolioNumber, SellPriority, YearsCompleted, SerialNumber),
		INDEX ix_id NONCLUSTERED (Id)
	);

	set @ClientTransactionPortfolioId = (
		select top 1 ctp.Id 
		from ClientTransactionPortfolio ctp inner join ClientTransactionPortfolioType ctpt on ctp.ClientTransactionPortfolioTypeId = ctpt.Id
			inner join TransactionPortfolioType tpt on ctpt.TransactionPortfolioTypeId = tpt.Id
		where ctp.ClientTransactionId = @ClientTransactionId
			and tpt.Code = @PortfolioTypeCode
	)

	insert into @SellAllocationTable(SerialNumber,Id,AssociateCode,UCC,FirstHolderName,SecondHolderName,ThirdHolderName,GuardianName,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,Nominee1Name,Nominee2Name,Nominee3Name,BankIFSC,BankName,BankAccountType,BankAccountNumber,FolioNumber,ProductCode,TradeDate,TransactionNumber,TransactionType,AMCTransactionNumber,Units,NAV,Amount,PurchaseRedemptionType,DaysCount,BalanceUnits,ExitFreeUnits,ExitFreePurchaseAmount,ExitFreeCurrentAmount,ExitFreeProfit,ExitLoadUnits,ExitLoadPurchaseAmount,ExitLoadCurrentAmount,ExitLoadProfit,ExitLoadAmount,ExitLoadGSTAmount,ExitLoadNetAmount,ProfitLoss,IsLockIn,CurrentAmount,YearsCompleted,XIRR,LongTermUnits,LongTermAmount,ShortTermUnits,ShortTermAmount,PurchaseNAV,PurchaseAmount,CurrentNAV,CurrentNAVDate,NewFolioNumber,SellPriority)
	select row_number() over(partition by NewFolioNumber,ProductCode order by NewFolioNumber,ProductCode,TradeDate) as SerialNumber,t.*,0 as SellPriority
	from (
		select distinct ft.Id,AssociateCode,UCC,FirstHolderName,SecondHolderName,ThirdHolderName,GuardianName,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,
			Nominee1Name,Nominee2Name,Nominee3Name,BankIFSC,BankName,BankAccountType,BankAccountNumber,ft.NewFolioNumber as FolioNumber,ft.ProductCode,TradeDate,'' as TransactionNumber,
			'' as TransactionType,ft.UniqueRefNo as AMCTransactionNumber,Units,NAV,Amount,PurchaseRedemptionType,DaysCount,BalanceUnits,ExitFreeUnits,ExitFreePurchaseAmount,
			ExitFreeCurrentAmount,ExitFreeProfit,ExitLoadUnits,ExitLoadPurchaseAmount,ExitLoadCurrentAmount,ExitLoadProfit,ExitLoadAmount,ExitLoadGSTAmount,
			ExitLoadNetAmount,ProfitLoss,IsLockIn,CurrentAmount,YearsCompleted,XIRR,LongTermUnits,LongTermAmount,ShortTermUnits,ShortTermAmount,PurchaseNAV,
			PurchaseAmount,CurrentNAV,CurrentNAVDate,ft.NewFolioNumber
		from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
			--inner join FeedTransactionRawDataView rf on ft.UniqueRefNo = rf.UniqueRefNo
			inner join (
				select ChannelPartnerCode,ISIN
				from (
					select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,ISIN
					from BSEScheme
					where SchemeCode not like '%-L0%'
						and SchemeCode not like '%-L1%'
						--and SchemeName not like '%payout%'
				) as bs 
				where RowNumber = 1			
			) as s on ft.ProductCode = s.ChannelPartnerCode
			inner join BSESchemeAmfi a on s.ISIN = a.ISIN --and a.PurchaseAllowed = 'Y'
			inner join TransactionMaster tm on a.SchemeCategory = tm.SchemeCategory
		where UCC in (select UCC from ClientAccount where Id in (select ClientAccountId from ClientTransactionAccount where ClientTransactionId = @ClientTransactionId))
			and BalanceUnits > 0
			and TradeDate <= @TradeDate
			and tm.Portfolio = (case @PortfolioTypeCode when 'A' then tm.Portfolio else (select Name from TransactionPortfolioType where Code = @PortfolioTypeCode) end)
			and tm.SellType = (case @CalculationType when 'TF' then 'Equity' else tm.SellType end)
			and ft.PurchaseRedemptionType = 'P'
			and IsLockIn = 0
		union all
		select distinct ft.Id,AssociateCode,UCC,ftu.FirstHolderName,ftu.SecondHolderName,ftu.ThirdHolderName,ftu.GuardianName,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,
			Nominee1Name,Nominee2Name,Nominee3Name,BankIFSC,BankName,BankAccountType,BankAccountNumber,ft.NewFolioNumber as FolioNumber,ft.ProductCode,TradeDate,'' as TransactionNumber,
			'' as TransactionType,ft.UniqueRefNo as AMCTransactionNumber,Units,NAV,Amount,PurchaseRedemptionType,DaysCount,BalanceUnits,ExitFreeUnits,ExitFreePurchaseAmount,
			ExitFreeCurrentAmount,ExitFreeProfit,ExitLoadUnits,ExitLoadPurchaseAmount,ExitLoadCurrentAmount,ExitLoadProfit,ExitLoadAmount,ExitLoadGSTAmount,
			ExitLoadNetAmount,ProfitLoss,IsLockIn,CurrentAmount,YearsCompleted,XIRR,LongTermUnits,LongTermAmount,ShortTermUnits,ShortTermAmount,PurchaseNAV,
			PurchaseAmount,CurrentNAV,CurrentNAVDate,ft.NewFolioNumber
		from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
			--inner join FeedTransactionRawDataView rf on ft.UniqueRefNo = rf.UniqueRefNo
			inner join (
				select ChannelPartnerCode,ISIN
				from (
					select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,ISIN
					from BSEScheme
					where SchemeCode not like '%-L0%'
						and SchemeCode not like '%-L1%'
						--and SchemeName not like '%payout%'
				) as bs 
				where RowNumber = 1			
			) as s on ft.ProductCode = s.ChannelPartnerCode
			inner join BSESchemeAmfi a on s.ISIN = a.ISIN --and a.PurchaseAllowed = 'Y'
			inner join TransactionMaster tm on a.SchemeCategory = tm.SchemeCategory
			inner join ClientTransactionNonAccount ctna on ftu.FirstHolderName = ctna.FirstHolderName
				and ftu.SecondHolderName = ctna.SecondHolderName
				and ftu.ThirdHolderName = ctna.ThirdHolderName
				and ftu.Nominee1Name = ctna.FirstNomineeName
				and ftu.Nominee2Name = ctna.SecondNomineeName
				and ftu.Nominee3Name = ctna.ThirdNomineeName
				and ftu.GuardianName = ctna.GuardianName
		where UCC = ''
			and BalanceUnits > 0
			and TradeDate <= @TradeDate
			and tm.Portfolio = (case @PortfolioTypeCode when 'A' then tm.Portfolio else (select Name from TransactionPortfolioType where Code = @PortfolioTypeCode) end)
			and tm.SellType = (case @CalculationType when 'TF' then 'Equity' else tm.SellType end)
			and ft.PurchaseRedemptionType = 'P'
			and IsLockIn = 0
			and ctna.ClientTransactionId = @ClientTransactionId
	) as t

	set @YearsCompleted = (select isnull(max(YearsCompleted),0) from @SellAllocationTable) + 1

	set @RecordCount = (select count(Id) from @SellAllocationTable where SellPriority = 0)

	while(@RecordCount > 0)begin

		set @OldRecordCount = @RecordCount

		if((select count(Id) from @SellAllocationTable where YearsCompleted = @YearsCompleted and SellPriority = 0)=0)begin
			set @YearsCompleted = @YearsCompleted - 1
			set @XIRR = 0

			select top 1 @Id = Id, @NewFolioNumber = NewFolioNumber, @XIRR = XIRR, @YearsCompleted = YearsCompleted
			from @SellAllocationTable
			where SerialNumber = 1
				and YearsCompleted = @YearsCompleted
			order by YearsCompleted desc,XIRR

			set @SellPriority = @SellPriority + 1

			update @SellAllocationTable
			set SellPriority = @SellPriority
			where Id = @Id

			update @SellAllocationTable
			set SerialNumber = sat1.SerialNumber
			from @SellAllocationTable sat inner join(
				select row_number() over(partition by NewFolioNumber,ProductCode order by NewFolioNumber,ProductCode,TradeDate) as SerialNumber,Id
				from @SellAllocationTable
				where SellPriority = 0
			) as sat1 on sat.Id = sat1.Id
		end

		while((select count(Id) from @SellAllocationTable where NewFolioNumber = @NewFolioNumber and YearsCompleted = @YearsCompleted and XIRR <= @XIRR and SellPriority = 0 and SerialNumber = 1) > 0)begin
			select top 1 @Id = Id, @NewFolioNumber = NewFolioNumber, @XIRR = XIRR, @YearsCompleted = YearsCompleted
			from @SellAllocationTable
			where NewFolioNumber = @NewFolioNumber
				and YearsCompleted = @YearsCompleted
				and XIRR <= @XIRR
				and SellPriority = 0
				and SerialNumber = 1
			order by YearsCompleted desc,SerialNumber,XIRR

			set @SellPriority = @SellPriority + 1

			update @SellAllocationTable
			set SellPriority = @SellPriority,
				SerialNumber = 1
			where Id = @Id

			update @SellAllocationTable
			set SerialNumber = sat1.SerialNumber
			from @SellAllocationTable sat inner join(
				select row_number() over(partition by NewFolioNumber,ProductCode order by NewFolioNumber,ProductCode,TradeDate) as SerialNumber,Id
				from @SellAllocationTable
				where SellPriority = 0
			) as sat1 on sat.Id = sat1.Id
		end

		update @SellAllocationTable
		set SerialNumber = sat1.SerialNumber
		from @SellAllocationTable sat inner join(
			select row_number() over(partition by NewFolioNumber,ProductCode order by NewFolioNumber,ProductCode,TradeDate) as SerialNumber,Id
			from @SellAllocationTable
			where SellPriority = 0
		) as sat1 on sat.Id = sat1.Id

		if((select count(Id) from @SellAllocationTable where SerialNumber = 1 and YearsCompleted = @YearsCompleted and XIRR >= @XIRR and SellPriority = 0) > 0)begin
			select top 1 @Id = Id, @NewFolioNumber = NewFolioNumber, @XIRR = XIRR, @YearsCompleted = YearsCompleted
			from @SellAllocationTable
			where SerialNumber = 1
				and YearsCompleted = @YearsCompleted
				and XIRR >= @XIRR
				and SellPriority = 0
			order by XIRR

			set @SellPriority = @SellPriority + 1

			update @SellAllocationTable
			set SellPriority = @SellPriority
			where Id = @Id

			update @SellAllocationTable
			set SerialNumber = sat1.SerialNumber
			from @SellAllocationTable sat inner join(
				select row_number() over(partition by NewFolioNumber,ProductCode order by NewFolioNumber,ProductCode,TradeDate) as SerialNumber,Id
				from @SellAllocationTable
				where SellPriority = 0
			) as sat1 on sat.Id = sat1.Id
		end


		set @RecordCount = isnull((select count(Id) from @SellAllocationTable where SellPriority = 0),0)

		--print '@RecordCount: '+cast(@RecordCount as varchar)

		if (@RecordCount = @OldRecordCount) begin
			set @RetryCount = @RetryCount - 1
		end
		else begin
			set @RetryCount = 50
		end

		if (@RetryCount = 0)
			break
		else 
			continue

		--if (@RecordCount = @OldRecordCount)
		--	break
		--else 
		--	continue
	end

	update @SellAllocationTable
	set SerialNumber = sat1.SerialNumber
	from @SellAllocationTable sat inner join(
		select row_number() over(partition by NewFolioNumber,ProductCode order by NewFolioNumber,ProductCode,TradeDate) as SerialNumber,Id
		from @SellAllocationTable
	) as sat1 on sat.Id = sat1.Id

	if(@PortfolioTypeCode = 'A')begin
		if(@CalculationType = 'TF')begin
			delete from ClientTransactionSellTaxFreeAllocation where ClientTransactionId = @ClientTransactionId

			insert into ClientTransactionSellTaxFreeAllocation(ClientTransactionId,ClientTransactionPortfolioId,AssociateCode,UCC,FirstHolderName,SecondHolderName,ThirdHolderName,GuardianName,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,Nominee1Name,Nominee2Name,Nominee3Name,BankIFSC,BankName,BankAccountType,BankAccountNumber,FolioNumber,ProductCode,TradeDate,TransactionNumber,TransactionType,AMCTransactionNumber,Units,NAV,Amount,PurchaseRedemptionType,DaysCount,BalanceUnits,ExitFreeUnits,ExitFreePurchaseAmount,ExitFreeCurrentAmount,ExitFreeProfit,ExitLoadUnits,ExitLoadPurchaseAmount,ExitLoadCurrentAmount,ExitLoadProfit,ExitLoadAmount,ExitLoadGSTAmount,ExitLoadNetAmount,ProfitLoss,IsLockIn,CurrentAmount,YearsCompleted,XIRR,LongTermUnits,LongTermAmount,ShortTermUnits,ShortTermAmount,PurchaseNAV,PurchaseAmount,SerialNumber,SellPriority,ISIN,SchemeName,CurrentNAV,CurrentNAVDate,NewFolioNumber,PortfolioName,PortfolioCode,TransactionPortfolioTypeId,TaxFreeAmount,TaxFreeUnits)
			select @ClientTransactionId,ctp.Id as ClientTransactionPortfolioId,sat.AssociateCode,sat.UCC,sat.FirstHolderName,sat.SecondHolderName,sat.ThirdHolderName,sat.GuardianName,sat.FirstHolderPan,sat.SecondHolderPan,sat.ThirdHolderPan,sat.GuardianPan,sat.Nominee1Name,sat.Nominee2Name,sat.Nominee3Name,sat.BankIFSC,sat.BankName,sat.BankAccountType,sat.BankAccountNumber,sat.FolioNumber,sat.ProductCode,sat.TradeDate,sat.TransactionNumber,sat.TransactionType,sat.AMCTransactionNumber,sat.Units,sat.NAV,sat.Amount,sat.PurchaseRedemptionType,sat.DaysCount,sat.BalanceUnits,sat.ExitFreeUnits,sat.ExitFreePurchaseAmount,sat.ExitFreeCurrentAmount,sat.ExitFreeProfit,sat.ExitLoadUnits,sat.ExitLoadPurchaseAmount,sat.ExitLoadCurrentAmount,sat.ExitLoadProfit,sat.ExitLoadAmount,sat.ExitLoadGSTAmount,sat.ExitLoadNetAmount,sat.ProfitLoss,sat.IsLockIn,sat.CurrentAmount,sat.YearsCompleted,sat.XIRR,sat.LongTermUnits,sat.LongTermAmount,sat.ShortTermUnits,sat.ShortTermAmount,sat.PurchaseNAV,sat.PurchaseAmount,sat.SerialNumber,sat.SellPriority,s.ISIN,s1.SchemeName,sat.CurrentNAV,sat.CurrentNAVDate,NewFolioNumber,tpt.Name,tpt.Code,tpt.Id,0,0
			from @SellAllocationTable sat inner join (
					select ChannelPartnerCode,ISIN
					from (
						select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,ISIN
						from BSEScheme
						where SchemeCode not like '%-L0%'
							and SchemeCode not like '%-L1%'
							--and SchemeName not like '%payout%'
					) as bs 
					where RowNumber = 1			
				) as s on sat.ProductCode = s.ChannelPartnerCode
				inner join (
					select ChannelPartnerCode,SchemeName
					from (
						select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,SchemeName,MinimumPurchaseAmount
						from BSEScheme
						where SchemeCode not like '%-L0%'
							and SchemeCode not like '%-L1%'
							--and SchemeName not like '%payout%'
					) as bs 
					where RowNumber = 1
				) as s1 on s.ChannelPartnerCode = s1.ChannelPartnerCode
				inner join BSESchemeAmfi a on s.ISIN = a.ISIN
				inner join TransactionMaster tm on a.SchemeCategory = tm.SchemeCategory
				inner join TransactionPortfolioType tpt on tm.Portfolio = tpt.Name
				inner join ClientTransactionPortfolioType ctpt on tpt.Id = ctpt.TransactionPortfolioTypeId
				inner join ClientTransactionPortfolio ctp on ctpt.Id = ctp.ClientTransactionPortfolioTypeId and ctpt.ClientTransactionId = ctp.ClientTransactionId
			where ctpt.ClientTransactionId = @ClientTransactionId
			order by SellPriority

			select *
			from ClientTransactionSellTaxFreeAllocation
			where ClientTransactionId = @ClientTransactionId
			order by SellPriority
		end
		else begin
			delete from ClientTransactionSellAllocation where ClientTransactionPortfolioId in (select Id from ClientTransactionPortfolio where ClientTransactionId = @ClientTransactionId)

			insert into ClientTransactionSellAllocation(ClientTransactionPortfolioId,AssociateCode,UCC,FirstHolderName,SecondHolderName,ThirdHolderName,GuardianName,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,Nominee1Name,Nominee2Name,Nominee3Name,BankIFSC,BankName,BankAccountType,BankAccountNumber,FolioNumber,ProductCode,TradeDate,TransactionNumber,TransactionType,AMCTransactionNumber,Units,NAV,Amount,PurchaseRedemptionType,DaysCount,BalanceUnits,ExitFreeUnits,ExitFreePurchaseAmount,ExitFreeCurrentAmount,ExitFreeProfit,ExitLoadUnits,ExitLoadPurchaseAmount,ExitLoadCurrentAmount,ExitLoadProfit,ExitLoadAmount,ExitLoadGSTAmount,ExitLoadNetAmount,ProfitLoss,IsLockIn,CurrentAmount,YearsCompleted,XIRR,LongTermUnits,LongTermAmount,ShortTermUnits,ShortTermAmount,PurchaseNAV,PurchaseAmount,SerialNumber,SellPriority,ISIN,SchemeName,CurrentNAV,CurrentNAVDate,NewFolioNumber)
			select ctp.Id as ClientTransactionPortfolioId,sat.AssociateCode,sat.UCC,sat.FirstHolderName,sat.SecondHolderName,sat.ThirdHolderName,sat.GuardianName,sat.FirstHolderPan,sat.SecondHolderPan,sat.ThirdHolderPan,sat.GuardianPan,sat.Nominee1Name,sat.Nominee2Name,sat.Nominee3Name,sat.BankIFSC,sat.BankName,sat.BankAccountType,sat.BankAccountNumber,sat.FolioNumber,sat.ProductCode,sat.TradeDate,sat.TransactionNumber,sat.TransactionType,sat.AMCTransactionNumber,sat.Units,sat.NAV,sat.Amount,sat.PurchaseRedemptionType,sat.DaysCount,sat.BalanceUnits,sat.ExitFreeUnits,sat.ExitFreePurchaseAmount,sat.ExitFreeCurrentAmount,sat.ExitFreeProfit,sat.ExitLoadUnits,sat.ExitLoadPurchaseAmount,sat.ExitLoadCurrentAmount,sat.ExitLoadProfit,sat.ExitLoadAmount,sat.ExitLoadGSTAmount,sat.ExitLoadNetAmount,sat.ProfitLoss,sat.IsLockIn,sat.CurrentAmount,sat.YearsCompleted,sat.XIRR,sat.LongTermUnits,sat.LongTermAmount,sat.ShortTermUnits,sat.ShortTermAmount,sat.PurchaseNAV,sat.PurchaseAmount,sat.SerialNumber,sat.SellPriority,s.ISIN,s1.SchemeName,sat.CurrentNAV,sat.CurrentNAVDate,NewFolioNumber
			from @SellAllocationTable sat inner join (
					select ChannelPartnerCode,ISIN
					from (
						select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,ISIN
						from BSEScheme
						where SchemeCode not like '%-L0%'
							and SchemeCode not like '%-L1%'
							--and SchemeName not like '%payout%'
					) as bs 
					where RowNumber = 1			
				) as s on sat.ProductCode = s.ChannelPartnerCode
				inner join (
					select ChannelPartnerCode,SchemeName
					from (
						select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,SchemeName,MinimumPurchaseAmount
						from BSEScheme
						where SchemeCode not like '%-L0%'
							and SchemeCode not like '%-L1%'
							--and SchemeName not like '%payout%'
					) as bs 
					where RowNumber = 1
				) as s1 on s.ChannelPartnerCode = s1.ChannelPartnerCode
				inner join BSESchemeAmfi a on s.ISIN = a.ISIN
				inner join TransactionMaster tm on a.SchemeCategory = tm.SchemeCategory
				inner join TransactionPortfolioType tpt on tm.Portfolio = tpt.Name
				inner join ClientTransactionPortfolioType ctpt on tpt.Id = ctpt.TransactionPortfolioTypeId
				inner join ClientTransactionPortfolio ctp on ctpt.Id = ctp.ClientTransactionPortfolioTypeId and ctpt.ClientTransactionId = ctp.ClientTransactionId
			where ctpt.ClientTransactionId = @ClientTransactionId
			order by SellPriority

			select ctsa.*,tpt.Name as Portfolio
			from ClientTransactionSellAllocation ctsa inner join ClientTransactionPortfolio ctp on ctsa.ClientTransactionPortfolioId = ctp.Id
				inner join ClientTransactionPortfolioType ctpt on ctp.ClientTransactionPortfolioTypeId = ctpt.Id
				inner join TransactionPortfolioType tpt on ctpt.TransactionPortfolioTypeId = tpt.Id
			where ClientTransactionPortfolioId in (select Id from ClientTransactionPortfolio where ClientTransactionId = @ClientTransactionId)
			order by SellPriority
		end
	end
	else begin
		if(@CalculationType = 'TF')begin
			delete from ClientTransactionSellTaxFreeAllocation where ClientTransactionId = @ClientTransactionId

			insert into ClientTransactionSellTaxFreeAllocation(ClientTransactionId,ClientTransactionPortfolioId,AssociateCode,UCC,FirstHolderName,SecondHolderName,ThirdHolderName,GuardianName,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,Nominee1Name,Nominee2Name,Nominee3Name,BankIFSC,BankName,BankAccountType,BankAccountNumber,FolioNumber,ProductCode,TradeDate,TransactionNumber,TransactionType,AMCTransactionNumber,Units,NAV,Amount,PurchaseRedemptionType,DaysCount,BalanceUnits,ExitFreeUnits,ExitFreePurchaseAmount,ExitFreeCurrentAmount,ExitFreeProfit,ExitLoadUnits,ExitLoadPurchaseAmount,ExitLoadCurrentAmount,ExitLoadProfit,ExitLoadAmount,ExitLoadGSTAmount,ExitLoadNetAmount,ProfitLoss,IsLockIn,CurrentAmount,YearsCompleted,XIRR,LongTermUnits,LongTermAmount,ShortTermUnits,ShortTermAmount,PurchaseNAV,PurchaseAmount,SerialNumber,SellPriority,ISIN,SchemeName,CurrentNAV,CurrentNAVDate,NewFolioNumber,PortfolioName,PortfolioCode,TransactionPortfolioTypeId,TaxFreeAmount,TaxFreeUnits)
			select @ClientTransactionId,ctp.Id as ClientTransactionPortfolioId,sat.AssociateCode,sat.UCC,sat.FirstHolderName,sat.SecondHolderName,sat.ThirdHolderName,sat.GuardianName,sat.FirstHolderPan,sat.SecondHolderPan,sat.ThirdHolderPan,sat.GuardianPan,sat.Nominee1Name,sat.Nominee2Name,sat.Nominee3Name,sat.BankIFSC,sat.BankName,sat.BankAccountType,sat.BankAccountNumber,sat.FolioNumber,sat.ProductCode,sat.TradeDate,sat.TransactionNumber,sat.TransactionType,sat.AMCTransactionNumber,sat.Units,sat.NAV,sat.Amount,sat.PurchaseRedemptionType,sat.DaysCount,sat.BalanceUnits,sat.ExitFreeUnits,sat.ExitFreePurchaseAmount,sat.ExitFreeCurrentAmount,sat.ExitFreeProfit,sat.ExitLoadUnits,sat.ExitLoadPurchaseAmount,sat.ExitLoadCurrentAmount,sat.ExitLoadProfit,sat.ExitLoadAmount,sat.ExitLoadGSTAmount,sat.ExitLoadNetAmount,sat.ProfitLoss,sat.IsLockIn,sat.CurrentAmount,sat.YearsCompleted,sat.XIRR,sat.LongTermUnits,sat.LongTermAmount,sat.ShortTermUnits,sat.ShortTermAmount,sat.PurchaseNAV,sat.PurchaseAmount,sat.SerialNumber,sat.SellPriority,s.ISIN,s1.SchemeName,sat.CurrentNAV,sat.CurrentNAVDate,NewFolioNumber,tpt.Name,tpt.Code,tpt.Id,0,0
			from @SellAllocationTable sat inner join (
					select ChannelPartnerCode,ISIN
					from (
						select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,ISIN
						from BSEScheme
						where SchemeCode not like '%-L0%'
							and SchemeCode not like '%-L1%'
							--and SchemeName not like '%payout%'
					) as bs 
					where RowNumber = 1			
				) as s on sat.ProductCode = s.ChannelPartnerCode
				inner join (
					select ChannelPartnerCode,SchemeName
					from (
						select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,SchemeName,MinimumPurchaseAmount
						from BSEScheme
						where SchemeCode not like '%-L0%'
							and SchemeCode not like '%-L1%'
							--and SchemeName not like '%payout%'
					) as bs 
					where RowNumber = 1
				) as s1 on s.ChannelPartnerCode = s1.ChannelPartnerCode
				inner join BSESchemeAmfi a on s.ISIN = a.ISIN
				inner join TransactionMaster tm on a.SchemeCategory = tm.SchemeCategory
				inner join TransactionPortfolioType tpt on tm.Portfolio = tpt.Name
				inner join ClientTransactionPortfolioType ctpt on tpt.Id = ctpt.TransactionPortfolioTypeId
				inner join ClientTransactionPortfolio ctp on ctpt.Id = ctp.ClientTransactionPortfolioTypeId and ctpt.ClientTransactionId = ctp.ClientTransactionId
			where ctpt.ClientTransactionId = @ClientTransactionId
			order by SellPriority

			select ctsa.*,tpt.Name as Portfolio
			from ClientTransactionSellTaxFreeAllocation ctsa inner join ClientTransactionPortfolio ctp on ctsa.ClientTransactionPortfolioId = ctp.Id
				inner join ClientTransactionPortfolioType ctpt on ctp.ClientTransactionPortfolioTypeId = ctpt.Id
				inner join TransactionPortfolioType tpt on ctpt.TransactionPortfolioTypeId = tpt.Id
			where ClientTransactionPortfolioId = @ClientTransactionPortfolioId
			--where ClientTransactionId = @ClientTransactionId
			order by SellPriority
		end
		else begin
			delete from ClientTransactionSellAllocation where ClientTransactionPortfolioId = @ClientTransactionPortfolioId

			insert into ClientTransactionSellAllocation(ClientTransactionPortfolioId,AssociateCode,UCC,FirstHolderName,SecondHolderName,ThirdHolderName,GuardianName,FirstHolderPan,SecondHolderPan,ThirdHolderPan,GuardianPan,Nominee1Name,Nominee2Name,Nominee3Name,BankIFSC,BankName,BankAccountType,BankAccountNumber,FolioNumber,ProductCode,TradeDate,TransactionNumber,TransactionType,AMCTransactionNumber,Units,NAV,Amount,PurchaseRedemptionType,DaysCount,BalanceUnits,ExitFreeUnits,ExitFreePurchaseAmount,ExitFreeCurrentAmount,ExitFreeProfit,ExitLoadUnits,ExitLoadPurchaseAmount,ExitLoadCurrentAmount,ExitLoadProfit,ExitLoadAmount,ExitLoadGSTAmount,ExitLoadNetAmount,ProfitLoss,IsLockIn,CurrentAmount,YearsCompleted,XIRR,LongTermUnits,LongTermAmount,ShortTermUnits,ShortTermAmount,PurchaseNAV,PurchaseAmount,SerialNumber,SellPriority,ISIN,SchemeName,CurrentNAV,CurrentNAVDate,NewFolioNumber)
			select @ClientTransactionPortfolioId,sat.AssociateCode,sat.UCC,sat.FirstHolderName,sat.SecondHolderName,sat.ThirdHolderName,sat.GuardianName,sat.FirstHolderPan,sat.SecondHolderPan,sat.ThirdHolderPan,sat.GuardianPan,sat.Nominee1Name,sat.Nominee2Name,sat.Nominee3Name,sat.BankIFSC,sat.BankName,sat.BankAccountType,sat.BankAccountNumber,sat.FolioNumber,sat.ProductCode,sat.TradeDate,sat.TransactionNumber,sat.TransactionType,sat.AMCTransactionNumber,sat.Units,sat.NAV,sat.Amount,sat.PurchaseRedemptionType,sat.DaysCount,sat.BalanceUnits,sat.ExitFreeUnits,sat.ExitFreePurchaseAmount,sat.ExitFreeCurrentAmount,sat.ExitFreeProfit,sat.ExitLoadUnits,sat.ExitLoadPurchaseAmount,sat.ExitLoadCurrentAmount,sat.ExitLoadProfit,sat.ExitLoadAmount,sat.ExitLoadGSTAmount,sat.ExitLoadNetAmount,sat.ProfitLoss,sat.IsLockIn,sat.CurrentAmount,sat.YearsCompleted,sat.XIRR,sat.LongTermUnits,sat.LongTermAmount,sat.ShortTermUnits,sat.ShortTermAmount,sat.PurchaseNAV,sat.PurchaseAmount,sat.SerialNumber,sat.SellPriority,ISIN,SchemeName,sat.CurrentNAV,sat.CurrentNAVDate,NewFolioNumber
			from @SellAllocationTable sat inner join (
					select ChannelPartnerCode,ISIN
					from (
						select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,ISIN
						from BSEScheme
						where SchemeCode not like '%-L0%'
							and SchemeCode not like '%-L1%'
							--and SchemeName not like '%payout%'
					) as bs 
					where RowNumber = 1			
				) as s on sat.ProductCode = s.ChannelPartnerCode
				inner join (
					select ChannelPartnerCode,SchemeName
					from (
						select ROW_NUMBER() over(partition by ChannelPartnerCode order by ChannelPartnerCode) as RowNumber,ChannelPartnerCode,SchemeName,MinimumPurchaseAmount
						from BSEScheme
						where SchemeCode not like '%-L0%'
							and SchemeCode not like '%-L1%'
							--and SchemeName not like '%payout%'
					) as bs 
					where RowNumber = 1
				) as s1 on s.ChannelPartnerCode = s1.ChannelPartnerCode
			order by SellPriority

			select ctsa.*,tpt.Name as Portfolio
			from ClientTransactionSellAllocation ctsa inner join ClientTransactionPortfolio ctp on ctsa.ClientTransactionPortfolioId = ctp.Id
				inner join ClientTransactionPortfolioType ctpt on ctp.ClientTransactionPortfolioTypeId = ctpt.Id
				inner join TransactionPortfolioType tpt on ctpt.TransactionPortfolioTypeId = tpt.Id
			where ClientTransactionPortfolioId = @ClientTransactionPortfolioId
			order by SellPriority
		end
	end