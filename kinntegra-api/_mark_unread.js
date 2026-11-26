const { ImapFlow } = require('imapflow');

const REF_IDS = ['WBCUM13182890','WBMST10357124','WBTRN31470344','232919620R9','232919544R2'];

(async () => {
  const client = new ImapFlow({
    host: 'imap.gmail.com', port: 993, secure: true,
    auth: { user: 'feeds@kinntegra.co.in', pass: 'uxhi fubi ymvt qmnw' },
    logger: false,
  });
  await client.connect();
  const lock = await client.getMailboxLock('INBOX');
  try {
    for (const ref of REF_IDS) {
      console.log(`\n--- ${ref} ---`);
      const list = await client.search({ subject: ref }, { uid: true });
      console.log(`  matches=${list.length} uids=${list.join(',')}`);
      for (const uid of list) {
        try {
          const msg = await client.fetchOne(uid, { envelope: true, flags: true }, { uid: true });
          const subj = msg && msg.envelope ? msg.envelope.subject : '(no envelope)';
          const flagsArr = msg && msg.flags ? [...msg.flags] : [];
          console.log(`  uid=${uid} subject="${subj}" flags=${flagsArr.join(',')}`);
          // Always try to remove \Seen; no-op if already unseen
          const ok = await client.messageFlagsRemove(uid, ['\\Seen'], { uid: true });
          console.log(`    -> \\Seen remove ok=${ok}`);
        } catch (e) {
          console.log(`  uid=${uid} ERR ${e.message}`);
        }
      }
    }
  } finally {
    lock.release();
    await client.logout();
  }
  console.log('\nDone.');
})().catch(e => { console.error('TOP ERR', e.message); process.exit(1); });
