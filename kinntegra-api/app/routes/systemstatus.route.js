module.exports = app => {
    const systemStatus = require("../controllers/systemstatus.controller");
    const router = require("express").Router();

    router.get("/feedstatus", systemStatus.GetFeedStatus);

    app.use("/api/system", router);
};
