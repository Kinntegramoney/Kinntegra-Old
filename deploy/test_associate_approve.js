// Test the associate approval flow end-to-end via API using ValidateAssociate → SaveAssociateBSEFile
const crypto = require('crypto');
const CryptoJS = require('/app/kinntegra-api/node_modules/crypto-js');
const Buffer = require('buffer').Buffer;

const paramKey = '!29D26m#91k90T*';
const md5Key = CryptoJS.MD5(CryptoJS.enc.Utf8.parse(paramKey));
const opts = { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 };

function paramEncrypt(plain) {
  const enc = CryptoJS.TripleDES.encrypt(CryptoJS.enc.Utf8.parse(String(plain)), md5Key, opts);
  return Buffer.from(enc.toString(), 'utf8').toString('hex');
}
function paramDecrypt(hex) {
  return CryptoJS.enc.Utf8.stringify(
    CryptoJS.TripleDES.decrypt(Buffer.from(hex, 'hex').toString('utf8'), md5Key, opts)
  );
}

const API = 'https://api.kinntegra.co.in';
const encAssociateId = '3139444362537a51476e633d'; // 38
console.log('Associate id decrypted:', paramDecrypt(encAssociateId));

(async () => {
  // Step 1: validate associate → get session token
  const val = await fetch(`${API}/api/appuser/validateassociate`, {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ AssociateId: encAssociateId }),
  }).then(r => r.json());
  console.log('\nValidateAssociate:', JSON.stringify(val, null, 2).slice(0, 400));
  if (!val.Status) { console.error('Cannot get token'); return; }
  const token = val.Data.Token;

  // Step 2: get an active TermsCondition id
  // Assume Id=1 is valid; if you want dynamic, we could fetch, but let's just try
  const termsList = await fetch(`${API}/api/associatetermsconditions/getlist`, {
    headers: { 'x-access-token': token }
  }).then(r => r.json()).catch(e => ({ Status: false, err: e.message }));
  console.log('TermsList (top 3):', JSON.stringify((termsList.Data || []).slice(0,3), null, 2));

  const termId = (termsList.Data && termsList.Data[0] && termsList.Data[0].Id) || paramEncrypt('1');

  // Step 3: call saveassociatebsefile
  const body = { TermId: termId, AssociateId: encAssociateId, IsSelfVerified: true };
  console.log('\nPOST /api/associate/saveassociatebsefile payload:', body);
  const t0 = Date.now();
  const res = await fetch(`${API}/api/associate/saveassociatebsefile`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-access-token': token },
    body: JSON.stringify(body),
  });
  const txt = await res.text();
  console.log(`Status: ${res.status}  time=${Date.now()-t0}ms`);
  console.log('Body:', txt.slice(0, 500));
})();
