CREATE procedure [dbo].[GetSTPSwitchNonRecommendedSchemes]
	@UCC varchar(50),
	@FirstHolderName varchar(250),
	@SecondHolderName varchar(250),
	@ThirdHolderName varchar(250),
	@GuardianName varchar(250),
	@Nominee1Name varchar(250),
	@Nominee2Name varchar(250),
	@Nominee3Name varchar(250),
	@TradeDate date
as
	if(@UCC != '')begin
		select distinct ft.NewFolioNumber as FolioNumber,s.SchemeName,ft.ProductCode
		from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
			inner join (
				select distinct ChannelPartnerCode,ISIN,SchemeName
				from BSEScheme
				--where STPFlag = 'Y'
			) s on ft.ProductCode = s.ChannelPartnerCode
			inner join (
				select distinct BSESchemeCode,ISIN
				from BSESTPScheme
				where ASTPRegOut = 'Y'
			) bt on s.ISIN = bt.ISIN
		where ft.ProductCode not in (		
				select distinct ChannelPartnerCode
				from TransactionPortfolio tp inner join (
					select max(WefDate) as WefDate,TransactionPortfolioTypeId
					from TransactionPortfolio
					group by TransactionPortfolioTypeId
				) ltp on tp.WefDate = ltp.WefDate and tp.TransactionPortfolioTypeId = ltp.TransactionPortfolioTypeId
				inner join TransactionPortfolioSchemes tps on tp.Id = tps.TransactionPortfolioId
				inner join BSEScheme b on tps.BSESchemeId = b.Id)
			and UCC = @UCC
			and BalanceUnits > 0
			and TradeDate <= @TradeDate
			and PurchaseRedemptionType = 'P'
			and IsLockIn = 0
			and ft.NewFolioNumber+'_'+ft.ProductCode not in (
				select ftu.NewFolioNumber+'_'+ftu.ProductCode
				from ClientTransactionSTPSwitchAllocation stp inner join FeedTransactionUccFolioView ftu on stp.FolioNumber = ftu.NewFolioNumber and stp.ProductCodeSwitchFrom = ftu.ProductCode
				where Id not in (
					select ClientTransactionSTPSwitchAllocationId
					from ClientTransactionCancelSTP
					where TradeStatus = 'Completed'
				)
				and TradeStatus = 'Completed'
				and ftu.UCC = @UCC
				and EndDate > @TradeDate
			)
		order by SchemeName
	end
	else begin
		select distinct ft.NewFolioNumber as FolioNumber,s.SchemeName,ft.ProductCode
		from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
			inner join (
				select distinct ChannelPartnerCode,ISIN,SchemeName
				from BSEScheme
				--where STPFlag = 'Y'
			) s on ft.ProductCode = s.ChannelPartnerCode
			inner join (
				select distinct BSESchemeCode,ISIN
				from BSESTPScheme
				where ASTPRegOut = 'Y'
			) bt on s.ISIN = bt.ISIN
		where ft.ProductCode not in (		
				select distinct ChannelPartnerCode
				from TransactionPortfolio tp inner join (
					select max(WefDate) as WefDate,TransactionPortfolioTypeId
					from TransactionPortfolio
					group by TransactionPortfolioTypeId
				) ltp on tp.WefDate = ltp.WefDate and tp.TransactionPortfolioTypeId = ltp.TransactionPortfolioTypeId
				inner join TransactionPortfolioSchemes tps on tp.Id = tps.TransactionPortfolioId
				inner join BSEScheme b on tps.BSESchemeId = b.Id)
			and UCC = ''
			and ftu.FirstHolderName = @FirstHolderName
			and ftu.SecondHolderName = @SecondHolderName
			and ftu.ThirdHolderName = @ThirdHolderName
			and ftu.GuardianName = @GuardianName
			and ftu.Nominee1Name = @Nominee1Name
			and ftu.Nominee2Name = @Nominee2Name
			and ftu.Nominee3Name = @Nominee3Name
			and BalanceUnits > 0
			and TradeDate <= @TradeDate
			and PurchaseRedemptionType = 'P'
			and IsLockIn = 0
			and ft.NewFolioNumber+'_'+ft.ProductCode not in (
				select ftu.NewFolioNumber+'_'+ftu.ProductCode
				from ClientTransactionSTPSwitchAllocation stp inner join FeedTransactionUccFolioView ftu on stp.FolioNumber = ftu.NewFolioNumber and stp.ProductCodeSwitchFrom = ftu.ProductCode
				where Id not in (
					select ClientTransactionSTPSwitchAllocationId
					from ClientTransactionCancelSTP
					where TradeStatus = 'Completed'
				)
				and TradeStatus = 'Completed'
				and ftu.UCC = ''
				and ftu.FirstHolderName = @FirstHolderName
				and ftu.SecondHolderName = @SecondHolderName
				and ftu.ThirdHolderName = @ThirdHolderName
				and ftu.GuardianName = @GuardianName
				and ftu.Nominee1Name = @Nominee1Name
				and ftu.Nominee2Name = @Nominee2Name
				and ftu.Nominee3Name = @Nominee3Name
				and EndDate > @TradeDate
			)
		order by SchemeName
	end