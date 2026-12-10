CREATE procedure [dbo].[GetClientTransactionIntraSwitchAllocationFeed]
	@ClientTransactionId bigint,
	@TradeDate date
as
	select Id,ClientTransactionId,ProductCodeSwitchFrom,ctisa.FolioNumber,AllocationType,ProductCodeSwitchTo,CurrentAmount as AvailableAmount,BalanceUnits as AvailableUnits,
		Amount,Units,ProfitLoss as CapitalGain,f.ExitFreeUnits,ExitFreeCurrentAmount as ExitFreeAmount,f.ExitLoadUnits,f.ExitLoadCurrentAmount,isnull(tf.TaxFreeUnits,0) as TaxFreeUnits,isnull(tf.TaxFreeAmount,0) as TaxFreeAmount,
		BSETradeOn,BSEURN,BSEOrderId,BSEResponse,BSEOrderStatus,TradeStatus,ctisa.SchemeType,
		sf.SchemeName as ProductCodeSwitchFromSchemeName,sf.ISIN as ProductCodeSwitchFromISIN,sf.AMCCode
	from ClientTransactionIntraSwitchAllocation ctisa inner join (
		select ft.NewFolioNumber as FolioNumber,ft.ProductCode,sum(BalanceUnits) as BalanceUnits,sum(CurrentAmount) as CurrentAmount,
			sum(ExitFreeUnits) as ExitFreeUnits,sum(ExitFreeCurrentAmount) as ExitFreeCurrentAmount,sum(ProfitLoss) as ProfitLoss,
			sum(ExitLoadUnits) as ExitLoadUnits,sum(ExitLoadCurrentAmount) as ExitLoadCurrentAmount
		from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
		where ftu.Ucc in (select UCC from ClientAccount where Id in (select ClientAccountId from ClientTransactionAccount where ClientTransactionId = @ClientTransactionId))
			and BalanceUnits > 0
			and TradeDate <= @TradeDate
			and ft.PurchaseRedemptionType = 'P'
			and IsLockIn = 0
		group by ft.NewFolioNumber,ft.ProductCode
		union
		select ft.NewFolioNumber as FolioNumber,ft.ProductCode,sum(BalanceUnits) as BalanceUnits,sum(CurrentAmount) as CurrentAmount,
			sum(ExitFreeUnits) as ExitFreeUnits,sum(ExitFreeCurrentAmount) as ExitFreeCurrentAmount,sum(ProfitLoss) as ProfitLoss,
			sum(ExitLoadUnits) as ExitLoadUnits,sum(ExitLoadCurrentAmount) as ExitLoadCurrentAmount
		from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode	
			inner join ClientTransactionNonAccount ctna on ftu.FirstHolderName = ctna.FirstHolderName
				and ftu.SecondHolderName = ctna.SecondHolderName
				and ftu.ThirdHolderName = ctna.ThirdHolderName
				and ftu.GuardianName = ctna.GuardianName
				and ftu.Nominee1Name = ctna.FirstNomineeName
				and ftu.Nominee2Name = ctna.SecondNomineeName
				and ftu.Nominee3Name = ctna.ThirdNomineeName
		where ftu.Ucc = ''
			and BalanceUnits > 0
			and TradeDate <= @TradeDate
			and ft.PurchaseRedemptionType = 'P'
			and IsLockIn = 0
			and ctna.ClientTransactionId = @ClientTransactionId
		group by ft.NewFolioNumber,ft.ProductCode
		union
		select fdh.NewFolioNumber as FolioNumber,fdh.ProductCode,sum(fdh.Units) as BalanceUnits,sum(fdh.AUM) as CurrentAmount,
			sum(fdh.Units) as ExitFreeUnits,sum(fdh.AUM) as ExitFreeCurrentAmount,0 as ProfitLoss,
			0 as ExitLoadUnits,0 as ExitLoadCurrentAmount
		from FeedDailyHolding fdh
		where fdh.Ucc in (select UCC from ClientAccount where Id in (select ClientAccountId from ClientTransactionAccount where ClientTransactionId = @ClientTransactionId))
			and fdh.Units > 0
			and fdh.AssetDate = (select max(AssetDate) from FeedDailyHolding x where x.Ucc=fdh.Ucc and x.NewFolioNumber=fdh.NewFolioNumber and x.ProductCode=fdh.ProductCode)
			and not exists (select 1 from FeedTransactions ft2 where ft2.NewFolioNumber=fdh.NewFolioNumber and ft2.ProductCode=fdh.ProductCode and ft2.BalanceUnits>0 and ft2.PurchaseRedemptionType='P' and ft2.TradeDate<=@TradeDate and ft2.IsLockIn=0)
		group by fdh.NewFolioNumber,fdh.ProductCode
	) f on ctisa.FolioNumber = f.FolioNumber and ctisa.ProductCodeSwitchFrom = f.ProductCode
	inner join (
		select distinct ChannelPartnerCode,SchemeName,ISIN,AMCCode
		from BSEScheme
	) as sf on ctisa.ProductCodeSwitchFrom = sf.ChannelPartnerCode
	left join (
		select NewFolioNumber as FolioNumber,ProductCode,sum(TaxFreeUnits) as TaxFreeUnits, sum(TaxFreeAmount) as TaxFreeAmount
		from ClientTransactionSellTaxFreeAllocation
		where ClientTransactionId = @ClientTransactionId
		group by NewFolioNumber,ProductCode
	) as tf on ctisa.FolioNumber = tf.FolioNumber and ctisa.ProductCodeSwitchFrom = tf.ProductCode
	where ClientTransactionId = @ClientTransactionId