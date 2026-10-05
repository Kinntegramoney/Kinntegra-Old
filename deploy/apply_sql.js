// Apply perf indexes + rewrite SP + time it
const sql = require('/app/kinntegra-api/node_modules/mssql');
const fs = require('fs');
const cfg = {
  server: 'kinntegra.database.windows.net',
  user: 'kinntegraadmin',
  password: '#29M21a*04m06C#',
  database: 'kinntegra',
  options: { encrypt: true, trustServerCertificate: false },
  requestTimeout: 600000,
  connectionTimeout: 30000,
};

async function runBatch(file) {
  const script = fs.readFileSync(file, 'utf8');
  const batches = script.split(/^\s*GO\s*$/im).map(b => b.trim()).filter(Boolean);
  for (const b of batches) {
    console.log('--- BATCH ---');
    console.log(b.slice(0,200));
    const r = await sql.query(b);
    console.log('  OK');
  }
}

(async () => {
  try {
    await sql.connect(cfg);

    const file = process.argv[2];
    const t0 = Date.now();
    await runBatch(file);
    console.log(`Applied ${file} in ${(Date.now()-t0)/1000}s`);

    sql.close();
  } catch (e) { console.error('ERR', e.message || e); process.exit(1); }
})();
