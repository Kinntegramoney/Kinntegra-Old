require("dotenv").config();

// Safety net: never let a stray async error (e.g. an external "Request timeout"
// from a slow BSE StarMF call) crash the whole live process. Log and stay up.
process.on("unhandledRejection", (reason) => {
    console.error("[unhandledRejection]", reason && reason.message ? reason.message : reason);
});
process.on("uncaughtException", (err) => {
    console.error("[uncaughtException]", err && err.message ? err.message : err);
});

const express = require("express");
const cors = require("cors");
const nodeMailer = require("nodemailer");
const fileUpload = require("express-fileupload");

const app = express();

const http = require("http").createServer(app);

// ---------------------------------------------------------------------------
// CORS — single source of truth: process.env.CORS_ORIGINS (comma-separated).
// DO NOT reintroduce commented-out "preset" blocks here. The last time a dev
// toggled between presets locally and pushed, production login broke silently
// (preflight returned 204 with no Access-Control-Allow-Origin header; curl
// couldn't detect it because curl skips preflight).
//
// Local .env ships with dev origins (localhost). Azure App Service MUST set
// CORS_ORIGINS to the production domains under Configuration → App Settings.
// If NODE_ENV=production and any origin looks like http://localhost, the
// process refuses to start — fail fast, loud, visible in Kudu log stream.
// ---------------------------------------------------------------------------
var corsOrigins = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map(function (o) { return o.trim(); })
    .filter(Boolean);

if (corsOrigins.length === 0) {
    console.error("[CORS] FATAL: CORS_ORIGINS is empty. Set it in .env or Azure App Settings. Refusing to start.");
    process.exit(1);
}

if (process.env.NODE_ENV === "production") {
    var badOrigin = corsOrigins.find(function (o) {
        return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|103\.75\.)/i.test(o);
    });
    if (badOrigin) {
        console.error("[CORS] FATAL: NODE_ENV=production but CORS_ORIGINS contains a dev origin:", badOrigin);
        console.error("[CORS] Full list received:", corsOrigins.join(", "));
        console.error("[CORS] Refusing to start — fix CORS_ORIGINS in Azure App Settings and redeploy.");
        process.exit(1);
    }
}

console.log("[CORS] NODE_ENV=" + (process.env.NODE_ENV || "unset") + " allowed origins: " + corsOrigins.join(", "));

app.use(cors({ origin: corsOrigins }));

app.use(express.json({ limit: '50mb' }));

app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use(fileUpload());

app.use('/images', express.static('app/assets/images'));
app.use('/doc/report', express.static('public/documents/reports'));
app.use('/download/doc', express.static('public/documents/downloads'));

app.get(
    "/", (req, res) => {
        res.json({ message: "Welcome to Kinntegra!" });
    }
);

// ---------------------------------------------------------------------------
// Lightweight CORS health probe. External uptime monitor / Azure Logic App
// cron can hit this once a day and alert if the expected production origin
// is missing from the active list. Combined with the fail-fast guard above,
// this gives us "catch at startup" + "catch while running" coverage.
//
// Example alert rule: GET /api/healthcheck/cors must return 200 AND the body
// must include "https://kinntegra.co.in" in Data.origins. Anything else = page.
// ---------------------------------------------------------------------------
app.get("/api/healthcheck/cors", (req, res) => {
    res.status(200).json({
        Status: true,
        Data: {
            nodeEnv: process.env.NODE_ENV || "unset",
            origins: corsOrigins,
            checkedAt: new Date().toISOString(),
        },
    });
});

require("./app/routes/appuser.route")(app);
require("./app/routes/addresstype.route")(app);
require("./app/routes/bankaccounttype.route")(app);
require("./app/routes/department.route")(app);
require("./app/routes/wealthsource.route")(app);
require("./app/routes/grossannualincome.route")(app);
require("./app/routes/country.route")(app);
require("./app/routes/occupation.route")(app);
require("./app/routes/taxstatus.route")(app);
require("./app/routes/taxslab.route")(app);
require("./app/routes/bank.route")(app);
require("./app/routes/state.route")(app);
require("./app/routes/subdepartment.route")(app);
require("./app/routes/associate.route")(app);
require("./app/routes/employee.route")(app);
require("./app/routes/profession.route")(app);
require("./app/routes/entitytype.route")(app);
require("./app/routes/gender.route")(app);
require("./app/routes/lead.route")(app);
require("./app/routes/relation.route")(app);
require("./app/routes/client.route")(app);
require("./app/routes/designation.route")(app);
require("./app/routes/kycstatus.route")(app);
require("./app/routes/selfdeclaration.route")(app);
require("./app/routes/bloodgroup.route")(app);
require("./app/routes/otherincomecategory.route")(app);
require("./app/routes/dataupload.route")(app);
require("./app/routes/commercial.route")(app);
require("./app/routes/amctype.route")(app);
require("./app/routes/costinflationindices.route")(app);
require("./app/routes/accounttype.route")(app);
require("./app/routes/mandatetype.route")(app);
require("./app/routes/notification.route")(app);
require("./app/routes/employeefilter.route")(app);
require("./app/routes/appscheduler.route")(app);
require("./app/routes/transactiontype.route")(app);
require("./app/routes/transactionplan.route")(app);
require("./app/routes/transactionportfoliotype.route")(app);
require("./app/routes/transaction.route")(app);
require("./app/routes/importassociate.route")(app);
require("./app/routes/importdata.route")(app);
require("./app/routes/bseimport.route")(app);
require("./app/routes/exportdata.route")(app);
require("./app/routes/bsescheme.route")(app);
require("./app/routes/transactionportfolio.route")(app);
require("./app/routes/transactionmaster.route")(app);
require("./app/routes/expectedreturn.route")(app);
require("./app/routes/applog.route")(app);
require("./app/routes/termsconditions.route")(app);
require("./app/routes/comprehensiveplan.route")(app);
require("./app/routes/mismatchcases.route")(app);
require("./app/routes/bsestarmfconnect.route")(app);
require("./app/routes/dashboard.route")(app);
require("./app/routes/benchmarkdata.route")(app);

const appPool = require("./app/models/db.model");

// Start the HTTP server immediately so the service is up even if the database
// is temporarily unreachable (e.g. Azure SQL firewall not yet opened).
const PORT = process.env.PORT || 8080;
http.listen(PORT, () => {
    console.log("Server is running on port " + PORT + ".");
});

// Connect to the database with retry; expose the pool once ready.
function connectDb(attempt) {
    appPool.connect().then(function (pool) {
        app.locals.db = pool;
        console.log("Database pool connected.");
    }).catch(function (err) {
        console.error("Error creating pool (attempt " + attempt + "):", err && err.message ? err.message : err);
        setTimeout(function () { connectDb(attempt + 1); }, 15000);
    });
}
connectDb(1);