const msSql = require("mssql");
const cryptoEngine = require("../models/cryptoengine.model");
const bseService = require("../models/bseservice.model");
const mfuService = require("../models/mfuservice.model");
const date = require('date-and-time');
const clientController = require('../controllers/client.controller');
const reports = require('../models/reports.model');
const emailEngine = require("../models/emailengine.model");
const feedController = require('../controllers/feed.controller');
const transactionController = require('../controllers/transaction.controller');
const applogController = require('../controllers/applog.controller');
const luxon = require('luxon');
const appPool = require("../models/db.model");
const benchmarkdataController = require('../controllers/benchmarkdata.controller');

exports.ProcessMandateStatus = async (req, res) => {
    // Ack 202 immediately so Azure Front Door / Logic App 120s HTTP cap
    // doesn't abort the job while BSE mandate status checks loop through
    // every active mandate (routinely > 120s). Errors still land in
    // AppSchedulerLog.
    try { if (!res.headersSent) res.status(202).send({ Status: true, Message: 'Accepted — ProcessMandateStatus running in background', Data: null }); } catch (_) {}
    setImmediate(async () => {
        var bseMandateId = '';
        try {
            const readRequest = req.app.locals.db.request();
            const readResult = await readRequest.execute("GetClientAccountMandateBSEStatusProcess");
            if (readResult.recordset.length > 0) {
                let dataList = readResult.recordset;

                for (let i = 0; i < dataList.length; i++) {
                    let data = {
                        Id: cryptoEngine.ParamEncrypt(dataList[i].Id, true),
                        ClientAccountId: cryptoEngine.ParamEncrypt(dataList[i].ClientAccountId, true),
                        UCC: dataList[i].UCC,
                        FromDate: date.format(dataList[i].StartDate, 'DD/MM/YYYY'),
                        BSEMandateId: dataList[i].BSEMandateId,
                        ToDate: date.format(new Date(), 'DD/MM/YYYY')
                    };

                    bseMandateId = dataList[i].BSEMandateId;

                    try {
                        var bseResult = await bseService.GetMandateStatus(req, res, data);

                        await transactionController.ProcessApprovedMandateSIP(req, res, bseMandateId, bseResult.Message.toUpperCase());
                    }
                    catch (err) {
                        console.log(err);
                    }
                }
            }

            await saveAppSchedulerLog({
                ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                ProcessName: 'ProcessMandateStatus',
                ProcessMessage: 'Schedule run successfully: ProcessMandateStatus',
                ErrorDescription: ''
            });
        }
        catch (err) {
            console.log(err);
            console.log('Error while running schedule: ProcessMandateStatus | ' + bseMandateId);
            try {
                await saveAppSchedulerLog({
                    ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                    ProcessName: 'ProcessMandateStatus',
                    ProcessMessage: 'Error while running schedule: ProcessMandateStatus | ' + bseMandateId,
                    ErrorDescription: (err && err.message) ? err.message : String(err)
                });
            } catch (_) {}
        }
    });
};

exports.ProcessMFUCANStatus = async (req, res) => {
    var mfuCAN = '';
    try {
        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetClientAccountMFUCanStatusProcess");
        if (readResult.recordset.length > 0) {
            let dataList = readResult.recordset;

            for (let i = 0; i < dataList.length; i++) {
                let data = {
                    Id: cryptoEngine.ParamEncrypt(dataList[i].Id, true),
                    MFUCAN: dataList[i].MFUCAN,
                };

                mfuCAN = dataList[i].MFUCAN;

                try {
                    var mfuResult = await mfuService.GetCANDataStatus(data);

                    // var accountData = await clientController.GetClientAccountInfo(req, res, cryptoEngine.ParamEncrypt(dataList[i].Id, true));

                    // await clientController.ProcessMFUMandate(req, res, accountData);
                }
                catch (err) {
                    console.log(err);
                }
            }
        }

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessMFUCANStatus',
            ProcessMessage: 'Schedule run successfully: ProcessMFUCANStatus',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessMFUCANStatus", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessMFUCANStatus | ' + mfuCAN);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessMFUCANStatus',
            ProcessMessage: 'Error while running schedule: ProcessMFUCANStatus | ' + mfuCAN,
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessMFUCANStatus | ' + mfuCAN);
    }
};

exports.ProcessMFUMandate = async (req, res) => {
    var mfuCAN = '';
    try {
        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetClientAccountMFUMandateProcess");
        if (readResult.recordset.length > 0) {
            let dataList = readResult.recordset;

            for (let i = 0; i < dataList.length; i++) {
                let data = {
                    Id: cryptoEngine.ParamEncrypt(dataList[i].Id, true),
                    MFUCAN: dataList[i].MFUCAN,
                };

                mfuCAN = dataList[i].MFUCAN;

                try {
                    var accountData = await clientController.GetClientAccountInfo(req, res, cryptoEngine.ParamEncrypt(dataList[i].Id, true));

                    await clientController.ProcessMFUMandate(req, res, accountData);
                }
                catch (err) {
                    console.log(err);
                }
            }
        }

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessMFUMandate',
            ProcessMessage: 'Schedule run successfully: ProcessMFUMandate',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessMFUMandate", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessMFUMandate | ' + mfuCAN);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessMFUMandate',
            ProcessMessage: 'Error while running schedule: ProcessMFUMandate | ' + mfuCAN,
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessMFUMandate | ' + mfuCAN);
    }
};

exports.ProcessMFUMandateStatus = async (req, res) => {
    var MMRN = '';
    try {
        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetClientAccountMandateMFUStatusProcess");
        if (readResult.recordset.length > 0) {
            let dataList = readResult.recordset;

            for (let i = 0; i < dataList.length; i++) {
                let data = {
                    Id: cryptoEngine.ParamEncrypt(dataList[i].Id, true),
                    ClientAccountId: cryptoEngine.ParamEncrypt(dataList[i].ClientAccountId, true),
                    MFUCAN: dataList[i].MFUCAN,
                    MMRN: dataList[i].MMRN,
                };

                MMRN = dataList[i].MMRN;

                try {
                    var mfuResult = await mfuService.ePayEezzStatus(data);
                }
                catch (err) {
                    console.log(err);
                }
            }
        }

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessMFUMandateStatus',
            ProcessMessage: 'Schedule run successfully: ProcessMFUMandateStatus',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessMFUMandateStatus", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessMFUMandateStatus | ' + MMRN);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessMFUMandateStatus',
            ProcessMessage: 'Error while running schedule: ProcessMFUMandateStatus | ' + MMRN,
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessMFUMandateStatus | ' + MMRN);
    }
};

exports.ProcessUploadMandate = async (req, res) => {
    var ucc = '';
    try {
        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetClientAccountMinor");
        if (readResult.recordset.length > 0) {
            let dataList = readResult.recordset;

            for (let i = 0; i < dataList.length; i++) {
                var ClientAccountId = cryptoEngine.ParamEncrypt(dataList[i].Id, true);

                var accountData = await clientController.GetClientAccountInfo(req, res, ClientAccountId);

                ucc = accountData.UCC;

                // let mandateDataList = accountData.AccountMandates.filter(x => x.MandateTypeCode === 'X' && x.BSEMandateId === '');
                let mandateDataList = accountData.AccountMandates.filter(x => x.BSEMandateId === '');

                let endDate = new Date((new Date()).getFullYear() + 40, (new Date()).getMonth(), (new Date()).getDate());
                endDate.setDate(endDate.getDate() - 1);

                for (let m = 0; m < mandateDataList.length; m++) {
                    let mandateItem = {
                        ClientAccountId: accountData.Id,
                        UCC: accountData.UCC,
                        AccountMandate: mandateDataList[m],
                        StartDate: new Date(),
                        EndDate: endDate
                    };

                    try {
                        var bseResult = await bseService.UploadMandateMFD(mandateItem);
                    }
                    catch (err) {
                        console.log(err);
                    }
                }

                accountData = await clientController.GetClientAccountInfo(req, res, ClientAccountId);
                let mandatePdfDataList = accountData.AccountMandates.filter(x => x.MandateTypeCode === 'X' && x.BSEMandateId != '');
                let firstHolder = accountData.AccountHolders.find(x => x.SerialNumber === 1);
                for (let m = 0; m < mandatePdfDataList.length; m++) {
                    let mandateItem = {
                        ClientAccountId: accountData.Id,
                        UCC: accountData.UCC,
                        StartDate: mandatePdfDataList[m].StartDate,
                        EndDate: mandatePdfDataList[m].EndDate,
                        AccountMandate: mandatePdfDataList[m],
                        AccountFirstHolder: firstHolder,
                    };

                    var mandateReportData = await reports.PrepareMandateScanFilePdf(mandateItem);
                    var mandateResult = await clientController.SaveClientAccountDocument(req, res, mandateItem.ClientAccountId, mandatePdfDataList[m].Id, 'Mandate', mandateReportData.FileName, mandateReportData.ReportBuffer, 'application/pdf', 'D');
                }
            }
        }

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessUploadMandate',
            ProcessMessage: 'Schedule run successfully: ProcessUploadMandate',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessUploadMandate", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessUploadMandate | ' + ucc);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessUploadMandate',
            ProcessMessage: 'Error while running schedule: ProcessUploadMandate | ' + ucc,
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessUploadMandate | ' + ucc);
    }
};

exports.ProcessAssociateCredentialEmail = async (req, res) => {
    var AssociateId = '';
    try {
        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetAssociates");
        if (readResult.recordset.length > 0) {
            let dataList = readResult.recordset;

            for (let i = 0; i < dataList.length; i++) {
                AssociateId = cryptoEngine.ParamEncrypt(dataList[i].Id, true);

                var photoIdData;
                const readassociateRequest = req.app.locals.db.request();
                readassociateRequest.input("AssociateId", cryptoEngine.ParamDecrypt(AssociateId, true));
                const readAssociateResult = await readassociateRequest.execute("GetAssociatePhotoIdDetailsByAssociateId");
                if (readAssociateResult.recordset.length > 0) {
                    photoIdData = readAssociateResult.recordset[0];
                }

                const readAppUserDetailsRequest = req.app.locals.db.request();
                readAppUserDetailsRequest.input("UserName", photoIdData.PANCardNumber);
                const AppUserDetailsResult = await readAppUserDetailsRequest.execute("GetAppUserByUserName");
                if (AppUserDetailsResult.recordset.length > 0) {
                    dataItem = AppUserDetailsResult.recordset[0];
                    pin = cryptoEngine.Decrypt(dataItem.Pin, true);
                }

                var createdByData;
                const readEmailRequest = req.app.locals.db.request();
                readEmailRequest.input("AssociateId", cryptoEngine.ParamDecrypt(AssociateId, true));
                const readEmailResult = await readEmailRequest.execute("GetAssociatesEmailByAssociateId");

                if (readEmailResult.recordset.length > 0) {
                    createdByData = readEmailResult.recordset[0];
                }

                var link = process.env.WEB_APP_LINK + '/signin';
                emailEngine.SendAssociateCredentials(createdByData.Email, photoIdData.Name, link, pin);

                // console.log('SrNo: ' + (i+1)+'|AssociateId: ' + dataList[i].Id);
            }
        }

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessAssociateCredentialEmail',
            ProcessMessage: 'Schedule run successfully: ProcessAssociateCredentialEmail',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessAssociateCredentialEmail", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessAssociateCredentialEmail | ' + AssociateId);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessAssociateCredentialEmail',
            ProcessMessage: 'Error while running schedule: ProcessAssociateCredentialEmail | ' + AssociateId,
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessAssociateCredentialEmail | ' + AssociateId);
    }
};

exports.ProcessCamsWbr9 = async (req, res) => {
    try {
        var result = await feedController.ProcessCamsWbr9(req, res);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessCamsWbr9',
            ProcessMessage: 'Schedule run successfully: ProcessCamsWbr9',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessCamsWbr9", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessCamsWbr9');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessCamsWbr9',
            ProcessMessage: 'Error while running schedule: ProcessCamsWbr9',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessCamsWbr9');
    }
};

exports.ProcessKarvy311 = async (req, res) => {
    // Ack 202 immediately so Azure Front Door (240s cap) doesn't abort the
    // retrying job. Detach the retry work with setImmediate so the handler
    // returns and the proxy flushes the response to the client right away.
    try { if (!res.headersSent) res.status(202).send({ Status: true, Message: 'Accepted — ProcessKarvy311 running with retry', Data: null }); } catch (_) {}
    setImmediate(async () => {
        const result = await runFeedWithRetry('ProcessKarvy311', feedController.ProcessKarvy311, req, res);
        if (!result.ok) {
            console.log(`Error while running schedule: ProcessKarvy311 (after ${result.attempts} attempts): ${result.error}`);
        }
    });
};

exports.ProcessAmfiNav = async (req, res) => {
    // Ack 202 immediately so Azure Front Door / Logic App 120s HTTP cap
    // doesn't abort the job. ProcessAmfiNav iterates ~thousands of AMFI codes
    // and routinely runs well past 120s. Errors still land in AppSchedulerLog.
    try { if (!res.headersSent) res.status(202).send({ Status: true, Message: 'Accepted — ProcessAmfiNav running in background', Data: null }); } catch (_) {}
    setImmediate(async () => {
        try {
            var result = await feedController.ProcessAmfiNav(req, res);

            await saveAppSchedulerLog({
                ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                ProcessName: 'ProcessAmfiNav',
                ProcessMessage: 'Schedule run successfully: ProcessAmfiNav',
                ErrorDescription: ''
            });
        }
        catch (err) {
            console.log(err);
            console.log('Error while running schedule: ProcessAmfiNav');
            try {
                await saveAppSchedulerLog({
                    ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                    ProcessName: 'ProcessAmfiNav',
                    ProcessMessage: 'Error while running schedule: ProcessAmfiNav',
                    ErrorDescription: (err && err.message) ? err.message : String(err)
                });
            } catch (_) {}
        }
    });
};

// exports.ProcessCamsWbr22 = async (req, res) => {
//     try {
//         var result = await feedController.ProcessCamsWbr9(req, res);

//         res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessCamsWbr22", Data: null });
//     }
//     catch (err) {
//         console.log(err);
//         console.log('Error while running schedule: ProcessCamsWbr22');
//         res.status(500).send('Error while running schedule: ProcessCamsWbr22');
//     }
// };

exports.ProcessKarvy203 = async (req, res) => {
    try {
        var result = await feedController.ProcessKarvy203(req, res);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessKarvy203',
            ProcessMessage: 'Schedule run successfully: ProcessKarvy203',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessKarvy203", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessKarvy203');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessKarvy203',
            ProcessMessage: 'Error while running schedule: ProcessKarvy203',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessKarvy203');
    }
};

exports.ProcessChildOrderDetails = async (req, res) => {
    // Ack 202 immediately so Azure Front Door / Logic App 120s HTTP cap
    // doesn't abort the job while BSE child-order details are fetched for
    // every active SIP registration (routinely > 120s). Errors still land
    // in AppSchedulerLog.
    try { if (!res.headersSent) res.status(202).send({ Status: true, Message: 'Accepted — ProcessChildOrderDetails running in background', Data: null }); } catch (_) {}
    setImmediate(async () => {
        var SIPRegistrationId = '';
        try {
            var orderDate = luxon.DateTime.now().setZone('Asia/Kolkata');

            const readRequest = req.app.locals.db.request();
            const readResult = await readRequest.execute("GetActiveSIPRegistration");
            if (readResult.recordset.length > 0) {
                let dataList = readResult.recordset;

                for (let i = 0; i < dataList.length; i++) {
                    let data = {
                        ClientAccountId: cryptoEngine.ParamEncrypt(dataList[i].ClientAccountId, true),
                        UCC: dataList[i].UCC,
                        OrderDate: orderDate.toFormat('dd LLL yyyy'),
                        SIPRegistrationId: dataList[i].BSEOrderId,
                        BSESchemeId: cryptoEngine.ParamEncrypt(dataList[i].BSESchemeId, true),
                        ISIN: dataList[i].ISIN,
                        RecordDate: orderDate
                    };

                    SIPRegistrationId = dataList[i].BSEOrderId;

                    try {
                        var bseResult = await bseService.GetChildOrderDetails(data);
                    }
                    catch (err) {
                        console.log(err);
                    }
                }
            }

            await saveAppSchedulerLog({
                ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                ProcessName: 'ProcessChildOrderDetails',
                ProcessMessage: 'Schedule run successfully: ProcessChildOrderDetails',
                ErrorDescription: ''
            });
        }
        catch (err) {
            console.log(err);
            console.log('Error while running schedule: ProcessChildOrderDetails | ' + SIPRegistrationId);
            try {
                await saveAppSchedulerLog({
                    ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                    ProcessName: 'ProcessChildOrderDetails',
                    ProcessMessage: 'Error while running schedule: ProcessChildOrderDetails | ' + SIPRegistrationId,
                    ErrorDescription: (err && err.message) ? err.message : String(err)
                });
            } catch (_) {}
        }
    });
};

exports.ProcessKarvy307 = async (req, res) => {
    // Ack 202 immediately so Azure Front Door (240s cap) doesn't abort the
    // retrying job. Detach the retry work with setImmediate so the handler
    // returns and the proxy flushes the response to the client right away.
    try { if (!res.headersSent) res.status(202).send({ Status: true, Message: 'Accepted — ProcessKarvy307 running with retry', Data: null }); } catch (_) {}
    setImmediate(async () => {
        const result = await runFeedWithRetry('ProcessKarvy307', feedController.ProcessKarvy307, req, res);
        if (!result.ok) {
            console.log(`Error while running schedule: ProcessKarvy307 (after ${result.attempts} attempts): ${result.error}`);
        }
    });
};

exports.ProcessCamsWbr2 = async (req, res) => {
    // Ack 202 immediately so Azure Front Door (240s cap) doesn't abort the
    // retrying job. After a successful WBR2 ingest, auto-run the BSE
    // allotment reconciler (ApplyChanges=1) so any new CAMS folios that
    // CAMS tagged to the wrong UCC get repaired within the same nightly
    // flow — never more than a day of drift.
    try { if (!res.headersSent) res.status(202).send({ Status: true, Message: 'Accepted — ProcessCamsWbr2 running with retry', Data: null }); } catch (_) {}
    setImmediate(async () => {
        const result = await runFeedWithRetry('ProcessCamsWbr2', feedController.ProcessCamsWbr2, req, res, {
            onSuccess: async (summary, innerReq) => {
                // Only reconcile when we actually ingested CAMS rows. If the
                // run was a "no email" no-op, skip the reconciler to keep
                // AppSchedulerLog clean.
                if (!summary || summary.EmailFound !== true || summary.Processed !== true) {
                    console.log('[ProcessCamsWbr2] onSuccess: no rows ingested, skipping BSE reconciler');
                    return;
                }
                await runPostWbr2BseReconciler(innerReq);
            }
        });
        if (!result.ok) {
            console.log(`Error while running schedule: ProcessCamsWbr2 (after ${result.attempts} attempts): ${result.error}`);
        }
    });
};

exports.ProcessCamsWbr2Manual = async (req, res) =>
    runManualResendAsync(req, res, 'ProcessCamsWbr2', feedController.ProcessCamsWbr2Manual);

// One-time resend wrappers added 2026-11-26. Return HTTP 202 immediately and
// process in the background to bypass the Azure Front Door 120s cap. The real
// outcome is written to AppSchedulerLog for monitoring. They share the same
// AppSchedulerLog ProcessName as their daily counterparts so the feed-health
// digest treats a successful resend ingest as a regular success for that feed.
function runManualResendAsync(req, res, processName, feedFn) {
    const requestId = req.params.RequestId;
    // Fire-and-forget: ACK the caller now, continue heavy work after the response.
    res.status(202).send({ Status: true, Message: `${processName}Manual[${requestId}] accepted; check AppSchedulerLog for completion`, Data: null });

    setImmediate(async () => {
        try {
            const result = await feedFn(req, res, requestId);
            const msg = (result && result.Processed === true)
                ? `Schedule run successfully: ${processName}Manual[${requestId}] (rows=${result.RecordCount || 0}${result.ErrorCount ? ', skipped=' + result.ErrorCount : ''})`
                : `${processName}Manual[${requestId}]: ${result && result.Reason ? result.Reason : 'no action'}`;
            await saveAppSchedulerLog({
                ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                ProcessName: processName,
                ProcessMessage: msg,
                ErrorDescription: ''
            });
            console.log(msg);
        } catch (err) {
            console.log(err);
            console.log(`Error while running schedule: ${processName}Manual[${requestId}]`);
            await saveAppSchedulerLog({
                ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                ProcessName: processName,
                ProcessMessage: `Error while running schedule: ${processName}Manual[${requestId}]`,
                ErrorDescription: err && (err.message || err.toString())
            });
        }
    });
}

exports.ProcessCamsWbr9Manual = async (req, res) =>
    runManualResendAsync(req, res, 'ProcessCamsWbr9', feedController.ProcessCamsWbr9Manual);

exports.ProcessKarvy307Manual = async (req, res) =>
    runManualResendAsync(req, res, 'ProcessKarvy307', feedController.ProcessKarvy307Manual);

exports.ProcessKarvy311Manual = async (req, res) =>
    runManualResendAsync(req, res, 'ProcessKarvy311', feedController.ProcessKarvy311Manual);

exports.ProcessKarvy203Manual = async (req, res) =>
    runManualResendAsync(req, res, 'ProcessKarvy203', feedController.ProcessKarvy203Manual);

// CSV one-time resend endpoints (MFSD201 / MFSD203 / MFSD211)
exports.ProcessKarvyMfsd201CsvManual = async (req, res) =>
    runManualResendAsync(req, res, 'ProcessKarvy307', feedController.ProcessKarvyMfsd201CsvManual);

exports.ProcessKarvyMfsd203CsvManual = async (req, res) =>
    runManualResendAsync(req, res, 'ProcessKarvy203', feedController.ProcessKarvyMfsd203CsvManual);

exports.ProcessKarvyMfsd211CsvManual = async (req, res) =>
    runManualResendAsync(req, res, 'ProcessKarvy311', feedController.ProcessKarvyMfsd211CsvManual);

exports.ProcessOrderStatus = async (req, res) => {
    // Ack 202 immediately so Azure Front Door / Logic App 120s HTTP cap
    // doesn't abort the job while BSE order statuses are fetched for every
    // in-process order (routinely > 120s). Errors still land in AppSchedulerLog.
    try { if (!res.headersSent) res.status(202).send({ Status: true, Message: 'Accepted — ProcessOrderStatus running in background', Data: null }); } catch (_) {}
    setImmediate(async () => {
        var BSEOrderId = '';
        try {
            var toDate = luxon.DateTime.now().setZone('Asia/Kolkata');

            const readRequest = req.app.locals.db.request();
            const readResult = await readRequest.execute("GetClientTransactionAllocationInProcessOrder");
            if (readResult.recordset.length > 0) {
                let dataList = readResult.recordset;

                for (let i = 0; i < dataList.length; i++) {
                    let data = {
                        UCC: dataList[i].UCC,
                        FromDate: date.format(dataList[i].TransactionDate, 'DD/MM/YYYY'),
                        BSEOrderId: dataList[i].BSEOrderId,
                        ToDate: toDate.toFormat('dd/MM/yyyy'),
                        TransactionType: dataList[i].TransactionType
                    };

                    BSEOrderId = dataList[i].BSEOrderId;

                    try {
                        var bseResult = await bseService.GetOrderStatus(data);
                    }
                    catch (err) {
                        console.log(err);
                    }
                }
            }

            await saveAppSchedulerLog({
                ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                ProcessName: 'ProcessOrderStatus',
                ProcessMessage: 'Schedule run successfully: ProcessOrderStatus',
                ErrorDescription: ''
            });
        }
        catch (err) {
            console.log(err);
            console.log('Error while running schedule: ProcessOrderStatus | ' + BSEOrderId);
            try {
                await saveAppSchedulerLog({
                    ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                    ProcessName: 'ProcessOrderStatus',
                    ProcessMessage: 'Error while running schedule: ProcessOrderStatus | ' + BSEOrderId,
                    ErrorDescription: (err && err.message) ? err.message : String(err)
                });
            } catch (_) {}
        }
    });
};

exports.ProcessCamsWbr2A = async (req, res) => {
    try {
        var result = await feedController.ProcessCamsWbr2A(req, res);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessCamsWbr2A',
            ProcessMessage: 'Schedule run successfully: ProcessCamsWbr2A',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessCamsWbr2A", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessCamsWbr2A');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessCamsWbr2A',
            ProcessMessage: 'Error while running schedule: ProcessCamsWbr2A',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessCamsWbr2A');
    }
};

exports.ProcessFeedTransaction = async (req, res) => {
    // Same pattern as ProcessKarvy307/311: ack 202 immediately, detach the
    // retry with setImmediate so Azure Front Door never aborts the long job.
    // The 9-step merge/XIRR pipeline is idempotent on already-processed
    // records (each step updates by Id), so a full retry is safe.
    try { if (!res.headersSent) res.status(202).send({ Status: true, Message: 'Accepted — ProcessFeedTransaction running with retry', Data: null }); } catch (_) {}
    setImmediate(async () => {
        const result = await runFeedWithRetry('ProcessFeedTransaction', feedController.ProcessFeedTransaction, req, res);
        if (!result.ok) {
            console.log(`Error while running schedule: ProcessFeedTransaction (after ${result.attempts} attempts): ${result.error}`);
        }
    });
};

exports.ProcessSWPRegistration = async (req, res) => {
    try {
        var result = await transactionController.ProcessSWPRegistration(req, res);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessSWPRegistration',
            ProcessMessage: 'Schedule run successfully: ProcessSWPRegistration',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessSWPRegistration", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessSWPRegistration');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessSWPRegistration',
            ProcessMessage: 'Error while running schedule: ProcessSWPRegistration',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessSWPRegistration');
    }
};

exports.ProcessFlexiSWP = async (req, res) => {
    try {
        var result = await transactionController.ProcessFlexiSWP(req, res);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessFlexiSWP',
            ProcessMessage: 'Schedule run successfully: ProcessFlexiSWP',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessFlexiSWP", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessFlexiSWP');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessFlexiSWP',
            ProcessMessage: 'Error while running schedule: ProcessFlexiSWP',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessFlexiSWP');
    }
};

exports.ProcessTradeStatus = async (req, res) => {
    try {
        var result = await applogController.ProcessTradeStatus(req, res);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessTradeStatus',
            ProcessMessage: 'Schedule run successfully: ProcessTradeStatus',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessTradeStatus", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessTradeStatus');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessTradeStatus',
            ProcessMessage: 'Error while running schedule: ProcessTradeStatus',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessTradeStatus');
    }
};

exports.ProcessBuySchedule = async (req, res) => {
    try {
        var result = await transactionController.ProcessBuySchedule(req, res);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessBuySchedule',
            ProcessMessage: 'Schedule run successfully: ProcessBuySchedule',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessBuySchedule", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessBuySchedule');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessBuySchedule',
            ProcessMessage: 'Error while running schedule: ProcessBuySchedule',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessBuySchedule');
    }
};

exports.ProcessAmfiIndiaNav = async (req, res) => {
    try {
        var result = await feedController.ProcessAmfiIndiaNav(req, res);

        // Sync NAV for discontinued ISINs from their live twin (see NavIsinAlias table)
        try { await req.app.locals.db.request().execute("SyncNavIsinAlias"); }
        catch (syncErr) { console.log('SyncNavIsinAlias error:', syncErr.message); }

        // Revalue holdings AFTER fresh NAV import so stored valuations do not lag live NAV.
        // Guarded: only runs when NetAssetValue has advanced past the book's stamped date (idempotent, no orders).
        try {
            var navChk = await req.app.locals.db.request().query("select (select max(NAVDate) from NetAssetValue) as NavMax, (select max(CurrentNAVDate) from FeedTransactions where BalanceUnits > 0 and PurchaseRedemptionType = 'P') as BookMax");
            var navMax = navChk.recordset[0].NavMax;
            var bookMax = navChk.recordset[0].BookMax;
            if (navMax != null && (bookMax == null || new Date(navMax) > new Date(bookMax))) {
                await feedController.UpdateFeedTransactionExitLoadOnly();
                console.log('Post-NAV revaluation completed (book advanced to latest NAV)');
            }
        }
        catch (revalErr) { console.log('Post-NAV reval error:', revalErr.message); }

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessAmfiIndiaNav',
            ProcessMessage: 'Schedule run successfully: ProcessAmfiIndiaNav',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessAmfiIndiaNav", Data: result });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessAmfiIndiaNav');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessAmfiIndiaNav',
            ProcessMessage: 'Error while running schedule: ProcessAmfiIndiaNav',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessAmfiIndiaNav');
    }
};

exports.RevalueFeedTransaction = async (req, res) => {
    // Respond 202 immediately so Azure Front Door (120s cap) does not kill the request.
    // The underlying SP is a long row-by-row cursor; status is written to AppSchedulerLog on completion.
    res.status(202).send({ Status: true, Message: "Accepted: RevalueFeedTransaction running in background. Watch AppSchedulerLog.", Data: null });

    (async () => {
        try {
            await feedController.UpdateFeedTransactionExitLoadOnly();

            var logData = {
                ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                ProcessName: 'RevalueFeedTransaction',
                ProcessMessage: 'Schedule run successfully: RevalueFeedTransaction',
                ErrorDescription: ''
            }
            await saveAppSchedulerLog(logData);
        }
        catch (err) {
            console.log(err);
            console.log('Error while running schedule: RevalueFeedTransaction');

            var logData = {
                ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
                ProcessName: 'RevalueFeedTransaction',
                ProcessMessage: 'Error while running schedule: RevalueFeedTransaction',
                ErrorDescription: err && (err.stack || err.message || String(err))
            }
            try { await saveAppSchedulerLog(logData); } catch (e) {}
        }
    })();
};

exports.ProcessChangeBSEPassword = async (req, res) => {
    var newBSEPassword = '';
    var oldBSEPassword = '';
    try {
        const readRequest = req.app.locals.db.request();
        const readResult = await readRequest.execute("GetBSELogin");
        if (readResult.recordset.length > 0) {
            let dataList = readResult.recordset[0];

            oldBSEPassword = dataList.Password;
            newBSEPassword = (oldBSEPassword == 'PuKu@1602') ? 'KuPu@0216' : 'PuKu@1602';

            var data = {
                OldPassword: oldBSEPassword,
                NewPassword: newBSEPassword,
                ConfirmPassword: newBSEPassword
            }

            try {
                var bseResult = await bseService.ChangePasswordMFD(data);

                if (bseResult.Status == true) {
                    emailEngine.SendBSEPasswordChangedEmail('info@kinntegra.co.in', newBSEPassword);
                }
            }
            catch (err) {
                console.log(err);
            }
        }

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessChangeBSEPassword',
            ProcessMessage: 'Schedule run successfully: ProcessChangeBSEPassword',
            ErrorDescription: ''
        }

        await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessChangeBSEPassword", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessChangeBSEPassword');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessChangeBSEPassword',
            ProcessMessage: 'Error while running schedule: ProcessChangeBSEPassword',
            ErrorDescription: err
        }

        await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessChangeBSEPassword');
    }
};

exports.ProcessPulseLabsBenchmarkData = async (req, res) => {
    try {
        var result = await benchmarkdataController.ProcessPulseLabsBenchmarkData(req, res, null);

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessPulseLabsBenchmarkData',
            ProcessMessage: 'Schedule run successfully: ProcessPulseLabsBenchmarkData',
            ErrorDescription: ''
        }

        // await saveAppSchedulerLog(logData);

        res.status(200).send({ Status: true, Message: "Schedule run successfully: ProcessPulseLabsBenchmarkData", Data: null });
    }
    catch (err) {
        console.log(err);
        console.log('Error while running schedule: ProcessPulseLabsBenchmarkData');

        var logData = {
            ProcessDate: luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd'),
            ProcessName: 'ProcessPulseLabsBenchmarkData',
            ProcessMessage: 'Error while running schedule: ProcessPulseLabsBenchmarkData',
            ErrorDescription: err
        }

        // await saveAppSchedulerLog(logData);

        res.status(500).send('Error while running schedule: ProcessPulseLabsBenchmarkData');
    }
};


async function saveAppSchedulerLog(record) {
    let pool = await appPool.connect();

    const transaction = pool.transaction();
    try {
        await transaction.begin();
        const request = transaction.request();

        request.input("ProcessDate", record.ProcessDate)
            .input("ProcessName", record.ProcessName)
            .input("ProcessMessage", record.ProcessMessage)
            .input("ErrorDescription", record.ErrorDescription);

        const result = await request.execute("InsertAppSchedulerLog");

        await transaction.commit();
    }
    catch (err) {
        console.log(err);
        try {
            await transaction.rollback();
        } catch (sqlerr) {
            console.log(sqlerr);
        }

        throw new Error('Error while saving app scheduler log...');
    }
};

/**
 * runPostWbr2BseReconciler — invokes the dbo.ReconcileFeedTransactionUccFolioFromBSE
 * stored procedure in APPLY mode (ApplyChanges=1) right after a successful
 * CAMS WBR2 ingest. The SP uses FeedBSEOrderStatus.ClientCode as source of
 * truth for folio→UCC and only auto-corrects when both the current and
 * proposed UCCs belong to the same ClientId. Safe to run daily — it is a
 * no-op when there is nothing to reconcile. Added 2026-02 to stop CAMS from
 * silently overwriting correct BSE-allotted UCCs the next morning.
 */
async function runPostWbr2BseReconciler(req) {
    const istNow = () => luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd');
    console.log(`[PostWbr2BseReconciler] start | ${new Date().toISOString()}`);

    const pool = await appPool.connect();
    const request = pool.request();
    request.input('ApplyChanges', msSql.Bit, 1);
    const result = await request.execute('[dbo].[ReconcileFeedTransactionUccFolioFromBSE]');

    const rowsAffected = Array.isArray(result.rowsAffected)
        ? result.rowsAffected.reduce((a, b) => a + (b || 0), 0)
        : 0;
    const summaryRows = (result.recordset || []).length;

    console.log(`[PostWbr2BseReconciler] done | rowsAffected=${rowsAffected} | summaryRows=${summaryRows}`);

    await saveAppSchedulerLog({
        ProcessDate: istNow(),
        ProcessName: 'PostWbr2BseReconciler',
        ProcessMessage: `BSE allotment reconciler ran: rowsAffected=${rowsAffected}, summaryRows=${summaryRows}`,
        ErrorDescription: ''
    });
}

/**
 * runFeedWithRetry — wraps a feed job with up to `attempts` retries using
 * exponential backoff. Logs every intermediate failure to AppSchedulerLog
 * (as a soft retry note) and emails info@kinntegra.co.in only when all
 * attempts have been exhausted. Returns {ok, attempts, error} and does NOT
 * rethrow — the caller decides the HTTP response.
 *
 * Added 2026-10-23 to self-heal transient Karvy/CAMS source network drops
 * (ECONNRESET / "socket disconnected before TLS" / "Unexpected close").
 */
async function runFeedWithRetry(processName, feedFn, req, res, options) {
    options = options || {};
    const attempts = options.attempts || 3;
    const backoffMs = options.backoffMs || [30000, 60000, 120000]; // 30s, 60s, 120s
    const alertTo = options.alertTo || 'info@kinntegra.co.in';
    const onSuccess = options.onSuccess; // optional hook, called with summary
    const istNow = () => luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd');

    let lastError = null;

    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            console.log(`[${processName}] attempt ${attempt}/${attempts} at ${new Date().toISOString()}`);
            const summary = await feedFn(req, res);

            // Build an honest success message that reflects what actually happened.
            // The hardened Process* functions return {Processed, EmailFound, RecordCount, Reason?}.
            // Older/other feeds return undefined — treat as success.
            let msg;
            if (summary && typeof summary === 'object') {
                if (summary.EmailFound === false) {
                    msg = `${processName}: no new source email in INBOX (nothing to ingest)`;
                } else if (summary.Processed === true) {
                    msg = `Schedule run successfully: ${processName} (rows=${summary.RecordCount || 0}${attempt > 1 ? `, recovered on attempt ${attempt}/${attempts}` : ''})`;
                } else {
                    msg = `Schedule run successfully: ${processName}${attempt > 1 ? ` (recovered on attempt ${attempt}/${attempts})` : ''}`;
                }
            } else {
                msg = attempt === 1
                    ? `Schedule run successfully: ${processName}`
                    : `Schedule run successfully: ${processName} (recovered on attempt ${attempt}/${attempts})`;
            }

            await saveAppSchedulerLog({
                ProcessDate: istNow(),
                ProcessName: processName,
                ProcessMessage: msg,
                ErrorDescription: ''
            });

            // Fire post-success hook (e.g. BSE reconciler after WBR2). Hook errors
            // are logged but never affect the primary run status.
            if (onSuccess) {
                try {
                    await onSuccess(summary, req);
                } catch (hookErr) {
                    const hookMsg = (hookErr && hookErr.message) ? hookErr.message : String(hookErr);
                    console.log(`[${processName}] onSuccess hook failed:`, hookMsg);
                    try {
                        await saveAppSchedulerLog({
                            ProcessDate: istNow(),
                            ProcessName: processName,
                            ProcessMessage: `${processName}: post-success hook failed`,
                            ErrorDescription: hookMsg
                        });
                    } catch (_) {}
                }
            }

            return { ok: true, attempts: attempt, summary };
        }
        catch (err) {
            lastError = err;
            const errText = (err && err.message) ? err.message : String(err);
            console.log(`[${processName}] attempt ${attempt}/${attempts} failed: ${errText}`);

            try {
                await saveAppSchedulerLog({
                    ProcessDate: istNow(),
                    ProcessName: processName,
                    ProcessMessage: `Retry ${attempt}/${attempts} failed: ${processName}`,
                    ErrorDescription: errText
                });
            } catch (logErr) {
                console.log(`[${processName}] saveAppSchedulerLog on retry ${attempt} failed:`, logErr);
            }

            if (attempt < attempts) {
                const delay = backoffMs[Math.min(attempt - 1, backoffMs.length - 1)];
                console.log(`[${processName}] backing off ${delay}ms before next attempt`);
                await new Promise(r => setTimeout(r, delay));
            }
        }
    }

    const errText = (lastError && lastError.message) ? lastError.message : String(lastError);
    try {
        emailEngine.SendSchedulerFailureAlert(
            alertTo, processName, attempts, errText,
            luxon.DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd HH:mm:ss')
        );
    } catch (alertErr) {
        console.log(`[${processName}] alert email failed:`, alertErr);
    }
    return { ok: false, attempts, error: errText };
}

exports.TestFunction = async (req, res) => {
    var transactionNature = 'Systematic 13/50';

    var newTransactionNature = await getNewTransactionNature(transactionNature);

    res.status(200).send({ Status: true, Data: newTransactionNature });
};

async function getNewTransactionNature(transactionNature) {
    var newTransactionNature = transactionNature;

    if (transactionNature.toLowerCase().includes('systematic') && (
        transactionNature.toLowerCase().includes('reversal') ||
        transactionNature.toLowerCase().includes('not found') ||
        transactionNature.toLowerCase().includes('rej') ||
        transactionNature.toLowerCase().includes('reversed') ||
        transactionNature.toLowerCase().includes('blocked') ||
        transactionNature.toLowerCase().includes('rejection') ||
        transactionNature.toLowerCase().includes('insufficient') ||
        transactionNature.toLowerCase().includes('incorrect') ||
        transactionNature.toLowerCase().includes('date is before') ||
        transactionNature.toLowerCase().includes('pending') ||
        transactionNature.toLowerCase().includes('expired') ||
        transactionNature.toLowerCase().includes('invalid') ||
        transactionNature.toLowerCase().includes('not received') ||
        transactionNature.toLowerCase().includes('dp not av') ||
        transactionNature.toLowerCase().includes('balance is less') ||
        transactionNature.toLowerCase().includes('dishonoured') ||
        transactionNature.toLowerCase().includes('edit') ||
        transactionNature.toLowerCase().includes('rejected') ||
        transactionNature.toLowerCase().includes('miscellaneous') ||
        transactionNature.toLowerCase().includes('rectification') ||
        transactionNature.toLowerCase().includes('mismatch') ||
        transactionNature.toLowerCase().includes('no funds') ||
        transactionNature.toLowerCase().includes('not available') ||
        transactionNature.toLowerCase().includes('failed') ||
        transactionNature.toLowerCase().includes('failure')
    )) {
        newTransactionNature = 'SIP Reversal';
    }
    else if (transactionNature.toLowerCase() == 'systematic') {
        newTransactionNature = 'SIP';
    }
    else if (transactionNature.toLowerCase().startsWith('systematic-bse -') == true ||
        transactionNature.toLowerCase().startsWith('systematic instalment no -') == true ||
        transactionNature.toLowerCase().startsWith('systematic - via') == true ||
        transactionNature.toLowerCase().startsWith('systematic- for') == true ||
        transactionNature.toLowerCase().startsWith('systematic appln') == true ||
        transactionNature.toLowerCase().startsWith('systematic-nse -') == true ||
        transactionNature.toLowerCase().startsWith('systematic-normal') == true ||
        transactionNature.toLowerCase().startsWith('systematic (ecs)') == true ||
        transactionNature.toLowerCase().startsWith('systematic (pdc)') == true ||
        transactionNature.toLowerCase().startsWith('systematic - cton') == true ||
        transactionNature.toLowerCase().startsWith('systematic - ifast-online') == true ||
        transactionNature.toLowerCase().startsWith('systematic - konline') == true ||
        transactionNature.toLowerCase().startsWith('systematic - multi') == true ||
        transactionNature.toLowerCase().startsWith('systematic  - instalment') == true ||
        transactionNature.toLowerCase().startsWith('systematic - instalment 1') == true ||
        transactionNature.toLowerCase().startsWith('systematicinstalment') == true ||
        transactionNature.toLowerCase().startsWith('systematicothers. - instalment no') == true ||
        transactionNature.toLowerCase().startsWith('systematic sfolio') == true ||
        transactionNature.toLowerCase().startsWith('systematic - w') == true ||
        transactionNature.toLowerCase().startsWith('systematic  - arn-') == true ||
        transactionNature.toLowerCase().startsWith('systematic - arn-') == true
    ) {
        newTransactionNature = 'SIP';
    }
    else if (/^systematic - \d+\/\d+$/.test(transactionNature.toLowerCase()) == true ||
        /^systematic  \d+\/\d+$/.test(transactionNature.toLowerCase()) == true ||
        /^systematic - \d$/.test(transactionNature.toLowerCase()) == true ||
        /^systematic  \d+.*\/$/.test(transactionNature.toLowerCase()) == true ||
        /^systematic \d.*$/.test(transactionNature.toLowerCase()) == true
    ) {
        newTransactionNature = 'SIP';
    }

    return newTransactionNature;
};


// ---------------------------------------------------------------------------
// Feed-health reporting — added 2026-10-26 (second attempt, safer path).
// Both handlers mount under /api/appscheduler/* in the EXISTING route file.
// NO new route files, NO index.js change — this is deliberate to avoid the
// stale-container Cannot-find-module trap we hit earlier.
// ---------------------------------------------------------------------------

// Which scheduler jobs must have succeeded today before each module is "ready".
const FEED_MODULE_FEEDS = {
    sell: {
        processes: ['ProcessKarvy311', 'ProcessCamsWbr9'],
        expectedReadyByIst: '09:00',
    },
    buy: {
        processes: ['ProcessKarvy307', 'ProcessCamsWbr2', 'ProcessKarvy203', 'ProcessFeedTransaction'],
        expectedReadyByIst: '10:30',
    },
};

const FEED_HEALTH_JOBS = [
    ['CAMS folios (InvestorMaster)',   'ProcessCamsWbr9'],
    ['CAMS transactions (Wbr2)',       'ProcessCamsWbr2'],
    ['Karvy folios (InvestorMaster)',  'ProcessKarvy311'],
    ['Karvy transactions (307)',       'ProcessKarvy307'],
    ['Karvy UCC/Folio map (203)',      'ProcessKarvy203'],
    ['Transaction merge + XIRR',       'ProcessFeedTransaction'],
    ['AMFI NAV',                        'ProcessAmfiIndiaNav'],
    ['BSE Order status',                'ProcessOrderStatus'],
    ['BSE Child orders',                'ProcessChildOrderDetails'],
    ['BSE Trade status',                'ProcessTradeStatus'],
    ['BSE Mandate status',              'ProcessMandateStatus'],
];

async function _getLatestSuccessMap(processNames) {
    const pool = await appPool.connect();
    const request = pool.request();
    const placeholders = processNames.map((_, i) => `@fh${i}`).join(',');
    processNames.forEach((n, i) => request.input(`fh${i}`, n));
    const q = `
        SELECT ProcessName,
               MAX(CASE WHEN COALESCE(ErrorDescription,'') = '' AND ProcessMessage LIKE 'Schedule run successfully%' THEN Created END) AS LastSuccess,
               MAX(Created) AS LastRun,
               MAX(CASE WHEN COALESCE(ErrorDescription,'') <> '' THEN ErrorDescription END) AS LastError
        FROM AppSchedulerLog WITH (NOLOCK)
        WHERE ProcessName IN (${placeholders})
          AND Created >= DATEADD(hour, -48, GETDATE())
        GROUP BY ProcessName
    `;
    const r = await request.query(q);
    const map = {};
    for (const row of r.recordset) map[row.ProcessName] = row;
    return map;
}

function _istNow() { return luxon.DateTime.now().setZone('Asia/Kolkata'); }
function _todayIstBoundary() { return _istNow().startOf('day').plus({ minutes: 30 }); }

function _computeModuleStatus(moduleKey, lastMap) {
    const def = FEED_MODULE_FEEDS[moduleKey];
    const boundary = _todayIstBoundary();
    const pending = [];
    let oldest = null;
    for (const p of def.processes) {
        const row = lastMap[p];
        const ts = row && row.LastSuccess;
        if (!ts) { pending.push(p); continue; }
        const istTs = luxon.DateTime.fromJSDate(ts).setZone('Asia/Kolkata');
        if (istTs < boundary) pending.push(p);
        if (!oldest || istTs < oldest) oldest = istTs;
    }
    const ready = pending.length === 0;
    const now = _istNow();
    const [h, m] = def.expectedReadyByIst.split(':').map(Number);
    const todayExpected = now.startOf('day').plus({ hours: h, minutes: m });
    const estimatedReadyBy = ready ? null :
        (todayExpected > now ? todayExpected.toISO() : now.plus({ minutes: 30 }).toISO());
    return {
        ready, usingYesterdayData: !ready, estimatedReadyBy,
        expectedReadyByIst: def.expectedReadyByIst,
        lastFeedSuccess: oldest ? oldest.toISO() : null,
        pendingFeeds: pending,
    };
}

/**
 * GET /api/appscheduler/feedstatus
 * Powers the Buy/Sell banner on the /transaction page.
 */
exports.GetFeedStatus = async (req, res) => {
    try {
        const names = [...new Set(Object.values(FEED_MODULE_FEEDS).flatMap(m => m.processes))];
        const map = await _getLatestSuccessMap(names);
        res.status(200).send({
            Status: true, Message: 'OK',
            Data: {
                now: _istNow().toISO(),
                buy:  _computeModuleStatus('buy', map),
                sell: _computeModuleStatus('sell', map),
            }
        });
    } catch (err) {
        console.log('GetFeedStatus error:', err);
        // Fail open so the banner stays hidden rather than falsely blocking users.
        res.status(200).send({
            Status: true, Message: 'Degraded',
            Data: {
                now: _istNow().toISO(),
                buy:  { ready: true, usingYesterdayData: false, estimatedReadyBy: null, expectedReadyByIst: '10:30', lastFeedSuccess: null, pendingFeeds: [] },
                sell: { ready: true, usingYesterdayData: false, estimatedReadyBy: null, expectedReadyByIst: '09:00', lastFeedSuccess: null, pendingFeeds: [] },
            }
        });
    }
};

/**
 * POST /api/appscheduler/feedhealthdigest
 * Fired daily at 09:00 IST by the SendFeedHealthDigest Logic App.
 * Builds a grid of OK/Stale/Missing per feed and emails info@kinntegra.co.in.
 */
exports.SendFeedHealthDigest = async (req, res) => {
    try {
        const names = FEED_HEALTH_JOBS.map(([_, n]) => n);
        const map = await _getLatestSuccessMap(names);
        const boundary = _todayIstBoundary();
        const rows = FEED_HEALTH_JOBS.map(([label, name]) => {
            const r = map[name];
            if (!r || !r.LastSuccess) {
                return { label, name, status: 'MISSING', lastSuccess: null, lastError: r ? r.LastError : null };
            }
            const istTs = luxon.DateTime.fromJSDate(r.LastSuccess).setZone('Asia/Kolkata');
            if (istTs < boundary) {
                return { label, name, status: 'STALE', lastSuccess: r.LastSuccess, lastError: r.LastError };
            }
            return { label, name, status: 'OK', lastSuccess: r.LastSuccess, lastError: null };
        });
        const okCount = rows.filter(r => r.status === 'OK').length;
        const digest = {
            generatedAt: _istNow().toFormat('yyyy-MM-dd HH:mm:ss ZZZZ'),
            okCount, totalCount: rows.length, rows,
        };
        try { emailEngine.SendFeedHealthDigest('info@kinntegra.co.in', digest); }
        catch (e) { console.log('digest email error:', e); }

        res.status(200).send({ Status: true, Message: 'Feed health digest sent', Data: digest });
    } catch (err) {
        console.log('SendFeedHealthDigest error:', err);
        res.status(500).send({ Status: false, Message: 'Failed to send digest', Data: null });
    }
};

