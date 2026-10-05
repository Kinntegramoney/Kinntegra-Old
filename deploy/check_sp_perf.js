// Check row counts, existing indexes, and SP execution time
const sql = require('/app/kinntegra-api/node_modules/mssql');
const cfg = {
  server: 'kinntegra.database.windows.net',
  user: 'kinntegraadmin',
  password: '#29M21a*04m06C#',
  database: 'kinntegra',
  options: { encrypt: true, trustServerCertificate: false },
  requestTimeout: 300000,
  connectionTimeout: 30000,
};

(async () => {
  try {
    await sql.connect(cfg);

    const rowcounts = await sql.query(`
      SELECT
        (SELECT COUNT(*) FROM FeedTransactionUccFolio WHERE Ucc='') AS OrphanFolios,
        (SELECT COUNT(*) FROM FeedTransactionUccFolio) AS TotalFolios,
        (SELECT COUNT(*) FROM FeedBSEOrderStatus) AS BseRows,
        (SELECT COUNT(*) FROM FeedCamsWbr2) AS CamsRows,
        (SELECT COUNT(*) FROM ClientTransactionAllocation) AS CtaRows
    `);
    console.log('ROWCOUNTS', JSON.stringify(rowcounts.recordset[0]));

    const idx = await sql.query(`
      SELECT t.name AS TableName, i.name AS IndexName,
             STRING_AGG(c.name, ',') WITHIN GROUP (ORDER BY ic.key_ordinal) AS KeyCols
      FROM sys.indexes i
      JOIN sys.tables t ON t.object_id = i.object_id
      JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0
      JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
      WHERE t.name IN ('FeedTransactionUccFolio','FeedBSEOrderStatus','FeedCamsWbr2','ClientTransactionAllocation')
      GROUP BY t.name, i.name
      ORDER BY t.name, i.name
    `);
    console.log('INDEXES');
    idx.recordset.forEach(r => console.log('  ', r.TableName, '|', r.IndexName, '|', r.KeyCols));

    sql.close();
  } catch (e) { console.error('ERR', e); process.exit(1); }
})();
