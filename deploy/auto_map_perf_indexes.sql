-- AUTO-MAP-ORPHAN-FOLIOS-PERF-2026-02
-- Supporting indexes for dbo.GetAutoResolvableOrphanFolios / ApplyAutoResolveOrphanFolios.
-- All ONLINE=ON, additive, reversible via DROP INDEX. PAGE compression to keep storage lean.

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_FeedBSEOrderStatus_FolioNumber' AND object_id=OBJECT_ID('dbo.FeedBSEOrderStatus'))
    CREATE NONCLUSTERED INDEX IX_FeedBSEOrderStatus_FolioNumber
        ON dbo.FeedBSEOrderStatus (FolioNumber)
        INCLUDE (ClientCode, SubBrokerCode)
        WITH (ONLINE=ON, DATA_COMPRESSION=PAGE);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_FeedCamsWbr2_folio_no' AND object_id=OBJECT_ID('dbo.FeedCamsWbr2'))
    CREATE NONCLUSTERED INDEX IX_FeedCamsWbr2_folio_no
        ON dbo.FeedCamsWbr2 (folio_no)
        INCLUDE (scanrefno)
        WITH (ONLINE=ON, DATA_COMPRESSION=PAGE);
GO
