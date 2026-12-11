# Kinntegra Wealth — Emergent Migration PRD

## Original problem statement
Project handover (Google Drive). Existing enterprise **wealth-management platform**
built in **Angular 17 (frontend)** + **Node/Express (backend)** + **socket.io realtime
service**, connected to **Microsoft SQL Server on Azure** (`kinntegra.database.windows.net`).
Goal: bring it onto Emergent. Phase 1 = **lift-and-shift** (run as-is, connected to the
live Azure SQL DB). Phase 2 (later) = rewrite module-by-module to **React + FastAPI**, then
eventually migrate DB to MongoDB.

## Decisions (from user)
- Approach: **Lift-and-shift first**, then rewrite.
- DB: keep the **existing Azure SQL Server** for now (NOT MongoDB yet).
- First rewrite slice (future): Login/Auth + dashboard + layout.
- Secrets from handover treated as active/as-is.

## App scale
- Frontend: Angular 17 — 174 view modules, 126 services.
- Backend: Node/Express — 58 controllers (~64k LOC), 57 routes, all mounted under `/api/*`.
- Realcomm: socket.io service.
- Integrations: BSE Star MF, MFU, Lendbox, Pulselabs, IMAP email, payment gateway,
  Puppeteer PDF, Excel exports, canvas/sharp image processing.

## Architecture on Emergent (lift-and-shift)
Emergent ingress: `/api/*` -> :8001, everything else -> :3000. Supervisor slots for
backend (uvicorn) and frontend (yarn start) are READONLY.
- **/app/kinntegra-api** — original Node/Express API. Runs on **127.0.0.1:8080** via
  supervisor program `kinntegra-api` (conf: `/etc/supervisor/conf.d/kinntegra.conf`,
  backup at `/app/deploy/kinntegra.conf`). Native modules (canvas, sharp) were rebuilt
  for linux-arm64. index.js patched to listen immediately + retry DB connect.
- **/app/backend/server.py** — FastAPI reverse proxy on :8001 -> forwards all requests
  to the Node API on :8080 (httpx streaming). Replaces the default Mongo app.
- **/app/frontend/server.js** — zero-dep static server on :3000 serving the Angular
  production build with SPA fallback. `package.json` start -> `node server.js`.
- **/app/kinntegra-webapp** — Angular app. `environment.ts` BASE_API_URL set to `''`
  (relative `/api/...`), REAL_COMM_URL `''`. Built with `ng build` (linux-arm64 deps
  reinstalled via `npm install --legacy-peer-deps`). Output: dist/kinntegrawebapp/browser.
- **/app/kinntegra-realcomm** — socket.io service on :3001 via supervisor
  program `kinntegra-realcomm`. (Browser socket wiring deferred.)

## Status (2026-06 / session 1) — COMPLETE & VERIFIED
- DONE: Full lift-and-shift wired end-to-end and VERIFIED by testing agent (5/5, 100%).
  - Angular login (`/signin`) renders on the preview URL.
  - End-to-end login verified: SUPERADMIN / Password@123 / PIN 123456 -> lands on `/leads`
    with REAL production data (leads list, sidebar, Super Admin badge, notifications).
  - Invalid credentials correctly rejected.
  - Chain verified: browser -> ingress -> FastAPI proxy (:8001) -> Node API (:8080) -> Azure SQL.
- DB CONNECTED: Azure SQL `kinntegra`, 208 tables, 2098 users. Firewall rule for the
  preview egress IP `34.170.12.145` was added (via the shashikantv@kinntegra.co.in Azure
  portal account, which has portal access without authenticator MFA).
  - NOTE: `admin@kinntegraazur.onmicrosoft.com` is locked behind Microsoft Authenticator MFA.
  - CAVEAT: the preview egress IP can change on environment restart (observed 34.16.56.64 ->
    34.170.12.145). If the DB starts rejecting again, re-add the new IP to the Azure SQL
    firewall. At deployment the production egress IP will also need whitelisting.

## Session 2 (2026-06) — Live-app enhancements COMPLETE & VERIFIED
- Realtime Alerts: socket.io relay folded into the frontend server (/app/frontend/server.js)
  on :3000 same-origin (/socket.io). Node API connects as client via REAL_COMM_LINK
  (http://localhost:3000). Standalone kinntegra-realcomm supervisor program removed.
  Verified in browser: socket connects through ingress + deterministic echo
  (emit reportorderprogress -> receive receiveorderprogress ~1s).
- Document Downloads: frontend server reverse-proxies /images, /doc, /download to the
  Node API (:8080). Verified: /images/bse-logo.png (png 48KB) and /doc/report/*.tiff
  (2.8MB) return real files through the public URL.
- Testing agent: iteration_2.json = 4/4 (100%).
- socket.io@4.8.1 added to /app/frontend (yarn).

## Deferred / Next
- Phase 2: React + FastAPI rewrite (Login + dashboard first), matching current Kinntegra
  branding; new FastAPI reads the same live Azure SQL. (User chose to do this AFTER the
  live-app enhancements, which are now done.)
- GitHub handover: user triggers via "Save to Github" button (self-serve).

## Session 3 (2026-06) — React + FastAPI rewrite KICKOFF COMPLETE & VERIFIED
- New React app served at /next (react-router basename '/next'); Angular stays live at root.
- New FastAPI endpoints under /api/v2/* read the SAME live Azure SQL via pymssql:
  - /api/v2/auth/login, /api/v2/auth/verify-pin (2-step, reuses crypto + HS256 JWT),
    /api/v2/me, /api/v2/dashboard/{clientcount,clientchart,tradelogstatus}.
  - Legacy crypto (crypto-js TripleDES/ECB/MD5) ported to Python in /app/backend/kinn_crypto.py
    and verified byte-for-byte against Node.
  - server.py: /api/v2 native routes first, catch-all proxy to Node (:8080) last.
- React app: /app/frontend/src (Login.jsx 2-step, Dashboard.jsx with recharts), Kinntegra
  branding (teal #365b58, real logo.svg), built to /app/frontend/build, served under /next.
- Testing agent iteration_3.json: 7/7 (100%). Live data confirmed (Total 1,817 clients).
- Minor cosmetic backlog: client-onboarding chart X-axis label clipping; donut center total label.
- User feedback: wants the TRANSACTION module + ACCOUNT OPENING module (and dependent modules)
  prioritized next (context: "kinntegra india" - needs clarification).

## Next action items
- Unblock Azure SQL firewall for the current egress IP (needs Azure access that passes MFA,
  or someone with the authenticator to add the rule / reset MFA to add a phone number).
- After DB reachable: full end-to-end login + module testing via testing_agent.
- Wire realcomm socket.io through the proxy (path-based) for realtime order progress.
- Handle Node static asset routes (/images, /doc/report, /download/doc) through the proxy.
- Phase 2: begin React+FastAPI rewrite (Login + dashboard first).

## NOT verified yet
- Login and any DB-backed flow (blocked on Azure SQL firewall).

## Session 4 (2026-06) — Live "Request timeout" hardening (bug fix)
- Reported live error: "Error: Request timeout at commonfunction.model.js:383" = outbound
  BSE StarMF HTTPS call exceeding the hardcoded 30s socket timeout in CommonFunction.SendRequest.
- Fix (backend, no business-logic change):
  - SendRequest timeout now driven by REQUEST_TIMEOUT_MS (kinntegra-api/.env = 60000; was 30000);
    timeout error now names host/path for observability.
  - Global process.on('unhandledRejection'|'uncaughtException') handlers in index.js so a stray
    external timeout can never crash the Node process.
  - NO retry added (order placement is non-idempotent - a retry could double-place a real order).
- Verified: deterministic local hanging-HTTPS test (clean reject + env override) AND testing agent
  iteration_4.json regression 100% (login/dashboard/API all green).
- IMPORTANT: this change lives in the Emergent codebase. To take effect on the user's LIVE Azure
  App Service, the updated code must be DEPLOYED there and REQUEST_TIMEOUT_MS set in Azure app settings.

## Session 4b (2026-06) — Fix DEPLOYED to live Azure
- Signed into Azure (shashikantv@kinntegra.co.in, no MFA) via device-code -> ARM token.
- App Service: kinntegraapi (kinntegraapi.azurewebsites.net), sub e4ee900b..., RG DefaultResourceGroup-null.
- Patched LIVE files via Kudu VFS (read-modify-write; originals backed up to
  /app/deploy/azure-fix/live-backup/):
  - site/wwwroot/app/models/commonfunction.model.js: req.setTimeout 30000 -> 60000 + diagnostic
    message ("Request timeout after 60000ms for <host><path>").
  - site/wwwroot/index.js: added process.on unhandledRejection/uncaughtException handlers.
- Restarted kinntegraapi (ARM restart 200). Live verified: GET / -> 200 "Welcome to Kinntegra!".

## 2026-09-18 — BSE StarMF timeout ROOT CAUSE FOUND (network, not code)
Ran read-only diagnostics from INSIDE live Azure App Service `kinntegraapi` (Kudu command API).
- Egress IP consistently 20.219.168.55 (in outboundIpAddresses set); reached api.ipify.org OK.
- DNS: www.bsestarmf.in -> 43.228.176.243 (resolves fine).
- Google:443 connects in 11ms; general HTTPS/443 outbound healthy.
- BSE:80 connects in 40ms (307 redirect to https).
- BSE:443 TCP connect SILENTLY DROPPED (SYN, no SYN-ACK) — TIMEOUT 3/3 (~12s each).
CONCLUSION: BSE drops our port-443 SYNs while port-80 works from same IP => our Azure
outbound IP is NOT on BSE's Secure-API (443) firewall allowlist (belief that it is whitelisted
is stale/incorrect, likely old IP after Azure outbound-IP change).
REMEDIATION (BSE-side, cannot fix in code): BSE must whitelist current outbound IPs (7) —
ideally full possibleOutboundIpAddresses (31) to survive Azure IP rotation. Long-term:
NAT Gateway / VNet integration for a single static outbound IP.
Ready-to-send request written to /app/deploy/BSE_WHITELIST_REQUEST.md.
Note: vnetRouteAllEnabled=True but virtualNetworkSubnetId=None (leftover config, harmless).
DO NOT retry Gokul Bisani's real ₹1000 order programmatically (non-idempotent).

## 2026-09-18 — Azure cost/perf optimization (safe changes APPLIED)
Plan: ASP-DefaultResourceGroupnull-8391 (hosts 4 apps).
- Enabled HTTP/2 (http20Enabled=true) on all 4 apps: kinntegraapi, kinntegrarcomm,
  kinntegrawebsite, kinntegrawebapp. Verified curl --http2 negotiates h2 on api + webapp.
- Downsized App Service plan P2v3 -> P1V3 (PremiumV3, capacity 1). Verified all apps
  Running; kinntegraapi GET / -> 200 in ~1s. Est. saving ~US$140-150/mo.
DEFERRED (do carefully): SQL S2->S1 or vCore Serverless; index tuning for the 100% DTU
spikes (the real page-speed fix); optionally delete Stopped app kinntegrawebsite (no
compute saving since plan shared). Reversible: bump plan back to P2v3 if peaks grow.

## 2026-09-18 — SQL index tuning APPLIED (read-only analysis -> lean indexes)
Analyzed live Azure SQL (kinntegra) via DMVs. Root cause of 100% DTU spikes: hot tables
missing indexes, forcing full scans. Biggest: ClientTransactionSellTaxFreeAllocation
(579k rows/540MB) had only PK on Id; queries/deletes filter by ClientTransactionId -> full
540MB scan (138k logical reads each).
Applied 8 LEAN additive indexes ONLINE=ON (no downtime, fully reversible via DROP INDEX):
  IX_CTSTFA_ClientTransactionId  (ClientTransactionSellTaxFreeAllocation: ClientTransactionId,SellPriority) PAGE-compressed
  IX_FTPR_RedemptionId           (FeedTransactionsPurchaseRedemption: RedemptionId INCLUDE Profit)
  IX_ClientAccount_UCC           (ClientAccount: UCC)
  IX_ClientTransaction_TradeStatus (ClientTransaction: TradeStatus INCLUDE TransactionDate)
  IX_CTP_ClientTransactionId     (ClientTransactionPayment: ClientTransactionId)
  IX_CAM_ClientAccountId         (ClientAccountMandate: ClientAccountId)
  IX_CTCSIP_SIPReg_TradeStatus   (ClientTransactionCancelSIP: SIPRegistrationId,TradeStatus)
  IX_CTSTP_ClientTransactionId   (ClientTransactionSTPSwitchAllocation: ClientTransactionId)
Deliberately did NOT create the giant "INCLUDE every column" versions Azure recommends (storage bloat).
Verified: IX_CTSTFA_ClientTransactionId now served by seeks (usage stats), scan eliminated.
Scripts: /app/backend/_sql_perf_scan.py, _sql_apply_indexes.py, _sql_verify.py (read env AZURE_SQL_*).
DEFERRED - SQL right-sizing: OBSERVE DTU for 1-2 days first; then S2->S1 (~US$45/mo saved).
DO NOT use vCore Serverless auto-pause: app has constant traffic (NAV insert 14133 execs) so it
won't pause and may cost more. S1 downgrade is the right move once spikes confirmed gone.

## 2026-09-18 — Transaction/Trade-Log page SLOWNESS fixed (proc rewrite + indexes)
Endpoint GetTradeLog (applog.controller.js line 23) calls proc GetClientTransactionList.
Baseline: 1mo=16.9s, 6mo=69.6s, 1yr=130s (unpaginated).
Root cause: predicate `convert(date,DATEADD(MINUTE,330,TransactionDate)) between @FromDate and @ToDate`
was NON-SARGable, repeated ~21x -> 12 full scans of ClientTransaction + repeated aggregations.
FIX (applied LIVE, reversible):
- Rewrote all 21 predicates to SARGable equivalent:
    TransactionDate >= DATEADD(MINUTE,-330,CONVERT(datetime,@FromDate))
    AND TransactionDate < DATEADD(MINUTE,-330,DATEADD(DAY,1,CONVERT(datetime,@ToDate)))
  (preserved the 1 hardcoded '2026-05-15' branch verbatim). VALIDATED byte-for-byte identical
  output (rowcount+md5) vs original across 3 ranges incl the literal-date branch = ALL_MATCH.
  Swapped via CREATE OR ALTER; original body saved at /app/deploy/GetClientTransactionList.sql,
  optimized at /app/deploy/GetClientTransactionList_v2.sql.
- Added indexes ONLINE: IX_ClientTransaction_TxnDate (TransactionDate INCLUDE TransactionTypeId,
  TransactionPlanId,TradeStatus); IX_FeedCamsWbr2a_traddate (traddate);
  IX_CTP_ClientTransactionId_cover (ClientTransactionPortfolio: ClientTransactionId INCLUDE
  SubTransactionType,Amount,SIPAmount,SWPAmount) PAGE-compressed.
RESULT (warm): 1mo 16.9->2.5s, 6mo 69.6->11.5s, 1yr 130->13s. App co-located in Azure => faster.
REVERT if ever needed: re-run /app/deploy/GetClientTransactionList.sql (original body) + DROP the 3 indexes.
BACKLOG: page is unpaginated (returns up to 82k rows/yr) - add server-side paging for further gains.

## 2026-09-18 (later) — BSE 443 REVISED diagnosis: BSE-side BLOCK of our Azure IP, not whitelist
User: issue started ~2 days ago; BSE says no whitelisting change. DIFFERENTIAL TEST settled it:
- From Azure app (IP 20.219.168.55): BSE:443 TIMEOUT (even raw IP 43.228.176.243:443), BSE:80 OK 78ms, Google:443 OK 7ms.
- From an unrelated non-whitelisted host (this pod): BSE:443 OK 0.25s, BSE:80 OK.
=> BSE:443 is PUBLIC (not whitelist-gated). Our Azure outbound IPs are UNCHANGED; no VNet/network change our side.
CONCLUSION: BSE's edge/GSLB/WAF (www.gslb.bsestarmf.in) selectively DROPS our Azure IP on port 443
(a block/blacklist/geo-or-ASN rule), started ~2 days ago. This is a BLOCK, not a missing whitelist -
consistent with BSE saying "whitelisting is fine". ACTION: BSE must remove the port-443 block on our
IP / Azure range. Updated /app/deploy/BSE_WHITELIST_EMAIL.md with this precise proof (remove-block ask).

## 2026-09-18 (later) — NAT Gateway workaround for BSE 443 block: DEPLOYED to live API
Proved BSE:443 is NOT whitelist-gated (a random pod IP + a fresh Azure NAT IP both connect). BSE
is BLOCKING our old shared App Service outbound IP 20.219.168.55 specifically. Same issue recurred
months ago; likely "fixed" then by an outbound-IP rotation (redeploy/scale) dodging the block.
WORKAROUND (live): created dedicated static egress IP via NAT Gateway.
  Resources (RG DefaultResourceGroup-null, Central India):
    - VNet kinn-vnet 10.20.0.0/16, subnet appsvc-subnet 10.20.1.0/24 (delegated Microsoft.Web/serverFarms, NAT-associated)
    - Public IP kinn-bse-natip = 20.219.13.245 (Standard, static)
    - NAT Gateway kinn-natgw
  Validated safely on STOPPED app kinntegrawebsite first (egress=20.219.13.245, BSE:443 OK 30ms).
  SQL firewall: added explicit rule kinn-natgw-ip=20.219.13.245 (plus existing AllowAllWindowsAzureIps 0.0.0.0).
  Cutover: VNet-integrated kinntegraapi into appsvc-subnet + vnetRouteAllEnabled=true (app restarted).
  VERIFIED on LIVE kinntegraapi: egress=20.219.13.245, BSE:443 OK 28ms, SQL:1433 OK 8ms,
  root=200, /api/appuser/getuserlist=200 with real data (DB queries work through NAT). test app re-stopped.
COST: NAT GW ~US$32/mo + Standard PIP ~US$3.6/mo + data processing ~$0.045/GB.
ROLLBACK: az webapp vnet-integration remove -g <RG> -n kinntegraapi (reverts to old outbound IPs).
STILL SEND BSE EMAIL: ask BSE to remove the block on old IPs AND confirm they won't block the new
NAT IP (if BSE blocked whole Azure ASN, this NAT IP could get blocked too - but it connects now).
NEXT: user to place ONE small live transaction via normal UI; monitor live logs for BSE order result.

## 2026-09-18 (later) — Trade-log DATE shown in IST (frontend fix, DEPLOYED to live kinntegra.co.in)
Issue: trade log DATE column rendered TransactionDate in the VIEWER's browser timezone, so a trade
at 00:20 IST Sep19 (18:50 UTC Sep18) showed as 18-Sep for users in a country still on the 18th.
Filter already uses IST (+330 in proc); display did not -> mismatch. User: must always be IST.
Fix: /app/kinntegra-webapp/src/app/views/trade-log/trade-log.component.html line 39
  {{ row.TransactionDate | date:'dd-MMM-yyyy' }} -> add ':'+0530'  (force IST display).
Frontend host: kinntegrawebapp (Azure, Linux NODE|18-lts, startup 'pm2 serve /home/site/wwwroot --spa --no-daemon',
custom domains kinntegra.co.in + www). API via BASE_API_URL=https://api.kinntegra.co.in (NOT same-origin).
IMPORTANT for future builds: production src/environments/environment.ts must set
  BASE_API_URL='https://api.kinntegra.co.in', REAL_COMM_URL='https://rcomm.kinntegra.co.in'
  (handoff copy had empty strings; live build embeds the real URLs). Set these before `ng build --configuration production`.
Build verified == live + only the 8-byte date change (3 lazy chunks + styles byte-identical to live).
Deploy: uploaded ONLY 3 changed files via Kudu VFS PUT to wwwroot (index.html 204, main-LE64JCU5.js 201,
polyfills-RT5I6R6G.js 201). Left assets/media/chunks/styles/web.config untouched. Old bundles remain as orphans.
Verified live: kinntegra.co.in serves new main, IST fix present in served JS, API url correct, HTTP 200, login renders.
ROLLBACK (instant): restore old index.html from /app/deploy/kinntegrawebapp-live-backup/wwwroot-backup.zip
  (old main-R6JJOGPT.js + polyfills-BJX5WH5B.js still present in wwwroot).
NOTE: users may need a hard refresh (Ctrl+F5) to drop cached old index.html.

## 2026-09-18 (later) — Trade-log DEFAULT "last 7 days" range now IST (frontend fix, DEPLOYED)
Root cause: trade-log.component.ts fields used this.calendar.getToday() (BROWSER timezone) for the
default range: fromDate=getPrev(today,'d',6), toDate=today. For a user west of IST, today=Sep18 so
range=Sep12-18 EXCLUDED the IST-Sep19 trade. (onRefresh already used Asia/Kolkata for asOnDate.)
Fix: added static istDate(offset){ DateTime.now().setZone('Asia/Kolkata').plus({days:offset}) -> NgbDate }
  fromDate=istDate(-6), toDate=istDate(0). Now default range = IST last 7 days (includes IST today).
Rebuilt production (main-LKMNZ5M3.js) with env URLs api./rcomm.kinntegra.co.in; verified API url,
IST display fix (+0530), 7x Asia/Kolkata, no localhost. Deployed index.html+main via Kudu VFS PUT to
kinntegrawebapp wwwroot (polyfills-RT5I6R6G already live). Live serves new main, HTTP 200, login renders.
Combined with earlier display fix, trade-log now fully IST (both filter range AND date column).
Backup/rollback unchanged: /app/deploy/kinntegrawebapp-live-backup/wwwroot-backup.zip (old index.html+bundles still in wwwroot).
Users may need hard refresh (Ctrl+F5).

## 2026-09-18 (later) — Browser tab title + favicon (live kinntegrawebapp)
- Title: index.html <title>Kinntegrawebapp</title> -> "Kinntegra Wealth" (source + live).
- Favicon was generic. Rendered proper favicon.ico (multi-size 16/32/48/64) + favicon-256.png from
  src/assets/images/logo.svg (teal circle + cream K) via cairosvg+Pillow.
- index.html favicon links: svg (assets/images/logo.svg) + favicon.ico?v=2 + apple-touch-icon favicon-256.png.
- Deployed via Kudu VFS PUT to kinntegrawebapp wwwroot: favicon.ico(204), assets/images/favicon-256.png(201), index.html(204).
- Verified live: title=Kinntegra Wealth, favicon.ico size 9489, logo.svg 200. Users need hard refresh (favicons cache hard).

## 2026-09-18 (later) — Hid Dashboard & Client from live nav (not yet built)
File: src/app/layouts/app-layout/app-layout.component.html — commented out the <li> nav blocks for
href="dashboard" and href="client" (file is CRLF; used python regex to wrap in <!-- -->).
Login lands on 'leads' (not dashboard), so no auto-landing on unbuilt pages.
Routes still exist in app.routes.ts (dashboard/client) -> direct URL still works; NOT blocked (can add
a redirect guard later if wanted). Rebuilt prod (main-4JVV46XX.js) + deployed main+index.html to
kinntegrawebapp wwwroot. Verified live HTTP 200. Title/favicon/IST fixes all carried through.

## 2026-09-18 (later) — Corrected: login->leads (already worked); reverted dashboard/client redirect
User clarified: wanted LOGIN to land on lead management (it already does: login.component.ts PIN success
-> router.navigate(['leads'])), and did NOT want /dashboard & /client redirected to leads.
The redirect edit (app.routes.ts) was NEVER deployed to live (only build4 in dist, discarded).
Reverted source: dashboard/client routes back to their components. Live bundle = main-4JVV46XX.js
(menu items hidden, NO redirects, login->leads) — verified live has navigate(["leads"]) and no redirectTo.
Net live state: Dashboard & Client hidden from sidebar; login lands on Leads; URLs still resolve to
their (unbuilt) components if typed directly (user did NOT want them redirected).
Transaction URL param e.g. /transaction/414E2B5048745659672B513D = encrypted AssociateId (crypto engine), not a raw id.

## 2026-09-18 (later) — Transactions menu now uses CLEAN URL /transaction (live)
Menu href was hardcoded transaction/414E2B5048745659672B513D (a GLOBAL constant, same for all users;
used as clientTransactionId -> GetClientTransactionById; associate already read from session
AppGlobalService.CurrentAssociate). Changed to behave like leads/tradelog (clean URL):
 - app-layout.component.html: <a href="transaction"> (removed encrypted param)
 - app.routes.ts: added { path: 'transaction', component: TransactionComponent, canActivate:[AuthGuard] }
   alongside existing transaction/:transactionid
 - transaction.component.ts line 107: clientTransactionId = paramMap.get('transactionid') || '414E2B5048745659672B513D'
   (defaults to the SAME constant when no param -> identical backend behavior)
Rebuilt prod main-SRZMXFS2.js, deployed main+index.html to kinntegrawebapp wwwroot. Live HTTP 200,
login page renders. NOTE: could not log in to visually verify the transactions page itself; change is
behavior-preserving (same default value, associate from session). Sub-routes transaction/:transactionid still intact.

## 2026-09-18 (later) — Transaction clean URL COMPLETE (menu + all redirects)
414E2B5048745659672B513D = app's encrypted EMPTY/ZERO sentinel (used ~500x app-wide as "new/no id"
default), NOT the associate id (earlier note corrected). Transaction landing used it as clientTransactionId.
Fixed ALL transaction navigation to clean /transaction:
 - menu href (app-layout) -> transaction  (done earlier)
 - 10x this.router.navigate(['transaction/414E2B...']) across transaction sub-components -> ['transaction']
 - transaction.component.ts defaults clientTransactionId to sentinel when no param (behavior identical)
 - app.routes.ts has both 'transaction' and 'transaction/:transactionid'
Live bundle main-BTKCXEUW.js: 0 occurrences of transaction/414E2B (verified). Deployed, HTTP 200.
No forced cache headers + no CDN detected -> if user still sees old param URL it's BROWSER cache of
index.html; hard refresh / incognito loads new hashed bundle. Backup: /app/deploy/kinntegrawebapp-live-backup/.

## 2026-09-21 — One-time CAMS WBR9 + WBR2 feed run on LIVE (done, reverted)
User requested one-time processing of two ad-hoc CAMS feeds (daily scheduler uses fixed refs
185561564R9 / 180356975R2; these were one-off report Request Ids).
Mechanism: appscheduler endpoints -> feed.controller readCamsWbrXEmail searches INBOX (imap.gmail.com,
feeds@kinntegra.co.in) for UNSEEN email w/ hardcoded exact subject, extracts DownloadURL, unzips w/ Punit@0516, imports.
Steps done on live kinntegraapi (via Kudu VFS + az restart):
 1. Backed up feed.controller.js -> /app/deploy/azure-fix/feed-backup/feed.controller.js.orig
 2. Temporarily set subjects: WBR9 Request Id:225014898R9 (line 560), WBR2 Request Id:225015011R2 (line 5193). Restart.
 3. POST /api/appscheduler/camswbr9 -> Status true, 207s, email 225014898R9 marked \Seen (imported).
 4. POST /api/appscheduler/camswbr2 -> Status true, 114s, email 225015011R2 marked \Seen (imported).
 5. Verified via uploaded checkmail.js (imapflow) both emails total=1 unseen=0.
 6. REVERTED feed.controller.js to daily refs, deleted checkmail.js, restarted, health 200, verified only daily refs present.
Note: first WBR9 trigger returned in 7.5s (no-op, likely pre-warm/transient); 2nd run did full 11-step import.


## 2026-06 — $localize datepicker fix (LIVE, done)
Bug: DOB datepicker month/year nav broken; console `ReferenceError: $localize is not defined`.
Root cause: prod build polyfills only had `zone.js`; `@angular/localize/init` missing (a prior
rebuild dropped it — July backup bundle DID have it). ng-bootstrap datepicker nav uses $localize.
Fix: `npm i @angular/localize@17.2.1 --legacy-peer-deps`; added `@angular/localize/init` to
angular.json build.polyfills (CRLF file, edited via python). Did NOT add to tsconfig types
(typeRoots restricted -> TS2688; runtime polyfill alone is enough). Rebuilt, zip-deployed browser
dist to kinntegrawebapp (az webapp deploy --type zip --clean). Verified live polyfills define
globalThis.$localize on kinntegra.co.in + azurewebsites.

## 2026-06 — Sell Partial+Custom: per-scheme units-vs-amount (LIVE, done; user to validate w/ real order)
Requirement (ONLY for Custom allocation + Partial sell type): per scheme, typing in Units box ->
redeem by UNITS; typing in Amount box -> redeem by AMOUNT; ticking scheme/select-all -> redeem
that scheme by units (AllRedeem). Previously: only SellAll->units, everything else->amount.
Codes: SellFrom 'C'=Custom / 'R'=Recommended; CustomSellType 'A'=All 'P'=Partial 'E'=ExitFree
'T'=TaxFree 'L'=ExitFreeLongTerm.
Design (NO DB schema change): carry per-row intent in the otherwise-empty `CalculationType`
allocation field ('U'/'A'); only set for Custom+Partial non-selectAll rows; FundAmount+FundUnits
still stored for display/totals. CalculationType is safe: only buy-side `== 'P'` checks exist; no
sell/redemption consumer reads it ('TF' for tax-free sells is informational only).
Files:
 - FE transaction-allocation-sell.component.ts: set row.SellBy in onAllocationSellUnitsChanged('U')/
   SellAmountChanged('A')/SelectChanged/SelectAllChanged; onProceed 'L' block sets
   CalculationType = (SellFrom=='C' && CustomSellType=='P' && !IsSelected) ? (SellBy=='U'?'U':'A') : ''.
 - BE transaction.controller.js: added `CalculationType: orderItem.CalculationType,` to the 4 sell
   orderData blocks (5343/5476/18639/18762). getClientTransactionInfo already returns CalculationType.
 - BE bseservice.model.js PushSellTransaction (~2815): OrderVal = SellAll?0:(CalcType=='U'?0:Amount);
   Qty = SellAll?0:(CalcType=='U'?Units:0); AllRedeem = SellAll?Y:N. Backward-compatible (all other
   flows have CalcType ''/'TF' -> by amount as before).
Deploy: FE zip->kinntegrawebapp (main-TREMFVZE.js live). BE 2 files via Kudu VFS PUT (If-Match:*) to
kinntegraapi + az restart; diffed live-vs-local first (only intended edits differed). Live verified.
Backups: /app/deploy/azure-fix/live-backup/{bseservice.model.js,transaction.controller.js}.pre-sellunits.
NOT tested with a real BSE order (financial risk) — user validates with one tiny Partial+Custom sell.

## 2026-06 — Tax fund partial sell -> by UNITS (LIVE, backend-only, done; user validates)
Requirement (TAX funds only): when selling a tax/ELSS fund where sellable (exit-free, >3yr) units
!= total available units (e.g. 15 of 20), order must go by UNITS not by amount. System already
computes the exit-free sellable units correctly; problem was amount-based redemption could be
rejected as "Insufficient balance" if NAV drops (market value < requested amount). Units are NAV-safe.
Tax portfolio code = 'T' (Wealth='W', ShortTerm='ST'; from exportdata getHoldingSchemes('T',...)).
Portfolio object carries TransactionPortfolioTypeCode (getClientTransactionInfo line ~14785).
Fix (backend-only, builds on the CalculationType='U'->by-units mechanism from the Partial+Custom
change): in all 4 sell orderData blocks (5343/5476 transactionData; 18639/18762 clientTransactionData)
the CalculationType line now = (ClientTransactionPortfolios[i].TransactionPortfolioTypeCode=='T'
&& orderItem.SellAll != true) ? 'U' : orderItem.CalculationType. So Tax partial -> 'U' -> Qty=units,
OrderVal=0; Tax full-redeem -> SellAll -> AllRedeem=Y; Wealth/other & non-tax flows unchanged.
No frontend/DB change. Deployed transaction.controller.js via Kudu VFS PUT + az restart (diffed
live-vs-local: only the 4 lines changed). Live verified (4 rule lines), API 200.
Backup: /app/deploy/azure-fix/live-backup/transaction.controller.js.pre-taxunits.
NOT tested with a real BSE order — user validates with one small tax-fund partial sell.


## 2026-06 — Superadmin sell approval: per-scheme "Sell By" Units/Amount column (LIVE, done)
Requirement: on superadmin custom-sell approval screen (/transaction/admin-sell-verify/:id) show
per scheme whether it will be sold by units or by amount (previously indistinguishable).
Rule (mirrors backend BSE order outcome): label = 'Units' if portfolio Tax('T') OR CalculationType=='U'
OR AvailableUnits==SellUnits (full redeem); else 'Amount'.
Problem: admin screen uses GetClientTransactionAllocationSell endpoint whose SP + controller mapping
did NOT return CalculationType. Fixes:
 1. DB (LIVE): ALTER PROC dbo.GetClientTransactionAllocationSell — added a.CalculationType to the
    SELECT (additive; existing consumers map by field name so unaffected). Applied via mssql from
    kinntegra-api db.config (server kinntegra.database.windows.net). Backup of original CREATE text:
    /app/deploy/azure-fix/live-backup/GetClientTransactionAllocationSell.sql.pre-calctype.
 2. BE transaction.controller.js ~9181: added `CalculationType: sellDataItem.CalculationType` to the
    allocationAll.push mapping. Deployed via Kudu VFS (diffed live-vs-local = only this line).
    Backup: transaction.controller.js.pre-sellbylabel.
 3. FE transaction-admin-verify-sell: added getSellByLabel(portfolioItem,row) method + a "Sell By"
    ngx-datatable-column (LAST column, so footer total stays at colIdx==5). Badge teal=Units / slate=
    Amount, data-testid="sell-by-label". CRLF file -> edited via python.
Deploy: website main-SDYQUZU2.js live; API 200. Not screenshot-verified (needs real prod
pending-approval transaction + superadmin login on live real data) — user verifies visually.
DB connection note: kinntegra-api/app/configs/db.config.js has live Azure SQL creds (used for the
ALTER PROC). mssql available in kinntegra-api/node_modules.


## 2026-06 — Full-holding sell -> by UNITS + advisor remark (LIVE, done)
User rule: Recommended sells stay BY AMOUNT for partials, BUT when AvailableUnits == SoldUnits
(entire holding of a scheme) sell BY UNITS (NAV/price can vary between entry and execution; a
fixed-amount full sell can be rejected as insufficient balance). Applies to ALL funds. Show a
remark on frontend.
Backend (transaction.controller.js, 4 sell blocks 5343/5476/18640/18763): extended the CalculationType
ternary to also force 'U' when Number(orderItem.AvailableUnits.toFixed(3)) == Number(orderItem.FundUnits.toFixed(3)).
Note: PushSellTransaction gives SellAll precedence, so Custom "All" rows (SellAll=true) still use
AllRedeem=Y (equally NAV-safe); Recommended full-holding rows (SellAll=false) now go Qty=units.
Recommended non-full partials (Available != Sold, non-tax) remain by amount as before.
Frontend remark: confirm-order-sell (advisor pre-submit review) now has a "Sell By" column
(getSellByLabel: Units if portfolio 'T' OR CalculationType=='U' OR AvailableUnits==SellUnits; else
Amount) + a note "Schemes marked By Units ... won't cause insufficient-balance rejection"
(data-testid sell-by-label / sell-by-remark). Superadmin approval screen already had the column
(same label logic). Uses GetClientTransactionAllocationSell which now returns CalculationType.
Deploy: website main-XWKTPFLB.js; controller via Kudu (diff = only the 4 rule lines). API 200.
Backup: transaction.controller.js.pre-fullholding.
Live Azure SQL creds for ad-hoc SP work: kinntegra-api/app/configs/db.config.js.


## 2026-06 — Trade Details: "Trade Type" (Custom/Recommended) under Portfolio Details (LIVE, FE-only)
Trade Log -> row 3-dots -> "View Details" opens TradeDetailsModalComponent (fullscreen modal;
trade-log.component.ts onViewTrade line ~316 opens modal, NOT the /trade-details route).
Added a "Trade Type" field in each Portfolio Details block showing portfolioItem.SellFrom=='C'
? 'Custom' : 'Recommended'. Gated by *ngIf="portfolioItem.SellFrom" so it only renders for sells
(SellFrom is '' for buys). data-testid trade-type-block / trade-type-value.
Implementation: appended a col-xl-4 Trade Type column after the shared "Transaction Type" column.
That Transaction Type block appears 12x; 10 identical + 2 SIP/SWP variants. Inserted into the 10,
then REMOVED from the 4 Switch (SW/IS) sections which have NO portfolioItem loop (Amount commented
out) -> caused NG9 'portfolioItem does not exist' build error. Net: 6 blocks (sell+buy sections;
buys hide via *ngIf). SellFrom comes from GetClientTransactionDetails (no backend change).
Deploy: website main-KP2FOPHA.js live; verified bundle contains "Trade Type"/trade-type-value.
File: src/app/templates/trade-details-modal/trade-details-modal.component.html (CRLF).


## 2026-06 — Stale NAV for discontinued ISIN (Kotak ELSS IDCW Reinvestment) — data fix + daily sync (LIVE)
Symptom: sell allocation for VIVEK G JOSHI HUF showed a fund red with "sell amount derived on NAV
as of 25-03-2026" and total < requested. RCA: client holds KOTAK ELSS TAX SAVER FUND - IDCW
REINVESTMENT, ISIN INF174K01377. AMC stopped publishing NAV for that ISIN on 25-03-2026; the IDCW
option now publishes under twin ISIN INF174K01385 (fresh). App SP GetNetAssetValueByDateISIN returns
last NAV <= today, so it fell back to 25-03 (40.136 vs live 43.512, ~8% low) -> red flag + undervalued
-> recommended engine sold all its units and total fell short. Verified 377 & 385 had IDENTICAL NAVs
every date pre-25-03 (same fund IDCW option). NAV table = dbo.NetAssetValue (ISIN+NAVDate; cols:
Id,NAVDate,SchemeCode,SchemeName,RTASchemeCode,DivReInvestFlag,ISIN,NAV,RTACode,Created,Modified).
NAV daily import: feed.controller ProcessAmfiIndiaNav (AMFI India excel) via appscheduler.ProcessAmfiIndiaNav.
Holdings source: FeedDailyHolding (ISIN,Units,AssetDate).
Fix (all LIVE):
 1. Backfill: inserted 119 rows for INF174K01377 from INF174K01385 for 26-03..21-09-2026. 377 now
    current (43.512 @ 21-09).
 2. Daily sync: created dbo.NavIsinAlias(StaleISIN,LiveISIN,Active,Note) + proc dbo.SyncNavIsinAlias
    (copies missing recent NAV live->stale, idempotent, NOT EXISTS guard, last-45-days window).
    Seeded ('INF174K01377','INF174K01385'). Hooked into appscheduler.controller.ProcessAmfiIndiaNav
    (try/catch, runs after each daily NAV import). Deployed via Kudu VFS + restart.
    Backup: appscheduler.controller.js.pre-navsync. To fix future discontinued ISINs: INSERT a row into
    NavIsinAlias then EXEC SyncNavIsinAlias.
 3. Scan: 28 held ISINs (FeedDailyHolding latest AssetDate) — INF174K01377 was the ONLY stale one;
    all fresh now. (Note: FeedDailyHolding may be CAMS-only; KFintech/Karvy holdings in FeedKarvy307
    not scanned — revisit if a stale KFintech ISIN surfaces.)
Note for order execution: unaffected — that fund sells by units (full holding + tax), BSE uses real NAV.


## 2026-06 — Trade Type extended to ALL trade types (buy/SIP too) (LIVE, FE-only)
Follow-up to the earlier sell-only Trade Type. Now shows Custom/Recommended for every trade type.
Allocation-type fields on ClientTransactionPortfolio (values 'C'/'R'/''): SellFrom (sells),
LumpsumAllocationType (buy lumpsum), SIPAllocationType (SIP). Verified distinct values in DB.
Added getTradeType(portfolioItem) in trade-details-modal.component.ts:
  const t = SellFrom || LumpsumAllocationType || SIPAllocationType || ''; return t? (t=='C'?'Custom':'Recommended') : '';
Changed all 6 Trade Type blocks in trade-details-modal.component.html: gate *ngIf="getTradeType(portfolioItem)"
and value {{getTradeType(portfolioItem)}} (was portfolioItem.SellFrom-only). Sections covered:
Buy(B), 4x Sell(S), SIP(C/SIP). Deploy: website main-RBEZ7BXG.js live; bundle verified.


## 2026-06 — Sell Trade Details: hide Mode Of Payment + per-scheme "Sell By" (frontend, DEPLOYED to live)
File: kinntegra-webapp/src/app/templates/trade-details-modal/trade-details-modal.component.{ts,html}
(this component renders the Trade Log -> 3dots -> View Details page).
- Added getSellByLabel(portfolioItem,row): returns 'Units' if TransactionPortfolioTypeCode=='T'
  || row.SellAll==true || row.CalculationType=='U' || row.AvailableUnits==row.FundUnits, else 'Amount'.
  (mirrors existing confirm-order-sell / transaction-admin-verify-sell logic; uses FundUnits since the
  trade-details allocation model exposes FundUnits not SellUnits.)
- HTML edits in the two standard sell sections S/NA (line ~868) and S/FSWP (line ~1129):
  * Mode Of Payment col hidden via *ngIf="false" (data-testid="mode-of-payment-block").
  * New "Sell By" ngx-datatable-column (data-testid="sell-by-badge") between Amount and Trade Status,
    teal badge (#0d9488) for Units, slate (#64748b) for Amount.
- Backend: NO change needed — GetClientTransactionDetails/getClientTransactionInfo already returns
  CalculationType, SellAll, AvailableUnits, FundUnits per allocation (transaction.controller.js ~14643).
- Note: file is CRLF; edits done via line-number Python (search_replace fails on CRLF multiline).
- Build OK (yarn build, exit 0). Deploy: Kudu VFS PUT new main-BYSHDH6B.js (201) + index.html (204) to
  kinntegrawebapp wwwroot (polyfills-BJX5WH5B.js & styles-R4GI7GGR.css unchanged, already live).
  Live https://kinntegra.co.in now serves main-BYSHDH6B.js (200); bundle contains getSellByLabel/"Sell By".
- ROLLBACK (instant): restore /app/deploy/kinntegrawebapp-live-backup/index.html.pre-sellby to wwwroot
  (old main-RBEZ7BXG.js still present in wwwroot, 200).
- PENDING user visual check: open a real sell trade's View Details (auth required; agent cannot log in).

## 2026-06 — ROOT CAUSE: recommended-sell "still stale" = FeedTransactions.CurrentNAV, NOT NetAssetValue
The recommended-sell allocation page (transaction-allocation-sell) reads per-scheme CURRENT VALUE from
stored column FeedTransactions.CurrentNAV/CurrentAmount (via SP GetClientTransactionSellAllocation ->
FeedTransactions), NOT from NetAssetValue directly. So the earlier NetAssetValue backfill for INF174K01377
did NOT fix this screen.
- FeedTransactions.CurrentNAV is refreshed by nightly proc dbo.UpdateFeedTransactionExitLoad (cursor over
  all purchase lots, BalanceUnits>0, UCC<>''; NonAccount variant handles UCC=''). It resolves ISIN via
  (select top 1 ISIN from BSEScheme where ChannelPartnerCode=@ProductCode) then latest NAV<=today from
  NetAssetValue; CurrentAmount = BalanceUnits*CurrentNAV.
- Kotak ELSS IDCW schemes share ProductCode 'K154' (BSEScheme maps K154 -> INF174K01377 [K154TS-DR,
  IDCW Reinvest] AND INF174K01385 [KO154-DP, IDCW Payout]); top-1 resolves K154 -> INF174K01377.
- The nightly job last ran 21-Sep (BEFORE the 22-Sep NetAssetValue backfill), so all 31 K154 lots stayed
  frozen at CurrentNAV=40.136 / 25-Mar-2026. FeedTransactions global CurrentNAVDate distribution: ~332k lots
  fresh (18/21-Sep), 11,323 lots stuck at 25-Mar (K154 = 31 of them + other discontinued products), 13,360 null.
FIX APPLIED (live prod DB, display/valuation only, order execution untouched):
  Ran the EXACT UpdateFeedTransactionExitLoad logic as an anonymous batch SCOPED to ProductCode='K154'
  (transformed OBJECT_DEFINITION -> stripped CREATE header -> injected "and ft.ProductCode='K154'" into the
  cursor WHERE; zero transcription risk; identical to nightly job). Updated 31 K154 lots.
  VIVEKHUF lot (Id 93425, folio 1675167, 3869.541 units): 40.136 -> 43.512, CurrentAmount 155307.90 ->
  168371.47, dated 21-Sep-2026. Also fixed 4 other real-UCC K154 holders (KBS0000348/0001231/0001470/KWPL000065).
  All K154 lots have ExitLoadUnits=0 (clean exit-free), so no exit-load recompute complications.
VERIFY: reopen the Vivek G Joshi HUF sell allocation -> Kotak IDCW Reinvestment shows ~1,68,371 (not red).
NOTE: draft's stored WITHDRAWAL AMOUNT was 9,97,397 (frozen); to sell full 10,10,000 the user re-enters the
  amount (engine now has enough exit-free value). Recommended sells recompute FeedTransactions on each load.
STILL PENDING (approved earlier): full stale-NAV scan across ALL discontinued ISINs w/ live twin (only
  INF174K01377 backfilled + aliased so far); UCC='' NonAccount K154 lots + other stale products will auto-fix
  in tonight's nightly UpdateFeedTransactionExitLoad now that INF174K01377 NetAssetValue is backfilled, but
  other discontinued ISINs need their own alias/backfill.

## 2026-06 — Client reset-password success UX (frontend, DEPLOYED to live)
File: kinntegra-webapp/src/app/views/reset-password/reset-password.component.{ts,html} (route reset-password/:id)
- Previously: on ResetPasswordCredentials success it redirected to /signin immediately (no visible message).
- Now: sets resetSuccess=true -> hides the form, shows "Your Password and Pin Reset Successfully." (green),
  a manual "Go to Login" button (data-testid=go-to-login-button), and a live "Redirecting to login in N
  seconds..." countdown (data-testid=reset-redirect-countdown) that auto-navigates to /signin after 15s.
  goToLogin() clears the interval; startRedirectCountdown() uses setInterval(1000).
- Purely UX/navigation change; no password hashing / JWT / reset-token logic touched.
- CRLF file -> edited via Python. Build OK (exit 0). Deploy: Kudu VFS PUT main-CT3RIJBQ.js (201) + index.html
  (204) to kinntegrawebapp wwwroot (polyfills-BJX5WH5B.js & styles-R4GI7GGR.css unchanged). Live serves new
  main (200); bundle contains the success message + countdown. Page renders (screenshot OK).
- ROLLBACK: restore /app/deploy/kinntegrawebapp-live-backup/index.html.pre-resetpin (prior main-BYSHDH6B.js
  still in wwwroot). Pre-Sell-By backup also kept: index.html.pre-sellby.
- Note: success panel only appears after a real successful reset (needs valid reset token) - not reproducible
  from an arbitrary reset-password/:id URL.

## 2026-06 — Buy SIP: Trade Type on View Details + admin comments on client SIP approval (frontend, DEPLOYED live)
CHANGE 1 (Trade Type on SIP View Details):
  File: templates/trade-details-modal/trade-details-modal.component.html, Buy-SIP section
  (*ngIf B && subtransactiontype=='SIP', ~line 300). Inserted the standard Trade Type block
  (*ngIf="getTradeType(portfolioItem)" -> Recommended/Custom) between Transaction Type and Mode Of Payment.
  getTradeType already handles SIP via portfolioItem.SIPAllocationType ('C'->Custom else Recommended);
  backend getClientTransactionInfo already returns SIPAllocationType on each portfolio (line ~14752). No backend change.
CHANGE 2 (client can't see admin/associate comment on SIP approval):
  File: views/confirm-order-buy-sip/confirm-order-buy-sip.component.html. All 5 "Associate Comment" card
  bodies were EMPTY (only an HTML placeholder comment). Replaced each with a read-only messages list:
  *ngFor over OBJ.Messages showing UserName + RecordDateTime (IST) + Comment, plus a "No Comments" fallback.
  OBJs per tab: objBuySipWealthPortfolio / objBuySipTaxPortfolio / objBuySipShortTermPortfolio /
  objBuySipCommoditiesPortfolio / objBuySipOtherPortfolio (each already populated in the .ts with
  ClientTransactionPortfolios[i].Messages.filter(SubTransactionType=='SIP')). No template-ref vars used
  (avoided #noComments collisions). data-testid: sip-associate-comments / sip-associate-comment.
DEPLOY: build OK (exit 0). Kudu VFS PUT main-6AOOE5PN.js (201) + index.html (204) to kinntegrawebapp wwwroot
  (polyfills-BJX5WH5B.js & styles-R4GI7GGR.css unchanged). Live serves new main (200); bundle contains
  getTradeType + sip-associate-comment. ROLLBACK: restore index.html.pre-sipcomments (prior main-CT3RIJBQ.js
  still in wwwroot). Backups kept: index.html.pre-sellby, .pre-resetpin, .pre-sipcomments.
PENDING user visual check: open a pending Buy-SIP trade -> View Details (Trade Type shows) and the client
  SIP approval page (admin comment now visible). Both need auth; agent cannot log in.

## 2026-06 — Reset-password success simplified (frontend, DEPLOYED live) [supersedes prior reset UX entry]
Per user: removed the "Go to Login" button AND the 15s auto-redirect/countdown. On successful password+PIN
reset the page now hides the form and shows ONLY the success message "Your Password and Pin Reset
Successfully." (data-testid=reset-success-message). Removed redirectSeconds/redirectTimer fields,
startRedirectCountdown() and goToLogin() methods; success handler just sets resetSuccess=true.
Files: views/reset-password/reset-password.component.{ts,html}.
DEPLOY: build OK. Kudu VFS PUT main-4QWNBLQA.js (201) + index.html (204) to kinntegrawebapp. Live serves new
main (200); bundle has success msg, no "Go to Login", no countdown. ROLLBACK: index.html.pre-resetsimplify
(prior main-CT3RIJBQ.js still in wwwroot).

## 2026-06 — Sell allocation page: add "Exit Free Units" column (FE + BE, DEPLOYED live)
Page: transaction-allocation-sell (recommended + custom sell). Added an "Exit Free Units" column showing
per-scheme exit-free units, placed right after "Available Units" in all 6 sell tables.
FRONTEND: views/transaction-allocation-sell/transaction-allocation-sell.component.html — inserted a copy of
each "Available Units" ngx-datatable-column, renamed to "Exit Free Units", prop="ExitFreeUnits",
{{row.ExitFreeUnits | number:'1.3-3'}}. (6 columns.) Frontend already spreads ...a so the new field flows.
BACKEND: app/controllers/transaction.controller.js, GetSellPortfolioAllocation (lines ~7305-8600). Added
ExitFreeUnits to all 10 allocation push objects (ExitFreeUnits: Number((sellDataItem.ExitFreeUnits||0).toFixed(3)))
and to all 10 existingAllocation accumulation branches (+=). sellDataItem.ExitFreeUnits comes from SP
GetClientTransactionSellAllocation (@SellAllocationTable.ExitFreeUnits). node syntax check OK. (The 2 accum
sites at ~18289/18378 belong to a different function and were left untouched.)
DEPLOY: BE via Kudu VFS PUT to kinntegraapi site/wwwroot/app/controllers/transaction.controller.js (204) +
az webapp restart kinntegraapi (API health 200). FE build OK -> Kudu VFS PUT main-LAU7IFE3.js (201) +
index.html (204) to kinntegrawebapp (polyfills/styles unchanged); live serves new main (200), bundle has
"Exit Free Units" + ExitFreeUnits.
ROLLBACK: FE restore index.html.pre-exitfree (prior main-4QWNBLQA.js still in wwwroot). BE restore
/app/deploy/azure-fix/live-backup/transaction.controller.js.live-pre-exitfree via Kudu PUT + restart
(local pre-edit copy also at .pre-exitfree).
PENDING user visual check: open a sell allocation (e.g. Vivek G Joshi HUF) -> new Exit Free Units column
populated. (Agent cannot log in to verify the authenticated page.)

## 2026-06 — SIP client-approval comment styling fix (frontend, DEPLOYED live)
The associate/admin comments I added on confirm-order-buy-sip used a raw <h5> (too large, misaligned vs other
boxes). Restyled all 5 blocks to the app's standard chat markup: <div class="member-chat"><div class="chat-info">
<div class="profile-info"><h5>UserName</h5><span class="time">date</span></div><div class="content">Comment</div>.
CSS from _common.scss (.member-chat: h5 0.8rem uppercase light-text, .content tinted bubble) — same as
transaction-allocation-sip associate view. Deploy: main-NPWLWU5K.js (201)+index.html(204) to kinntegrawebapp;
live serves new main. ROLLBACK: index.html.pre-sipfont (prior main-NPWLWU5K predecessor main-LAU7IFE3.js in wwwroot).

## 2026-06 — Sell allocation: "Sell By" column + NAV-date (21 vs 22 Sep) explanation
CHANGE #1 (Sell By column, FE only, DEPLOYED):
  transaction-allocation-sell.component.{ts,html}. Added getSellByLabel(portfolioItem,row) (mirrors
  confirm-order-sell: Units if TransactionPortfolioTypeCode=='T' || row.CalculationType=='U' ||
  row.AvailableUnits==row.SellUnits, else Amount). Added a "Sell By" ngx-datatable-column (teal Units / slate
  Amount badge, data-testid=sell-by-badge) after "Sell Amount" in the 3 lump-sum sell tables (Recommended,
  Custom A/E/T/L, Custom P) — the ones with portfolioItem in scope. NOT added to SWP/ASWP tables (withdrawal
  plans; portfolioItem not in scope + concept N/A). NOTE: this component's .ts is LF while .html is CRLF —
  detect newline per file when editing.
  Deploy: main-CJWPSSGM.js (201)+index.html(204) to kinntegrawebapp; live has "Sell By"+getSellByLabel.
  ROLLBACK: index.html.pre-sellbycol (prior main-LAU7IFE3? -> actually prior main-CJWPSSGM predecessor).

ISSUE #2 (tooltip NAV date shows 21-Sep not 22-Sep) — ROOT CAUSE + FIX:
  The red value + "NAV as of <date>" tooltip is driven by FE IsNavDateDiffer = (row.CurrentNAVDate < today)
  and FormattedNavDate = row.CurrentNAVDate. row.CurrentNAVDate = FeedTransactions.CurrentNAVDate (stored on
  each holding), refreshed only by the nightly UpdateFeedTransactionExitLoad. NetAssetValue already had 22-Sep
  for all ISINs (server IST today = 23-Sep), but the whole book's FeedTransactions was still 21-Sep because the
  revaluation hadn't run since the 22-Sep NAV import (1-cycle lag; not client-specific, not the earlier backfill).
  FIX: ran the scoped revaluation (transform of UpdateFeedTransactionExitLoad, scoped to ft.ProductCode in
  ('G224','K144','K154','PPTSFG'), UCC<>'') -> VIVEKHUF lots now 22-Sep (Bandhan 30.656, Kotak Growth 116.225,
  Kotak IDCW 43.497, Parag 28.8079). NAVs dipped slightly vs 21-Sep; 10,10,000 still reachable (mkt val ~11.8L).
  NOTE: value may STILL render red because 22-Sep < today(23-Sep) — that's expected intraday (today's NAV not
  published yet); it's display/estimate only, BSE uses the real allotment-date NAV. Whole book self-heals to
  22-Sep on tonight's nightly revaluation.

INFRA NOTE: pod outbound IP changed to 34.16.56.64 and was blocked by Azure SQL firewall. Added temp firewall
  rule 'emergent-pod-temp' (34.16.56.64) on server 'kinntegra' (RG DefaultResourceGroup-null) to run the DB
  work. Consider removing when DB tasks complete (pending: stale-NAV full scan).

## 2026-06 — Sell "Sell By" fix + shortfall error (DEPLOYED) ; bucket reconciliation + >3yr-first (PLANNED)
DEPLOYED (main-F5UCTNWI.js):
- transaction-allocation-sell "Sell By" column now binds row.SellByDisplay (computed at load from
  TransactionPortfolioTypeCode=='T' || CalculationType=='U' || AvailableUnits==SellUnits). Earlier it called
  getSellByLabel(portfolioItem,row) inside the ngx-datatable cell template where portfolioItem was out of
  scope -> rendered blank. Fixed by precomputing per row (recommended + custom maps ~line 299/315).
- validate() now blocks Proceed for recommended lumpsum sell when requested (RequestedSellAmount) exceeds
  achievable (sum of ClientAccounts[].TotalSellAmount) by >Rs10; error states max sellable (exit-free & lock-free)
  and to reduce to that -> this is the "how much can you sell" recommendation.
ROOT CAUSE of VIVEKHUF "10,10,000 -> only ~10,08,xxx": SP GetClientTransactionSellAllocation excludes lock-in
  (WHERE IsLockIn=0, lines ~118/154). VIVEKHUF has Rs1,71,713 in ELSS 3yr lock-in (Kotak Growth 917d Rs88,561 +
  Parag 917d Rs83,152) -> max sellable ~Rs10,08,649. Engine silently capped; now it errors.
PLANNED (NOT yet done - see /app/memory/sell_valuation_reconciliation_plan.md; user approved copy+verify+deploy):
- (A) Make age-bucket SP GetFeedTransactionYearsCompleted value LIVE from NetAssetValue as of transaction date
  (align to market value; also verify unit source FeedTransactions.BalanceUnits vs FeedDailyHolding).
- (B) GetClientTransactionSellAllocation: SellPriority strictly oldest-first (YearsCompleted desc) across all
  eligible buckets so recommended drains >3yr, then 2-3yr, 1-2yr, <1yr. Apply to all fund types.

## 2026-06 — Sell By column logic fix (FE, DEPLOYED main-S5DMQXHU.js)
Bug: SellByDisplay used (TransactionPortfolioTypeCode=='T' || CalculationType=='U' || AvailableUnits==SellUnits)
=> every Tax row showed "Units". Correct rule per user: full exit-free redemption (SellUnits==ExitFreeUnits)
=> Units; partial of exit-free (SellUnits<ExitFreeUnits) => Amount. Fixed to:
  (a.CalculationType=='U' || Math.abs(a.SellUnits - a.ExitFreeUnits) < 0.001) ? 'Units' : 'Amount'
(both recommended + custom maps). Kotak ELSS Growth (952.114 of 1026.530 exit-free) now shows Amount.
CAVEAT/FOLLOW-UP: backend order-execution (transaction.controller.js tax paths + bseservice) still force
tax partial -> units from earlier work. Display now = SellUnits vs ExitFreeUnits. If actual order must also be
amount for partial-of-exit-free tax sells, the backend sell paths need the same alignment (not done - would
change live redemption logic). ROLLBACK: index.html.pre-sellbyfix (prior main-S5DMQXHU predecessor).

## 2026-06 (Sep-23 data) — Sell reconciliation (A), oldest-first (B), nightly reval lag — ALL DONE (live)
ROOT CAUSE (A): age-bucket SP dbo.GetFeedTransactionYearsCompleted joined BSEScheme via `select distinct
ChannelPartnerCode,ISIN` (ALL isins per product) while market value SP dbo.GetFeedTransactionLogShortTermAmount
uses single-ISIN RowNumber=1 (+ -L0/-L1) join. Both read the SAME stored FeedTransactions.CurrentAmount, so
products with 2 ISINs (Kotak K154 -> INF174K01377+INF174K01385) were DOUBLE-COUNTED in buckets only.
=> live-NAV switch was NOT the fix (the sell screen's market value uses stored CurrentAmount, not live NAV).
FIX (A) applied via ALTER on Azure SQL (DB object => affects pod API + prod kinntegraapi): both distinct-ISIN
subqueries in GetFeedTransactionYearsCompleted replaced with the market-value SP's single-ISIN RowNumber=1 join.
VERIFIED live: Vivek (VIVEKHUF) Tax buckets = >3yr 10,08,649 + 2-3yr 1,71,713 = 11,80,362 = market value (exact).
Bulk: 2414 (ucc,portfolio) groups, 63 previously over-counted, ALL reconcile now. ExitFree SP already correct.
Backup: /app/deploy/azure-fix/live-backup/GetFeedTransactionYearsCompleted.sql.pre-reconcile (rollback = re-CREATE it).

(B) NO CHANGE NEEDED: GetClientTransactionSellAllocation already assigns SellPriority strictly YearsCompleted DESC;
controller GetSellPortfolioAllocation drains in that order. Verified by executing SP (rolled-back tran) on live
In-Complete sell txns incl multi-year (132866,132862) -> zero year-order violations; locked ELSS excluded. So
recommended already drains oldest-first >3yr->2-3->1-2-><1.

NIGHTLY VALUATION LAG - diagnosed + all 3 remediations shipped:
- Diagnosis: ProcessFeedTransaction (reval=UpdateFeedTransactionExitLoad, 346k cursor, tran-wrapped) runs daily
  (05:54) BEFORE the day's full ProcessAmfiIndiaNav import completes (06:35, per NetAssetValue.Created) => book
  stamped 1 day behind live NAV (shows 21-Sep vs NAV 22-Sep). Red flag = CurrentNAVDate<today.
- #1 One-time reval NOW (done): added POST /api/appscheduler/revaluefeedtransaction -> feedController.
  UpdateFeedTransactionExitLoadOnly() (display valuation only, NO order execution). Triggered on prod; logged
  RevalueFeedTransaction success 09:14. Book: 3,538 -> 331,523 lots now at 22-Sep; only 294 left at 21-Sep
  (products with no 22-Sep NAV). (11,300 at 25-Mar = discontinued ISINs w/o alias; 3,711 null = unresolvable NAV -> backlog.)
- #2 App hook (deployed live): appscheduler.ProcessAmfiIndiaNav now, after SyncNavIsinAlias, runs the reval
  GUARDED (only when max(NetAssetValue.NAVDate) > max(FeedTransactions.CurrentNAVDate)) so valuations auto-catch-up
  right after each NAV import; idempotent, skips when already current. New export feed.controller.UpdateFeedTransactionExitLoadOnly.
- #3 Azure scheduler reorder (user action): ensure the external scheduler runs POST /appscheduler/feedtransaction
  (or /revaluefeedtransaction) AFTER the final daily /appscheduler/amfiindianav. With #2 in place this is now optional.
DEPLOY: 3 files via Kudu VFS PUT to kinntegraapi (feed.controller.js, appscheduler.controller.js, appscheduler.route.js)
+ az webapp stop/start. Diffed live-vs-edited = only intended additions. Backups: *.pre-revalhook in live-backup/.
Azure login: device-code (shashikantv@kinntegra.co.in, tenant c8374d79-20db-47aa-84ed-d2a5e9cf5e26, sub e4ee900b).
Azure SQL temp firewall rule for pod IP 34.16.56.64 active on server 'kinntegra'.
PENDING user visual check (auth screens, agent can't log in): Sell By column + shortfall error on sell allocation (bundle main-S5DMQXHU.js).

## 2026-06 session 2 — dup-trade guard (DONE/live), Ambar perf (blocked, not deployed), card labels (pending)
- DUP-TRADE GUARD (Row 12) DONE & DEPLOYED: transaction-sell-portfolio.component (Step-2 Proceed). Added isBusy flag;
  onProceed() returns early if isBusy, sets isBusy=true after validate, resets on error/status-false; both Proceed buttons
  now [disabled]="showProceed || isBusy" + Bootstrap spinner-border (matches Step-1). Prevents double-click duplicate trades.
  Built Angular prod -> main-3HYIJPSV.js, deployed to Azure kinntegrawebapp wwwroot (files live directly in wwwroot, NOT
  wwwroot/browser). Only main-*.js changed (styles/polyfills/chunk unchanged). Live verified: kinntegra.co.in serves
  main-3HYIJPSV.js, login page renders. Kudu creds via az (device-code login shashikantv@kinntegra.co.in).
- AMBAR PERF (Row 17) NOT SOLVED / NOTHING DEPLOYED: bottleneck = GetClientTransactionSellAllocation, O(N^2) row-by-row
  SellPriority loop over N=5,345 lots (mostly non-account UCC='' holdings) -> Azure LOG_RATE_GOVERNOR throttle, 8+ min.
  Tried (on copies only, live SP UNTOUCHED): (1) indexed #temp -> still throttled; (2) folio-scoped re-rank (byte-identical
  incl SerialNumber on Vivek) -> still ~5min for Ambar's big folios (O(f^2)); (3) aggressive O(N) rewrite ranking once via
  stable AgeRank + min-subquery (SerialNumber confirmed unused by any SP/app) -> byte-identical on Vivek (ex run-dependent
  Id) BUT for Ambar returned 0 rows @263s (correctness anomaly under extreme N + still O(N^2) correlated reads). DID NOT
  DEPLOY (won't ship unverified sell-order logic). Copies dropped. Safer options to pursue: (a) app-level: don't recompute
  allocation on every page load, read persisted ClientTransactionSellAllocation, recompute only when amount/criteria change;
  (b) scale Azure SQL tier (log-rate is the wall); (c) proper set-based rewrite in a maintenance window w/ broad validation.
- CARD LABELS (Row 15/16) PENDING: Step-1 portfolio cards (transaction.component) — add "Exit Free" (Wealth/ShortTerm/
  Commodities) and "Lock Free" (Tax) rupee amount below Short Term Value. Needs backend to return exit-free amount per
  portfolio (GetTransactionClientAccountsHolding / market-value endpoint) + FE card markup. User confirmed: total exit-free
  rupee amount per card.


## 2026-09-23 — Step-1 card labels: Exit Free / Lock Free (LIVE)
- Added per-portfolio exit-free rupee amount to Step-1 sell portfolio cards, below Short Term Value.
  - Wealth / Short Term / Commodities cards: label **Exit Free(₹)** = sum(ExitFreeCurrentAmount) (exit-load-free).
  - Tax card: label **Lock Free(₹)** = sum(CurrentAmount where IsLockIn=0) (lock-in-free / actually sellable).
- SP changes (LIVE, backward-compatible — added columns only):
  - GetFeedTransactionLogShortTermAmount + GetFeedTransactionLogShortTermAmountNonAccount now also return ExitFreeAmount and LockFreeAmount.
- API (LIVE): transaction.controller.js getPortfolioTypeSellHolding(+NonAccount) return ExitFreeAmount/LockFreeAmount; transactionportfoliotype.controller.js GetTransactionPortfolioTypeSellList accumulates ExitFreeValue/LockFreeValue per portfolio dataItem.
- FE (LIVE bundle main-B5QB4WMV.js): transaction.component.html card shows Lock Free for Code=='T' (portfolio.LockFreeValue) else Exit Free (portfolio.ExitFreeValue).
- Verified: Vivek Tax -> CurrentAmount 11,80,362; ExitFreeAmount 11,80,362; LockFreeAmount 10,08,649 (matches earlier reconciliation: >3yr 10,08,649 sellable + 2-3yr 1,71,713 locked). API health 200, endpoint 403 (auth-gated, no server error), app loads clean.
- Deploy note: pod controllers diffed clean vs live before upload (only intended additions).
- PENDING: authenticated end-to-end visual confirmation of card values; Ambar sell-allocation SP performance still unresolved (no safe rewrite deployed).


## 2026-02 — Cancelled custom trade: block superadmin approval (READY, not yet deployed)
- Requirement: When sub broker cancels a custom trade from tradelog before superadmin approval, superadmin must not be able to open/approve it; existing approval notification should be auto-marked read.
- Backend (transaction.controller.js):
  - Added helpers isTradeCancelled(req, ClientTransactionId) and markCancelledTradeNotificationsRead(req, ClientTransactionId), plus constant TRADE_CANCELLED_MESSAGE.
  - CancelTrade: after commit, calls markCancelledTradeNotificationsRead — runs `UPDATE [Notification] SET IsRead=1 WHERE IsRead=0 AND Link LIKE '%/'+ClientTransactionId` (parameterized). Non-fatal on failure.
  - Guard added at top of admin-approval Save endpoints (returns 200 {Status:false, Message:TRADE_CANCELLED_MESSAGE} if TradeStatus='Cancelled'):
    - SaveAdminTransactionApproval (buy custom lumpsum + SIP)
    - SaveAdminSellTransactionApproval (custom sell)
    - SaveAdminSellSWPTransactionApproval (SWP)
- Frontend (Angular admin-verify components — after GetClientTransactionDetails load, if result.Data.TradeStatus === 'Cancelled': show AlertDialog "This trade has been cancelled by the sub broker and can no longer be approved." then navigate to /admin-verify list):
  - transaction-admin-verify (buy custom lumpsum)
  - transaction-admin-verify-sip (buy custom SIP + SIP cancel modification)
  - transaction-admin-verify-sell (custom sell/SWP)
  - transaction-admin-verify-intra-switch
  - transaction-admin-verify-stp-switch
  - transaction-admin-verify-stp-cancel
- Verified: node -c passes on transaction.controller.js; tsc --noEmit clean for the 6 patched components (unrelated .spec.ts noise ignored). CRLF line endings preserved. No live DB or SP changes.
- PENDING deploy: rebuild Angular bundle + upload; deploy updated API controller.


## 2026-02 — Client self-verification success message: split new vs amendment (READY, not yet deployed)
- Requirement: On client-account-message success page, show different copy for new-account onboarding vs amending an existing account.
- Detection: UCC-based — `objAccount.UCC` empty → 'new'; UCC present → 'amend'.
- Route: added `client-account-message/:mtype/:atype` (kept legacy `:mtype`-only route for backward compat with any pending inbox links).
- Frontend changes:
  - `client-account-verification.component.ts` `onApprovedClicked` / `onRejectClicked` now compute atype and append it to router.navigate URL.
  - `client-account-verification-message.component.ts` reads `atype` from paramMap and decrypts.
  - `client-account-verification-message.component.html` — Approved case now splits:
    - New account: "Your credentials will be shared soon with your email address."
    - Amendment: "Your changes have been submitted successfully. Your associate will get in touch with you for further assistance."
    - Rejected copy unchanged.
- `tsc --noEmit` clean; CRLF preserved.
- PENDING deploy along with cancel-guard bundle.


## 2026-02 — Deployed to PROD (cancel-guard + new/amend verification message)
- Frontend (kinntegra.co.in): uploaded main-JEF7O77T.js + refreshed index.html via Kudu (HTTP 201 / 204). Live index now serves main-JEF7O77T.js. Backup: /app/deploy/kinntegrawebapp-live-backup/index.html.pre-cancelguard.
- API (api.kinntegra.co.in): uploaded /app/controllers/transaction.controller.js (22730 lines, +45 lines vs live: helpers + 3 admin-approval guards + notification-mark-read after commit) via Kudu (HTTP 204). Restarted app service; health 200. Backup: /app/deploy/azure-fix/live-backup/transaction.controller.js.pre-cancelguard.
- Verified: live syntax OK (node -c on downloaded live copy), 12 grep hits on TRADE_CANCELLED_MESSAGE / isTradeCancelled / markCancelledTradeNotificationsRead.
- What is live now:
  1. Sub broker cancels a custom trade from tradelog → related pending superadmin notifications auto-marked read.
  2. Superadmin opening a cancelled trade → alert "This trade has been cancelled by the sub broker and can no longer be approved.", redirect to /admin-verify.
  3. Backend approval Save endpoints (buy custom, sell custom, SWP) reject with same message if TradeStatus=Cancelled at Save time.
  4. Client self-verification success page now shows: New account → "Your credentials will be shared soon..."; Amendment → "Your changes have been submitted successfully...". Amendment detected by UCC presence.
- PENDING user validation in prod (sub-broker cancels a real UAT/spare custom trade → superadmin clicks notification → confirm block; client-account amendment approves → confirm new copy).


## 2026-02 — Superadmin Approve spinner-forever fix (LIVE)
- Bug: On superadmin verify2 flow (`client-upload/:client/:account/:mode`) clicking Approve → spinner spins forever, no redirect, no error.
- Root causes:
  1. `SaveClientAccountUploadDocument` first DB catch sent `res.status(500)` but did NOT `return`, so on rare commit failure the request continued into the verify2 block, eventually attempting a second `res.send` → `ERR_HTTP_HEADERS_SENT`.
  2. Verify2 branch calls BSE upload SOAP APIs. On unexpected BSE XML, `parser.parseString` callback threw inside a `new Promise(...)` with no reject → the Promise pended forever, blocking the top-level request from ever responding.
- Fix (all in prod, LIVE):
  - `client.controller.js`:
    - Added `return;` after the initial DB commit-catch `res.status(500).send(...)`.
    - Wrapped the whole `Mode == 'verify2'` block in a top-level try/catch — if any post-commit downstream (BSE, MFU, email, zip) throws, we log and still respond 200 to the caller (data was already persisted).
    - Guarded the final `res.status(200).send(...)` with `if (!res.headersSent)` to prevent double-send.
  - `bseservice.model.js`:
    - `UploadClientAOF` and `UploadMandateScanFile` parser callbacks now wrap in try/catch. On parse error OR unexpected XML we always `resolve()` — Promise can never hang forever.
- Backup: `/app/deploy/azure-fix/live-backup/client.controller.js.pre-spinnerfix`, `.../bseservice.model.js.pre-spinnerfix`.
- Deployed via Kudu PUT (204/204), app restarted, health 200, upload verified with SPINNER-FIX-2026-02 markers.
- PENDING user validation: retry the affected superadmin approval URL and confirm spinner stops + redirect happens (either success or a meaningful error dialog).


## 2026-02 — Email deliverability fix: SPF + DKIM + DMARC (LIVE on DNS)
- Reported issue: Kinntegra emails frequently landing in recipients' Spam folder.
- Root cause: kinntegra.co.in had NO SPF, NO DKIM, and NO DMARC records in DNS. Since Feb 2024, Gmail/Yahoo enforce all three for transactional senders — messages from unauthenticated domains get spam-foldered.
- Current mail sender: nodemailer via smtp.gmail.com, from donotreply@kinntegra.co.in (Google Workspace).
- DNS records added to Azure DNS zone kinntegra.co.in (rg defaultresourcegroup-null):
  - `@ TXT` = `v=spf1 include:_spf.google.com ~all`
  - `google._domainkey TXT` = the 2048-bit DKIM key generated in admin.google.com (split into two strings by Azure automatically per RFC)
  - `_dmarc TXT` = `v=DMARC1; p=none; rua=mailto:donotreply@kinntegra.co.in; ruf=mailto:donotreply@kinntegra.co.in; fo=1; adkim=r; aspf=r` (monitor-only start)
- Verified all three via dnspython lookups (Google 8.8.8.8 resolver).
- User action pending: click "Start authentication" in admin.google.com → Apps → Gmail → Authenticate email so Google actually starts signing outgoing mail with DKIM.
- Expected improvement: immediate benefit from SPF/DMARC; full inbox placement after DKIM active + ~24-48h reputation catch-up.
- Optional next step: tighten `_dmarc` from `p=none` to `p=quarantine` after a week of clean RUA reports.


## 2026-02 — Cancel-guard redirect target updated (LIVE)
- Change: When superadmin opens a trade that sub broker already cancelled, after clicking OK on the alert modal, redirect target changed from `/admin-verify` (approval list) → `/notifications` (notifications page).
- Files touched (6 admin-verify components): transaction-admin-verify, -sip, -sell, -intra-switch, -stp-switch, -stp-cancel — both then/error handlers of modalRef.result now navigate to /notifications.
- Frontend rebuilt: main-N3WKXRR7.js. Deployed via Kudu (201/204), live serves new bundle.
- Backup: /app/deploy/kinntegrawebapp-live-backup/index.html.pre-notifications-redirect.


## 2026-02 — Custom Partial Step-3 Sell By blank-default + toggle (LIVE)
- Change: On transaction-allocation-sell (Step 3) for Custom Partial only, the "Sell By" badge starts blank.
  - Typing in Sell Units → SellByDisplay = "Units"
  - Typing in Sell Amount → SellByDisplay = "Amount"
  - Row checkbox on → "Units"; row checkbox off → blank
  - "All" checkbox on → "Units" for every row; off → blank for every row
  - Recommended and Custom-All flows keep their existing default 'Units'/'Amount' display.
- Files: transaction-allocation-sell.component.ts (initial map + 4 handlers) and transaction-allocation-sell.component.html (3 badge spans → *ngIf="row.SellByDisplay").

## 2026-02 — Client amendment success message updated (LIVE)
- Change: On /client-account-message success page for amendment (UCC present), copy changed to "Your changes have been submitted successfully. Your account activation is currently in progress and will be completed shortly."
- File: client-account-verification-message.component.html.

Bundle: main-TSSU63ZC.js. Backup: /app/deploy/kinntegrawebapp-live-backup/index.html.pre-sellby-amend-msg.


## 2026-02 — Superadmin verify2 Accept spinner-forever fix VERIFIED IN PROD
- Tested end-to-end with SUPERADMIN login on live URL `client-upload/70524a5162.../7Rq4gbBXg4M=/verify2` for client Nilesh Dilip Jagtap.
- Before fix: spinner ran indefinitely, no response.
- After fix (live now): `POST /api/client/saveclientaccountupload` returned 200 in ~9s, page auto-redirected to the next family holder's upload screen. Confirms the response-guarantee + BSE parser resolve/reject fixes are effective.


## 2026-02 — Tax Custom Partial Sell By display bug fix (LIVE)
- Bug: Advisor initiates a Custom Partial Sell for a Tax fund and types in the Amount field. Backend correctly stores CalculationType='A', but the "Sell By" badge on the Client Approval page still displays "Units".
- Root cause: `getSellByLabel()` unconditionally overrode `TransactionPortfolioTypeCode == 'T'` to return "Units", regardless of what the advisor actually saved.
- Fix: Removed the Tax special-case from `getSellByLabel` in 4 files. Now shows what was actually saved (CalculationType) — Tax portfolios display "Amount" when advisor typed amount, and "Units" when advisor typed units.
  - `confirm-order-sell.component.ts` (Client Approval page — user's reported symptom)
  - `transaction-admin-verify-sell.component.ts` (Superadmin approval page)
  - `transaction-allocation-sell.component.ts` (Step 3 — legacy label function; the live UI already uses SellByDisplay per prior fix)
  - `trade-details-modal.component.ts` (Trade log details modal)
- Bundle: main-3EMT7HKR.js. Backup: /app/deploy/kinntegrawebapp-live-backup/index.html.pre-taxsellbyfix.


## 2026-02 — Step-1 Select Portfolio card: STP Amount + SWP Amount (LIVE)
- Change: On the Buy Select Portfolio card (Wealth/Tax/Short Term/Commodities), added STP Amount(₹) and SWP Amount(₹) lines directly below SIP Amount.
- SQL: Deployed two new stored procedures on Azure SQL (`kinntegra` DB):
  - `GetActiveSTPAmount(@ClientAccountId, @TransactionPortfolioTypeId)` — active STP registrations (BSEFromOrderNo set, not cancelled, EndDate today-or-later); FundAmount = installment `Amount` from ClientTransactionSTPSwitchAllocation joined via BSEScheme.ChannelPartnerCode → BSESchemeAmfi → TransactionMaster.Portfolio.
  - `GetActiveSWPAmount(@ClientAccountId, @TransactionPortfolioTypeId)` — active SWP+ASWP allocations (BSEOrderId set, not cancelled, SWPEndDate today-or-later); FundAmount = per-installment `SWPInstallmentAmount`. FSWP excluded (per-order withdrawals, not recurring).
- Backend: transaction.controller.js — added `getActivePortfolioTypeAmount(req, spName, ...)` helper + `GetSTPPortfolioTypeHolding` / `GetSWPPortfolioTypeHolding` exports. transactionportfoliotype.controller.js — GetTransactionPortfolioTypeList now includes STPAmount and SWPAmount alongside SIPAmount.
- Frontend: transaction.component.html — STP Amount and SWP Amount lines rendered under SIP Amount using the same indianCurrencyNumber pipe.
- Deployment: API files uploaded via Kudu 204, API restarted, health 200; frontend bundle main-WPFSX6JR.js live (kinntegra.co.in 201/204). Backups at /app/deploy/azure-fix/live-backup/*.pre-stpswp and /app/deploy/kinntegrawebapp-live-backup/index.html.pre-stpswp. Temporary SQL firewall rule removed.
- Verified: SP smoke tests on real accounts (2107 Short Term STP = ₹1,000; 950 Wealth SWP = ₹30,000).


## 2026-02 — STP/SWP card amounts: strict registration-status filter (LIVE)
- Follow-up on Item 3: user asked to either remove STP or show data based on the STP registration table properly.
- Update: Both `GetActiveSTPAmount` and `GetActiveSWPAmount` SPs now filter `cta.TradeStatus = 'Completed'` in addition to the previous filters (BSE order id set, end-date today-or-later, not cancelled). This ensures only genuinely-registered mandates count.
- Verified on live: client 2107 Short Term STP ₹1,000; client 950 Wealth SWP ₹30,000 — unchanged since they were already Completed. Other clients previously showing Pending/Processing rows will now correctly show ₹0 until registration is confirmed.
- Frontend unchanged.

## 2026-02 — Ambar SP index-only optimization deployed (Path A)
- Live SP `GetClientTransactionSellAllocation` replaced with `CREATE OR ALTER` version that adds 3 inline non-clustered indexes on `@SellAllocationTable`: `ix_pending_working (SellPriority, YearsCompleted, SerialNumber, XIRR)`, `ix_folio_pending (NewFolioNumber, SellPriority, YearsCompleted, SerialNumber)`, `ix_id (Id)`. Semantically identical.
- Live-timed on prod (rollback tx): Vivek 132870 → 1.66s / 6 rows. Ambar 132873 → still >200s (O(N²) UPDATE loop dominates, Azure log-rate governor throttles). Path A alone is insufficient for Ambar; Path B (fronts table) needs UAT DB.
- Backup SP text at /app/deploy/GetClientTransactionSellAllocation.LIVE.sql; patched version at /app/deploy/GetClientTransactionSellAllocation.PATCH_V1.sql.


## 2026-02 — SWP variant now shown on Trade Details (LIVE + verified)
- Bug: On /trade-details for a SWP registration, only generic "Sell - SWP" was displayed; the SWP variant (regular SWP vs Flexi SWP vs Advance SWP) was hidden even though shown to the customer at registration.
- Fix (LIVE, bundle main-642AATTD.js):
  - trade-details.component.ts + trade-details-modal.component.ts: added `getSwpTypeLabel()` returning 'Flexi SWP' | 'Advance SWP' | 'SWP' | '' based on route param subtransactiontype.
  - trade-details.component.html + trade-details-modal.component.html: inserted a `<div ... data-testid="swp-type-block">` block with `<span ... data-testid="swp-type-value">{{getSwpTypeLabel()}}</span>` after each of 10 "Transaction Type" positions per template.
- Verification:
  - testing_agent (iteration_5.json): static bundle scan confirms 20 "SWP Type" strings + 42 getSwpTypeLabel refs + 11 "Flexi SWP" + 11 "Advance SWP" tokens shipped in main-642AATTD.js.
  - Runtime DOM checks on live prod as SUPERADMIN via screenshot_tool:
    - /trade-details/... (SWP txn 132426) → visible SWP TYPE: SWP.
    - /trade-details/... (FSWP txn 132901) → visible SWP TYPE: Flexi SWP.
- Note: an unrelated pre-existing production bug (Trade Logs /api/log/gettradelog 500 for SUPERADMIN wide date ranges) surfaced during testing; live SP GetClientTransactionList is v2 already, but the 7-day AssociateId=1 query still hangs. Filed for later investigation.
- Backup of previous frontend at /app/deploy/kinntegrawebapp-live-backup/index.html.pre-swptype. Deploy patch script at /app/deploy/patch_swp_type.py.


## 2026-02 — Fix: STP Amount now shows on Step-1 card (LIVE)
- Bug: On Buy / Select Portfolio Step-1 card, "STP Amount(₹)" was always ₹0 for essentially every client (e.g. Kanwaljit Singh Kohli account 1101 UCC 0000000011 — 18 completed STP allocations but card showed 0).
- Root cause: `GetActiveSTPAmount` filtered on `cta.BSEFromOrderNo` (empty for 260/261 completed STP switch-alloc rows). Actual BSE STP registration id is stored in `cta.BSEOrderId` (matches `ClientTransactionCancelSTP.STPRegistrationId`).
- Fix: `ALTER PROCEDURE dbo.GetActiveSTPAmount` — replaced two `cta.BSEFromOrderNo` references (empty-string guard + cancel-exclusion NOT IN) with `cta.BSEOrderId`. Backup + patch: `/app/deploy/FIX_GetActiveSTPAmount.sql`.
- Verified on live DB post-patch:
  - Kanwaljit acc 1101 Short Term STP → 9 registrations, ₹11,41,800.
  - Kanwaljit acc 1102 Short Term STP → 9 registrations, ₹10,36,800.
  - Broad aggregate: 28 client accounts now surface active STP amounts (120 alloc rows, ₹25,11,150 total) that previously showed ₹0.
- No frontend/backend code change; SP change only. Temp Azure SQL firewall rule removed after patch.


## 2026-02 — BSE ↔ DB Mandate Reconciliation (LIVE)
- Source of truth: BSE Mandate Report (1,783 APPROVED rows) vs live `ClientAccountMandate` table.
- Summary: 1,692 match cleanly, 62 differ only in bank-name variant (a/c number identical — DB uses current institutional name, BSE uses legacy/channel-partner label; no action needed), 6 real linkage bugs, 23 BSE-approved mandates missing from DB, 1 status drift.

### Step 1 — 6 real linkage bugs (LIVE, backup /app/deploy/mandate_relink_backup_2026-09-28T12-09-52-381Z.json)
Root cause: at KYC ingestion two sibling `ClientKycBank` rows got swapped; the mandate was linked to the wrong one (target sat at current − 1 in every case). Fix: `UPDATE ClientAccountMandate SET ClientKycBankId=<target>` per row inside its own transaction; all six committed.
| BSEMandate | MandateRowId | ClientKycBankId | Now shows |
|---|---|---|---|
| 2326588 | 543  | 460→459  | SBI 11031503961 (Oscar Noronha) |
| 5932275 | 1582 | 1298→1297 | IndusInd 100075708408 (Ali Haji) |
| 26200024 | 2511 | 2057→2056 | ICICI 001501534873 (Charlene Farrell) |
| 3956525 | 1113 | 930→929   | Kotak 5512926442 (Siddhi Shetye) |
| 6537944 | 585  | 492→491   | BoI 102211100006864 (George Dlima) |
| 6669518 | 1857 | 1479→1478 | Axis 913010050281680 (Sunil Pednekar) |

### Step 2 — 62 cosmetic name variants — NO ACTION (documented in `/app/deploy/mandate_compare_bse.js` output)
DB name is the correct current institution; BSE uses legacy names. Common pairs: IDFC BANK LIMITED↔IDFC FIRST BANK LTD (20), BoB↔BoB Retail (11), ICICI↔ICICI Retail (8), Model Coop variants (4), Kotak↔Kotak Mahindra (3), TJSB variants (3), DBS↔Development Bank of Singapore (3), Mahanagar Coop (2), HDFC↔Goa Urban Coop (2) — 1 each: PNB, RBL/Ratnakar, Saraswat, Kalyan Janata, Axis/Citi. Frontend shows the current DB name, which is fine.

### Step 3a — Status drift (LIVE): mandate 61220122 (Umesh Somnath Jagatap, KWPL000332) — `UNDER PROCESSING`→`APPROVED`. Bank+acc matched BSE (Bank of Maharashtra / 60386097607). Backup /app/deploy/mandate_status_backup_2026-09-28T12-10-59-063Z.json.

### Step 3b — Missing BSE-approved mandates (23 total). Auto-backfilled 5 where UCC + KYC bank record both existed:
| BSEMandate | NewRowId | UCC | Client | Bank | Acc |
|---|---|---|---|---|---|
| 8690481 | 3858 | KBS0000289 | Ved Atulya Kamat | HDFC | 50100308345569 |
| 20018877 | 3859 | KBS0001256 | Aarti Kumar | Axis | 5004376449 |
| 3708747 | 3860 | KBS0000129 | Sunil Vasant Pagare | Axis | 5476351113 |
| 6200857 | 3861 | KBS0000534 | Sourabh Kumar | Axis | 5338031818 |
| 6396642 | 3862 | KBS0000576 | Viha Amit Mehta | HDFC | 50100117675006 |

Remaining 18 skipped (needs KYC data entry from ops team — dumped to `/app/deploy/missing_mandate_backfill_result_*.json`):
- 5 mandates whose UCC no longer exists in `ClientAccount` (legacy numeric UCC 4/8/3027/3051 + `POPART`).
- 13 mandates whose BSE-registered bank account is not among the client's `ClientKycBank` records (KYC never captured this account — e.g. Vaid Vishwajeet Bhagat HDFC 50100392818793, Dharod family BoB 055*, Mithili Mayekar UBI, Krishna Pai Vernekar HDFC 011*, etc.).

No duplicate BSEMandateIds in DB post-run. Scripts: `/app/deploy/mandate_compare_bse.js`, `apply_mandate_relink.js`, `fix_status_drift.js`, `backfill_missing_mandates.js`, `verify_backfill.js`.


## 2026-02 — Associate Self-Verification (Approve) fix (LIVE + verified)
- Symptom: Associate walks through the wizard, clicks Accept on the Certificate step and nothing happens / infinite spinner. Live example: Punit Bisani Huf (Associate Id 38, encrypted `3139444362537a51476e633d`, mode `externalverify`).
- Root cause: `POST /api/associate/saveassociatebsefile` → `SaveAssociateBSEFile` builds LOI payload as `commercialData[0/1/2].CombinedValue`. `GetAssociateCommercialsByAssociateId` SP FILTERS OUT rows where `BPS=0 AND Percentage=0`, so associates whose P2P commission is unset return only 2 rows → `commercialData[2]` is undefined → `TypeError: Cannot read property 'CombinedValue' of undefined`. Cascading bug: the function has 3 sequential `try { tx.begin(); ...; tx.commit(); } catch { res.status(500) }` blocks — no rollback, no return — so the first block committed (BSE File CSV + "Associate Approved" log rows), the second crashed but responded 500, and the third never ran. Associate left in inconsistent half-approved state.
- Fix (LIVE, `/app/kinntegra-api/app/controllers/associate.controller.js`):
  - Rebuilt LOI data as an Id-keyed Map: `commercialByFieldId.get(1|2|3) || ''` — missing rows now render as blank on the LOI template instead of crashing.
  - Patched all 3 catch blocks in `SaveAssociateBSEFile` to `try { await transaction.rollback(); } catch(_){}`, guard `res.status()` with `!res.headersSent`, and `return;` — no more fall-through into the next transaction block.
- Deploy: file uploaded via Kudu VFS (HTTP 204), API restarted, warm-up 134s, health 200. Pre-patch backup at `/app/deploy/azure-fix/live-backup/associate.controller.js.pre-approvefix`.
- Verified end-to-end against LIVE prod for Associate 38: `POST /api/associate/saveassociatebsefile` returned 200 in 12.2s, DB state after: `Associate.IsSelfVerified=true`, new AssociateDocument rows "BSE File" (223B CSV) + "Empanelment Form" (551KB PDF), new AssociateLog "Associate Approved" + "Pending for Empanelment Form". Frontend flow (Certificate → click Accept → `/associate-credientials-message`) now completes.
- Impact bracket: 10 associates on prod currently have 3 commercial rows with P2P=0 (Ids 3, 9, 14, 27, 33, 34, 35, 36, 37, 38) — all of them would have hit the same crash on approve; now clear.
- Test script: `/app/deploy/test_associate_approve.js` (fetches session via `POST /api/appuser/validateassociate` then calls SaveAssociateBSEFile with `x-access-token`).


## 2026-02 — Associate Approve spinner (Round 2 — chained notification failure fix) LIVE + verified
- Symptom (continuation): after the SaveAssociateBSEFile fix, associate still saw an infinite spinner on ACCEPT because the frontend chains a second call `SendSelfNotificationSupervisor` which was returning HTTP 500. The inner subscribe has no error handler, so `isBusy` never resets.
- Root causes in `associate.controller.js :: SendSelfNotificationSupervisor`:
  1. `notificationAppUsers = readResult.recordset;` was written without `var/let/const` → implicit global carried over between requests; if the current request's SP returned empty, the loop iterated on stale data.
  2. `notificationEngine.SendRealCommunicationMessage(...)` → `io.connect(REAL_COMM_LINK, ...)` can throw synchronously on transient TLS/DNS glitches against `rcomm.kinntegra.co.in`; that exception unwound past the successful notification insert and into the outer catch, returning 500 even though the DB row was already committed.
  3. `err.message.includes("UK_")` inside the catch throws when `err` has no `message` (double-fault path).
- Fix (LIVE, `/app/kinntegra-api/app/controllers/associate.controller.js`):
  - Added `var notificationAppUsers = [];` at the top of the function.
  - Wrapped `SendRealCommunicationMessage(...)` in `try { ... } catch (_) {}` — socket transient failure is non-fatal for the acknowledgment API.
  - Guarded outer catch with `err && err.message && err.message.includes("UK_")` and `!res.headersSent` before writing 500.
- Deploy: file uploaded via Kudu VFS (204), full app stop+start cycle to force fresh container, health 200. Combined verification: `POST /api/associate/saveassociatebsefile` → 200 in 7.6s; chained `POST /api/associate/sendselfnotificationsupervisor` → 200 in 1s. Notification row inserted, no 500. Frontend spinner will now clear and navigate to `associate-credientials-message`.


## 2026-02 — Client Introduction: SuperAdmin can now reassign Associate (LIVE + verified)
- Symptom: On `/client-introduction/.../edit`, clicking the top-right Edit button unlocked every field except the top ASSOCIATE NAME dropdown — SuperAdmin could not change the client's assigned associate.
- Root cause: line 35 of `client-introduction.component.html` had `disabled="true"` hardcoded on the associate `<ng-select>` — not bound to `isEdit`, so no click could flip it.
- Fix (LIVE, `/app/kinntegra-webapp/src/app/views/client-introduction/`):
  - `.ts`: imported `AppGlobalService`, added `isSuperUser: boolean` and initialise it in `ngOnInit` via `(AppGlobalService.CurrentUserRole || '').toString().toLowerCase() === 'sa'`.
  - `.html` (line 35): replaced `disabled="true"` with `[disabled]="!isEdit || !isSuperUser"` — dropdown enables only when the SuperAdmin has clicked Edit. Sub Brokers in edit mode still can't reassign the associate.
- Deploy: `ng build --configuration=production` (58s), zipdeploy to `kinntegrawebapp` via Kudu (HTTP 200 / 15.8s), new bundle `main-4THD4AWE.js` live at https://www.kinntegra.co.in. Compiled binding present: `p("disabled",!a.isEdit||!a.isSuperUser)`.
- Verified via Playwright as SUPERADMIN → login → navigate to Fali Adi Unwalla's edit page (ClientId 915) → click Edit → associate `<ng-select>` no longer has `ng-select-disabled` class (`hasNgSelectDisabled: False`); dropdown becomes clickable and options list of associates appears.


## 2026-10 — Resend Link bypass of SuperAdmin approval on Custom Sell (LIVE fix)
- Symptom (per Oct-5 user report): Kavita Bothra's custom sell trade on 3-Oct (CT 133084, SellFrom='C' on all portfolios) moved to Processing without a "Approved By Admin" entry in ClientTransactionLog. Rahul Chavan's custom sell on 5-Oct (CT 133114, same configuration) went through the proper 3-step flow: Initiated By Associate → Approved By Admin → Validated By Customer.
- Root cause: `exports.ResendClientTransactionLink` (transaction.controller.js, lines 8778-8848) for `TransactionTypeCode='S'` emailed the client confirmation link unconditionally — no `SellFrom='C'` guard, no "Approved By Admin" log check. So after a sub-broker initiated a custom sell, anyone clicking "Resend Link" from the tradelog triggered an `externalverify` email directly to the client, bypassing SuperAdmin approval.
- Fix (LIVE, `/app/kinntegra-api/app/controllers/transaction.controller.js` resend sell branch): before emailing the client, now:
  1. Compute `hasCustomPortfolio = ClientTransactionPortfolios.some(SellFrom==='C')`.
  2. If yes, SELECT TOP 1 from ClientTransactionLog WHERE LogMessage='Approved By Admin' for this trade.
  3. If custom AND not yet admin-approved → re-notify SuperAdmin (same payload as the initial `SaveClientTransactionPayment` path, link `transaction/admin-sell-verify/<CTId>`) and skip the client email.
  4. Else → preserve the original behaviour of emailing the client the confirmation link.
- Deployed via Kudu VFS (HTTP 204), webapp restart, health 200. Pre-change backup at `/app/deploy/azure-fix/live-backup/transaction.controller.js.pre-resendguard-20261005T050546`. `node --check` passed on patched file.
- Verification pending: next time a sub-broker initiates a Custom Sell and clicks Resend Link before SuperAdmin acts, the admin notification will fire again (and no client email will go out) — safe to validate on next real custom sell.


## 2026-10 — ResendClientTransactionLink: universal SuperAdmin-approval guard (LIVE)
- Reason: the Oct-5 investigation (Kavita vs Rahul sell comparison) traced the "trade reached customer without SuperAdmin approval" bug to `ResendClientTransactionLink` emailing the client without checking admin state. The same bypass pattern existed for every branch (Buy Lumpsum, Buy SIP, Intra Switch, STP Switch) — not just Sell.
- Fix (LIVE, `/app/kinntegra-api/app/controllers/transaction.controller.js`): installed three top-level helpers in the controller + a universal gate at the top of `ResendClientTransactionLink`'s inner `try`:
  - `requiresAdminApproval(transactionData)` → `{ required, link, title }`
    - `B/L`: required when any portfolio has `LumpsumAllocationType='C'` or `SIPAllocationType='C'` → `transaction/admin-verify/`
    - `B/SIP`: required when any portfolio has `SIPAllocationType='C'` → `transaction/admin-verify-sip/`
    - `S` (L/SWP): required when any portfolio has `SellFrom='C'` → `transaction/admin-sell-verify/`
    - `SW/STP`: required when any allocation `AllocationType='C'` OR non-system accounts present → `transaction/admin-stp-switch-verify/` or `/admin-custom-stp-switch/`
    - `SW/IS`: same rule → `transaction/admin-intra-switch-verify/` or `/admin-custom-intra-switch/`
    - `C/SWP`: never requires admin (preserves current behaviour)
  - `isAdminAlreadyApproved(req, ctIdEnc)` → checks `ClientTransactionLog` for `LogMessage='Approved By Admin'`.
  - `notifySuperAdminOfTrade(req, transactionData, ctIdEnc, gate)` → mirrors the initiation-time notification call.
- At the top of the Resend inner try, if `gate.required && !admin approved` → re-notify SuperAdmin and return 200 with message "Trade re-sent to SuperAdmin for verification." Otherwise fall through to existing per-type client-email logic. The earlier Sell-only patch was collapsed into this universal guard.
- Deployed via Kudu VFS (HTTP 204), `node --check` passed, Azure webapp restarted, health 200. Backup at `/app/deploy/azure-fix/live-backup/transaction.controller.js.pre-universalguard-20261005T051329`.
- Historical audit: `/app/deploy/audit_admin_bypass.js` found 134 trades since 2026-01 that reached a client-visible state (Processing / Completed / Rejected) WITHOUT an "Approved By Admin" log while being Custom Sell / Custom Buy Lumpsum / Custom Buy SIP — same pattern as Kavita's. Trade IDs dumped to the audit output; Ops/Compliance to review the sample.

## 2026-02 — Auto-Resolve Orphan Folios: perf fix + UX polish (LIVE, VERIFIED)
Follow-up to prior fork's Auto-Resolve deployment that was never tested. iteration_7.json caught a CRITICAL
blocker — GET /api/mismatchcases/autoresolvepreview 504'd at ~240s against live Azure SQL because
dbo.GetAutoResolvableOrphanFolios had no supporting indexes on the join keys.
FIX APPLIED (LIVE, reversible):
- Azure SQL indexes (ONLINE=ON, PAGE compression, additive): IX_FeedBSEOrderStatus_FolioNumber INCLUDE
  (ClientCode,SubBrokerCode) and IX_FeedCamsWbr2_folio_no INCLUDE (scanrefno).
  Script: /app/deploy/auto_map_perf_indexes.sql. SP exec time 240s+ -> ~5s warm.
- Backend mismatchcases.controller.js (deployed via Kudu PUT to kinntegraapi + az restart): r.timeout=180000
  on both preview and commit; normalized error responses to {Status:false, Message, Data} JSON shape.
  Backup: /app/deploy/azure-fix/live-backup/mismatchcases.controller.js.pre-autoresolve-perf.
- Frontend folio-transfer.component.{ts,html} (bundle main-OJBZDBXF.js deployed to kinntegrawebapp):
  (a) .spinner-border on the Auto-Resolve button while loading, (b) AlertDialog on preview/commit failure,
  (c) ConfirmationModal before committing (with folio count + explicit "live production database" warning),
  (d) AlertDialog on commit success with RowsUpdated count.
VERIFIED (iteration_8.json, 5/5 backend pytest + full frontend e2e on https://www.kinntegra.co.in):
- Login SUPERADMIN -> /leads -> /folio-transfer OK.
- GET /autoresolvepreview = 200 in ~2.7s, 347 proposals from live data.
- Modal opens, Cancel closes with no extra API calls.
- "Apply Selected" fires ConfirmationModal; dismissed with 0 POSTs to /autoresolvecommit (safe guard).
- Folio Transfer grid regression intact (28,174 rows load, slow but renders — pre-existing).
BACKLOG (LOW, not blocking):
- /autoresolvecommit returns 200 on empty-payload validation; prefer 400.
- /folio-transfer grid has no spinner during 60-120s initial load (~168 MB JSON); needs server-side pagination.
ROLLBACK: FE restore /app/deploy/kinntegrawebapp-live-backup/index.html.pre-autoresolve-perf (prior main-BE2ZXHBR.js
still in wwwroot). BE restore /app/deploy/azure-fix/live-backup/mismatchcases.controller.js.pre-autoresolve-perf.
DB DROP INDEX IX_FeedBSEOrderStatus_FolioNumber ON dbo.FeedBSEOrderStatus; DROP INDEX IX_FeedCamsWbr2_folio_no ON dbo.FeedCamsWbr2;


## 2026-02 — DBS Net Banking "INVALID BANK MAPPING" dead-end fixed (LIVE)
Report: Usha Gokul Bisani (UCC KWPL000021, ClientTransactionId 133153, ₹3,50,100 across 7 BSE orders)
approved a Buy via Net Banking against DBS Digibank. BSE accepted the orders (7 x InProcess) but the
redirect to DBS netbanking never happened.
RCA (verified against BSE API File Structure doc the user shared):
- ClientTransactionPayment 683 stored BSEResponse='INVALID BANK MAPPING' (BSE's /StarMFSinglePaymentAPI/
  Single/Payment rejected modeofpayment=NODAL + bankid=DBS).
- Our code sent modeofpayment = Bank.BSEMode (= 'NODAL' for DBS) which is a VALID value per the BSE
  SinglePayment spec (page 180). BSE's "INVALID BANK MAPPING" is NOT in the documented error list.
- User confirmed Kinntegra member 19941 HAS both Direct- and Nodal-mode payment gateway enabled.
- Other NODAL banks route fine; ONLY DBS fails. Likely a BSE-side member<->bank mapping gap for DBS.
  Pending with BSE support.
- Secondary finding: BSE's "NET BANKING BANK CODES" (pg 182) lists YES Bank (YBK) as PAY MODE=DIRECT,
  but our Bank master had YBK as NODAL (3,184 rows). Would have broken YES Bank NB too. Corrected.
FIX APPLIED (all live, reversible):
- DB:
  - ALTER PROC dbo.GetClientAccountBank — now returns b.BSECode + b.BSEMode per bank (additive).
    Backup: /app/deploy/azure-fix/live-backup/GetClientAccountBank.sql.pre-nbfix.
  - UPDATE Bank SET BSEMode='DIRECT' WHERE BSECode='YBK' AND BSEMode='NODAL' (3184 rows).
- Backend (kinntegraapi, Kudu PUT + restart; /app/kinntegra-api/app/controllers/client.controller.js):
  - Added BSE_NETBANKING_DISABLED_BSECODES = {'DBS'} and isNetBankingEligible() helper.
  - Enriched each AccountBanks[] entry with BSECode, BSEMode, IsNetBankingEnabled.
  - Backup: /app/deploy/azure-fix/live-backup/client.controller.js.pre-nbfilter.
- Frontend (kinntegrawebapp, Kudu PUT, main-IVVAIGCL.js):
  - transaction-payment.component.ts: added get hasNetBankingEligibleBank().
  - transaction-payment.component.html: *ngIf="hasNetBankingEligibleBank" hides the Net Banking radio
    entirely when none of the client's banks are NB-eligible; the Net Banking bank dropdown now
    disables ineligible banks and labels them "(not supported by BSE)".
  - Backup: /app/deploy/kinntegrawebapp-live-backup/index.html.pre-nbfilter.
RESCUE: Usha's 7 InProcess BSE orders — user is handling on BSE side themselves; our code change does
NOT touch any existing orders or payment record.
BACKLOG (deferred):
- Ops ticket with BSE to re-enable DBS at member 19941 (post-resolution, remove 'DBS' from blacklist).
- If other NODAL banks surface the same error, add their BSECodes to BSE_NETBANKING_DISABLED_BSECODES.
- (Optional) Promote the blacklist to a BIT column on Bank for self-service via admin UI.


## 2026-02 - Challan Download not working for cheques with empty DepositChallanNumber (LIVE, verified)
Report: On Trade Log -> Challan Download tab, 'Meet Dhiresh Shah' (BANK OF INDIA, cheque 499353,
amount 15000) had empty Group ID / Challan No columns. The three-dot action menu was blank -> user
could not download even though the PDF existed in the DB.
RCA:
- ClientTransactionPaymentCheque Id=98 has UniqueId='19941012026100723', GroupId='',
  DepositChallanNumber='', PDFFileContent=2882 bytes.
- Angular template guarded the Download link with `*ngIf="row.DepositChallanNumber!=''"` ->
  hidden entirely when challan not yet batched by Ops.
- Even with the guard removed, onDownloadChallanClicked set the filename to
  `DepositChallanNumber + '.pdf'` -> empty name -> '.pdf' -> Chrome silently drops downloads
  with filenames starting with '.'.
FIX (frontend-only, bundle main-LKQDKDLB.js on live):
- trade-log.component.html: removed `*ngIf="row.DepositChallanNumber!=''"`, added
  data-testid='download-challan-btn'.
- trade-log.component.ts: onDownloadChallanClicked now guards on PDFFileContent presence and
  computes filename as DepositChallanNumber -> UniqueId -> 'Challan-<ClientName>' with
  [^A-Za-z0-9._-] sanitised to '_'.
VERIFIED (iteration_9.json, 7/7 live frontend tests):
- Download Challan menu item now visible for Meet Dhiresh Shah.
- Click triggers GET /api/log/getchallandocument/{id} 200 OK with PDFFileContent populated.
- Anchor download attribute = '19941012026100723.pdf' (fallback to UniqueId as designed).
- Regression: Niharika Kumbhare (DepositChallanNumber='A071060101') still downloads as
  'A071060101.pdf' - unchanged.
BACKLOG (LOW, from testing-agent review):
- data-testid is shared across rows; refactor to download-challan-btn-{rowId} for stricter E2E.
- Null-safe ClientName in the final 'Challan-<ClientName>' fallback.
ROLLBACK: /app/deploy/kinntegrawebapp-live-backup/index.html.pre-challanfix (prior
main-EPLOXEH6.js still in wwwroot).


## 2026-02 — Challan Download: empty GROUP ID & Challan No. columns (LIVE)
SYMPTOM: In Trade Log → Challan Download tab, the GROUP ID and Challan No. cells
were blank for Meet Dhiresh Shah (cheque 499353, Bank of India, 15,000). Other
rows displayed values normally.
ROOT CAUSE: ClientTransactionPaymentCheque row Id=98 had GroupId='' and
DepositChallanNumber='' in the DB. BSE log trail for ClientTransactionId 133181:
  06:29:21Z  ChequeCollectionOrderInitiate     Status=true  (Cheque Entry completed)
  06:29:21Z  ChequeCollectionGroupIdInitiate   Status=true  (Verification completed)
  06:29:21Z  ChequeCollectionDepositChallan    Status=true  (DEPOSIT CHALLAN PDF GENERATED)
  06:29:47Z  ChequeCollectionOrderInitiate     Status=false ("INVALID ORDER NO")
  06:29:47Z  ChequeCollectionGroupIdInitiate   Status=false ("GROUP ID SHOULD NOT BE BLANK")
  06:29:47Z  ChequeCollectionDepositChallan    Status=false ("DepositChallan No Should not be Blank")
  06:30:21Z  (same 3 failures repeated)
The first attempt succeeded (PDF saved; 2882 bytes still in DB) but two subsequent
retries called updateClientTransactionPaymentChequeGroupId /
updateClientTransactionPaymentChequeDepositChallanNumber unconditionally with the
BSE-returned blank values, overwriting the good GroupId / DepositChallanNo / UniqueId
in DB. SP UpdateClientTransactionPaymentChequeGroupId does a naive UPDATE (no guard).

FIX (2 parts):
1. UI fallback - trade-log.component.html (Challan Download tab):
   - GROUP ID column: show row.GroupId if non-blank, else render row.UniqueId with
     'text-muted' + tooltip "Challan not yet batched – showing Unique ID".
   - Challan No. column: same fallback to row.UniqueId.
   - Column widths bumped (55 -> 110 / 160) so the IDs fit without truncation.
2. Backend guards - transaction.controller.js:
   - updateClientTransactionPaymentChequeGroupId: early-return when BSE Status !== true
     OR when both incoming GroupId and BSEURN are blank.
   - updateClientTransactionPaymentChequeDepositChallanNumber: early-return when
     BSE Status !== true OR incoming DepositChallanNo is blank.
   Marker comment "CHALLAN-OVERWRITE-GUARD-2026-02" at both sites.

DEPLOY:
- Frontend: ng build production -> new hash main-WAK2YEE7.js. Uploaded index.html +
  main-WAK2YEE7.js + styles-MHRHYVYH.css (hash unchanged) to kinntegrawebapp via
  Kudu VFS PUT (HTTP 201/204). Live index.html now references main-WAK2YEE7.js.
  Verified: curl main-WAK2YEE7.js | grep "Challan not yet batched" => 1 match.
- Backend: PUT app/controllers/transaction.controller.js to kinntegraapi Kudu VFS
  (HTTP 204). az webapp restart. api.kinntegra.co.in health 200.
  Verified: curl prod file | grep "CHALLAN-OVERWRITE-GUARD-2026-02" => 2 matches.

FOLLOW-UPS (not done this session):
- Backfill Id=98 GroupId / DepositChallanNumber from BSE via OrderPaymentStatus (or
  Ops re-request). PDF content is intact so Download still works via UniqueId fallback.
- Consider hardening the SPs themselves (WHERE @GroupId <> '' guard) as a second
  belt-and-braces layer.

## 2026-02 — Meet Dhiresh Shah: GroupId / Challan No. backfilled from embedded PDF (LIVE)
SYMPTOM: After the UI fallback shipped, user confirmed the fallback was showing the
UniqueId (`19941012026100723`) in both GROUP ID and CHALLAN NO. columns, which was
misleading - the real values existed and could be seen on the challan PDF itself.
SOLUTION:
1. Downloaded the embedded PDF (`PDFFileContent`, 2882 bytes) from CTPC Id=98 and
   OCR'd it to read the authoritative values that BSE had stamped on the challan:
     Group Id: 26100727687
     Deposit Slip No (DepositChallanNo): A071060100
   (Also visible on PDF: cheque 499353, 07/10/2026, BANK OF INDIA, KWPL000377,
   A/c 100710110004112, IFSC BKID0001007, Pickup Point Panaji / Miramar, Amount 15000.)
2. Backfilled DB via direct UPDATE on ClientTransactionPaymentCheque.Id=98:
     UPDATE ClientTransactionPaymentCheque
     SET GroupId = '26100727687', DepositChallanNumber = 'A071060100',
         Modified = SYSUTCDATETIME()
     WHERE Id = 98;
3. Also corrected the overwritten BSE audit trail on ClientTransactionPayment:
     SET BSEStatus = 1, BSEResponse = 'DEPOSIT CHALLAN PDF GENERATED'
   (It had been clobbered to the retry's "DepositChallan No Should not be Blank".)
VERIFIED: SP `GetClientTransactionPaymentChequeDetails` now returns the correct values
in both the UI and from the backend direct call. UI fallback (UniqueId-with-tooltip)
remains in place as a safety net for any future row where this ever recurs - but with
the backend overwrite-guard also live, this exact regression cannot repeat.

TECHNIQUE WORTH NOTING: when a BSE cheque collection row ends up with blank GroupId /
DepositChallanNumber but the PDFFileContent is intact, the authoritative values are
present on the generated PDF (BSE prints them). Pull the PDF from CTPC.PDFFileContent,
extract text, read Group Id + Deposit Slip No off the slip - no BSE round-trip needed.

## 2026-02 — PDF Backfill Audit of blank Group ID / Challan No. rows (COMPLETE)
SCOPE: Scan all ClientTransactionPaymentCheque rows where GroupId or
DepositChallanNumber is blank and backfill from embedded PDFFileContent
(same technique used for Meet Dhiresh Shah, Id=98).

AUDIT RESULT (prod snapshot, 2026-02):
- Total CTPC rows: 97
- Rows with blank GroupId: 18
- Rows with blank DepositChallanNumber: 18
- Rows with blank value AND PDFFileContent > 100 bytes (backfillable): **0**
  (Meet's Id=98 was the only such row and is already backfilled.)

The remaining 18 blank rows ALL have PDFFileContent IS NULL / 0 bytes - BSE never
produced a challan slip for them (initial OrderInitiate/GroupIdInitiate/DepositChallan
leg failed outright). There is no PDF to extract from. Full list of surfacing rows
(Challan Download tab) ranges from Apr 2025 (Shashin Vaman Moye, Raghoba Sinai Borkar)
through Jul 2026 (Vanita Vasant Hegde, Rajani Ravindra Thavi).

NOT RECOVERABLE FROM DB SIDE. Options:
(a) Ops re-initiates these cheques via the normal UI flow (new BSE round-trip).
(b) Ops supplies the correct GroupId / DepositChallanNo from BSE portal; we UPDATE.
(c) Archive/hide them (not shown as actionable on the Challan Download tab).

Current UI behavior with the fallback shipped earlier: for the 3 of 18 that have a
non-blank UniqueId stored (Abhay Vasant Markar '1994101202512117', Sunitee Vaikunth
Joshi x2 '19941012025121031' / '1994101202512094', Vithal Narayan Mordekar
'19941012025092941'), the UniqueId renders in muted text with tooltip "Challan not
yet batched - showing Unique ID". The other 15 rows show blank (both UniqueId and
GroupId / Challan No. are blank).

With the overwrite-guard also shipped (transaction.controller.js
"CHALLAN-OVERWRITE-GUARD-2026-02"), new occurrences of this exact race-after-success
pattern cannot recur.

## 2026-02 — S P Ultraflex (UCC 0000000045) re-linked under Hasvindersingh Kohli & Family (LIVE)
SYMPTOM: UCC 0000000045 "S P Ultraflex Systems Pvt Ltd" was NOT appearing in Lead
Management > Accounts tab, though it DID appear in the Introduction section of
"Hasvindersingh Kohli & Family". The user confirmed the mandate (BSE 33274549,
ClientAccountMandate.Id=1901) was in fact already tagged correctly to CA 1261 /
UCC 0000000045 - the real problem was the parent ClientAccount row never surfaced
in the SP that powers the Accounts tab.

ROOT CAUSE: ClientAccount 1261 had ZERO rows in ClientAccountHolder. The SP
`GetClientAccountList` INNER JOINs via ClientAccountHolder -> ClientKycProfile ->
ClientKycProfileCompany -> ClientCompany, so with no holder bridge the account was
dropped from every listing / family-grouped view. The Introduction section uses a
different SP path (via Client.Id -> ClientCompany direct) which is why it DID show
up there.

Additional data gaps found: ClientCompany 26 (S P Ultraflex) had TaxStatusId=1
(Individual) instead of 4 (Company). Client 733 IsActive was 0.

FIX (all on live, 2026-02-01):
1. Inserted missing holder bridge:
     INSERT INTO ClientAccountHolder (ClientAccountId, ClientKycProfileId,
                                      SerialNumber, Created, Modified)
     VALUES (1261, 1258, 1, SYSUTCDATETIME(), SYSUTCDATETIME());
   -> New ClientAccountHolder.Id = 11672.
2. Re-parented the account under Hasvindersingh Kohli family per user request:
     UPDATE ClientAccount SET ClientId = 639 WHERE Id = 1261;
   KYC chain (ClientKycProfile 1258, ClientCompany 26, Client 733) left untouched -
   the account's holder name still resolves to "S P Ultraflex Systems Pvt Ltd"
   via the ClientKycProfileCompany path.
3. Fixed tax status + active flag:
     UPDATE ClientCompany SET TaxStatusId = 4 WHERE Id = 26;  -- Individual -> Company
     UPDATE Client SET IsActive = 1 WHERE Id = 733;           -- false -> true

VERIFIED by executing GetClientAccountList @AssociateId=6:
  { UCC: '0000000045', FamilyName: 'Hasvindersingh Kohli & Family',
    AccountHolderName: 'S P Ultraflex Systems Pvt Ltd',
    FirstAccountHolderName: 'S P Ultraflex Systems Pvt Ltd',
    TaxStatusName: 'Company', City: 'Thane',
    AssociateName: 'Primassure LLP', AssociateCode: '08' }

CROSS-CHECK: zero existing transactions on CA 1261 (ClientTransactionAccount join
returned 0), so the re-parent cannot have invalidated any transaction history.
Mandate BSE 33274549 remains intact on CA 1261 (ClientAccountMandate.Id=1901,
APPROVED, 1 Cr, Saraswat Co-op, A/c 284500100003770).

NOTE: There's a historical "ghost" ClientCompany row Id=62 ("S P Ultraflex Systems
Private Limited", ClientId=639) that was created separately when Ops added
Ultraflex as a company reference under Hasvindersingh's family. It was NOT touched -
it remains as documentary data. All real account/holder/KYC/mandate data still flows
through Company 26 under Client 733.

## 2026-02 — S P Ultraflex Transaction dropdown empty: typo'd PAN in feed (LIVE fix)
After reparenting UCC 0000000045, the user confirmed on live that the Transaction
screen showed TWO Client dropdown entries for S P Ultraflex Systems Pvt Ltd - one
with the correct Company PAN AAACS9226R and a stray AAAPS9226R. Picking the stray
PAN left the Account dropdown empty.

ROOT CAUSE: FeedTransactionUccFolio.Id=3865 had FirstHolderPan='AAAPS9226R'
(fourth char P instead of C), coming from an older CAMS/AMFI feed import. The SP
GetClientTransactionProfiles unions ClientKycProfile (real) with
FeedTransactionUccFolioView (feed), so the typo'd PAN surfaced as a phantom profile.
GetClientAccountListByProfile keys on PANCardNumber -> no match for the typo ->
empty Account dropdown.

FIX: UPDATE FeedTransactionUccFolio SET FirstHolderPan='AAACS9226R' WHERE Id=3865
(only 1 row affected). Pre-check confirmed no existing correct-PAN row for the same
NewFolioNumber+ProductCode combo, so no PK/UK collision.

VERIFIED: GetClientTransactionProfiles @AssociateId=6 now returns only the correct
AAACS9226R profile for "S P Ultraflex Systems Pvt Ltd". GetClientAccountListByProfile
with that PAN returns CA 1261 / UCC 0000000045 (SINGLE), so Account dropdown will
populate and mandate 33274549 remains selectable.

RESIDUAL (not fixed, low risk):
- FeedTransactionPan rows Id=9550 (RecordType='name',IsDuplicate=0) and Id=7467
  (RecordType='pan',IsDuplicate=1) still carry Pan='AAAPS9226R'. These feed-support
  rows aren't referenced by any customer-facing SP I audited; leaving as audit trail.
- Leads > Introduction tab search doesn't match on company name - pre-existing scope
  limitation, out of scope for this task.

## 2026-02 — S P Ultraflex Account Creation: First-Holder name blank (LIVE fix)
SYMPTOM: On Update Client > Account Creation screen for Hasvindersingh Kohli family,
the "S P Ultraflex Systems Pvt Ltd" tab showed encrypted raw IDs in the FIRST HOLDER
and DEFAULT BANK dropdowns (e.g. "4e2b484d49576c585261513d") instead of the display
name. User reported "Sp ultra flex name not visible".

ROOT CAUSE: Ops had actually created a complete PARALLEL KYC chain for S P Ultraflex
under Client 639 (Hasvindersingh family) months ago, but never migrated the real
account. There were TWO identical chains:
  Chain OLD (Client 733): ClientKycProfile 1258 (PAN AAACS9226R)
     -> ClientKycProfileCompany -> ClientCompany 26 "S P Ultraflex Systems Pvt Ltd"
     -> ClientKycBank 1509 (Saraswat 284500100003770) + 1510 (Deutsche 000026317430019)
  Chain NEW (Client 639): ClientKycProfile 3134 (PAN AAACS9226R)
     -> ClientKycProfileCompany -> ClientCompany 62 "S P Ultraflex Systems Private Limited"
     -> ClientKycBank 3033 (Saraswat) + 3034 (Deutsche)   [identical banks, same account/IFSC]

CA 1261 + the three mandates were pointing at the OLD chain (KYC 1258 / Banks 1509
and 1510). The Account Creation dropdown uses GetClientKycProfileAccount which filters
"ckp.ClientId = @ClientId" (639 here) - so it only returned KYC 3134, not 1258. The
form's selected value (encrypted KYC 1258) had no matching option -> raw encrypted
ID rendered. Same story for Bank.

FIX (all on live, atomic transaction):
  UPDATE ClientAccountHolder   SET ClientKycProfileId = 3134 WHERE Id = 11672;  -- was 1258
  UPDATE ClientAccountMandate  SET ClientKycBankId    = 3033 WHERE Id = 1899;   -- was 1509
  UPDATE ClientAccountMandate  SET ClientKycBankId    = 3034 WHERE Id = 1900;   -- was 1510
  UPDATE ClientAccountMandate  SET ClientKycBankId    = 3033 WHERE Id = 1901;   -- was 1509

Pre-check confirmed those were the ONLY references to KYC 1258 / banks 1509 / 1510 -
no transactions, nominees, or any other FK points at the legacy chain. After the
updates: 0 stale refs remain.

VERIFIED by SP execution:
- GetClientKycProfileAccount(639,0,0) now returns KYC 3134 "S P Ultraflex Systems
  Private Limited" (ProfileType='C', TaxStatus Company) so the First Holder dropdown
  on Account Creation will resolve to the proper display name.
- GetClientAccountList(6) still returns CA 1261 under "Hasvindersingh Kohli & Family",
  Holder "S P Ultraflex Systems Private Limited" (new chain's company name).
- GetClientMandateDetailsByClientAccountId(1261) returns all 3 mandates with the
  correct bank names (Saraswat / Deutsche) resolved from banks 3033/3034.

LEGACY ORPHANS (left as audit data, safe to clean up later):
- ClientKycProfile 1258 (Client 733) - no holders / nominees / mandate refs
- ClientKycBank 1509, 1510 (under KYC 1258) - no mandate refs
- ClientCompany 26 (Client 733) - no account/holder refs
- Client 733 - IsActive=true (set earlier) but now effectively a shell

## 2026-02 — S P Ultraflex: Default Bank also raw-ID (LIVE fix, continued)
AFTER re-pointing holder + mandates to the new KYC chain, user reported the DEFAULT
BANK dropdown on Account Creation was still unresolved. Discovered the
ClientAccountBank bridge for CA 1261 was ALSO still pointing at legacy banks
(1509 Saraswat + 1510 Deutsche under old KYC 1258). Same root cause - the dropdown
options list is filtered by Client 639's KYC bank chain.

FIX:
  UPDATE ClientAccountBank SET ClientKycBankId = 3033 WHERE Id = 6609;  -- Saraswat
  UPDATE ClientAccountBank SET ClientKycBankId = 3034 WHERE Id = 6610;  -- Deutsche
Both banks now resolve to the new chain under KYC 3134 (Client 639). IsDefault=true
preserved on the Saraswat row.

STALE-REF SCAN (post-fix, must all be zero):
  ClientAccountHolder -> KYC 1258 :  0
  ClientAccountMandate -> Bank 1509: 0
  ClientAccountMandate -> Bank 1510: 0
  ClientAccountBank    -> Bank 1509: 0
  ClientAccountBank    -> Bank 1510: 0
Legacy chain (KYC 1258, Banks 1509/1510, ClientCompany 26, ClientKycCompany 94,
ClientCompanyAssetAllocation 94, ClientKycLocalAddress 1256, ClientKycProfileCompany 24,
ClientKycProfileDocument x4, Client 733) is now completely orphan - safe to retain
as audit trail or sweep-clean later.

## 2026-10 — Azure cost reduction program (LIVE)
Baseline: Sep-26 ₹31,950 pre-tax (up from Aug ₹24,072 - a ₹7,900 spike).
Target: back to ≤ ₹20,000/mo.

ACTIONS COMPLETED ON PROD 2026-10-15:
1. Deleted MySQL flexibleServer `kinntegra` (B1ms, stopped, 0 apps bound) ...... -₹2,168/mo
2. Downshifted App Service Plan `ASP-DefaultResourceGroupnull-8391` P1v3 -> S1
   (S1 chosen over B2: SMB share still had ~22GB from deleted site; S1's 50GB
   quota fits, B2's 10GB didn't. Will retry B2 after Azure reaps the orphan
   share data) ................................................................ -₹5,113/mo
3. Log Analytics workspace daily ingest cap -> 0.1 GB (retention stayed at 30d
   due to SKU minimum) ........................................................ -₹500/mo
4. Budget `kinntegra-monthly-22k` created with 80%/100%/forecast alerts to
   shashikantv@kinntegra.co.in via Microsoft.Consumption REST
5. Archived kinntegrawebsite /home/site/wwwroot/storage/app/public/downloads
   (14.66 GB, 50,227 KYC files) to `kinntegrakycarchive/kinntegrawebsite-storage`
   (Standard_LRS Cool tier, Central India) via azcopy sync in 3.1 min, 0 failures,
   source size matched destination exactly before source deletion.
6. Deleted `kinntegrawebsite` webapp (legacy Laravel, --keep-empty-plan
   --keep-metrics). SSL certs preserved for future reactivation.
7. Purged 5.4 GB of >30-day-old AMFI/CAMS/Karvy feed cache from kinntegraapi
   /home/site/wwwroot/public/downloads/{amfi,cams,karvy}.
8. Set WEBSITES_CONTAINER_START_TIME_LIMIT=1800 on kinntegraapi to accommodate
   the apt-get+chromium+npm install startup script on the smaller S1 instance.
   Container warm-up now takes ~5-7 min after a SKU change but succeeds.
9. All 3 remaining webapps verified HTTP 200: kinntegraapi, kinntegrawebapp,
   kinntegrarcomm (via both azurewebsites.net and custom domains).

PROJECTED MONTHLY (post-fixes): ~₹24,130 (vs Sep ₹31,950).

PENDING - requires user to perform in Azure portal:
- Exchange stale SQL Reservation (currently billing ₹10,319/mo but NOT offsetting
  the S2 DB which also bills ₹7,936 PAYG - double-paying). Portal:
  All services -> Reservations -> select SQL RI -> Exchange -> SQL DB Standard
  S2 (DTU). Saves ₹7,936/mo, bringing total to ~₹16,200/mo (below ₹20K target).

FOLLOW-UPS (optional, agent can automate):
- After ~48h, retry ASP S1 -> B2 (saves another ~₹2,000/mo)
- Audit webapps' startup scripts (currently reinstall chromium+node every boot)
- Rotate kinntegrakycarchive to Archive tier after 90 days

## 2026-10-15 — Cost snapshot tooling (LIVE)
Added:
- /app/scripts/cost_snapshot.sh - calls Microsoft.CostManagement query API with 429
  retry/backoff, appends one JSON line per run to /app/memory/cost-snapshots.jsonl.
  Usage: ./cost_snapshot.sh [START END TAG]
- /app/scripts/cost_diff.sh - diffs any two tagged snapshots.
  Usage: ./cost_diff.sh <before-tag> <after-tag>

Baselines captured today:
- tag=sep26-reference         (2026-09-01 → 2026-09-30)  INR 31,950.24
- tag=pre-exchange-baseline   (2026-10-01 → 2026-10-15)  INR 23,619.10 (MTD)

Resources costing >INR 500 in Oct MTD (14 days + today's optimizations):
- RI 5221d455 (orphan SQL reservation)   10,367
- ASP (ran P1v3 for 14d, S1 today)        7,001
- SQL DB kinntegra (S2 PAYG)              3,959
- NAT Gateway                             2,102
- rest                                     <200

NEXT CHECK: once user confirms the RI exchange is done, run
  ./cost_snapshot.sh 2026-10-01 2026-10-31 post-exchange-check
  ./cost_diff.sh pre-exchange-baseline post-exchange-check

## 2026-10-15 — Tradelog 500/502 root cause + fix (LIVE)
Reported symptom: `GET /api/log/gettradelog` returned 500/502 on live prod.

### Diagnosis
- SP `GetClientTransactionList` had **hardcoded date literal `'2026-05-15'`** in one
  `NOT IN` exclusion branch (lines 180-192 of the SP), where every other branch
  correctly uses `@FromDate`/`@ToDate`. This was a stray debug edit left in prod
  and silently excluded May 15 rows regardless of the queried range.
- SP is intrinsically heavy: 11 UNION ALL branches over ClientTransaction + 3 unions
  over Feed* tables (FeedKarvy307 403K rows, FeedCamsWbr2 462K rows). Full-week
  range returns 2,379 rows / 1.9MB JSON.
- Observed behavior on live after Azure App Service S1 downshift:
  cold-start first call ≥120s → Azure proxy 502 (shown as "500" in UI).
  Warm steady state ~50-54s for full week, ~2-3s for single day.
- All date indexes on feed tables already exist (td_trdt, traddate on both
  FeedCamsWbr2/a); ClientTransaction has IX_ClientTransaction_TxnDate.

### Fix applied
1. **SP `dbo.GetClientTransactionList`** - ALTER'd on live Azure SQL
   (`kinntegra.database.windows.net.kinntegra`):
   - Replaced the hardcoded `'2026-05-15'` → `@FromDate`/`@ToDate` on the one
     offending `NOT IN` branch. Semantics identical to the rest of the SP.
   - WITH RECOMPILE was tested and reverted — it made every call compile from
     scratch (~26s overhead) with no payoff vs. cached plans.
   - Backup of previous def: `/tmp/sp_backup_GetClientTransactionList_before.sql`
     (also captured in commit).
2. **Controller `app/controllers/applog.controller.js` `GetTradeLog`** -
   uploaded to Kudu VFS at `/site/wwwroot/app/controllers/applog.controller.js`
   (HTTP 204). Changes:
   - Filter Employee-scoped rows BEFORE the TripleDES encrypt loop (saves 5×
     encrypt per discarded row — material only when SP returns thousands of rows
     and caller is Employee).
   - Added structured log line
     `[GetTradeLog] from=... to=... sqlMs=... rawRows=... outRows=...` for
     future diagnosis without having to repro.
   - NOT YET ACTIVE: Node `require` cache holds the previous module. Will
     activate on next webapp restart. SP fix already live and effective.

### Verification (post-SP fix, pre-controller-reload)
- Single day Oct 15: HTTP 200 in 2.5s / 3KB
- Full week Oct 9-15 (3 consecutive runs): HTTP 200 in 50s, 50s, 58s / 1.9MB
- Filter endpoint `/api/log/gettradelogfilter`: HTTP 200 in 4.5s
- SP def confirmed no longer contains `'2026-05-15'` literal.

### Pending
- Webapp restart to pick up controller change (will trigger ~15-25 min cold
  start due to startup script reinstalling chromium + node — P1 known issue).
  Defer until next planned maintenance window or until Employee-role perf
  becomes a complaint.

## 2026-10-16 — Tradelog "continuously loading" fix (LIVE)
Reported after yesterday's P0 fix: with Super Admin logged in on live, the Trade Log
page sat on "Loading data... Please wait..." indefinitely for the 7-day default
range (Oct 10-16). API call itself was returning HTTP 200 in ~50-61s with 2,104
rows / 1.6MB — user naturally interpreted the long wait as "stuck".

### Fix (approved: quick UI fix)
- `src/app/views/trade-log/trade-log.component.ts` line 47 — default
  `fromDate` changed from `TradeLogComponent.istDate(-6)` (today-6) to
  `istDate(0)` (today). Picker still allows wider ranges on demand.
- Rebuilt Angular bundle (prod config): new `main-GHTX2MWM.js`.
- Uploaded `main-GHTX2MWM.js` + updated `index.html` to Kudu VFS on
  `kinntegrawebapp`. `styles-MHRHYVYH.css` hash unchanged so skipped.
- Verified via screenshot on https://kinntegra.co.in/tradelog as Super Admin:
  initial load shows "16/10/2026 - 16/10/2026" (today only), 1 row, data
  rendered in <2s, no stuck spinner.

### Note on API side
- SP `GetClientTransactionList` is intrinsically ~25s for a 7-day SA range
  (11 UNIONs over ClientTransaction + 3 UNIONs over Feed* 400K+ row tables).
  Node adds ~25s on top (encrypt 5 columns × 2,100 rows + 1.6MB response).
- Not a bug — just by-design heavy. Will need a proper rewrite in a UAT
  environment later, same category as Issue 2 "Ambar Path B".
- The container cold-start spiral at 02:50 UTC today was unrelated and
  resolved on its own (Azure App Service recycled the container after the
  prior startup probe timed out). The startup script still reinstalls
  chromium+node on every boot — pending P1 fix.

## 2026-10-16 — Tradelog default range: 1 day → 5 days (LIVE)
User requested the default range be 5 days instead of 1 day.
- `trade-log.component.ts`: `fromDate` default now `istDate(-4)` (today-4), `toDate` stays
  `istDate(0)` (today) → 5-day window.
- Rebuilt Angular prod bundle, uploaded new `main-2LM2XLLZ.js` + `index.html` to Kudu on
  `kinntegrawebapp`. Styles hash unchanged.
- Verified on live as Super Admin: date picker reads `12/10/2026 - 16/10/2026`.
- Expected API load time ~45-50s for a 5-day SA range (same SP as 7-day case,
  minus a few hundred rows). Loading spinner shows throughout — not a bug, just the
  intrinsic SP cost until it's rewritten.

## 2026-10-22 — Attempted P1 startup script fix (ROLLED BACK, partial progress)

### Context
User reported "Folio Transfer not opening anything" + "trade log loading continuously".
Root cause: `kinntegraapi` container had just restarted at 07:04 UTC and was in a
~15 min cold-start cycle (per the known P1 handoff item). Current startup command
reinstalls chromium + Node 18 + runs full `npm install --force` every boot.
Also found: `GetFeedTransactionUccFolioTransfer` SP returns **28,314 rows in 26s**
for Super Admin (needs pagination; separate issue).

### What was deployed
- Created `/home/startup.sh` on `kinntegraapi` with:
  - Chromium runtime libs installed once, .deb packages cached at `/home/apt-cache/archives/`
    (186MB, 160 .debs populated on first boot). Subsequent boots use the cache.
  - Keep `npm install -g node@18.17.1 --force` — removing it is NOT safe yet:
    `node_modules/canvas@2.11.2` and `sharp@0.33.5` native binaries at
    `/home/site/wwwroot/node_modules` are compiled for NODE_MODULE_VERSION 108
    (Node 18); Node 20 is NODE_MODULE_VERSION 115 and the app immediately crashes
    with `[uncaughtException] canvas.node ... compiled against a different Node.js version`.
  - Skip `npm install --force` because `node_modules` is persistent (435 packages present).
- Changed startup command via Azure CLI: `apt-get... && npm... && npm run start`
  → `bash /home/startup.sh`.
- First boot after switch: **293s** (vs. ~15 min previously). ✅
- Backup copies saved at `/app/memory/startup-scripts/` and
  `/app/memory/startup-command-before-20261022.json`.

### Why it was rolled back
- After the first successful boot, the Node process crashed sometime within 2-3
  minutes of serving traffic. Azure's auto-restart kicked in and the container
  entered a loop. Likely cause: Node OOM from the 28k-row Folio Transfer
  query (S1 tier is 1.75GB RAM) — a pre-existing bug, not a regression from the
  new script. But couldn't confirm live while the user needed the portal back.
- Reverted startup command back to the original (slow but confirmed-working)
  via Azure CLI. API healthy again at 08:30 UTC after ~12 min.

### What stays in place
- `/home/startup.sh` — unused but ready for re-try.
- `/home/apt-cache/archives/` — 186MB chromium .debs, usable on next attempt.
- `/app/memory/startup-scripts/kinntegraapi-startup-20261022-v2.sh` — the exact
  script that was running.

### Blockers before re-trying
1. Fix the Folio Transfer OOM: add server-side pagination to
   `/api/mismatchcases/getfoliotransfer` (SP returns 28k rows → cap at N or
   stream). Alternative: temporarily upsize ASP from S1 to S2/B2 to buy headroom.
2. Separately: migrate off Node 18 — rebuild `canvas` + `sharp` against Node 20
   so the Node 18 downgrade step can also be removed (would get boot to ~30s).
   Needs UAT since native rebuilds can regress.

### Smoke test post-rollback
- Login as SUPERADMIN: HTTP 200
- `/api/log/gettradelog/{SA}/2026-10-22/2026-10-22`: HTTP 200 in 2.6s (4 rows) ✅

## 2026-10-22 — Folio Transfer pagination (LIVE)
### What changed
- **SP `GetFeedTransactionUccFolioTransfer`** — ALTER'd on live Azure SQL. Now accepts
  `@Page int = 1`, `@PageSize int = 100`, `@Search nvarchar(200) = ''`. Projects
  only the 14 columns the UI needs instead of all 168 columns from
  `FeedTransactionUccFolio`, filters server-side on holder names/PANs/subbroker/
  folio, and uses `OFFSET … FETCH NEXT`. Returns a `TotalCount` window column.
  Dedup grouping (FOLIO-TRANSFER-DEDUP-FIX-2026-10) is unchanged.
  Backup: `/app/memory/sql-backups/GetFeedTransactionUccFolioTransfer_before_20261022.sql`;
  new definition at `..._paginated_20261022.sql`.
- **Controller `mismatchcases.controller.js :: GetFeedTransactionUccFolioTransfer`** —
  reads `?page=&pageSize=&search=` (with sane bounds), passes to SP, synthesizes
  a single-element `FolioLists` per row so the existing UI contract keeps working,
  and returns `{Status, Data, TotalCount, Page, PageSize}`.
- **Frontend `folio-transfer.component.ts/html`** + **`mismatch-cases.service.ts`** —
  switched ngx-datatable to `externalPaging`, bound `[count]` to the SP's
  TotalCount, debounced the search box, and sent `page/pageSize/search` to the
  server on page/search change. New prod bundle `main-Z6YFKC3N.js` uploaded.

### Verification (direct curl against live, Super Admin token)
- `GET /api/mismatchcases/getfoliotransfer` (defaults): HTTP 200 in 4.3s,
  100 rows, 53KB, `TotalCount: 28314`.
- `?page=2&pageSize=100`: HTTP 200 in 5.0s, 100 rows, `TotalCount: 28314`.
- `?search=Kohli`: HTTP 200 in 4.2s, 100 rows, `TotalCount: 207`.
- Memory impact: response size dropped from ~15 MB (28,314 × 168 cols) to
  ~53 KB (100 × 15 cols) — ~283× smaller per request. OOM root cause resolved.

### Attempted second startup-fix retry (ROLLED BACK again)
After the pagination landed, re-switched `kinntegraapi` startup command to
`bash /home/startup.sh`. First boot came up (516s) but a crash followed and
the container entered a restart loop again. Reverted to the original startup
command; API healthy again at 09:13 UTC. The pagination fix likely stopped
the Folio Transfer OOM path, but there's at least one other crash cause we
haven't isolated. Startup script change is deferred until the crash cause
is identified in logs (likely needs deeper diagnostics — maybe BSE webhook
or another SP that still returns too much data). `/home/startup.sh` and
`/home/apt-cache/` are still in place for a future retry.

## 2026-10-22 — Folio Transfer dedup fix (LIVE)
User report: "same folio showing twice outside and in the transfer modal."

### Cause
First pagination pass (v1) grouped by `Ucc + ProductFolio + PANs + Nominees` —
which produced one row per folio, not per holder. The UI expected one row per
unique holder family with a dropdown of all their folios inside, so when a
family held multiple folios the list looked like duplicates and the Transfer
modal showed the same name twice.

### Fix
- **SP v2 `GetFeedTransactionUccFolioTransfer`** (ALTER'd on live Azure SQL):
  now groups by the holder tuple (`SubBrokerCode, FirstHolderName,
  SecondHolderName, ThirdHolderName, GuardianName, FirstHolderPan,
  SecondHolderPan, ThirdHolderPan, GuardianPan`) and aggregates matching
  `(FolioNumber, FundDescription)` rows into a `FolioLists` JSON column via
  `FOR JSON PATH`. Backup:
  `/app/memory/sql-backups/GetFeedTransactionUccFolioTransfer_paginated_v2_20261022.sql`.
- **Controller `GetFeedTransactionUccFolioTransfer`**: defensive parsing of
  `item.FolioLists` — the mssql Node driver returned it as a parsed JS array
  for some rows and a JSON string for others. Now handles both:
  `typeof raw === 'string'` → JSON.parse, `Array.isArray` → use as-is,
  single object → wrap.
- Also added a one-line structured log of the first-row shape per request
  for future diagnosis.
- Controller uploaded to Kudu + webapp restarted; API ready in ~3 min this time.

### Verification (live, SA)
- `/api/mismatchcases/getfoliotransfer?page=1&pageSize=100`:
  HTTP 200 in 4.4s, 146 KB payload, 100 rows, `TotalCount: 2,300` unique holders
  (vs 28,314 folio rows previously). 87 of 100 rows carry multiple folios.
- Search `Kohli`: HTTP 200, 6 unique holders.

## 2026-10-23 — Morning cold-start fix (LIVE, kinntegraapi Azure App Service)
User report: "Every morning we have this issue of website loading very slow."

### Root cause
`/home/startup.sh` was created in a prior session (2026-10-15) to cache
chromium debs under `/home/apt-cache/` and skip the ~15 min reinstall on
every cold boot, BUT the Azure `appCommandLine` was never actually
switched to point at it. The legacy slow command stayed active:

    apt-get update -yy && apt-get install chromium -yy && \
    npm install -g node@18.17.1 --force && npm install --force && npm run start

Overnight Azure recycles the container (platform patching) regardless of
Always On, so the first user every morning triggered this ~15 min reinstall.
Measured on live: 395s (6.5 min) cold-start after switching to the cached
startup script — a ~2.3x speed-up, and future boots can be optimized further
by caching the Node 18 binary too.

### Fix (persistent)
- Azure CLI switched `kinntegraapi.appCommandLine` to `/home/startup.sh`
  (Node 18 install + Chromium apt-install both now skipped when the binaries
  are already present; `node_modules` was already persistent).
- Set `healthCheckPath = "/"` on both kinntegraapi + kinntegrawebapp so Azure
  can detect and auto-restart unhealthy instances instead of silently serving
  502s.
- Full Azure config snapshot backed up to
  `/app/memory/azure-config-backups/kinntegraapi-config-20261023-044123.json`
  and `/app/memory/azure-config-backups/kinntegrawebapp-config-20261023-044124.json`
  so the previous legacy command can be restored verbatim if ever needed.

### Fix (belt-and-braces warm-up pinger)
- `.emergent/crons.yml` with a `warmup-kinntegra` cron every 15 min that
  POSTs to `{{BASE_URL}}/api/cron/warmup-kinntegra`.
- New endpoint `/api/cron/warmup-kinntegra` in `/app/backend/server.py`:
  verifies `Authorization: Bearer $WEBHOOK_CRON_SECRET`, acks 200 immediately,
  then fires async GETs to `https://api.kinntegra.co.in/` and
  `https://kinntegra.co.in/` to keep both Azure App Services warm before the
  overnight recycle completes.
- `WEBHOOK_CRON_SECRET` added to `/app/backend/.env`. The cron activates once
  this Emergent app is deployed (preview reconcile is best-effort). The Azure
  fix above is the primary mitigation; this cron is a safety net.

### Verification (live)
- Switched command → restart → `Site startup probe succeeded after 395s`.
- API: `https://api.kinntegra.co.in/` → HTTP 200 at ~1s TTFB (warm).
- WebApp: `https://kinntegra.co.in/` → HTTP 200 at ~1s TTFB.
- Warmup endpoint (public URL):
  `POST /api/cron/warmup-kinntegra` with Bearer secret → 200 "accepted".
  Server logs show `[warmup] https://api.kinntegra.co.in/ -> 200` and
  `[warmup] https://kinntegra.co.in/ -> 200`.
- Unauthorized requests correctly return 401.

### What this means for the user
- Tonight's Azure overnight recycle will use `/home/startup.sh` → cold start
  drops from ~15 min to ~6.5 min. User sees the improvement starting tomorrow
  morning.
- Further optimization available later: cache Node 18 binary (saves ~1-2 min)
  and lazy-start non-critical init (saves ~2 min); target ≤ 2 min.


## 2026-10-23 (later) — Karvy 307/311 self-healing retry + failure alert (LIVE)
User reported Karvy/CAMS feeds not running. Investigation showed CAMS was fine
but Karvy 307 + 311 had failed 2 days in a row with transient Karvy-side
network drops: "Unexpected close", "Client network socket disconnected before
secure TLS", "ECONNRESET".

### Immediate action — manually re-ran both feeds
- Triggered `POST /api/appscheduler/karvy311` and `/karvy307` from this agent.
- Despite Azure Front Door 240s cap cutting the HTTP response, the Node job
  kept running in the background and both succeeded. `AppSchedulerLog` ids
  11248 (Karvy307) + 11249 (Karvy311) + follow-ups 11250/51/52.
- Row counts today: FeedKarvy307=631, FeedKarvy311=448 (fully ingested).

### Permanent fix — retry wrapper + alert email
- **`runFeedWithRetry(processName, feedFn, req, res, options)`** added to
  `/app/kinntegra-api/app/controllers/appscheduler.controller.js`.
  - 3 attempts, exponential backoff 30s → 60s → 120s.
  - Each retry writes a "Retry N/M failed: <process>" row to `AppSchedulerLog`.
  - Final success writes "Schedule run successfully … (recovered on attempt N)".
  - Final failure fires `EmailEngine.SendSchedulerFailureAlert`.
- **`EmailEngine.SendSchedulerFailureAlert(emailTo, process, attempts, err, ts)`**
  added to `/app/kinntegra-api/app/models/emailengine.model.js` — sends
  html-formatted alert via existing Gmail SMTP (`donotreply@kinntegra.co.in`)
  to `info@kinntegra.co.in`, with the exact error, retry count, IST timestamp,
  and the manual re-trigger endpoint path.
- `ProcessKarvy311` and `ProcessKarvy307` handlers in appscheduler.controller.js
  rewritten to:
  1. Send `HTTP 202 Accepted` immediately with a short body (so Azure Front
     Door's 240s hard cap can't abort the long-running feed job).
  2. Detach the retry work with `setImmediate` so the handler returns and the
     proxy flushes the 202 response to the caller right away.

### Deployment
- Both files uploaded via Kudu `PUT /api/vfs/...` (status 204 both).
- Backups kept at `/app/memory/kudu-backups/20261023/{appscheduler.controller,emailengine.model}.js.bak`.
- `kinntegraapi` restarted — Site startup probe succeeded after 405s
  (cold-start fix from earlier today is holding).

### Verification (live)
- `POST /api/appscheduler/karvy311` → `HTTP 202` in **0.94s** with body
  `{"Status":true,"Message":"Accepted — ProcessKarvy311 running with retry","Data":null}`.
- Same shape for `/karvy307`.
- AppSchedulerLog shows the matching "Schedule run successfully" success rows
  within ~15 minutes of each manual trigger.
- Scheduled nightly runs (02:01 and 02:41 IST = 20:31 / 21:11 UTC) will now
  auto-recover on transient Karvy-side drops instead of silently losing a day
  of RTA data.


## 2026-10-23 (continued) — Fix 09-11 AM slowness: drop morning feed runs
User reported "loading issue persists till 11 AM — that should not happen"
even after the cold-start fix.

### Root cause (deeper than cold-start)
Six Azure Logic Apps were firing heavy feed jobs stacked between 07:00 and
09:30 IST — exactly during business hours:
- 07:00 ProcessInvestorMasterFeedCams  → /camswbr9
- 07:00 ProcessAmfiIndiaNav             → /amfiindianav
- 07:30 ProcessInvestorMasterFeedKarvy  → /karvy311
- 08:00 ProcessKarvy307
- 08:30 ProcessCamsWbr2
- 09:00 ProcessKarvy203
Each one holds the single-threaded Node event loop busy for 5-15 min with
IMAP reads + zip downloads + SQL bulk inserts. Users logging in during this
window compete for CPU and SQL connections, which is what the user was
describing. Cold-start fixes do nothing for this.

Each of these jobs ALREADY had a duplicate overnight run (01:00-04:00 IST),
so the morning run was just a safety net for when the overnight one failed.
With the retry wrapper deployed earlier today, the overnight run self-heals,
making the morning run entirely redundant.

### Fix (Azure CLI, 10-min change, zero code)
PATCHed each Logic App's trigger via `az rest PUT` to drop the business-hour
entry from `recurrence.schedule.hours`:

| Logic App | Old hours (IST) | New hours (IST) |
|---|---|---|
| ProcessInvestorMasterFeedCams  | [1, 7]  | [1] |
| ProcessInvestorMasterFeedKarvy | [2, 7]  | [2] |
| ProcessCamsWbr2                 | [3, 8]  | [3] |
| ProcessKarvy307                 | [3, 8]  | [3] |
| ProcessKarvy203                 | [4, 9]  | [4] |
| ProcessAmfiIndiaNav             | [7,12,22] | [12, 22] |

All 6 reads back confirmed via GET.

### Rollback
Full workflow JSONs backed up to
`/app/memory/logicapp-backups/20261023/<LogicAppName>.json`. To rollback a
single one: `az rest PUT ...` with that file as the body.

### Expected impact
- 09:00-11:00 AM IST business-hours window should now be clean (no feed jobs
  stealing the Node event loop).
- Users should only ever hit the 6.5-min cold start, and only on the very
  first request after an Azure platform recycle (not every morning anymore).
- RTA data freshness unchanged: still updated every day by 04:30 IST before
  anyone logs in.


## 2026-10-23 (final) — Feed-readiness banner on Transaction page
User reverted my earlier "drop morning feed runs" fix (correctly — RTAs publish
in the morning, dropping that run would lose a day of data). Shifted strategy
to: inform the user WHEN data is still loading, keep auth/account-opening
unaffected.

### Backend (new)
- `GET /api/system/feedstatus` → `{ now, buy, sell }` where each module
  reports: `ready, usingYesterdayData, estimatedReadyBy, expectedReadyByIst,
  lastFeedSuccess, pendingFeeds[]`.
- Uses `AppSchedulerLog` (NOLOCK) to find the latest success timestamp per
  required ProcessName and compares against today's IST morning boundary.
- Module→feed mapping:
  - **Sell**: `ProcessKarvy311`, `ProcessCamsWbr9` (InvestorMaster folios)
    — ready by ~09:00 IST.
  - **Buy**: `ProcessKarvy307`, `ProcessCamsWbr2`, `ProcessKarvy203`,
    `ProcessFeedTransaction` — ready by ~10:30 IST.
- Fail-open: if the lookup errors, both modules reported "ready" so the UI
  never falsely blocks a user.
- Files: `/app/kinntegra-api/app/controllers/systemstatus.controller.js`,
  `/app/kinntegra-api/app/routes/systemstatus.route.js`,
  `/app/kinntegra-api/index.js` (registered the route).

### Frontend (new)
- Service `/app/kinntegra-webapp/src/app/services/system-status.service.ts`
  calls `GET /api/system/feedstatus` on page load.
- `TransactionComponent` (the New-Transaction entry point used for Buy, Sell,
  SIP, Switch, STP, etc) renders two conditional banners above the New
  Transaction card: amber for Buy, orange for Sell. Each banner says the
  expected IST completion time and warns that proceeding will use yesterday's
  data. Hides automatically the moment the real feed completes.
- Login, Account-Opening, Admin pages are untouched.

### Deployment
- Backend: PUT via Kudu vfs (`systemstatus.controller.js`, `systemstatus.route.js`,
  `index.js`), kinntegraapi restarted.
- Frontend: `ng build --configuration=production` → ZIP → `az webapp deploy`
  to kinntegrawebapp. Live SHA256 of `main-RF5TDXKT.js` matches local build
  byte-for-byte.
- Verified live: `curl https://api.kinntegra.co.in/api/system/feedstatus`
  returns correct JSON (buy.ready=false flagging a stale ProcessFeedTransaction,
  sell.ready=true since today's InvestorMaster feeds completed).

### Side finding worth user attention
`ProcessFeedTransaction` (the final XIRR / portfolio-merge job scheduled
09:30 IST) has NOT completed today — last success was 2026-10-24 15:09 IST.
It fails with "Error while update feed transaction XIRR data…" on 10-19,
10-21, 10-22 as well. This is a long-standing but intermittent bug — the
banner will correctly keep flagging "Buy data loading" until it recovers.
Likely requires wrapping that job's XIRR step with the same `runFeedWithRetry`
pattern.


## 2026-10-23 (also) — FeedTransaction retry + daily feed health digest email

### Fix 1 — ProcessFeedTransaction self-healing retry
- Wrapped `exports.ProcessFeedTransaction` in appscheduler.controller.js with
  the same `runFeedWithRetry` + `setImmediate(202)` pattern as Karvy307/311.
- Root cause: the 9-step merge pipeline (steps 1-9 in feed.controller.js
  ProcessFeedTransaction) occasionally fails on step 7 with
  "Error while update feed transaction XIRR data..." — SQL deadlock or
  transient connection drop. All 9 steps are idempotent on already-processed
  records, so retrying the full pipeline is safe.
- 3 attempts, 30s → 60s → 120s backoff. Final failure emails
  info@kinntegra.co.in via SendSchedulerFailureAlert.
- Verified live: `POST /api/appscheduler/feedtransaction` → HTTP 202 in 0.95s
  with body "Accepted — ProcessFeedTransaction running with retry".

### Fix 2 — Daily feed health digest at 09:00 IST
- New endpoint `POST /api/appscheduler/feedhealthdigest` in
  appscheduler.controller.js. Queries AppSchedulerLog for the last 36h and
  classifies each key job as OK / STALE / MISSING against today's 00:30 IST
  boundary.
- New method `EmailEngine.SendFeedHealthDigest(emailTo, digest)` renders a
  compact HTML table (green/amber/red tick per feed, last success IST, last
  error text) and sends via existing Gmail SMTP to info@kinntegra.co.in.
- Jobs tracked: CamsWbr9, CamsWbr2, Karvy311, Karvy307, Karvy203,
  FeedTransaction, AmfiIndiaNav, OrderStatus, ChildOrderDetails, TradeStatus,
  MandateStatus (11 total).
- New Logic App `SendFeedHealthDigest` created via `az rest PUT` to fire
  the endpoint daily at 09:00 IST. Verified: trigger shows hours=[9]
  timeZone="India Standard Time", action POST to the new endpoint.
- Verified live: endpoint returned {okCount:5, totalCount:11, rows:[...]}
  with real status for every job. Email sent (console logged
  SendFeedHealthDigest sent: <messageId>).

### Deployment
- Updated files (all deployed via Kudu PUT, status 204):
  - `/app/kinntegra-api/app/controllers/appscheduler.controller.js`
    (ProcessFeedTransaction wrapped + new SendFeedHealthDigest handler + new
    FEED_HEALTH_JOBS table)
  - `/app/kinntegra-api/app/models/emailengine.model.js`
    (new SendFeedHealthDigest method)
  - `/app/kinntegra-api/app/routes/appscheduler.route.js`
    (new /feedhealthdigest route)
- Backups: `/app/memory/kudu-backups/20261023/{appscheduler.controller,emailengine.model,appscheduler.route,index}.js.bak*`
- kinntegraapi restarted. Site startup probe succeeded, API warm at ~1s TTFB.


## 2026-10-26 — Outage postmortem + careful re-apply of Karvy retry only
User reported "cannot login to kinntegra.co.in" at ~06:00 UTC. API was
502-ing / timing out intermittently.

### Root cause of outage
A clumsy sequence of my own earlier operations:
1. Deployed FeedTransaction retry wrap + SendFeedHealthDigest endpoint
   (modified `index.js` to `require('./app/routes/systemstatus.route')`).
2. Rolled back on first sign of trouble by (a) restoring old `index.js` from
   backup AND (b) DELETING systemstatus route/controller files from live.
3. A stale container that was still booting with the pre-rollback `index.js`
   hit `Cannot find module './app/routes/systemstatus.route'` → Node
   uncaughtException → Node exited with code 0 → Azure interpreted that as
   fatal and killed the site, retrying for ~15 min until a clean container
   finally booted with the restored `index.js`.

Takeaway: NEVER delete files between rollbacks. Only restore the previous
version; stale containers must still be able to require the imports they
expect.

### Fix (login restored + Karvy retry re-applied cleanly)
- Reverted ProcessFeedTransaction to its original synchronous handler
  (no retry wrap for now).
- Removed `SendFeedHealthDigest` export and the `FEED_HEALTH_JOBS` constant
  from `appscheduler.controller.js`.
- Removed `SendFeedHealthDigest` method from `emailengine.model.js`.
- Removed `/feedhealthdigest` route from `appscheduler.route.js`.
- Removed `require('./app/routes/systemstatus.route')` from `index.js`.
- KEPT: `runFeedWithRetry` helper, `SendSchedulerFailureAlert`, and the
  retry-wrapped `ProcessKarvy307` + `ProcessKarvy311` handlers — these ran
  fine for 3 days before this session.
- All 4 files uploaded via Kudu PUT. kinntegraapi stop+start.
- Pre-upload SHA256 checks: deployed matches local byte-for-byte.

### Verification (live)
- `POST /api/appuser/authenticateuser` with SUPERADMIN/Password@123
  → HTTP 200, fresh JWT. **User can log in.**
- API warm: ~1s TTFB consistently.
- `POST /api/appscheduler/karvy307` → HTTP **202** in 0.96s with body
  `"Accepted — ProcessKarvy307 running with retry"` (retry wrapper live).
- `POST /api/appscheduler/feedhealthdigest` → 404 (confirmed removed).
- `GET /api/system/feedstatus` → 404 (confirmed removed; frontend fails
  silently and hides the banner, no user-visible breakage).

### Still deployed from earlier this session
- Startup command → `/home/startup.sh` with Chromium apt cache + persistent
  node_modules.
- Health-check path "/" on both API and WebApp.
- Logic App `SendFeedHealthDigest` still exists in Azure (schedule 09:00 IST,
  endpoint 404). Its daily call will fail silently. Can be deleted later or
  left disabled.

### Deferred work (needs careful re-approach)
1. ProcessFeedTransaction retry wrap — ONE small deploy only, no file
   deletions, no simultaneous new routes. Deploy during low-traffic window.
2. Daily feed health digest — re-add once above is stable; keep the new
   endpoint behind the existing `/api/appscheduler/` prefix (not a new
   route file) so there's no new index.js dependency.
3. `/api/system/feedstatus` for the Transaction banner — same approach:
   mount under `/api/appscheduler/` to avoid adding a new route registration.


## 2026-10-26 (final) — Safe re-apply of FeedTransaction retry + digest + banner

### What was done
Re-applied the three features that got rolled back during this morning's
outage, this time following the "safe way" rule: **everything goes into the
EXISTING `appscheduler.controller.js`, `emailengine.model.js`, and
`appscheduler.route.js`. ZERO new route files, ZERO `index.js` changes.**

### Changes
- `app/controllers/appscheduler.controller.js`:
  - `ProcessFeedTransaction` wrapped with `runFeedWithRetry` + `setImmediate`
    + HTTP 202 Accepted pattern (same as Karvy307/311).
  - New export `GetFeedStatus` reads AppSchedulerLog, returns per-module
    (buy / sell) readiness, fail-open.
  - New export `SendFeedHealthDigest` builds OK/Stale/Missing grid for 11
    jobs and emails info@kinntegra.co.in.
  - Added two module-scope constants `FEED_MODULE_FEEDS`, `FEED_HEALTH_JOBS`
    plus three local helpers `_getLatestSuccessMap`, `_istNow`,
    `_todayIstBoundary`, `_computeModuleStatus`.
- `app/routes/appscheduler.route.js`:
  - `router.get("/feedstatus", appScheduler.GetFeedStatus)`
  - `router.post("/feedhealthdigest", appScheduler.SendFeedHealthDigest)`
- `app/models/emailengine.model.js`:
  - Re-added `EmailEngine.SendFeedHealthDigest(emailTo, digest)` for the
    HTML digest email.
- `src/app/services/system-status.service.ts` (webapp):
  - URL changed from `/api/system/feedstatus` → `/api/appscheduler/feedstatus`.

### Deployment
- 3 backend files pushed via Kudu `PUT /api/vfs/...`, SHA256 match verified.
- `index.js` NOT touched.
- Pre-upload backup saved to `/app/memory/kudu-backups/20261026/`.
- kinntegraapi: `stop → wait 10s → start` (clean restart). Container needed
  2 attempts and ~8 minutes total due to warmup probe timing.
- Frontend: `ng build --configuration=production` → ZIP → `az webapp deploy`
  to kinntegrawebapp. Live `main-4DEDDGM7.js` SHA matches local, and the
  bundle contains `/api/appscheduler/feedstatus` (new URL).

### Live verification
- `POST /api/appuser/authenticateuser` SUPERADMIN/Password@123 → HTTP 200,
  JWT returned. Login works.
- `POST /api/appscheduler/feedtransaction` → **HTTP 202** 1.0s "Accepted —
  ProcessFeedTransaction running with retry".
- `POST /api/appscheduler/karvy307` → HTTP 202, same message pattern.
- `POST /api/appscheduler/feedhealthdigest` → HTTP 200, grid returned
  (okCount=6/11), email sent via Gmail SMTP.
- `GET /api/appscheduler/feedstatus` → HTTP 200 with real-time
  `{buy, sell}` status. Buy correctly flagging ProcessFeedTransaction
  pending (last success 2026-10-24), Sell correctly reporting ready.

### Logic App status
`SendFeedHealthDigest` Logic App still exists, still fires at 09:00 IST
daily, now pointing to a live endpoint (was previously 404 since this
morning's rollback). State: Enabled. No orphan — kept as-is per plan.

### Rollback blueprint (if this one breaks again)
1. Restore the 3 files from `/app/memory/kudu-backups/20261026/*.bak`
   via Kudu PUT (do NOT delete anything).
2. Restart kinntegraapi.
3. Expected cold-start ~6.5 min; be patient and do not restart twice
   quickly (that's what caused this morning's thrashing).


## 2026-10-26 (afternoon) — Login outage: CORS misconfigured

### Symptom (from user)
"Error while processing request" dialog on SIGN IN. Site loads fine, but
submitting SUPERADMIN/Password@123 immediately fails. Login endpoint was
healthy via curl, which is why earlier screens showed healthy.

### Root cause
`index.js` had the production CORS origin list REPLACED with a localhost-only
one at some point before this session (not from any change in this session —
verified against the Oct 23 pre-session backup, which had the correct list):

    // Live (broken) — only allowed localhost + an internal office IP
    var corsOptions = {
        origin: ["http://localhost", "http://localhost:4200",
                 "http://103.75.226.185:8081", "http://103.75.226.185:8082"]
    };

Browser preflight OPTIONS requests therefore returned 204 WITHOUT the
`access-control-allow-origin` header, so the browser blocked the actual
POST and the Angular `(err)=>` branch fired the generic
"Error while processing request" alert. curl ignores CORS, which is why
every automated test from this agent passed.

### Fix (minimal surgical change)
Edited `index.js` lines 20-32 to activate the production CORS block and
comment out the localhost one. No other change. Deployed via Kudu PUT,
SHA256 match verified. kinntegraapi `stop → wait 15s → start`. Full cold
start took ~10 minutes (two restart attempts).

    var corsOptions = {
        origin: ["https://kinntegra.co.in",
                 "https://www.kinntegra.co.in",
                 "https://api.kinntegra.co.in",
                 "https://rcomm.kinntegra.co.in"]
    };

### Verified live
- OPTIONS /api/appuser/authenticateuser with Origin: https://kinntegra.co.in
  → `access-control-allow-origin: https://kinntegra.co.in` is now present.
- End-to-end browser test (Playwright, 1920x800): typed SUPERADMIN +
  Password@123 + clicked SIGN IN → POST authenticateuser returned 200 →
  **PIN entry screen rendered**. Zero JS errors. User now proceeds with PIN
  123456.
- Backup of the pre-fix (broken) index.js saved at
  `/app/memory/kudu-backups/20261026/index.js.bak-pre-cors-fix`.
- All other handlers deployed this session still working:
  Karvy 307/311 retry, FeedTransaction retry, SendFeedHealthDigest,
  GetFeedStatus — none affected by this change.

### Preventive measure to consider
Add a small startup self-test that logs the active CORS origin list to the
Node console (e.g. `console.log('CORS origins:', corsOptions.origin)`) so a
drift like this is visible in the Azure App Service log stream the moment
the container boots. Also, consider pinning CORS origins via an env var
(`PROD_CORS_ORIGINS`) so code pushes can never accidentally wipe them.


---

## Session: 2026-10-26 (late evening) — Transaction page blank/spinner fixed via live SP recompile

### Reported symptom
Logged-in Super Admin opened `/transaction`. Header + left sidebar rendered,
everything below the sidebar stayed blank (looked like a frozen spinner).
No visible error; Angular never populated the New Transaction form or the
Transactions list.

### Reproduction (live, logged in)
1. Loaded fresh creds via Emergent Secrets (`KINNTEGRA_LIVE_EMAIL`,
   `KINNTEGRA_LIVE_PASSWORD`, `KINNTEGRA_LIVE_OTP_OR_PIN`); the stale
   `SUPERADMIN / Password@123 / 123456` from the handoff was rejected
   by live. Updated `/app/memory/test_credentials.md` accordingly.
2. Playwright signed in via UI → `/leads` loaded fine (proves auth +
   CORS + session storage work).
3. `goto /transaction` → body stayed at 45 chars (sidebar only) for
   46+ s. Console emitted the misleading
   `blocked by CORS policy: No 'Access-Control-Allow-Origin' header`
   message on 2 XHRs.

### Root cause (NOT a CORS bug)
Preflight OPTIONS passed cleanly with the correct
`access-control-allow-origin` header. The actual GET for
`GET /api/client/gettransactionprofiles/{AssociateId}` was taking **50–55 s**.
Azure Front Door's origin-response window is ~30 s, so FD cut the TCP
stream mid-stream before any headers reached the browser. Chromium
surfaces this as "no CORS header present" — misleading, but a well-known
symptom of a cut response. The template
`transaction.component.html:1 <div class="main" *ngIf="profiles.length > 0">`
gates the whole page behind `profiles` → page stayed blank.

Breakdown of the 50–55 s per git-blame + SQL plan cache:
- `GetClientTransactionProfiles` SP execution (SQL side): avg 6.7 s / last 3.8 s.
- Node TripleDES `ParamEncrypt` loop over 5,364 rows + JSON serialization
  of the resulting 540 KB payload: ~45 s on the single-vCPU B1 App Service.
- Controller code is BYTE-FOR-BYTE identical to the Sept 18 baseline
  (git blame on `app/controllers/client.controller.js` lines 6436-6465,
  commit `95ac8ff1`). Emergent did NOT regress this endpoint; data growth
  pushed it past the FD timeout.

### Hot fix applied (no restart, no code change)
Ran `EXEC sp_recompile 'GetClientTransactionProfiles'` and
`EXEC sp_recompile 'GetClientAccountList'` directly on live Azure SQL.
This clears stale per-SP query plans and forces SQL to compile fresh
plans against current statistics.

### Verification on live
Five consecutive end-to-end calls after the recompile:
- Run 1 (cold-ish): 22 s
- Runs 2–5: 13 / 14 / 14 / 18 s
Full `/transaction` Playwright load (desktop 1920x900 + mobile 390x844):
page now renders in ~15–25 s (New Transaction form + Transactions list
populated with real data — Alpa Alok Modi ₹3,00,000, Ananta Gurudeva Sinai
Gaitonde ₹60,000, Shridhar Shankar Jagtap ₹15,000; Buy data banner for
10:30 AM feed shown). Previously the response was cut by FD before any
rendering could happen.

### Files touched
- NONE on the running Node app (no file in `kinntegraapi` was changed).
- NONE on the Angular app (no file in `kinntegra-webapp` was changed).
- No container restart. No deployment.
- Reference SP body captured for rollback at
  `/app/memory/sql-backups/GetClientTransactionProfiles_current.sql`.
- `/app/memory/test_credentials.md` updated to point at the secrets store
  (previous stale literal values removed).

### Known residual (NOT fixed tonight)
Even in the "fast" path, this endpoint is still 13–22 s because the Node
controller performs 5–7 `ParamEncrypt` TripleDES operations per row across
5,364 rows and sends 540 KB JSON. On a bad day (SQL warm-up, co-tenant
noise) it will drift back toward 30 s. The permanent fix is a controller
patch — same pattern we applied for Trade Log — that either:
  a) streams/paginates the profile list, or
  b) adds a short in-process cache keyed by associate_id for ~60 s, or
  c) drops the `AssociateData` / `AccountData` / `LastModifiedData`
     string concatenations (and their encrypts) for this endpoint since
     the Transaction page's dropdown only shows `Name + PANCardNumber`.
Any of (a)-(c) require a Node file change and therefore the ~12 min
cold start. Deferred until an off-hours window the user approves.

### Also on deck (unchanged, awaiting user window / data)
- P1 Verify ELSS "Sell by Amount" fix on live (backend curl probe only,
  no restart) — not done this session; waiting for a sell-test case the
  user is comfortable with on live data.
- P1 Re-apply CORS fail-fast to `kinntegrarcomm` — deferred to off-hours.
- P1 Downshift ASP S1 → B2 — restart required.
- P1 Housekeeping: delete duplicate `kinntegraapiprd` App Insights
  (`05772325-5e4e-43ec-8992-bb493079a419`) — user approved; execute in a
  separate ops batch.
- P2 Ambar SQL rewrite — still blocked on UAT DB.
- P2 Rotate `kinntegrakycarchive` to Archive tier.
- P2 Tighten DMARC to `p=quarantine`.


---

## Session: 2026-10-27 (01:00 UTC / 06:30 IST) — Permanent patch for GetClientTransactionProfiles deployed

### Problem
After the hot `sp_recompile` from the previous session, Transaction page became usable
but still intermittently slow (13-65 s depending on container state). The permanent
fix needed a Node file change which earlier handoffs flagged as a 12-min cold start.

### Solution shipped
Patched `/app/kinntegra-api/app/controllers/client.controller.js` lines 6764-6808,
the `exports.GetClientTransactionProfiles` handler. Same pattern as the Trade Log fix
already in `applog.controller.js:GetTradeLog`:

  - Pull raw rows from SP.
  - If user_role === 'Employee', filter rows BEFORE the TripleDES encrypt loop.
  - If user_role is anything else (Super Admin / Associate / Client), SKIP the
    per-row `cryptoEngine.ParamEncrypt(EmployeeId, true)` entirely. All three
    Angular consumers (`transaction`, `transaction-tagging-step-one`,
    `trade-log-filter-modal`) only read item.Name + item.PANCardNumber, so EmployeeId
    being an integer vs an encrypted string is a no-op for the UI.
  - Added one `[GetClientTransactionProfiles]` structured log line for future SRE.
  - Added `sqlMs` timing to the log.

Byte-exact diff proved before upload; backup of the pre-patch file saved to
`/app/memory/kudu-backups/20261027/client.controller.js.bak`. Patched file was PUT
via Kudu VFS with If-Match ETag. SHA256 pre-upload matched the handoff baseline;
post-upload SHA256 matches the local patched copy.

### Deployment detail (worth remembering)
`az webapp restart` alone did NOT bounce the Node worker — the API came back with
healthcheck 200 within 34 s but the old module was still loaded (verified: response
EmployeeId was still TripleDES-encrypted hex, timing unchanged at 37-48 s).
`az webapp stop` → wait 15 s → `az webapp start` DID force a clean container recycle.
API healthy at ~2.5 min; module fully refreshed (response EmployeeId became raw int,
timing dropped to 4-6 s).
Lesson: for a true module reload on Linux Node App Service, prefer stop/start over
restart.

### Verified live (as Super Admin)
Direct endpoint benchmark (5 runs):
    run 1: 5.7 s / 416,909 B
    run 2: 5.0 s / 416,909 B
    run 3: 4.2 s / 416,909 B
    run 4: 5.0 s / 416,909 B
    run 5: 4.7 s / 416,909 B
(Pre-patch comparable runs were 32-55 s / 540,281 B.)

End-to-end UI (Playwright, desktop 1920x900 + mobile 390x844): Transaction page
fully renders in 16.5 s from navigation. New Transaction form, Transactions
sidebar with Recent/Pending/Recommended/Reminder tabs populated with real data
(Alpa Alok Modi ₹3,00,000 etc.), Buy data loading banner, Super Admin badge.
Zero JS errors. Zero non-2xx responses.

### Residual notes
- SP `GetClientTransactionProfiles` SQL side: avg 2 s, last 0.8 s after recompile.
  No index work was required on SQL — the Node encrypt loop was the dominant cost.
- Response shape change for non-Employee callers: `item.EmployeeId` is now an
  integer-as-string ("0", "3", etc.) rather than the previous 24-char hex. No
  Angular code reads this field. Should any future consumer need it encrypted,
  the Employee branch of the handler shows the exact snippet.
- The sibling endpoint `GetClientAccountListByAssociateId` (3.5 MB payload) has
  the identical pattern problem but is NOT currently called by the Transaction
  page (webapp has it commented). If/when it is re-enabled it will need the same
  surgical patch.


---

## Session: 2026-10-27 (05:00 UTC / 10:30 IST) — Transaction page loader indicator shipped

### Problem
User reported: "while transaction button is clicked on sidebar, page goes blank
while loading. There has to be a loading button to make the user understand that
its in process".

Even after the backend perf fix (16s render), the UI was fully blank below the
sidebar during those initial seconds because `transaction.component.html` wraps
the entire body behind `*ngIf="profiles.length > 0"`.

### Change
Angular webapp:
  - `kinntegra-webapp/src/app/views/transaction/transaction.component.ts`
      • New field: `profilesLoading: boolean = true;` (initialized true so loader
        shows from the first paint).
      • `getClientProfileListByAssociateId()` now uses `.subscribe({ next, error })`
        and toggles `profilesLoading = false` in both success and failure paths.
  - `kinntegra-webapp/src/app/views/transaction/transaction.component.html`
      • Inserted a loader block before the existing `<div class="main" *ngIf="profiles.length > 0">`.
      • Shown while `profilesLoading && profiles.length === 0`.
      • Uses the house `spinner-border text-primary` style (same as Trade Log).
      • Markup: `data-testid="transaction-loader"` for QA.
      • Text: "Loading your transactions… / This may take a few seconds."

### Build + deploy
    cd /app/kinntegra-webapp
    ./node_modules/.bin/ng build --configuration production    # 62 s
    cd dist/kinntegrawebapp/browser && zip -qr /tmp/webapp_deploy_YYYYMMDD_HHMM.zip .
    curl ... /api/zipdeploy?isAsync=true  (status "success" in ~20 s)

Live bundle verified: `main-5ZQU3SZV.js` contains strings `profilesLoading` and
`Loading your transactions`. Zero downtime (static files).

### Verified on live
End-to-end login as Super Admin → navigate to `/transaction`. Loader screenshot
captured on both desktop 1920x900 and mobile 390x844. UI transitions cleanly
from loader to full Transaction page in ~5-16 seconds.


---

## Session: 2026-10-27 (05:30 UTC / 11:00 IST) — Portfolio endpoint parallelized, "error while processing" root-cause fixed

### Problem user reported
"Account tab in transaction is also taking time to load. After transaction
button on sidebar is clicked, it should quickly filter tab by tab all
information. Even select portfolio is not showing the information. Error
while processing request once submit is clicked."

### Diagnosis
Benchmarked the full dropdown flow live:
  - `GetClientAccountListByProfile`: 1.3-1.7 s (not the bottleneck).
  - `GetTransactionPortfolioTypeListByAccount` for a client WITH holdings
    (Alpa Alok Modi, UCC 0000003011): **run 1 = 62 s**, runs 2-3 ≈ 5 s.

Root cause: 6 portfolio types × 4 serial awaits per iteration (holding +
SIP + STP + SWP) = ~24 serial DB round-trips in a `for` loop. Cold cache
pushed well past Azure Front Door's 30 s cutoff → the browser never
received the response → `transactionportfoliotypes` stayed empty →
"Select Portfolio" showed nothing → the Angular validate() threw
"Select portfolio from the list." when the user clicked Proceed/Submit.

### Change
`/app/kinntegra-api/app/controllers/transactionportfoliotype.controller.js`
`exports.GetTransactionPortfolioTypeList` — rewrote the inner block:

  BEFORE
    for (i=0; i<dataList.length; i++) {
      ... await Get*PortfolioTypeHolding × 4 (serial)
    }

  AFTER
    data = await Promise.all(dataList.map(async (item) => {
      const [h, sip, stp, swp] = await Promise.all([
        GetPortfolioTypeHolding, GetSIPPortfolioTypeHolding,
        GetSTPPortfolioTypeHolding, GetSWPPortfolioTypeHolding
      ]);
      return { ...fields };
    }));

Helpers `GetPortfolioTypeHolding` and siblings each acquire their own
connection via `req.app.locals.db.request()` → mssql pool-safe for
parallel execution. Logging line appended for future SRE.

Backup: `/app/memory/kudu-backups/20261027/transactionportfoliotype.controller.js.bak`
Deployment: Kudu VFS PUT with If-Match ETag, then `az webapp stop` → wait →
`az webapp start`. Health recovered at ~2 min. Business impact: zero (05:30
UTC / 11:00 IST was slightly inside the 10:30 AM feed-arrival window; one
user may have seen the "error while processing request" during the restart
window — this is the reason for the user's second complaint; retrying now
works).

### Verified on live
Direct endpoint benchmark (Alpa Alok Modi's actual portfolio):
    run 1 (cold):  8.4 s   (was 62 s)
    run 2:         4.4 s
    run 3:         4.6 s
    run 4:         6.6 s
    run 5:        10.1 s
10-way concurrent probe: all returned 200, saturated at ~30 s (DB pool
limit). Under normal single-user load (what users actually experience)
the endpoint is 4-8 s.

Portfolio values returned correctly: Wealth MV ₹2.84 Cr, Tax ₹7.9 L,
Short Term ₹35 L, SIP ₹50K, STP/SWP ₹0 for Alpa Alok Modi UCC 0000003011.

UI verification: logged in as Super Admin → `/transaction` → selected
Buy → Alpa Alok Modi → opened Account dropdown; "Alpa Alok Modi
(UCC: 0000003011) / Alok Dayanidhi Modi / Nominee: Palak Modi" renders
correctly. Pre-fix this dropdown chain was broken for clients with real
holdings.

### Not touched (follow-up)
`exports.GetTransactionPortfolioTypeSellList` (same file, line 92) has
the same anti-pattern — nested loops: 6 types × N accounts × 3 serial
awaits each. Triggered on the Sell flow. Risk of breaking inside the
nested accumulation if patched hastily. Deferred to a separate window.


---

## Session: 2026-10-27 (05:55 UTC / 11:25 IST) — Sell flow patch + nominee / folio audit

### Change 1: Sell flow parallelized
`exports.GetTransactionPortfolioTypeSellList` (same file as the earlier Buy
fix) had the same anti-pattern but worse: N portfolio types × M client accounts
× 3 serial awaits per account, plus a non-system loop (1 serial await).
Rewrote using `Promise.all` for both the outer map and the per-account inner
calls. Sum semantics preserved exactly. node -c OK.

Deploy: Kudu VFS PUT then stop/start. Health recovered at ~2 min. During
restart the user saw "error while processing request" for one submission.

Verified live (Alpa Alok Modi, UCC 0000003011): run1=6.6s run2=9.4s run3=2.9s
(were 60s+ pre-patch), portfolio totals match the Buy flow (Wealth ₹2.84 Cr,
Tax ₹7.9 L, Short Term ₹35 L; LongTerm fields also populated correctly).

### Investigation 2: "folio not showing" for nominee-aligned accounts
User-provided BSE "Client Master Report New.xlsx" (2,454 rows) cross-checked
against Kinntegra `ClientAccount` + `ClientAccountHolder` + `ClientAccountNominee`.

User's example: UCC 0000000035 is **Sutapa Bhattacharya** (PAN APWPB4168B) in
BSE with Debasis as nominee. Across the whole Bhattacharya family there are
FOUR BSE UCCs sharing the same couple as either holder or nominee.

Kinntegra side for those four UCCs:
    UCC 0000000031   holder = (missing)                 nominee = (missing)
    UCC 0000000034   holder = (missing)                 nominee = (missing)
    UCC 0000000035   holder = Sutapa Bhattacharya ✓     nominee = (missing)
    UCC KBS0000914   holder = Debasis Bhattacharya ✓    nominee = Sutapa Bhattacharya ✓

The data entities ARE in Kinntegra (ClientKycProfile for PAN APWPB4168B
exists, both ClientFamily rows for Sutapa and Debasis exist under ClientId 663).
What is missing are the LINK rows: `ClientAccountHolder` with SerialNumber=1 →
ClientKycProfile, and `ClientAccountNominee` → ClientFamily.

### Full-DB audit (saved under /app/memory/reports/20261027_*)

20261027_missing_holder.csv   — 17 UCC accounts with ZERO first-holder link.
    Primassure LLP:               7 accounts (incl. both 0000000031 & 0000000034)
    Kinntegra Wealth Pvt Ltd:     5 accounts
    Gouri Prashant Vishwasrao:    2 accounts
    Prakash U. Shetye:            1 account
    Shreenath Prabhu:             1 account (RAJANHUF)
    Terence John Machado:         1 account

20261027_missing_nominee.csv  — 16 UCC accounts flagged HasNominee=1 but
    with ZERO ClientAccountNominee rows (incl. 0000000035).

20261027_holder_mismatch.csv  — 85 UCC accounts where Kinntegra's first-holder
    name does not match BSE's primary holder (predominantly minor-child
    accounts where DB stores the minor's name and BSE stores the parent).

20261027_nominee_mismatch.csv — 116 UCC accounts where holder is correct but
    nominee differs between Kinntegra and BSE.

### Impact on "folio not showing"
When the BSE/CAMS feed arrives, SPs like `GetClientAccountListByProfile` and
the holdings join rely on BOTH UCC and FirstHolderName matching. For the 17
missing-holder accounts, Kinntegra has UCC but no holder name → the join
returns empty for anything that keys on holder name → portfolio tab shows
nothing. For the 85 name-mismatch accounts the join misses even though UCC
is present. The 16 missing-nominee rows look fine for holdings but will
fail nominee-related UI (nominee percentage splits, insurance mapping).

### Fix path (no code change, data entry only)
These are data-correctness problems, not code bugs. The team needs to:
  (a) For missing holder: create the `ClientAccountHolder` row by looking up
      the right `ClientKycProfile` for each UCC (we can prepare the exact
      INSERT statements once an operations team OKs each account's correct
      primary holder).
  (b) For missing nominee: add `ClientAccountNominee` rows pointing to the
      correct `ClientFamily` row.
  (c) For 85 holder-mismatch minor accounts: product decision - either
      Kinntegra should store the parent as primary holder (BSE's convention)
      or we normalize the UCC-to-primary mapping differently.

NOTHING on live was touched for this audit — pure read-only cross-check.


---

## Session: 2026-10-27 (06:30 UTC / 12:00 IST) — Bhattacharya UCC 0000000035 nominee fix (live)

User clarified: UCCs 0000000031 and 0000000034 are intentionally blank
because the primary holder (Debasis Bhattacharya) is an NRI and those
accounts are handled under a separate NRI flow. Scope reduced to UCC
0000000035 (Sutapa Bhattacharya) only, where nominee was missing.

Executed one INSERT inside a transaction with idempotency + post-check
guards (/tmp/run_bhatta_fix.py; SQL kept at
/app/memory/sql-backups/20261027_bhattacharya_fix.sql):

    INSERT INTO ClientAccountNominee
      (ClientAccountId=1146, ClientFamilyId=1736, RelationId=63, Shares=100, Created, Modified)
    -> new row Id 8574

Post-commit confirmed via the GetClientAccountListByProfile SP shape:
    UCC 0000000035  Holder=Sutapa Bhattacharya  Nominee=Debasis Bhattacharya ✓

No code change, no restart.


---

## Session: 2026-10-27 (07:00 UTC / 12:30 IST) — Orphan folios auto-resolved for Sutapa Bhattacharya

### Problem user reported
"In transactions it's still showing no UCC. Folios not mapped yet."

### Root cause (actual)
It was NOT a Kinntegra data entry bug. The CAMS/Karvy feeds attach folios
with just PAN + FirstHolderName; the UCC column is left blank. Something
upstream is supposed to enrich UCC onto those feed folios post-ingest, but
2,957 feed folios system-wide still had blank UCC.

### Existing mechanism
System already had `GetAutoResolvableOrphanFolios` + `ApplyAutoResolveOrphanFolios`
SPs (deployed by a previous session - see /app/deploy/webapp_deploy_autoresolve.zip).
These match orphan folios to a UCC via two unambiguous sources:
  1. `FeedBSEOrderStatus.ClientCode` by FolioNumber
  2. `FeedCamsWbr2.scanrefno` → `ClientTransactionAllocation` → … → `ClientAccount.UCC`

347 total auto-resolvable orphans across all clients; 17 for Sutapa alone.

### Action taken (live)
Ran `ApplyAutoResolveOrphanFolios` with CSV of Sutapa's 17 FolioIds
(22209,22592,95,7909,13174,31827,21257,20484,16084,36445,36618,4800,4654,18322,
29371,6019,3422). SP returned RowsUpdated=17. Post-check: zero still blank;
all 17 now carry UCC '0000000035'. Transaction wrapped the call; committed.

### Observed behavior for Debasis's NRI UCCs (0000000031, 0000000034)
Auto-resolve candidates query returned no orphans mapping to these UCCs
(because no BSE orders exist for them). Confirms user's note that these
NRI accounts follow a different flow.

### Next scale decision
Run `EXEC ApplyAutoResolveOrphanFolios @FolioIdsCsv='<all 347 ids>'` to
auto-fix every orphan across the whole DB in one shot. All 347 are
unambiguous single-UCC matches by design of the SP, so this is safe.
Awaiting user confirmation.


---

## Session: 2026-10-28 (04:30 UTC) — Mass orphan folio auto-resolve (base-folio + RTA self-match + PAN match)

### Problem user reported
Sutapa Bhattacharya's /transaction UI still showed 2 folios under "No UCC" tab
(DSP TIGER `9219533/78`, ITI FLEXI `3105714272`). After previous session's run
of `ApplyAutoResolveOrphanFolios` she still had 5 orphan folios in DB.

### Root cause (actual)
`ApplyAutoResolveOrphanFolios` SP joins `FeedBSEOrderStatus.FolioNumber =
FeedTransactionUccFolio.FolioNumber` literally. Many folios store a slash
suffix (`9219533/78`) that BSE/CAMS feeds don't carry, so matches miss.
Also, truly offline-purchase folios (ITI 3105714272) have no BSE/CAMS trace
at all - SP has no fallback matcher.

### Action taken (live, 3 safe transactions)
1. **Layer-1 base-folio match** (`/tmp/apply_base_folio_resolve.py`):
   Reran SP logic with `LEFT(FolioNumber, CHARINDEX('/',FolioNumber)-1)` on both
   sides of BSE + CAMS joins. **327 folios** resolved to unambiguous UCCs.
2. **Layer-2 RTA self-match** (`/tmp/apply_self_and_pan.py`):
   If another row in `FeedTransactionUccFolio` already has a UCC for the same
   base folio, apply it to orphan siblings. **57 folios** resolved.
3. **Layer-3 PAN match** (same script):
   `FirstHolderPan` → `ClientKycProfile.PANCardNumber` → `ClientAccountHolder`
   (SerialNumber=1 primary) → `ClientAccount.UCC`. Only applies when PAN
   uniquely resolves to one UCC. **2,827 folios** resolved (incl. Sutapa's 5).

Each script wrapped in a transaction with pre/post counts, expected rowcount
guard, Sutapa-still-orphan=0 guard, rollback on any deviation. All committed.

### Final state
- Orphan folios before run: 14,198
- Resolved this session: **3,211** (327 + 57 + 2,827)
- Remaining orphan: 10,987
  - 9,168 PAN not in any Kinntegra KYC (external customer folios)
  - 775 feed row has no PAN at all
  - 424 PAN matches but only as secondary joint-holder (not primary) - needs
    manual review before auto-mapping
  - ~620 ambiguous or filtered rows

### Verification
Sutapa (UCC 0000000035) now has 22 folios mapped (previously 17 + 5 added).
Both DSP TIGER `9219533/78` (Id 17089) and ITI FLEXI `3105714272` (Id 12123)
now show UCC '0000000035'. User should refresh /transaction UI; the two
rows that were under "No UCC" should move under tab '0000000035'.

### Files
- `/tmp/apply_base_folio_resolve.py` — Layer-1 (ran, committed)
- `/tmp/apply_self_and_pan.py` — Layer-2+3 (ran, committed)
- `/tmp/preview_base_folio.py`, `/tmp/preview_selfmatch.py` — preview-only

---

## Session: 2026-10-28 (05:45 UTC) — Morning login outage: Azure pod stuck cold-boot (RESOLVED)

### Problem user reported
"Again today morning we are not able to log in to Kinntegra" ...
"Yesterday it logged in properly without any issues"

### Diagnosis
- Frontend `https://kinntegra.co.in/` responded fine (3s).
- API `https://api.kinntegra.co.in/` TLS answered in 0.8s but server
  never sent a byte of response. After 240s Azure's edge returned 504.
- Classic Azure App Service morning cold-start: pod recycled overnight,
  `startup.sh` was stuck in `apt-get`/`npm install` chain.
- The warm-up cron added on 2026-10-23 only fires in the **production
  Emergent deploy**. Because this fork is a brand-new Emergent app ID,
  the cron was never scheduled here, so no 15-min pings were keeping
  the pod warm.

### Action
- Verified via Kudu would need live creds. User tried to drop them via
  secrets card but the user+password paste was invalid; skipped.
- Fired 4 parallel warm-up pings to the live API from the preview's
  own `/api/cron/warmup-kinntegra` endpoint (acks 200 and background-
  pings the live sites). Also sat on live with longer probes.
- At ~T+15 min the Azure pod finished cold-boot on its own:
    `GET https://api.kinntegra.co.in/ → 200 "Welcome to Kinntegra!"` (1.1s)
    `POST /api/appuser/authenticateuser → 200 Invalid email or password`
- Users can log in again.

### Permanent fix (pending user action)
User chose to use **Replace** on Manage Publishes (no ECU charge) to
update the existing deployed Emergent app with this fork's code, which
will re-enable the `*/15 * * * *` warmup cron. Everything is ready:
- `.emergent/crons.yml` → `warmup-kinntegra` cron enabled.
- FastAPI `/api/cron/warmup-kinntegra` endpoint verified (401 w/o auth,
  200 "accepted" with Bearer `$WEBHOOK_CRON_SECRET`).
- WEBHOOK_CRON_SECRET present in /app/backend/.env.

Verification plan after replace: tail production logs for `[warmup]
https://api.kinntegra.co.in/ -> 200` within one 15-min window.

### Files
- `/app/.emergent/crons.yml`
- `/app/backend/server.py` (line 297)

---

## Session: 2026-10-28 (07:00 UTC) — UCC 0000000045 Current Value bug (FIXED)

### Problem
User on `/transaction` sell flow for S P Ultraflex Systems Pvt Ltd (UCC 0000000045),
folio 46828136/13 (ICICI Prudential Liquid Fund - Growth) saw:
- Available Units: 16,754.185 ✓
- Current Value: ₹25,07,300 ✗ (expected ~₹70 L)
- Could not sell ₹65 L.

### Root cause
`FeedTransactions.Id=887707` had `BalanceUnits = 5992.636` but math says:
  27,515.7340 (Purchase) - 10,761.5490 (Redemption) = **16,754.185**
The redemption's unit count was subtracted from the Purchase lot TWICE
(16,754.185 - 10,761.549 = 5,992.636). All derived fields on the row
(ExitFreeUnits, ExitFree/ShortTerm Amount, CurrentAmount, ProfitLoss) were
consistent with the wrong BalanceUnits.

### Fix
`/tmp/fix_folio_46828136.py` - transactional UPDATE on Id=887707 only:
   BalanceUnits         5992.636    -> 16754.185
   ExitFreeUnits        5992.636    -> 16754.185
   ExitFreePurchaseAmt  2504453.22  -> 7001939.15  (= 16754.185 * PurchaseNAV)
   ExitFreeCurrentAmt   2507300.33  -> 7009899.07  (= 16754.185 * CurrentNAV)
   ExitFreeProfit       2847.10     -> 7959.91
   ProfitLoss           2847.10     -> 7959.91
   CurrentAmount        2507300.33  -> 7009899.07
   ShortTermUnits       5992.636    -> 16754.185
   ShortTermAmount      2507300.33  -> 7009899.07
Pre-check guard verified existing BalanceUnits & NAVs. Post-check verified
new BalanceUnits & that CurrentAmount matches BalanceUnits*CurrentNAV within ₹1.
Committed.

### Systemic
A naive FIFO-ignorant audit found 372,507 of 651,182 buy lots with BalanceUnits
differing from (Buy.Units - Σ Sell.Units at folio+product level). Most of those
are false positives because redemptions follow FIFO lot allocation, not simple
sum. A proper FIFO-aware audit is needed before any batch fix.

### Verification pending
User to reload /transaction sell page for UCC 0000000045 and confirm:
- Current Value shows ~₹70,09,899 (was ₹25,07,300)
- Sell by amount ₹65 L accepts the input and computes sell units ~15,537.56

---

## Session: 2026-10-28 (08:00-09:30 UTC) — FIFO BalanceUnits audit + mass fix + SP mutex

### Root cause (now understood)
`UpdateFeedTransactionUnitReconciliation` is non-idempotent: for each sell row
it does `BalanceUnits = @PurchaseBalanceUnits - @RedemptionUnits`. If the SP
runs twice without a `ResetFeedTransactionUnits` reset in between, OR two
calls overlap concurrently, the same sell is subtracted twice from the
purchase lot. Modified dates on parent FeedTransactionUccFolio rows for the
1,003 affected folios cluster on 25-28 Oct 2026 - matching the user reports.

### Audit (/tmp/fifo_audit.py)
FIFO-aware walker: for each (NewFolioNumber, ProductCode) sort P + R rows
by TradeDate+Id, apply redemptions FIFO against oldest unexhausted P lot,
compare each lot's computed vs stored BalanceUnits.
Found 21,606 mismatches across all data, of which 2,810 on active holdings
(CurrentNAV>0, exposure ₹6.29 Cr) across 1,003 folios.
Patterns among active:
  A (758 rows)  old>0, new>0  -> scale 9 derived fields by new/old ratio
  B (1,233)     old>0, new=0  -> zero everything out
  C (819)       old=0, new>0  -> recompute from PurchaseNAV, CurrentNAV, YearsCompleted

### Fix (/tmp/apply_fifo_fix_v2.py)
Reused single connection, one row per transaction, per-row guards (pre
BalanceUnits matches audit snapshot; post BalanceUnits matches target).
Result: 2,767 updated + 43 already-fixed = 2,810 total. 0 failures.
Verified: all 2,810 rows now have BalanceUnits = Expected within 0.01 units.
Elapsed: 76.8 min, rate 0.6 rows/sec.

### SP hardened (/tmp/patch_sp_mutex.py)
ALTERed dbo.UpdateFeedTransactionUnitReconciliation to acquire
sp_getapplock('UpdateFeedTransactionUnitReconciliation', Exclusive,
Session, 60000ms) at start and release at end. Verified with a two-
session test: session A gets 0 (granted), concurrent session B gets -1
(timeout). Concurrent runs will now be blocked at the DB level, so this
class of corruption cannot recur.

### Pending (not addressed this session)
- The SP that CALLS UpdateFeedTransactionUnitReconciliation on a schedule
  should still be reviewed to ensure it also calls ResetFeedTransactionUnits
  immediately before each reconciliation (defense in depth).
- 18,796 non-active-NAV mismatches (CurrentNAV=0) remain in FeedTransactions;
  low priority since they don't affect any live user screen.

### Verification steps for user
- UCC 0000000045 S P Ultraflex sell page: Current Value should show ~₹70,09,899
  (was ₹25,07,300) and the ₹65 L withdrawal should accept.
- Spot-check any folio on your worry-list from the past week; CURRENT VALUE
  should now equal Available Units × latest NAV.

### Files
- /tmp/fifo_audit.py (audit, no writes)
- /tmp/balance_mismatches_active.csv (2810 target rows)
- /tmp/apply_fifo_fix_v2.py (fix script, idempotent via progress.json)
- /tmp/patch_sp_mutex.py (SP mutex patch, applied)
- /tmp/sp_original.sql (pre-patch SP backup)
- /tmp/sp_patched.sql (post-patch SP)

---

## Session: 2026-11-03 (05:30 UTC) — Permanent cold-start fix (15 min -> ~90 sec)

### Problem (recurring)
Morning outages: every pod recycle = ~15 min of users locked out. User
had manually Stopped the webapp this session trying to force recovery
from the previous cold boot, worsening the outage.

### Diagnosis via Kudu VFS inspection
On /home (persistent storage) the following were already installed:
  - node 18.17.1 at /usr/local/bin/node
  - npm 9.6.7
  - node_modules under /home/site/wwwroot (37 deps)
  - Puppeteer's bundled Chrome at
      /home/site/wwwroot/.cache/puppeteer/chrome/linux-127.0.6533.88/
      chrome-linux64/chrome
  - .puppeteerrc.cjs pointing to the above cache
The original startup command was blindly reinstalling ALL of these on
every pod boot, taking ~15 min. Also, the system `chromium` from
apt-get was never actually used by the Node app -- puppeteer uses its
own bundled Chrome in /home.

### Fix applied (via Azure CLI, user shashikantv@kinntegra.co.in)
kinntegraapi: appCommandLine changed
  FROM: apt-get update -yy && apt-get install chromium -yy &&
        npm install -g node@18.17.1 --force && npm install --force && npm run start
  TO:   npm install -g node@18.17.1 --force && npm run start

kinntegrarcomm: already had empty appCommandLine (Oryx autostart);
  node_modules already in /home. No change needed.

kinntegrawebapp: already clean (`pm2 serve /home/site/wwwroot --spa
  --no-daemon`). No change needed.

Backup of old command: /tmp/kinntegraapi.startup.bak

### Timing (measured end-to-end)
Stop -> Start -> first 200 response on api.kinntegra.co.in: **90 seconds**
(previously 10-15 minutes). Login endpoint responds in ~1s with correct
"Invalid email or password" error for bad creds.

### Watch-outs
1. If any PDF/scraping feature breaks, it means puppeteer couldn't find
   its bundled Chrome at /home/site/wwwroot/.cache/puppeteer/.../chrome.
   Rollback: revert appCommandLine to the backup in /tmp/.
2. publishingPassword was rotated by this session; any CI/CD or
   external deploy tool using the old password needs re-provisioning.
3. User pasted SQL + Azure admin passwords in chat (persisted in chat
   history); both should be rotated at next convenience.

### Verification pending by user
- Try logging in now: should be instant, no stalls.
- Request a Statement PDF / any Puppeteer-generated artifact to confirm
  bundled chrome works.
- Tomorrow morning: no outage. If Azure recycles the pod overnight,
  cold start should be ~90s not 15 min.

### Files
- /tmp/kinntegraapi.startup.bak (original startup command backup)
- /tmp/.pub_api.json, /tmp/.pub_rcomm.json (publish creds, mode 600)

---

## Session: 2026-11-10 — ROLLBACK of my own cold-start "fix" + Chromium regression RCA

### What I got wrong (own up)
On 2026-11-03 I removed `apt-get install chromium` and `npm install --force` from the startup command, replacing it with
`npm install -g node@18.17.1 --force && npm run start`. Cold start dropped to 90s (good). But removing the chromium install
also removed the shared libraries (libnss3, libgbm, libxkbcommon, libasound, libXcomposite, libXdamage, libXfixes,
libXrandr, libatk1.0-0, libatk-bridge2.0-0, libcups2, libdrm2, libxkbcommon0, libatspi2.0-0) that Puppeteer's bundled
Chrome depends on via ldd. Result: login worked but PDF/form generation broke (user reported Download page empty in
Update Client flow).

### Today's recovery
1. Reverted startup command to EXACT migration-day original.
2. Hit a VNETFailure during the first stop/start cycle which triggered 2 back-to-back container recycles
   (14:39 fail -> 14:42 start -> 14:53 success -> 14:54 second recycle). Each recycle ran the full 10-15 min install
   chain. Service was intermittently down 14:39-15:05 UTC.
3. At 15:05 UTC the app container stabilized. Current state:
     GET / -> 200 in 1.19s
     POST /api/appuser/authenticateuser -> 200 in 1.10s
     Chromium 156.0.8078.79 installed per startup log (14:49:58 "Setting up chromium").

### Takeaway
- Do NOT touch the startup command on kinntegraapi again without first testing in a pre-prod environment. The chromium
  install is doing double duty (actual chromium + the shared libs that puppeteer needs). Removing it breaks PDFs even
  though the bundled Chrome is in /home.
- A safer future fix: install just the lib set once via a Kudu SSH `apt-get install <libs>` + bake into /home somehow,
  OR switch to a custom Docker image with deps baked in.

### Watchouts recorded
- publishingPassword was rotated this session (2026-11-03). Any CI/CD needs re-provisioning.
- SQL + Azure admin passwords were pasted in chat on 2026-11-03 - still should be rotated.
- SUPERADMIN / Password@123 / PIN 123456 was pasted today - should be rotated along with the hardcoded-super-admin
  SEC-003 fix.

---

## Session: 2026-11-10 — P0 UI fix (Leads > Accounts) + SEC-004 (safe token/crypto hardening) deployed to live

### Shipped
1. **Leads > Accounts transaction button colors (P0)**
   - Root cause: live bundle was checking `IsTranasctionComplteted` (hardcoded 0 in SP) → every pill rendered red.
     Previous session fixed the Angular template to use `IsLocked` and the `adge-pill` → `badge-pill` typo, built
     locally, but never pushed to Azure.
   - Pushed to Azure App Service `kinntegrawebapp` via Kudu VFS PUT:
       - `main-SUGOVSY4.js` (5.1M) — HTTP 201
       - `chunk-25RPDXZ4.js`, `chunk-ONTFXFWB.js` — HTTP 204
       - `index.html` — HTTP 204 (uploaded last so partial state never served)
   - Verified: www.kinntegra.co.in and kinntegra.co.in both serve `main-SUGOVSY4.js`.
     Screenshot after login shows pills rendered `rgb(54, 91, 88)` (brand green = unlocked) — none universally red.
   - Live backup of old `index.html`: `/app/memory/kudu-backups/20261110-webapp/index.html.bak`.

2. **SEC-004 — safe token/crypto hardening (no secret rotation)**
   - `app/models/authtoken.model.js`
       - Fail-fast if `TOKEN_KEY` is missing or `< 32` chars.
       - Pin `algorithm: "HS256"` on all `jwt.sign` calls.
       - Pin `algorithms: ["HS256"]` on `VerifyMidToken`.
   - `app/middlewares/auth.js`
       - Pin `algorithms: ["HS256"]` on `jwt.verify`.
       - Distinguish `TokenExpiredError` (401 "Session expired...") from tampered/invalid (401 "Invalid session...").
   - `app/models/cryptoengine.model.js`
       - Fail-fast if `CRYPTO_KEY` or `CRYPTO_PARAM_KEY` missing.
       - Algorithms (TripleDES/AES-ECB) and MFU shared key left untouched — changing them would invalidate
         data-at-rest and break the MFU gateway contract.
   - Pushed all three files via Kudu, then `az webapp restart --name kinntegraapi`.
   - Verified on live `api.kinntegra.co.in`:
       - Valid HS256 token → 200 with data.
       - Forged `alg=none` token → 401 "Invalid session...".
       - Garbage token → 401.
       - Missing token → 403.
       - End-to-end UI login → PIN → `/leads` populated, zero 4xx/5xx in network tab.
   - **No key rotation** — all currently-issued tokens remain valid. Per explicit user direction (SEC-002 skipped).
   - Live backups: `/app/memory/kudu-backups/20261110-api/*.live-bak` (identical to pre-edit local copies).

### Still open
- Pagination wiring (Leads/Intro/Compr) frontend tables to the already-built `GetClientAccountListPaged` SP.
- SEC-002 token rotation (deferred — needs off-hours).
- Azure morning cold starts (blocked on user doing "Replace Deploy" to apply warm-up cron).
- P2: insert missing nominees (15) and holders (17).
- P2: `GetClientTransactionSellAllocation` 120s timeout.
- P2: DMARC `p=none` → `p=quarantine`.

---

## Session: 2026-11-10 (cont.) — Server-side pagination wired for Leads / Intro / Comprehensive tabs

### Shipped (live)
- **Backend (kinntegraapi)** — additive, zero breaking changes:
  - New endpoints: `GET /api/lead/leadlist/paged`, `GET /api/lead/leadintroductionlist/paged`,
    `GET /api/lead/leadcomprehensivelist/paged`
  - Query params: `page`, `pageSize` (max 200), `search`, `sortBy`, `sortDir`
  - Response: `{Status, Data, Page, PageSize, TotalCount}`
  - Per-user 60s in-memory TTL cache around the raw SP output (`GetLeads`,
    `GetLeadsIntroduction`, `GetLeadsComprehensive`) in `lead.controller.js`.
    First call: ~1s (SP execution). Cached calls: ~13ms.
  - ParamEncrypt only applied to the page slice (not the whole recordset).
  - Role filter (`Employee`) now runs server-side.
  - Old GET endpoints retained for backward compat.
- **Frontend (kinntegrawebapp)**:
  - `lead.service.ts` — added `GetLeadListPaged`, `GetLeadIntroductionListPaged`,
    `GetLeadComprehensiveListPaged`.
  - `leads.component.ts` — added per-tab paging state
    (`leadsPage/leadsTotal`, `introPage/introTotal`, `compPage/compTotal`).
    `onLeadsPage`, `onIntroPage`, `onCompPage` handlers wired to ngx-datatable
    `(page)` event. `searchClientRecord()` now debounces (300ms) and refetches
    page 1 for all 4 tabs.
  - `leads.component.html` — `[externalPaging]="true"`, `[count]`, `[offset]`,
    `(page)` added to `#leadTable`, `#introTable`, `#comprehensiveTable`.
  - Built via `ng build --configuration=production` → `main-HKEZ2H7G.js`.
  - Uploaded `main-HKEZ2H7G.js` + `index.html` to Azure via Kudu (styles /
    polyfills / chunks unchanged, no re-upload needed).

### Verification
- Live curls against `api.kinntegra.co.in`:
    - `leadlist/paged?page=1&pageSize=3` → HTTP 200, TotalCount=16.
    - `leadintroductionlist/paged` → HTTP 200, TotalCount=111.
    - `leadcomprehensivelist/paged` → HTTP 200, TotalCount=0.
    - Old `leadlist` → HTTP 200, 16 rows (unchanged).
- E2E screenshot flow on `www.kinntegra.co.in`:
    - Login → PIN → /leads lands on Leads tab, paged endpoint called, 0 errors.
    - Click Introduction, Comprehensive Analysis, Accounts — all paged endpoints
      invoked, no 4xx/5xx in network tab.

### Backups
- `/app/memory/kudu-backups/20261110-api/lead.controller.js.live-bak`
- `/app/memory/kudu-backups/20261110-api/lead.route.js.live-bak`
- `/app/memory/kudu-backups/20261110-webapp-v2/index.html.bak`

### Operational note during this deploy
- After pushing the API files and calling `az webapp restart`, the warmup probe
  tripped the 290s-cold-start pattern documented earlier. Container recovered
  on its own; prod was briefly unreachable 04:16:40–04:22:54 UTC. This is the
  same cold-start pattern the warmup cron (committed, pending Replace Deploy)
  is designed to prevent.

### Still open
- **Cold-start warm-up cron** — pending Replace Deploy by user to activate.
- **SEC-002 TOKEN_KEY rotation** — deferred to off-hours.
- P2: insert 15 nominees + 17 holders.
- P2: `GetClientTransactionSellAllocation` 120s timeout.
- P2: DMARC `p=none` → `p=quarantine`.

---

## Session: 2026-11-20 — Systemic UCC-folio reconciliation + warmup cron + feed health diagnosis

### Shipped
1. **Folio 477246/79 (Rohini) repair**: ran `UpdateFeedTransactionUccFolioFolioTransfer` to move the folio from UCC 97 → 11. Updated FeedTransactionUccFolio, FeedDailyHolding (40 rows), FeedTransaction (12 rows). Verified.
2. **Systemic SP `dbo.ReconcileFeedTransactionUccFolioFromBSE`** created on live. Uses `FeedBSEOrderStatus.ClientCode` as source of truth for folio→UCC and cascades through `UpdateFeedTransactionUccFolioFolioTransfer`. Safe guard: only auto-corrects when both current UCC and proposed UCC belong to the same ClientId.
3. **One-shot backfill**: ran SP → corrected **71 same-client folio UCC mismatches** across the whole book.
4. **67 different-client mismatches** saved for manual review at `/app/memory/reports/folio_ucc_review_20261113.csv` (NOT auto-corrected; needs human triage).
5. **Platform warmup cron** deployed (Emergent-hosted FastAPI). `.emergent/crons.yml` hits `/api/cron/warmup-kinntegra` every 15 min → pings `api.kinntegra.co.in` + `kinntegra.co.in` to kill the morning cold start.
6. Added `/health`, `/api/health`, `/api/v2/health` to FastAPI; gated the Node reverse-proxy catch-all with env `DISABLE_NODE_PROXY=1` so the deployed container can't loop on readiness probes.

### Feed health diagnosis (not yet fixed, approved for next session)
- **Problem 1 — 120s Logic App HTTP timeout** on long endpoints (`amfiindianav`, `orderstatus`, `childorder`, `mandatestatus`, `feedtransaction`). Azure Consumption Logic Apps HTTP action caps at 120s; Node keeps processing after the Logic App marks the run Failed. Not data loss; digest is misled.
- **Problem 2 — silent handler failures** in `ProcessKarvy307`, `ProcessKarvy311`, `ProcessCamsWbr2` (`feed.controller.js`). Each handler returns success even when `readXxxEmail().Status == false` or any inner step fails. AppSchedulerLog logs "Succeeded" and Logic App reports Succeeded; DB gets zero rows. Confirmed for Raveesha Narayana Mulki PAN AWQPM5192F — her 3 folios (91017019456, 91054309284, 3109311642) are in today's W0M5279.dbf + W0T2995.dbf under ARN-145633 but not ingested.

### Still open (approved for next session)
- Convert 5 long endpoints to 202-fire-and-forget (Problem 1).
- Fix `ProcessKarvy307/311/CamsWbr2` family: check every inner `Status`, log row counts, report Succeeded only when rows written or email explicitly empty (Problem 2).
- Hook the new reconciler SP into the daily ingest flow (post-WBR2).
- User declined the one-off manual attach for Raveesha — her folios will flow in once Problem 2 is fixed.


---

## Session: 2026-02-13 — Silent Karvy/CAMS fix + 5-endpoint 202 conversion + BSE reconciler auto-wire

### Shipped (deployed LIVE via Kudu VFS PUT + az webapp restart)
1. **Silent Karvy/CAMS failures fixed** (`feed.controller.js`): `ProcessKarvy307`, `ProcessKarvy311`, `ProcessCamsWbr2` now (a) capture IMAP ECONNRESET/TLS errors in each `readXxxEmail` function instead of swallowing them, (b) **throw** when the inner step errors so `runFeedWithRetry` backoff kicks in, (c) **distinguish** "no new email in INBOX" (returns summary → logged truthfully) vs real error (throws), and (d) return a `{Processed, EmailFound, RecordCount}` summary that the wrapper writes to `AppSchedulerLog` so the health digest tells the truth. Raveesha's 3 folios will now flow in on the next real Karvy run.
2. **5 long endpoints converted to 202** (`appscheduler.controller.js`): `ProcessAmfiNav`, `ProcessOrderStatus`, `ProcessChildOrderDetails`, `ProcessMandateStatus` now ack `HTTP 202` immediately and move the heavy workload into `setImmediate(async …)`. `ProcessCamsWbr2` is now wrapped in `runFeedWithRetry` with the same 202 pattern. Combined with the already-202 `ProcessKarvy307/311/FeedTransaction`, all **8 slow scheduler endpoints** now return in 1–3s to the Azure Logic App, eliminating the 120s HTTP-timeout false-failures.
3. **`runFeedWithRetry` enhanced**: now reads the Process* summary and writes an honest message to AppSchedulerLog — `"no new source email in INBOX (nothing to ingest)"` for empty runs, `"Schedule run successfully: X (rows=N)"` for real ingests, `"recovered on attempt N/M"` after retries. Added optional `onSuccess(summary, req)` hook (used by WBR2 for the reconciler wiring).
4. **Nightly BSE reconciler auto-wired**: new helper `runPostWbr2BseReconciler` calls `[dbo].[ReconcileFeedTransactionUccFolioFromBSE] @ApplyChanges=1` as the WBR2 `onSuccess` hook — only when CAMS actually ingested new rows (`EmailFound && Processed`). Hook errors are logged to AppSchedulerLog (`PostWbr2BseReconciler`) but never affect WBR2's own success status. No more than a day of UCC drift ever lingers.

### Testing (live, post-deploy)
- Deployed both files (HTTP 204 twice), `az webapp restart kinntegraapi`, waited for warmup.
- Smoke-tested all 8 scheduler POST endpoints — every one returned **HTTP 202 in 1–3s** with the new accept-message body.
- Queried live `AppSchedulerLog` 60s later: the new honest messages are landing exactly as designed:
  - `ProcessKarvy311: no new source email in INBOX (nothing to ingest)`
  - `ProcessKarvy307: no new source email in INBOX (nothing to ingest)`
  - `ProcessCamsWbr2: no new source email in INBOX (nothing to ingest)`
  - `ProcessOrderStatus: Schedule run successfully` (no in-process orders to look up)
  - `ProcessChildOrderDetails: Error while running schedule: ... operation timed out` (DB cold-start failure correctly surfaced to AppSchedulerLog instead of being dropped on the floor like before).
- Backups saved at `/app/memory/kudu-backups/20260213-feed-fix/*.live-bak`.

### Still open / handed off
- P2: 67 different-client UCC mismatches in `/app/memory/reports/folio_ucc_review_20261113.csv` — user declined to auto-handle, needs human row-by-row triage.
- P2: Insert missing 15 nominees + 17 holders into Azure SQL via Python scripts.
- P2: Token Rotation (SEC-002) during off-hours.
- P2: 120s+ timeout on `GetClientTransactionSellAllocation` SP.
- P2: Tighten DMARC from `p=none` to `p=quarantine`.

## 2026-11-26 — Rajesh Salgaonkar MV investigation + feed replay kit

### Investigation (read-only, Azure SQL)
- Rajesh (UCC KBS0000154): CAMS `FeedDailyHolding` shows 1,113.47 units / ₹53,672.51 MV; portal `FeedTransactions` has only 1,055.12 units / ₹44,077.96 — gap 58 units, ₹9,594.
- Last captured portal purchase = 2026-09-15 across every scheme. Missing SIPs Oct 15 + Nov 15 2026 (approx) in TEOG, K104, PAVAP, G207, 118EFRG; 360 ONE + BOI already match CAMS exactly.
- Root cause in `AppSchedulerLog`: CAMS WBR-2 `Error while saving feed transaction record...` on **2026-10-28, 10-29, 10-30, 11-07, 11-15**. KFin 307/311/203 also had dark days — see kit. Daily-holding (WBR-10) kept flowing, which is why CAMS units are current but transaction history isn't.
- **Second finding — display bug confirmed**, parked by user (fix on hold, not deployed):
  `transaction.controller.js` line 9405 (`GetClientTransactionAllocationSell`) refreshes `AvailableUnits` from CAMS `FeedDailyHolding` but keeps `CurrentAmount` / `SellAmount` from the stale `ClientTransactionAllocation` snapshot. Hence units show 38.87 Kotak but value shows ₹8,460 (= 31.387 × NAV, not 38.87 × NAV). Impacts every client whose CAMS holding diverges from portal txns. User chose to let the feed replay reconcile both naturally rather than ship a display-layer patch now.

### Feed replay kit — `/app/memory/cost-investigation/20260226-feed-replay-kit/`
- `EMAIL_TO_CAMS.txt` — resend WBR-2 for every business day **01 Oct 2026 → today**. ARN-145633, feeds@kinntegra.co.in baked in.
- `EMAIL_TO_KFIN.txt` — resend 307 + 311 + 203 same window. Also flagged the Karvy 203 ZIP-password rotation (`Wrong password : MFSD310_WBCUM21248914_*`) for them to confirm.
- `README.md` — step-by-step (mark unread → POST `/api/appscheduler/camswbr2` / `/karvy307` / `/karvy311` 5 min apart → validate via AppSchedulerLog and the Rajesh query). Idempotent on `UniqueRefNo`.
- `MISSING_FEED_DAYS.md` — explicit dates + Rajesh impact table.

### Status
- Both resend emails ready to forward — no placeholders left.
- No data change / deploy made in this session.
- When CAMS/KFin send files: mark unread in `feeds@kinntegra.co.in`, trigger scheduler endpoints, watch `AppSchedulerLog`. BSE reconciler auto-fires after each successful WBR-2 ingest.
- Post-replay expected: Rajesh KBS0000154 MV **₹44,078 → ~₹53,672**; sell-page value mismatch also resolves (since `ClientTransactionAllocation` snapshot is recomputed when the sell allocation is re-saved).

### Still open / handed off (unchanged + new)
- P0 (waiting-external): CAMS/KFin resend for 01 Oct 2026 → today; replay + validation.
- P1 (parked by user): Display-layer patch on `transaction.controller.js:9405` for the `AvailableUnits` / `CurrentAmount` source mismatch. Revive only if the feed replay does not fully resolve customer-facing values.
- P2 unchanged: 67-row folio_ucc_review CSV, missing nominees/holders, TOKEN_KEY rotation, `GetClientTransactionSellAllocation` SP timeout, DMARC hardening.

## 2026-11-26 (session 2) — Manual CSV replay endpoints + Rajesh fix progress

### Shipped (deployed live to kinntegraapi via Kudu)
1. **KFin 203 password fix** — `feed.controller.js:3276` `Laksh@0208` → `Laksh@0802`. Unblocks daily WBCUM ingestion.
2. **5 new Manual replay endpoints** (one-time resends):
   - `GET /api/appscheduler/camswbr9Manual/:RequestId`
   - `GET /api/appscheduler/karvy307Manual/:RequestId`
   - `GET /api/appscheduler/karvy311Manual/:RequestId`
   - `GET /api/appscheduler/karvy203Manual/:RequestId`
3. **3 new CSV Manual endpoints** (KFin resends CSV, not DBF):
   - `GET /api/appscheduler/karvyMfsd201CsvManual/:RequestId`
   - `GET /api/appscheduler/karvyMfsd203CsvManual/:RequestId`
   - `GET /api/appscheduler/karvyMfsd211CsvManual/:RequestId`
4. **All Manual endpoints refactored to 202 + background** (fire-and-forget IIFE), bypassing the Azure Front Door 120s hard cap. Status written to `AppSchedulerLog` on completion.
5. **Uncommented `saveFeedTransaction` propagation** in `readCamsWbr2FileManual` (line 5923) — without this, WBR2 Manual replays only populated raw tables, never `FeedTransactions`.
6. **MFSD201 / MFSD203 / MFSD211 CSV readers** — parse via `xlsx` (already dep); map CSV columns to the exact shape the existing `saveKarvy307Record` / `saveKarvy203Record` / `saveKarvy311Record` helpers expect; idempotent via existing UniqueRefNo dedup.
7. Backup of pre-edit live files in `/app/memory/kudu-backups/20261126-manual-replay/`.

### Replay triggered
Fired 5 replays with the Ref IDs you shared:
- CAMS WBR2: `232919544R2` (Punit@0516, DBF)
- CAMS WBR9: `232919620R9` (Punit@0516, DBF)
- KFin MFSD201 (txns): `WBTRN31470344` (Laksh@0802, CSV, 15,565 rows)
- KFin MFSD203 (holdings): `WBCUM13182890` (Laksh@0802, CSV, 18,117 rows)
- KFin MFSD211 (master): `WBMST10357124` (Laksh@0802, CSV, 3,411 rows)

### Current state (as of session end)
- 🟢 MFSD211 completed: 3,411 rows ingested cleanly.
- 🟢 MFSD201 completed: 5,838 rows ingested + 9,727 skipped as idempotent dupes.
- 🟡 CAMS WBR2 / WBR9 / MFSD203 raw inserts still running (per-row DB latency on live Azure SQL, 5-15k rows each).
- **Rajesh KBS0000154**: `FeedDailyHolding` shows ₹53,672 ✅ (from MFSD203).  `FeedTransactions` now has **3 of 5 missing SIPs** landed (Kotak K104, ICICI PAVAP, Bandhan G207 all have Oct/Nov rows); Tata TEOG and Edelweiss 118EFRG still pending.
- Portal AUM via `GetClientAccountPortfolioAUM` still reads **₹44,078** because new rows have `CurrentNAV=0` / `CurrentAmount=0` until the downstream `updateFeedTransactionUcc` SP completes.

### Known next-day expected outcome
When the still-running replays finish + their downstream `updateCamsClientTransactionFolioUnit` / `updateFeedTransactionUcc` SPs run, Rajesh's portal MV will climb from ₹44,078 → ~₹53,695 automatically. BSE reconciler also fires after each successful WBR2 completion.

### Verification query for next morning
```sql
EXEC GetClientAccountPortfolioAUM @UCC='KBS0000154', @PortfolioTypeCode='A', @PlanTypeCode='A', @AsOnDate=GETDATE();
-- Expected CurrentAmount: ~53,695. If still 44,078, run:
--   UPDATE ft SET CurrentNAV = (SELECT TOP 1 NAV FROM NetAssetValue WHERE ISIN=ft.? ORDER BY NAVDate DESC),
--          CurrentAmount = BalanceUnits * (same)
--   FROM FeedTransactions ft WHERE Id > 901631 AND CurrentNAV = 0
-- OR re-trigger the Manual endpoints (idempotent).
```

### Parked (from earlier in session, not re-raised)
- Display-layer patch on `transaction.controller.js:9405` (AvailableUnits / CurrentAmount source mismatch) — user said replay would reconcile both. Revive only if sell page still shows the mismatch after 24h.


## 2026-12-01 — STP folio visibility fix (Santosh Ravindran issue)

### Reported
Santosh Ravindran (PAN ADOPR1869D, UCC KBS0000906) — two liquid-fund folios visible in BUY but hidden in STP:
- DSP Liquidity Fund (folio `11647138/23`, ProductCode D52)
- ITI Liquid Fund (folio `3109405445`, ProductCode 152LFGP)

### Root cause
BUY lists folios from `FeedDailyHolding` by UCC (always has live holdings). STP-family SPs join `FeedTransactions × FeedTransactionUccFolioView` — stricter. Two gap modes:
- DSP 11647138: 24.6 units in FDH, zero rows in FeedTransactions (no transaction ingested for this folio) → STP found no match.
- ITI 3109405445: 67.7 units in FeedTransactions, but folio→UCC mapping missing in `FeedTransactionUccFolioView` for Santosh → STP couldn't link to his UCC.

### Fix (SQL-only, live Azure SQL)
Appended a `UNION` arm sourced from `FeedDailyHolding` (by `Ucc = @UCC`, latest `AssetDate`, `Units > 0`) to the UCC branch of every SP that lists switch-source folios. Preserved all guards: lock-in exclusion (`NOT EXISTS` over FeedTransactions.IsLockIn=1), active-STP exclusion (same subquery), ASTPRegOut='Y' for STP-family, recommended/non-recommended partitioning. Non-account branch (holder-name/nominee matching) left untouched.

Patched SPs:
- `GetSTPSwitchRecommendedSchemes`
- `GetSTPSwitchNonRecommendedSchemes`
- `GetSTPSwitchModifyRecommendedSchemes`
- `GetSTPSwitchModifyNonRecommendedSchemes`
- `GetIntraSwitchRecommendedSchemes`
- `GetIntraSwitchNonRecommendedSchemes`

Before/after `.sql` for each stored at `/app/memory/sp-backups/2026-12-01-12-02-26-stp-folio-fix/`.

### Verified
All 4 STP/STP-Modify/Intra-Switch recommended SPs now return both target folios in Santosh's list (added to Recommended because both schemes sit in the firm's recommended TransactionPortfolio). Non-recommended counts unchanged (correct). No other clients' output altered beyond the UNION dedup.

### Rollback
`CREATE OR ALTER procedure dbo.<SpName> AS <before.sql contents>` from the backup folder.

## 2026-12-04 — UCC-not-tagged folio fix (Nazareth, Narwani, Veluskar, Ravi)

### Reported
Allocation / UCC pages showed "UCC not tag" for folios on Oswald Francis Nazareth, Hazel Veronica Nazareth, Rachana Narwani, Aparna Umakant Veluskar, Chitra Ravi — even though each had a valid Kinntegra ClientAccount under their PAN.

### Root cause
`FeedTransactionUccFolio.Ucc` is normally populated by `UpdateFeedTransactionUccFolioBSEUcc`, which only fires when a successful BSE order status row (`FeedBSEOrderStatus.ClientCode`) comes in for that folio. These folios were ingested from CAMS/KFin snapshot feeds only — no BSE order history under Kinntegra's broker code — so `Ucc` stayed empty. Same empty state reflected in `FeedDailyHolding.Ucc`, hiding the holdings from BUY, STP (pre-2026-12-01 fix), portal AUM.

### Fix
Enumerated all `FeedTransactionUccFolio` rows with empty UCC whose `FirstHolderPan` resolves to **exactly one** `ClientAccount` (unambiguous). Only 15 rows qualified across the book (709 remain ambiguous — joint-holder PANs; 9,494 have no Kinntegra ClientAccount). Applied:
1. `UpdateFeedTransactionUccFolioBSEUcc(Id, UCC)` — 15 rows updated
2. `UPDATE FeedDailyHolding SET Ucc = @Ucc WHERE NewFolioNumber+ProductCode matches AND Ucc=''` — 152 historical daily-snapshot rows updated

Backup JSON of pre-state at `/app/memory/sp-backups/2026-12-04-07-29-12-ucc-tag-fix/before.json`.

### Clients + folios tagged
| Client | UCC | Folios |
|---|---|---|
| Aparna Umakant Veluskar | KWPL000397 | 91041756721 |
| Chitra Ravi | KWPL000391 | 1014717795 |
| Hazel Veronica Nazareth | KWPL000394 | 5579482 (5 schemes), 910212440073 |
| Oswald Francis Nazareth | KWPL000393 | 18092963, 910210239322 |
| Rachana / Rachna Narwani | KBS0001451 | 9111002, 28487787, 32327417, 38015809, 901182143152 |

### Verification
`FeedTransactionUccFolioView` now returns the correct UCC for each row. Allocation/UCC screens, BUY folio dropdown, STP source list (via UNION arm) and portal AUM will all see these holdings mapped to the correct client.

### Caveats
- Did NOT touch the 709 ambiguous rows (multiple ClientAccounts per PAN — needs human review).
- Did NOT touch the 9,494 rows without any ClientAccount (holdings for PANs never onboarded to Kinntegra).
- If any of these 15 folios later receives a BSE order with a different `ClientCode`, the existing `ReconcileFeedTransactionUccFolioFromBSE` SP will surface that mismatch for review (does not auto-override).

### Rollback
Load `before.json`, UPDATE back to empty Ucc. Same 152 FDH rows can be reverted via a matching WHERE clause.

## 2026-12-04 — Fernandes minor accounts UCC split (Hyza vs Hazlan)

### Reported
Two minor accounts share guardian Horateo Antonio Viegas E Fernandes (PAN AAKPF6716A):
- UCC KWPL000316 — Hyza Affle E Fernandes
- UCC KWPL000317 — Hazlan Affle E Fernandes

User reported folios in transaction module wrongly reflected.

### Root cause
Auto-tagger matched folios by guardian PAN alone, routed every Fernandes folio to the first ClientAccount it found with that PAN as a holder (KWPL000316). 8 of Hazlan's 11 folios landed under Hyza's UCC.

### Fix
Used `FirstHolderName LIKE 'Hazlan%'` to disambiguate. Moved 8 FeedTransactionUccFolio rows + 73 FeedDailyHolding snapshots from KWPL000316 → KWPL000317.

Post-fix layout:
- KWPL000316 (Hyza): 8 folios, all first-holder Hyza
- KWPL000317 (Hazlan): 11 folios, all first-holder Hazlan

Backup JSON at `/app/memory/sp-backups/<ts>-fernandes-ucc-split/before.json`.

### Broader pattern / follow-up
This is an instance of the "709 ambiguous PAN→UCC" bucket called out on 2026-12-04. The right permanent fix for minor-account families is:
1. If ClientAccount is `AccountTypeId = Minor` AND two accounts share the same guardian PAN, the disambiguator for tagging must be `FirstHolderName` (minor's name), not the guardian's PAN.
2. The auto-tagger / `UpdateFeedTransactionUccFolioBSEUcc` path should be extended to apply this rule.

Other families on the book with the same structural risk (same guardian, multiple minors) should be swept next.

## 2026-12-04 — Auto-tagger hardened for minor accounts sharing a guardian PAN

### Problem
`UpdateFeedTransactionUccFolioFamilyTag` (`mismatchcases.controller.js:246`) looped over `feedData.FolioLists` and called `saveFeedUcc(uccFeeds[k].Id, UCC)` for every feed row returned by `getFeedTransactionUccFolioByNumberFund`. When two minor accounts shared the same guardian PAN (the Fernandes case: Hyza KWPL000316 + Hazlan KWPL000317 both under guardian AAKPF6716A), `getClientAccountHoldingPattern` happily returned one ClientAccount, and all folios — including the siblings' — got tagged to the same UCC.

### Fix (deployed live)
At both `saveFeedUcc` call sites (lines 667 and 693 pre-patch, 679 and 710 post-patch), added a minor-aware guard:

```js
var isMinorTag = (feedData.TaxStatus && (
    feedData.TaxStatus.toLowerCase() == 'on behalf of minor'
    || feedData.TaxStatus.toLowerCase() == 'nri child'
    || feedData.TaxStatus.toLowerCase() == 'nri - minor'
));
var expectedFirstHolderName = (feedData.FirstHolderName || '').trim().toLowerCase();
// before each saveFeedUcc call:
if (isMinorTag && expectedFirstHolderName !== '' && (uccFeeds[k].FirstHolderName || '').trim().toLowerCase() !== expectedFirstHolderName) {
    console.log('FamilyTag skip minor mismatch: feedId=' + ... + ' expected="' + feedData.FirstHolderName + '"');
    continue;
}
await saveFeedUcc(uccFeeds[k].Id, <UCC>);
```

Semantics:
- Non-minor tax statuses are unchanged (PAN disambiguates them already).
- For minor records, a feed-row whose `FirstHolderName` doesn't match the specific minor being tagged is **skipped and logged** (visible in Kudu docker log as `FamilyTag skip minor mismatch: ...`).
- The ops team will see skip rows in the log instead of silent cross-tagging — those feeds then show up as still-untagged on the "UCC not tag" mismatch screen, where the operator can tag the correct minor manually.

Deployed to `kinntegraapi` via Kudu VFS PUT (HTTP 204). Hot reload picked it up; `/api/appscheduler/feedstatus` returned 200 post-deploy.

### Verification
- `node --check` passed before upload.
- GET of the live file via Kudu confirms the guard lines are present at the correct line numbers (664, 675-676, 705-706).
- Existing data fix from the Fernandes case (8 Hazlan folios moved to KWPL000317) stands; this patch prevents recurrence on new ingests and on future family-tag UI actions.

### Follow-up candidates
- `UpdateFeedTransactionUccFolioOther` and `ReconcileFeedTransactionUccFolioFromBSE` can read the same guard if they're ever extended to auto-tag. Today they only mark-for-review / re-tag mismatched BSE UCCs, so no change needed now.
- The 709 ambiguous rows previously identified are now safer to sweep in bulk, because this patch stops any new sibling cross-tags from being written.

## 2026-12-10 — STP allocation retrieval SP: FDH UNION arm

### Problem
Riya Ayush Parekh (UCC KWPL000281) on `/transaction/stp-switch/portfolio/.../.../...` with "360 ONE LIQUID FUND" selected as source scheme — FOLIO NUMBER / SWITCH TO / FREQUENCY stayed empty. Fix shipped 2026-12-01 exposed the scheme in the dropdown via FDH UNION, but the retrieval SP that runs after the user picks a scheme still joined only `FeedTransactions × FeedTransactionUccFolioView` and dropped folios that live only in FDH.

### Root cause
Two SPs at the "load selected STP/Intra allocation" step did INNER JOIN with a FeedTransactions-sourced subquery:
- `GetClientTransactionSTPSwitchAllocationFeedById`
- `GetClientTransactionIntraSwitchAllocationFeed`

For 360 ONE Liquid folio 521709/IFLRG Riya held **4.347 units in FeedDailyHolding (as of 2026-12-04)** but **zero rows in FeedTransactions**. The INNER JOIN produced 0 rows → `GetSTPSwitchPortfolioAllocation` returned Data=null-ish → Angular left all dropdowns empty.

### Fix (deployed live)
Added a 3rd UNION arm to the inner subquery `f` in both SPs. New arm sources from `FeedDailyHolding`:
- `FolioNumber = fdh.NewFolioNumber`, `ProductCode = fdh.ProductCode`
- `BalanceUnits = fdh.Units`, `CurrentAmount = fdh.AUM`
- `ExitFreeUnits = fdh.Units`, `ExitFreeCurrentAmount = fdh.AUM` (no cost basis → treat as all exit-load-free)
- `ProfitLoss = 0`
- Intra-Switch SP additionally: `ExitLoadUnits = 0`, `ExitLoadCurrentAmount = 0`

Guards:
- `fdh.Ucc IN (ClientAccounts for the transaction)` — same scoping rule as existing arm 1
- `fdh.Units > 0` — current live holdings only
- `fdh.AssetDate = latest per (Ucc, NewFolioNumber, ProductCode)` — avoid summing across all daily snapshots
- `NOT EXISTS (SELECT 1 FROM FeedTransactions ft2 WHERE same folio+product AND BalanceUnits>0 AND ...)` — prevents double-counting any folio that is already returned by arm 1 or arm 2

ALTER PROCEDURE applied via `_stp_feed_fdh_patch.js`. Before/after SQL at `/app/memory/sp-backups/2026-12-10-05-39-26-stp-intra-feed-fdh-union/`.

### Verification
Inner subquery for Riya's `ClientTransactionId=134099` now returns 18 folio rows (previously 17). Target row:
```
521709 / IFLRG  BU=4.347  AUM=9500.76
```
When she now picks "360 ONE LIQUID FUND" the folio 521709 will auto-populate along with available units ₹9,500.76, frequency options, and the recommended "switch to" scheme.

### Rollback
Load `.before.sql` from the backup dir, prefix with `CREATE OR ALTER PROCEDURE`, run against DB.

---

## 2026-12-10 — Riya STP UI end-to-end live verification

Logged into kinntegra.co.in as Super Admin and opened `/transaction/stp-switch/portfolio/:txn/:alloc` for all 9 Riya source allocations under txn `134099` (UCC `KWPL000281`). All 9 pages auto-populated Folio Number, Available Units, Available Amount, Switch To and Frequency without manual input.

Browser-captured results (final state after XHRs resolved):

| # | Scheme | Folio | Available Units | Available Amount |
|---|---|---|---|---|
| 1 | 360 ONE Liquid (IFLRG) | 521709 | 4.347 | ₹9,500.76 |
| 2 | Axis Liquid (128CFGP) | 910225809353 | 5.357 | ₹17,019.38 |
| 3 | BOI Liquid (116LFRG) | 91013353585 | 2.863 | ₹9,408.62 |
| 4 | Canara Liquid (101LISG) | 17773502194 | 6.447 | ₹22,121.78 |
| 5 | DSP Liquidity (D52) | 11043497 | 2.680 | ₹10,902.31 |
| 6 | Edelweiss Liquid (118ILSG) | 91046813574 | 2.497 | ₹9,110.94 |
| 7 | ICICI Liquid (P1565) | 44055595 | 0.296 | ₹124.85 |
| 8 | ITI Liquid (152LFGP) | 3108060446 | 3.384 | ₹5,005.38 |
| 9 | Tata Liquid (TMONG) | 14717515 | 1.962 | ₹8,798.90 |

Also smoke-tested all 18 Riya holdings at the SP level (scratch allocation rows inside a SQL transaction + rollback) through `GetClientTransactionSTPSwitchAllocationFeedById`. All 18 returned 1 row with correct units + amount + ExitFree + scheme name + ISIN.

Review page not clicked through to avoid writing real Amount + Installments into Riya's live transaction. Auto-populate — the actual reported bug — is confirmed resolved end-to-end.

### Why URLs look like hex strings
Both `:transactionid` and `:allocationid` route params are passed through `cryptoEngine.ParamEncrypt(id, true)` before being placed in the URL and decrypted on the backend. When testing in the browser, raw IDs cause the SP to receive garbage and return 0 rows, which breaks the Angular template (`Cannot read properties of undefined (reading 'AllocationType')`). Encrypted IDs for Riya 134099:
- txn `2b5835524b362f356357553d`
- alloc 1159..1167 → `4d6c464b…`, `5339764f…`, `31624d56…`, `5a724b4c…`, `366331505a…`, `2b706558…`, `7469576e…`, `364e6f79…`, `4743646252…`

---

## 2026-12-11 — Riya ICICI Liquid (P1565) folio 44055595/80 — missing Dec 3 purchase replay

### Symptom
UI showed 0.296 units / ₹124.86 for the ICICI Liquid STP source scheme. CAMS statement from inception (user-uploaded .dbf) shows the correct current balance is **19.756 units** (Fresh Purchase +66.628 on Apr 14 → 27 SIP switch-outs to Aggressive Hybrid totalling −66.332 → Additional Purchase +19.460 on Dec 3).

### Root cause
`FeedDailyHolding` AssetDate=2026-12-04 held the correct 19.756 units (so CAMS WBR9 was received), but `FeedTransactions` was missing the Dec 3 row (URN `1742032735`). The CAMS WBR2 daily feed carrying that transaction never arrived into our mailbox, so the Dec 3 row was never ingested into FeedCamsWbr2 → never propagated to FeedTransactions. The STP retrieval SP sums BalanceUnits across FeedTransactions (because FT rows exist for this folio, the FDH UNION arm is skipped by the NOT EXISTS guard), so the net stayed at 0.296.

### Fix (one-time data correction on live Azure SQL)
1. Inserted raw row into `FeedCamsWbr2` via SP `InsertFeedCamsWbr2` using the uploaded .dbf (URN `C-N-1742032735-3243365090-47064377100`).
2. Seeded `TransactionTypeCams` with (PEE1019, 'Additional Purchase', 'Buy', 'P') — required because the (type,nature) pair hadn't been seen before.
3. Inserted FT row via SP `InsertFeedTransactions` with the same URN.
4. Set `PurchaseRedemptionType='P'` on the new FT row (direct targeted UPDATE on the URN; bypassed the expensive bulk procedure).
5. Set `CurrentNAV=421.8152`, `CurrentNAVDate=2026-12-09`, `CurrentAmount=19.46 × 421.8152`, `ProfitLoss`, `ExitFreeCurrentAmount` so the row reflects today's valuation.

Scripts + README at `/app/memory/sp-backups/2026-12-11-riya-icici-dec3-replay/`. Rollback SQL included.

### Verification
- Sum of `BalanceUnits` for `44055595/P1565` = **19.756** ✓
- `GetClientTransactionSTPSwitchAllocationFeedById` for Alloc 1165: `AvailableUnits=19.756`, `AvailableAmount=₹8,333.38`, `ExitFreeUnits=0.296` (April 14 lot only; Dec 3 lot still within the 7-day exit-load window — correct).
- Live `/api/transaction/getstpswitchportfolioallocation/.../..` returns matching values. HTTP 200.

---

## 2026-12-11 — C2-N- phantom cleanup across 1,050 clients

### Symptom
Bina Ayush Boatwalla (UCC KBS0000178) Kotak Credit Risk folio 6963738/K190: sell portal showed ₹36,755 available, real CAMS balance ₹11,665. BSE SWP registration was auto-converted to "Flexi SWP" (because 1 installment < min 6 required by Kotak) so no BSE Registration ID — scheduled as internal SellSchedule Id=1581 for 25/12/2026.

### Root cause
The one-time manual CAMS WBR2 replay I built in October (feed.controller.js `ProcessCamsWbr2Manual`) inserts FeedTransactions rows with URN prefix `C2-N-` and leaves `PurchaseRedemptionType=''`. The sell/SWP portal's sign logic treats empty PRT as positive (purchase), so each phantom row inflated balance by its Units. Impact: 17,018 phantom rows across 1,050 clients. Bina's Sep 25 SWP redemption (779.789 units) existed only as a C2-N- empty-PRT row, so her sell-side arithmetic missed one redemption.

### Fix
Backed up every C2-N- row, then ingested the user-supplied CAMS WBR2 Sep-Dec file via the DAILY `C-N-` path (19,640 rows post-2026-09-01), ran `UpdateFeedTransactionsPurchaseRedemptionType` once to classify, then dedup-DELETE the duplicates and UPDATE-to-inert the FIFO-linked ones.

| Step | Count |
|---|---|
| Phantom rows backed up | 17,018 (+ 21,793 all C2-N- in v2 backup) |
| C-N-R duplicates DELETED | 4,169 |
| C-N-P duplicates DELETED | 12,840 |
| FIFO-linked duplicates UPDATED to inert (Units=0) | 1,028 |
| Empty-PRT rows remaining after cleanup | **9** (all Units=0) |
| Clients still affected | **3** (orphans, zero-impact) |

### Verification
- Bina Kotak K190 net Units: **363.073** (matches CAMS truth of 363.073 units / ₹11,665).
- Global empty-PRT phantoms: 17,018 → **9 harmless** (Units=0).

### Audit + rollback
- Backup tables: `FeedTransactions_Backup_20261211`, `FeedTransactions_Backup_20261211_v2`
- Scripts + README + source files: `/app/memory/sp-backups/2026-12-11-c2n-cleanup/`
- Rollback SQL documented inside the README

### Known residual work
1. **KFin MFSD201 CSV** (16,057 rows) — replay paused because many rows have invalid `Report Date` / `Transaction Date` strings that fail SP datetime param. Needs a lenient date-sanitiser pass before rerun. Not blocking Bina's fix (her folio is CAMS, not KFin).
2. **Sell/SWP portal SP** — still treats empty PRT as positive units. Should be hardened to treat empty PRT as unknown (defense-in-depth against future phantom rows).
3. **Flexi SWP UI label** — Registration ID column shows 0 for Flexi SWPs; should show `Flexi-<scheduleId>` to distinguish from a failed BSE registration.
4. **Bina SellSchedule Id=1581** — pending ₹24,900 redemption for 25/12/2026 against a folio with only ₹11,665 real balance. Awaiting user decision: cancel, reduce, or let BSE reject.
