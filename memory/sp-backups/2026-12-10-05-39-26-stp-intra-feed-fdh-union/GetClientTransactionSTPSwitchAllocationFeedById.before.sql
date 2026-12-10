CREATE procedure [dbo].[GetClientTransactionSTPSwitchAllocationFeedById]
	@Id bigint,
	@ClientTransactionId bigint,
	@TradeDate date
as
	select Id,ClientTransactionId,ProductCodeSwitchFrom,ctisa.FolioNumber,AllocationType,ProductCodeSwitchTo,CurrentAmount as AvailableAmount,BalanceUnits as AvailableUnits,
		Amount,Units,ProfitLoss as CapitalGain,f.ExitFreeUnits,ExitFreeCurrentAmount as ExitFreeAmount,BSETradeOn,BSEURN,BSEOrderId,BSEResponse,BSEOrderStatus,TradeStatus,
		ctisa.SchemeType,Frequency,Installments,IsStartToday,STPDay,StartDate,EndDate,BSEFromOrderNo,BSEToOrderNo,
		sf.SchemeName as ProductCodeSwitchFromSchemeName,sf.ISIN as ProductCodeSwitchFromISIN,sf.AMCCode
	from ClientTransactionSTPSwitchAllocation ctisa inner join (
		select ft.NewFolioNumber as FolioNumber,ft.ProductCode,sum(BalanceUnits) as BalanceUnits,sum(CurrentAmount) as CurrentAmount,sum(ExitFreeUnits) as ExitFreeUnits,sum(ExitFreeCurrentAmount) as ExitFreeCurrentAmount,sum(ProfitLoss) as ProfitLoss
		from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
		where ftu.Ucc in (select UCC from ClientAccount where Id in (select ClientAccountId from ClientTransactionAccount where ClientTransactionId = @ClientTransactionId))
			and BalanceUnits > 0
			and TradeDate <= @TradeDate
			and ft.PurchaseRedemptionType = 'P'
			and IsLockIn = 0
		group by ft.NewFolioNumber,ft.ProductCode
		union
		select ft.NewFolioNumber as FolioNumber,ft.ProductCode,sum(BalanceUnits) as BalanceUnits,sum(CurrentAmount) as CurrentAmount,sum(ExitFreeUnits) as ExitFreeUnits,sum(ExitFreeCurrentAmount) as ExitFreeCurrentAmount,sum(ProfitLoss) as ProfitLoss
		from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
			inner join ClientTransactionNonAccount ctna on ftu.FirstHolderName = ctna.FirstHolderName
				and ftu.SecondHolderName = ctna.SecondHolderName
				and ftu.ThirdHolderName = ctna.ThirdHolderName
				and ftu.GuardianName = ctna.GuardianName
				and ftu.Nominee1Name = ctna.FirstNomineeName
				and ftu.Nominee2Name = ctna.SecondNomineeName
				and ftu.Nominee3Name = ctna.ThirdNomineeName
		where ftu.UCC = ''
			and BalanceUnits > 0
			and TradeDate <= @TradeDate
			and ft.PurchaseRedemptionType = 'P'
			and IsLockIn = 0
			and ctna.ClientTransactionId = @ClientTransactionId
		group by ft.NewFolioNumber,ft.ProductCode
	) f on ctisa.FolioNumber = f.FolioNumber and ctisa.ProductCodeSwitchFrom = f.ProductCode
	inner join (
		select distinct ChannelPartnerCode,SchemeName,ISIN,AMCCode
		from BSEScheme
	) as sf on ctisa.ProductCodeSwitchFrom = sf.ChannelPartnerCode
	where ClientTransactionId = @ClientTransactionId
		and Id = @Id