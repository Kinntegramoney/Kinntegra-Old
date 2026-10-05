// Measure SP perf
const sql = require('/app/kinntegra-api/node_modules/mssql');
const cfg = {
  server: 'kinntegra.database.windows.net',
  user: 'kinntegraadmin',
  password: '#29M21a*04m06C#',
  database: 'kinntegra',
  options: { encrypt: true, trustServerCertificate: false },
  requestTimeout: 600000,
  connectionTimeout: 30000,
};
(async () => {
  try {
    await sql.connect(cfg);
    const t0 = Date.now();
    const req = new sql.Request();
    req.timeout = 600000;
    const r = await req.execute('GetAutoResolvableOrphanFolios');
    console.log(`SP returned ${r.recordset.length} rows in ${(Date.now()-t0)/1000}s`);
    if (r.recordset.length) console.log('sample:', r.recordset[0]);
    sql.close();
  } catch (e) { console.error('ERR', e.message); process.exit(1); }
})();
