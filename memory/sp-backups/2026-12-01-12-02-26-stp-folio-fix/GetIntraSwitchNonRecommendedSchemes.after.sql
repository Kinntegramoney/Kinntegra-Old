CREATE procedure [dbo].[GetIntraSwitchNonRecommendedSchemes]
	@UCC varchar(50),
	@FirstHolderName varchar(250),
	@SecondHolderName varchar(250),
	@ThirdHolderName varchar(250),
	@GuardianName varchar(250),
	@Nominee1Name varchar(250),
	@Nominee2Name varchar(250),
	@Nominee3Name varchar(250),
	@TradeDate date,
	@SwitchBy varchar(5)
as
	if(@UCC != '')begin
		if(@SwitchBy = 'EF')begin
			select distinct ft.NewFolioNumber as FolioNumber,s.SchemeName,ft.ProductCode
			from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
				inner join (
					select distinct ChannelPartnerCode,ISIN,SchemeName
					from BSEScheme
				) s on ft.ProductCode = s.ChannelPartnerCode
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
				and ExitFreeUnits > 0
				and TradeDate <= @TradeDate
				and PurchaseRedemptionType = 'P'
				and IsLockIn = 0
			union
            select distinct fdh.NewFolioNumber as FolioNumber, s.SchemeName, fdh.ProductCode
            from FeedDailyHolding fdh inner join (
            select distinct ChannelPartnerCode,ISIN,SchemeName
            from BSEScheme
        ) s on fdh.ProductCode = s.ChannelPartnerCode
            where fdh.Ucc = @UCC
                and fdh.Units > 0
                and fdh.AssetDate = (select max(AssetDate) from FeedDailyHolding x where x.Ucc = fdh.Ucc and x.NewFolioNumber = fdh.NewFolioNumber and x.ProductCode = fdh.ProductCode)
                and not exists (
                    select 1 from FeedTransactions ft2
                    where ft2.NewFolioNumber = fdh.NewFolioNumber
                        and ft2.ProductCode = fdh.ProductCode
                        and ft2.IsLockIn = 1
                        and ft2.BalanceUnits > 0)
                and fdh.ProductCode not in (
                select distinct ChannelPartnerCode
                from TransactionPortfolio tp inner join (
                        select max(WefDate) as WefDate,TransactionPortfolioTypeId
                        from TransactionPortfolio
                        group by TransactionPortfolioTypeId
                    ) ltp on tp.WefDate = ltp.WefDate and tp.TransactionPortfolioTypeId = ltp.TransactionPortfolioTypeId
                    inner join TransactionPortfolioSchemes tps on tp.Id = tps.TransactionPortfolioId
                    inner join BSEScheme b on tps.BSESchemeId = b.Id)
            
            order by s.SchemeName
		end
		else begin
			select distinct ft.NewFolioNumber as FolioNumber,s.SchemeName,ft.ProductCode
			from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
				inner join (
					select distinct ChannelPartnerCode,ISIN,SchemeName
					from BSEScheme
				) s on ft.ProductCode = s.ChannelPartnerCode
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
			union
            select distinct fdh.NewFolioNumber as FolioNumber, s.SchemeName, fdh.ProductCode
            from FeedDailyHolding fdh inner join (
            select distinct ChannelPartnerCode,ISIN,SchemeName
            from BSEScheme
        ) s on fdh.ProductCode = s.ChannelPartnerCode
            where fdh.Ucc = @UCC
                and fdh.Units > 0
                and fdh.AssetDate = (select max(AssetDate) from FeedDailyHolding x where x.Ucc = fdh.Ucc and x.NewFolioNumber = fdh.NewFolioNumber and x.ProductCode = fdh.ProductCode)
                and not exists (
                    select 1 from FeedTransactions ft2
                    where ft2.NewFolioNumber = fdh.NewFolioNumber
                        and ft2.ProductCode = fdh.ProductCode
                        and ft2.IsLockIn = 1
                        and ft2.BalanceUnits > 0)
                and fdh.ProductCode not in (
                select distinct ChannelPartnerCode
                from TransactionPortfolio tp inner join (
                        select max(WefDate) as WefDate,TransactionPortfolioTypeId
                        from TransactionPortfolio
                        group by TransactionPortfolioTypeId
                    ) ltp on tp.WefDate = ltp.WefDate and tp.TransactionPortfolioTypeId = ltp.TransactionPortfolioTypeId
                    inner join TransactionPortfolioSchemes tps on tp.Id = tps.TransactionPortfolioId
                    inner join BSEScheme b on tps.BSESchemeId = b.Id)
            
            order by s.SchemeName
		end
	end
	else begin
		if(@SwitchBy = 'EF')begin
			select distinct ft.NewFolioNumber as FolioNumber,s.SchemeName,ft.ProductCode
			from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
				inner join (
					select distinct ChannelPartnerCode,ISIN,SchemeName
					from BSEScheme
				) s on ft.ProductCode = s.ChannelPartnerCode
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
				and ExitFreeUnits > 0
				and TradeDate <= @TradeDate
				and PurchaseRedemptionType = 'P'
				and IsLockIn = 0
			order by SchemeName
		end
		else begin
			select distinct ft.NewFolioNumber as FolioNumber,s.SchemeName,ft.ProductCode
			from FeedTransactions ft inner join FeedTransactionUccFolioView ftu on ft.NewFolioNumber = ftu.NewFolioNumber and ft.ProductCode = ftu.ProductCode
				inner join (
					select distinct ChannelPartnerCode,ISIN,SchemeName
					from BSEScheme
				) s on ft.ProductCode = s.ChannelPartnerCode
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
			order by SchemeName
		end
	end