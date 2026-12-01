module.exports = app => {
    const appScheduler = require("../controllers/appscheduler.controller");

    var router = require("express").Router();

    router.post("/mandatestatus", appScheduler.ProcessMandateStatus);
    router.post("/mfucanstatus", appScheduler.ProcessMFUCANStatus);
    router.post("/mfumandate", appScheduler.ProcessMFUMandate);
    router.post("/mfumandatestatus", appScheduler.ProcessMFUMandateStatus);
    router.post("/uploadmandate", appScheduler.ProcessUploadMandate);
    router.post("/associateloginemail", appScheduler.ProcessAssociateCredentialEmail);
    router.post("/camswbr9", appScheduler.ProcessCamsWbr9);
    router.post("/karvy311", appScheduler.ProcessKarvy311);
    router.post("/amfinav", appScheduler.ProcessAmfiNav);
    // router.post("/camswbr22", appScheduler.ProcessCamsWbr22);
    router.post("/karvy203", appScheduler.ProcessKarvy203);
    router.post("/childorder", appScheduler.ProcessChildOrderDetails);
    router.post("/karvy307", appScheduler.ProcessKarvy307);
    router.post("/camswbr2", appScheduler.ProcessCamsWbr2);
    router.post("/orderstatus", appScheduler.ProcessOrderStatus);
    router.post("/camswbr2a", appScheduler.ProcessCamsWbr2A);
    router.post("/feedtransaction", appScheduler.ProcessFeedTransaction);
    router.post("/revaluefeedtransaction", appScheduler.RevalueFeedTransaction);
    router.post("/swpregistration", appScheduler.ProcessSWPRegistration);
    router.post("/flexiswp", appScheduler.ProcessFlexiSWP);
    router.post("/tradestatus", appScheduler.ProcessTradeStatus);
    router.get("/camswbr2Manual/:RequestId", appScheduler.ProcessCamsWbr2Manual);
    router.get("/camswbr9Manual/:RequestId", appScheduler.ProcessCamsWbr9Manual);
    router.get("/karvy307Manual/:RequestId", appScheduler.ProcessKarvy307Manual);
    router.get("/karvy311Manual/:RequestId", appScheduler.ProcessKarvy311Manual);
    router.get("/karvy203Manual/:RequestId", appScheduler.ProcessKarvy203Manual);
    router.get("/karvyMfsd201CsvManual/:RequestId", appScheduler.ProcessKarvyMfsd201CsvManual);
    router.get("/karvyMfsd203CsvManual/:RequestId", appScheduler.ProcessKarvyMfsd203CsvManual);
    router.get("/karvyMfsd211CsvManual/:RequestId", appScheduler.ProcessKarvyMfsd211CsvManual);
    router.post("/buy", appScheduler.ProcessBuySchedule);
    router.post("/amfiindianav", appScheduler.ProcessAmfiIndiaNav);
    router.post("/changebsepassword", appScheduler.ProcessChangeBSEPassword);
    router.post("/pulselabsbenchmarkdata", appScheduler.ProcessPulseLabsBenchmarkData);

    // Feed-health reporting (re-added 2026-10-26 under existing route prefix).
    router.get("/feedstatus", appScheduler.GetFeedStatus);
    router.post("/feedhealthdigest", appScheduler.SendFeedHealthDigest);


    router.get("/test", appScheduler.TestFunction);

    app.use("/api/appscheduler", router);
};