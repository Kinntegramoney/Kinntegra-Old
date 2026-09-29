// Test SendSelfNotificationSupervisor separately
const CryptoJS = require('/app/kinntegra-api/node_modules/crypto-js');
const Buffer = require('buffer').Buffer;

const paramKey = '!29D26m#91k90T*';
const md5Key = CryptoJS.MD5(CryptoJS.enc.Utf8.parse(paramKey));
const opts = { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 };

const API = 'https://api.kinntegra.co.in';
const encAssociateId = '3139444362537a51476e633d';

(async () => {
  const val = await fetch(`${API}/api/appuser/validateassociate`, {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ AssociateId: encAssociateId }),
  }).then(r => r.json());
  const token = val.Data.Token;

  const t0 = Date.now();
  const res = await fetch(`${API}/api/associate/sendselfnotificationsupervisor`, {
    method: 'POST', headers: { 'Content-Type':'application/json', 'x-access-token': token },
    body: JSON.stringify({ AssociateId: encAssociateId })
  });
  const txt = await res.text();
  console.log(`SendSelfNotificationSupervisor status=${res.status} time=${Date.now()-t0}ms body=${txt.slice(0, 300)}`);
})();
