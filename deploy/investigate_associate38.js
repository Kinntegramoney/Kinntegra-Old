// Investigate associate 38: state + data required by SaveAssociateBSEFile
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);

  // The associate table itself
  const cols = await pool.request().query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='Associate' ORDER BY ORDINAL_POSITION`);
  console.log('[Associate] cols:', cols.recordset.map(x=>x.COLUMN_NAME).join(', '));
  const a = await pool.request().query(`SELECT * FROM Associate WHERE Id=38`);
  console.log('Associate 38:'); console.dir(a.recordset, { depth: 3 });

  // 1) GetAssociateDownloadByAssociateId — used to fetch NewAssociateCode / EntityName / addresses
  console.log('\n=== GetAssociateDownloadByAssociateId ===');
  const dl = await pool.request().input('AssociateId', msSql.BigInt, 38).execute('GetAssociateDownloadByAssociateId').catch(e => ({ error: e.message }));
  console.dir(dl.recordset || dl, { depth: 3 });

  // 2) GetAssociateEmpanelmentbyAssociateId — used to build empanelment form
  console.log('\n=== GetAssociateEmpanelmentbyAssociateId ===');
  const emp = await pool.request().input('AssociateId', msSql.BigInt, 38).execute('GetAssociateEmpanelmentbyAssociateId').catch(e => ({ error: e.message }));
  console.dir(emp.recordset || emp, { depth: 3 });

  // 3) GetAssociateCommercialsByAssociateId (need at least 3 rows for the [0][1][2] refs)
  console.log('\n=== GetAssociateCommercialsByAssociateId ===');
  const com = await pool.request().input('AssociateId', msSql.BigInt, 38).execute('GetAssociateCommercialsByAssociateId').catch(e => ({ error: e.message }));
  console.log('rows:', (com.recordset||[]).length);
  console.dir(com.recordset || com, { depth: 3 });

  // 4) GetAssociateGeneralInfobyAssociateId
  console.log('\n=== GetAssociateGeneralInfobyAssociateId ===');
  const gi = await pool.request().input('AssociateId', msSql.BigInt, 38).execute('GetAssociateGeneralInfobyAssociateId').catch(e => ({ error: e.message }));
  console.dir(gi.recordset || gi, { depth: 3 });

  // 5) GetAssociateRevision
  console.log('\n=== GetAssociateRevision ===');
  const rev = await pool.request().input('Id', msSql.BigInt, 38).execute('GetAssociateRevision').catch(e => ({ error: e.message }));
  console.dir(rev.recordset || rev, { depth: 3 });

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
