const msSql = require("mssql");
const cryptoEngine = require("../models/cryptoengine.model");
const transactionController = require('../controllers/transaction.controller');
const luxon = require('luxon');

exports.GetTransactionPortfolioTypes = async (req, res) => {
    var errorMessage = 'Error while fetching portfolio data...';

    try {
        var data = [];

        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetTransactionPortfolioType");
        if (readResult.recordset.length > 0) {
            data = readResult.recordset.map(item => {
                const Id = cryptoEngine.ParamEncrypt(item.Id, true);

                return { ...item, Id };
            });
        }

        res.status(200).send({ Status: true, Message: "", Data: data });
    }
    catch (err) {
        console.log(err);
        res.status(500).send(errorMessage);
    }
};

exports.GetTransactionPortfolioTypeList = async (req, res) => {
    const ClientAccountId = req.params.ClientAccountId;

    var errorMessage = 'Error while fetching portfolio data...';

    try {
        var dataList = [];
        var currentDate = luxon.DateTime.now().setZone('Asia/Kolkata');

        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetTransactionPortfolioType");
        if (readResult.recordset.length > 0) {
            dataList = readResult.recordset;
        }

        // Perf fix (Oct 2026): previously this ran dataList.length * 4 awaits
        //   serially (~20-28 round trips, 60s cold-cache for a real portfolio).
        //   Now runs each portfolio type's 4 holding lookups in parallel, and
        //   all portfolio types in parallel too. Expected ~1 round-trip latency.
        var data = [];
        if (dataList.length > 0) {
            const dateStr = currentDate.toFormat('yyyy-MM-dd');
            const tPar = Date.now();
            data = await Promise.all(dataList.map(async (item) => {
                let marketValue = 0, sipAmount = 0, stpAmount = 0, swpAmount = 0;
                if (ClientAccountId != undefined && ClientAccountId != null && item.Code != 'A') {
                    const encId = cryptoEngine.ParamEncrypt(item.Id, true);
                    const [h, sip, stp, swp] = await Promise.all([
                        transactionController.GetPortfolioTypeHolding(req, dateStr, item.Code, ClientAccountId),
                        transactionController.GetSIPPortfolioTypeHolding(req, encId, ClientAccountId),
                        transactionController.GetSTPPortfolioTypeHolding(req, encId, ClientAccountId),
                        transactionController.GetSWPPortfolioTypeHolding(req, encId, ClientAccountId)
                    ]);
                    marketValue = h.HoldingAmount;
                    sipAmount = sip.HoldingAmount;
                    stpAmount = stp.HoldingAmount;
                    swpAmount = swp.HoldingAmount;
                }
                return {
                    Id: cryptoEngine.ParamEncrypt(item.Id, true),
                    Name: item.Name,
                    Code: item.Code,
                    RecordOrder: item.RecordOrder,
                    MarketValue: marketValue,
                    SIPAmount: sipAmount,
                    STPAmount: stpAmount,
                    SWPAmount: swpAmount,
                    Created: item.Created,
                    Modified: item.Modified
                };
            }));
            console.log(`[GetTransactionPortfolioTypeList] account=${ClientAccountId ? ClientAccountId.slice(0,8)+'...' : 'none'} types=${dataList.length} parMs=${Date.now()-tPar}`);
        }
        res.status(200).send({ Status: true, Message: "", Data: data });
    }
    catch (err) {
        console.log(err);
        res.status(500).send(errorMessage);
    }
};

exports.GetTransactionPortfolioTypeSellList = async (req, res) => {
    var { ClientAccounts } = req.body;

    // console.log(ClientAccounts);

    let ClientAccountsData = JSON.parse(ClientAccounts);

    var errorMessage = 'Error while fetching portfolio data...';

    try {
        var dataList = [];
        var currentDate = luxon.DateTime.now().setZone('Asia/Kolkata');

        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetTransactionPortfolioType");
        if (readResult.recordset.length > 0) {
            dataList = readResult.recordset;
        }

        // Perf fix (Oct 2026): previously N portfolio types × M client accounts
        //   with 3 serial awaits each (plus 1 for non-system accounts) made this
        //   O(N*M*3) DB round-trips. For a client with 2 system accounts across
        //   4 chargeable types that is 24 serial queries. Now runs all per-account
        //   calls in parallel; sum semantics are preserved exactly.
        var data = [];
        if (dataList.length > 0) {
            const dateStr = currentDate.toFormat('yyyy-MM-dd');
            const systemAccts = ClientAccountsData.filter(x => x.UCC != '');
            const nonSystemAccts = ClientAccountsData.filter(x => x.UCC == '');
            const tPar = Date.now();
            data = await Promise.all(dataList.map(async (item) => {
                let marketValue = 0, longTermValue = 0, shortTermValue = 0;
                let sipAmount = 0, exitFreeValue = 0, lockFreeValue = 0;

                if (item.Code != 'A' && item.Code != 'O') {
                    const encTypeId = cryptoEngine.ParamEncrypt(item.Id, true);
                    const sysResults = await Promise.all(systemAccts.map(async (acc) => {
                        const [h, sh, sip] = await Promise.all([
                            transactionController.GetPortfolioTypeHolding(req, dateStr, item.Code, acc.Id),
                            transactionController.GetPortfolioTypeSellHolding(req, dateStr, item.Code, acc.Id),
                            transactionController.GetSIPPortfolioTypeHolding(req, encTypeId, acc.Id)
                        ]);
                        return { h, sh, sip };
                    }));
                    for (const { h, sh, sip } of sysResults) {
                        marketValue    += h.HoldingAmount;
                        longTermValue  += sh.LongTermAmount;
                        shortTermValue += sh.ShortTermAmount;
                        exitFreeValue  += sh.ExitFreeAmount;
                        lockFreeValue  += sh.LockFreeAmount;
                        sipAmount      += sip.HoldingAmount;
                    }

                    const nonSysResults = await Promise.all(nonSystemAccts.map(acc =>
                        transactionController.GetPortfolioTypeSellHoldingNonAccount(
                            req, dateStr, item.Code,
                            acc.FirstHolderName, acc.SecondHolderName, acc.ThirdHolderName,
                            acc.FirstNomineeName, acc.SecondNomineeName, acc.ThirdNomineeName,
                            acc.GuardianName
                        )
                    ));
                    for (const d of nonSysResults) {
                        marketValue    += d.CurrentAmount;
                        longTermValue  += d.LongTermAmount;
                        shortTermValue += d.ShortTermAmount;
                        exitFreeValue  += d.ExitFreeAmount;
                        lockFreeValue  += d.LockFreeAmount;
                    }
                }

                return {
                    Id: cryptoEngine.ParamEncrypt(item.Id, true),
                    Name: item.Name,
                    Code: item.Code,
                    RecordOrder: item.RecordOrder,
                    MarketValue: marketValue,
                    LongTermValue: longTermValue,
                    ShortTermValue: shortTermValue,
                    ExitFreeValue: exitFreeValue,
                    LockFreeValue: lockFreeValue,
                    SIPAmount: sipAmount,
                    Created: item.Created,
                    Modified: item.Modified
                };
            }));
            console.log(`[GetTransactionPortfolioTypeSellList] types=${dataList.length} sysAccts=${systemAccts.length} nonSysAccts=${nonSystemAccts.length} parMs=${Date.now()-tPar}`);
        }
        // console.log(data);
        res.status(200).send({ Status: true, Message: "", Data: data });
    }
    catch (err) {
        console.log(err);
        res.status(500).send(errorMessage);
    }
};