// For each of the 6 real bug mandates, find the correct ClientKycBankId to relink to
const msSql = require('/app/kinntegra-api/node_modules/mssql');
const dbConfig = require('/app/kinntegra-api/app/configs/db.config');
const config = {
  server: dbConfig.SERVER, user: dbConfig.USERNAME, password: dbConfig.PASSWORD, database: dbConfig.DATABASE,
  options: { encrypt: true, trustServerCertificate: false }, requestTimeout: 60000, connectionTimeout: 30000,
};

const bugs = [
  { BSE: '2326588',  BankName:'STATE BANK OF INDIA', Acc:'11031503961',    ClientAcc:375 },
  { BSE: '5932275',  BankName:'INDUSIND BANK',       Acc:'100075708408',   ClientAcc:null }, // find via UCC
  { BSE: '26200024', BankName:'ICICI BANK',          Acc:'001501534873',   ClientAcc:null },
  { BSE: '3956525',  BankName:'KOTAK MAHINDRA BANK', Acc:'5512926442',     ClientAcc:null },
  { BSE: '6537944',  BankName:'BANK OF INDIA',       Acc:'102211100006864',ClientAcc:null },
  { BSE: '6669518',  BankName:'AXIS BANK',           Acc:'913010050281680',ClientAcc:null },
];

function normAcc(s){ return String(s||'').replace(/^0+/, '').replace(/\D/g,''); }

(async () => {
  const pool = await msSql.connect(config);

  for (const b of bugs) {
    // find the current mandate row + client account
    const m = await pool.request()
      .input('bse', msSql.VarChar, b.BSE)
      .query(`
        SELECT m.Id AS MandateRowId, m.ClientAccountId, ca.UCC, ca.ClientId,
               m.ClientKycBankId AS CurrentBankId, kb.BankName AS CurrentBank, kb.AccountNumber AS CurrentAcc
        FROM ClientAccountMandate m
        JOIN ClientAccount ca ON ca.Id=m.ClientAccountId
        LEFT JOIN ClientKycBank kb ON kb.Id=m.ClientKycBankId
        WHERE m.BSEMandateId=@bse
      `);
    if (!m.recordset.length) { console.log(`Mandate ${b.BSE} not found`); continue; }
    const row = m.recordset[0];
    console.log(`\n=== Mandate ${b.BSE} (ClientAccount ${row.ClientAccountId} UCC=${row.UCC} Client=${row.ClientId}) ===`);
    console.log(`  Current DB link: KycBankId=${row.CurrentBankId} ${row.CurrentBank} / ${row.CurrentAcc}`);
    console.log(`  Should be     : ${b.BankName} / ${b.Acc}`);

    // find candidate KycBank rows for this client whose account number matches BSE
    const cand = await pool.request()
      .input('cid', msSql.BigInt, row.ClientId)
      .query(`
        SELECT kb.Id, kb.BankName, kb.AccountNumber, kb.IFSC, kb.ClientKycProfileId,
               (SELECT TOP 1 IsDefault FROM ClientAccountBank WHERE ClientAccountId=${row.ClientAccountId} AND ClientKycBankId=kb.Id) AS IsDefaultOnAcc
        FROM ClientKycBank kb
        JOIN ClientKycProfile p ON p.Id=kb.ClientKycProfileId
        WHERE p.ClientId=@cid
      `);
    const target = cand.recordset.find(r => normAcc(r.AccountNumber) === normAcc(b.Acc));
    if (target) {
      console.log(`  ✔ Target KycBankId=${target.Id} ${target.BankName} / ${target.AccountNumber} (IFSC ${target.IFSC})`);
    } else {
      console.log(`  ✗ No existing KycBank record matches BSE account ${b.Acc}. Client's banks:`);
      console.table(cand.recordset);
    }
  }

  await pool.close();
})().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
