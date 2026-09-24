// Step 3: full investigation
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');

const config = {
  server: dbConfig.SERVER,
  user: dbConfig.USERNAME,
  password: dbConfig.PASSWORD,
  database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false, enableArithAbort: true },
  requestTimeout: 60000,
  connectionTimeout: 30000,
};

(async () => {
  const pool = await msSql.connect(config);
  console.log('Connected.');

  // 1) Lead: Kanwaljit Kohli
  const leads = await pool.request().query(`
    SELECT TOP 20 l.Id AS LeadId, l.FirstName, l.LastName, c.Id AS ClientId, c.FamilyName
    FROM Lead l LEFT JOIN Client c ON c.LeadId = l.Id
    WHERE l.FirstName LIKE '%Kanwaljit%' OR l.LastName LIKE '%Kohli%'
  `);
  console.log('=== Lead matches ==='); console.table(leads.recordset);

  if (!leads.recordset.length) { await pool.close(); return; }

  const clientIds = leads.recordset.filter(r => r.ClientId).map(r => r.ClientId).join(',') || '0';

  const accs = await pool.request().query(`
    SELECT Id, ClientId, UCC FROM ClientAccount WHERE ClientId IN (${clientIds})
  `);
  console.log('=== Client Accounts ==='); console.table(accs.recordset);

  // 2) Print SPs
  for (const sp of ['GetActiveSTPAmount','GetActiveSWPAmount','GetActiveSIPAmount']) {
    const def = await pool.request().query(`SELECT OBJECT_DEFINITION(OBJECT_ID('${sp}')) AS Def`);
    console.log(`\n=== ${sp} ===`);
    console.log(def.recordset[0].Def || '(not found)');
  }

  // 3) For each account list active STP registrations
  for (const acc of accs.recordset) {
    console.log(`\n=== ClientTransactions (STP-related) for ClientAccountId=${acc.Id} UCC=${acc.UCC} ===`);
    const ct = await pool.request().input('CAId', msSql.BigInt, acc.Id).query(`
      SELECT TOP 50 ct.Id, ct.TransactionDate, ct.TradeStatus, ct.STPType, tp.Code AS PlanCode, tt.Code AS TypeCode
      FROM ClientTransaction ct
      JOIN ClientTransactionAccount cta ON cta.ClientTransactionId = ct.Id
      JOIN TransactionPlan tp ON tp.Id = ct.TransactionPlanId
      JOIN TransactionType tt ON tt.Id = ct.TransactionTypeId
      WHERE cta.ClientAccountId = @CAId AND tp.Code IN ('STP','SWP')
      ORDER BY ct.Id DESC
    `).catch(async () => {
      // Alt: maybe ClientTransaction has ClientAccountId directly
      return pool.request().input('CAId', msSql.BigInt, acc.Id).query(`
        SELECT TOP 50 * FROM ClientTransaction WHERE ClientAccountId=@CAId
      `);
    });
    console.table(ct.recordset);

    // Show STP alloc rows
    const stp = await pool.request().input('CAId', msSql.BigInt, acc.Id).query(`
      SELECT TOP 50 sa.Id, sa.ClientTransactionId, sa.FolioNumber, sa.Amount, sa.Installments, sa.StartDate, sa.EndDate, sa.TradeStatus,
             ct.TradeStatus AS CT_TradeStatus
      FROM ClientTransactionSTPSwitchAllocation sa
      JOIN ClientTransaction ct ON ct.Id = sa.ClientTransactionId
      JOIN ClientTransactionAccount cta ON cta.ClientTransactionId = ct.Id
      WHERE cta.ClientAccountId = @CAId
      ORDER BY sa.Id DESC
    `);
    console.log('=== STP allocs ==='); console.table(stp.recordset);
  }

  // 4) Execute SP for portfolio types
  const ptypes = await pool.request().query(`SELECT Id, Code, Name FROM TransactionPortfolioType WHERE Code <> 'A'`);
  for (const acc of accs.recordset) {
    for (const p of ptypes.recordset) {
      try {
        const r = await pool.request()
          .input('TransactionPortfolioTypeId', msSql.BigInt, p.Id)
          .input('ClientAccountId', msSql.BigInt, acc.Id)
          .execute('GetActiveSTPAmount');
        const total = r.recordset.reduce((s, x) => s + Number(x.FundAmount || 0), 0);
        console.log(`Acc=${acc.Id} STP ${p.Code}/${p.Name}: rows=${r.recordset.length}, total=${total}`);
      } catch (e) {
        console.log(`Acc=${acc.Id} STP ${p.Code}: ERROR`, e.message);
      }
    }
  }

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
