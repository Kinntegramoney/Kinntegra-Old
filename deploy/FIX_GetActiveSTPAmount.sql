-- FIX-STP-CARD-2026-02: Correct GetActiveSTPAmount to use BSEOrderId instead of BSEFromOrderNo
-- Root cause: BSEFromOrderNo is empty for 260/261 completed STP allocations; the actual BSE
-- STP registration id is stored in BSEOrderId (matched by ClientTransactionCancelSTP.STPRegistrationId).

ALTER PROCEDURE [dbo].[GetActiveSTPAmount]
    @ClientAccountId bigint,
    @TransactionPortfolioTypeId bigint
AS
BEGIN
    SET NOCOUNT ON;

    -- Active STP registration: TradeStatus='Completed' (BSE accepted registration) AND EndDate in future AND not cancelled.
    SELECT ca.UCC,
           cta.BSEOrderId AS BSEOrderId,
           cta.StartDate, cta.EndDate,
           cta.ProductCodeSwitchFrom, sf.ISIN,
           a.ClientAccountId, tm.SchemeCategory, tm.Portfolio,
           cta.Amount AS FundAmount, cta.Installments, sf.SchemeName
    FROM ClientTransaction ct
    INNER JOIN ClientTransactionAccount a ON ct.Id = a.ClientTransactionId
    INNER JOIN ClientTransactionSTPSwitchAllocation cta ON ct.Id = cta.ClientTransactionId
    INNER JOIN ClientAccount ca ON a.ClientAccountId = ca.Id
    INNER JOIN (SELECT DISTINCT ChannelPartnerCode, SchemeName, ISIN FROM BSEScheme) sf ON cta.ProductCodeSwitchFrom = sf.ChannelPartnerCode
    INNER JOIN BSESchemeAmfi ba ON sf.ISIN = ba.ISIN
    INNER JOIN TransactionMaster tm ON ba.SchemeCategory = tm.SchemeCategory
    INNER JOIN TransactionPlan tp ON ct.TransactionPlanId = tp.Id
    WHERE a.ClientAccountId = @ClientAccountId
      AND tp.Code = 'STP'
      AND cta.TradeStatus = 'Completed'
      AND cta.BSEOrderId IS NOT NULL AND cta.BSEOrderId <> '' AND cta.BSEOrderId <> '0'
      AND (cta.EndDate IS NULL OR cta.EndDate >= CAST(GETDATE() AS DATE))
      AND cta.BSEOrderId NOT IN (
          SELECT STPRegistrationId FROM ClientTransactionCancelSTP WHERE TradeStatus IN ('Completed')
      )
      AND tm.Portfolio = (SELECT Name FROM TransactionPortfolioType WHERE Id = @TransactionPortfolioTypeId);
END
