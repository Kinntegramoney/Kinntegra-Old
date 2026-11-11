const msSql = require("mssql");
const cryptoEngine = require("../models/cryptoengine.model");

exports.GetLeadList = async (req, res) => {
    const UserId = cryptoEngine.ParamDecrypt(req.User.user_id, true);

    var errorMessage = 'Error while fetching lead list...';

    try {
        var dataList = [];

        const readRequest = req.app.locals.db.request();
        readRequest.input("AppUserId", UserId);
        const readResult = await readRequest.execute("GetLeads");
        if (readResult.recordset.length > 0) {
            dataList = readResult.recordset.map(item => {
                const Id = cryptoEngine.ParamEncrypt(item.Id, true);
                const ClientId = cryptoEngine.ParamEncrypt(item.ClientId, true);
                const AssociateId = cryptoEngine.ParamEncrypt(item.AssociateId, true);
                const GenderId = cryptoEngine.ParamEncrypt(item.GenderId, true);
                const CountryId = cryptoEngine.ParamEncrypt(item.CountryId, true);
                const StateId = cryptoEngine.ParamEncrypt(item.StateId, true);
                const EmployeeId = cryptoEngine.ParamEncrypt(item.EmployeeId, true);
                const AssociateData = 'Associate Code: ' + process.env.BSE_MEMBER_ID + '' + item.AssociateCode + '<br>Associate ARN: ARN-' + item.ARN + '<br>Associate EUIN: ' + ((item.EUIN != '') ? 'E' + item.EUIN : '');

                return { ...item, Id, ClientId, AssociateId, GenderId, CountryId, StateId, EmployeeId, AssociateData };
            });
        }

        var data = [];

        data = dataList;

        if (req.User.user_role == 'Employee') {
            data = dataList.filter(x => x.EmployeeId.toLowerCase() == req.User.employee_id.toLowerCase());
        }

        res.status(200).send({ Status: true, Message: "", Data: data });
    }
    catch (err) {
        console.log(err);
        res.status(500).send(errorMessage);
    }
};

exports.GetLeadIntroductionList = async (req, res) => {
    const UserId = cryptoEngine.ParamDecrypt(req.User.user_id, true);

    var errorMessage = 'Error while fetching client introduction list...';

    try {
        var dataList = [];

        const readRequest = req.app.locals.db.request();
        readRequest.input("AppUserId", UserId);
        const readResult = await readRequest.execute("GetLeadsIntroduction");
        if (readResult.recordset.length > 0) {
            dataList = readResult.recordset.map(item=>{
                const Id = cryptoEngine.ParamEncrypt(item.Id, true);
                const ClientId = cryptoEngine.ParamEncrypt(item.ClientId, true);
                const AssociateId = cryptoEngine.ParamEncrypt(item.AssociateId, true);
                const GenderId = cryptoEngine.ParamEncrypt(item.GenderId, true);
                const CountryId = cryptoEngine.ParamEncrypt(item.CountryId, true);
                const StateId = cryptoEngine.ParamEncrypt(item.StateId, true);
                const EmployeeId = cryptoEngine.ParamEncrypt(item.EmployeeId, true);
                const AssociateData = 'Associate Code: ' + process.env.BSE_MEMBER_ID + '' + item.AssociateCode + '<br>Associate ARN: ARN-' + item.ARN + '<br>Associate EUIN: ' + ((item.EUIN != '') ? 'E' + item.EUIN : '');

                return { ...item, Id, ClientId, AssociateId, GenderId, CountryId, StateId, EmployeeId, AssociateData };
            });
        }

        var data = [];

        data = dataList;

        if (req.User.user_role == 'Employee') {
            data = dataList.filter(x => x.EmployeeId.toLowerCase() == req.User.employee_id.toLowerCase());
        }

        res.status(200).send({ Status: true, Message: "", Data: data });
    }
    catch (err) {
        console.log(err);
        res.status(500).send(errorMessage);
    }
};

exports.GetLeadComprehensiveList = async (req, res) => {
    const UserId = cryptoEngine.ParamDecrypt(req.User.user_id, true);

    var errorMessage = 'Error while tecthing comprehensive client list...';
    try {
        var dataList = [];

        const readRequest = req.app.locals.db.request();
        readRequest.input("AppUserId", UserId);
        const readResult = await readRequest.execute("GetLeadsComprehensive");
        if (readResult.recordset.length > 0) {
            dataList = readResult.recordset.map(item=>{
                const Id = cryptoEngine.ParamEncrypt(item.Id, true);
                const ClientId = cryptoEngine.ParamEncrypt(item.ClientId, true);
                const AssociateId = cryptoEngine.ParamEncrypt(item.AssociateId, true);
                const GenderId = cryptoEngine.ParamEncrypt(item.GenderId, true);
                const CountryId = cryptoEngine.ParamEncrypt(item.CountryId, true);
                const StateId = cryptoEngine.ParamEncrypt(item.StateId, true);
                const EmployeeId = cryptoEngine.ParamEncrypt(item.EmployeeId, true);
                const AssociateData = 'Associate Code: ' + process.env.BSE_MEMBER_ID + '' + item.AssociateCode + '<br>Associate ARN: ARN-' + item.ARN + '<br>Associate EUIN: ' + ((item.EUIN != '') ? 'E' + item.EUIN : '');

                return { ...item, Id, ClientId, AssociateId, GenderId, CountryId, StateId, EmployeeId, AssociateData };
            });
        }

        var data = [];

        data = dataList;

        if (req.User.user_role == 'Employee') {
            data = dataList.filter(x => x.EmployeeId.toLowerCase() == req.User.employee_id.toLowerCase());
        }

        res.status(200).send({ Status: true, Message: "", Data: data });
    }
    catch (err) {
        console.log(err);
        res.status(500).send(errorMessage);
    }
};

exports.GetLeadAccountList = async (req, res) => {
    const UserId = cryptoEngine.ParamDecrypt(req.User.user_id, true);
    var errorMessage = 'Error while fetching client account list...';
    try {
        var dataList = [];

        const readRequest = req.app.locals.db.request();
        readRequest.input("AppUserId", UserId);
        const readResult = await readRequest.execute("GetLeadsAccount");
        if (readResult.recordset.length > 0) {
            dataList = readResult.recordset;
        }

        var data = [];
        if (dataList.length > 0) {
            for (let i = 0; i < dataList.length; i++) {
                let dataItem = {
                    Id: cryptoEngine.ParamEncrypt(dataList[i].Id, true),
                    ClientId: cryptoEngine.ParamEncrypt(dataList[i].ClientId, true),
                    LeadDate: dataList[i].LeadDate,
                    AssociateId: cryptoEngine.ParamEncrypt(dataList[i].AssociateId, true),
                    FirstName: dataList[i].FirstName,
                    LastName: dataList[i].LastName,
                    GenderId: cryptoEngine.ParamEncrypt(dataList[i].GenderId, true),
                    MobileNumber: dataList[i].MobileNumber,
                    Email: dataList[i].Email,
                    CountryId: cryptoEngine.ParamEncrypt(dataList[i].CountryId, true),
                    Address1: dataList[i].Address1,
                    Address2: dataList[i].Address2,
                    Address3: dataList[i].Address3,
                    City: dataList[i].City,
                    StateId: cryptoEngine.ParamEncrypt(dataList[i].StateId, true),
                    PinCode: dataList[i].PinCode,
                    AssociateName: dataList[i].AssociateName,
                    FamilyName: dataList[i].FamilyName
                };
                data.push(dataItem)
            }
        }
        res.status(200).send({ Status: true, Message: "", Data: data });
    }
    catch (err) {
        console.log(err);
        res.status(500).send(errorMessage);
    }
};

exports.GetLeadById = async (req, res) => {
    const Id = req.params.Id;

    try {
        var dataItem;

        const readRequest = req.app.locals.db.request();
        readRequest.input("Id", cryptoEngine.ParamDecrypt(Id, true));
        const readResult = await readRequest.execute("GetLeadById");
        if (readResult.recordset.length > 0) {
            dataItem = readResult.recordset[0];
        }

        var data;
        if (dataItem != null) {
            data = {
                Id: cryptoEngine.ParamEncrypt(dataItem.Id, true),
                LeadDate: dataItem.LeadDate,
                AssociateId: cryptoEngine.ParamEncrypt(dataItem.AssociateId, true),
                EmployeeId: cryptoEngine.ParamEncrypt(dataItem.EmployeeId, true),
                FirstName: dataItem.FirstName,
                LastName: dataItem.LastName,
                GenderId: cryptoEngine.ParamEncrypt(dataItem.GenderId, true),
                MobileNumber: dataItem.MobileNumber,
                Email: dataItem.Email,
                CountryId: cryptoEngine.ParamEncrypt(dataItem.CountryId, true),
                Address1: dataItem.Address1,
                Address2: dataItem.Address2,
                Address3: dataItem.Address3,
                City: dataItem.City,
                StateId: cryptoEngine.ParamEncrypt(dataItem.StateId, true),
                PinCode: dataItem.PinCode,

            };
        }
        res.status(200).send({ Status: (data != null), Message: "", Data: data });
    }
    catch (err) {
        console.log(err);
        res.status(500).send(errorMessage);
    }
};

exports.SaveLead = async (req, res) => {
    var { Id, LeadDate, AssociateId, EmployeeId, FirstName, LastName, GenderId, MobileNumber, Email, CountryId, Address1, Address2, Address3, City, StateId, PinCode } = req.body;

    var errorMessage = "Error while saving lead data...";

    // let TransactionMode = (cryptoEngine.ParamDecrypt(Id, true) == 0) ? 'Create' : 'Edit';

    const transaction = req.app.locals.db.transaction();
    try {
        await transaction.begin();

        if (cryptoEngine.ParamDecrypt(Id, true) == 0) {
            const request = transaction.request();
            request.output("Id", msSql.BigInt)
                .input("LeadDate", LeadDate)
                .input("AssociateId", cryptoEngine.ParamDecrypt(AssociateId, true))
                .input("FirstName", FirstName)
                .input("LastName", LastName)
                .input("GenderId", cryptoEngine.ParamDecrypt(GenderId, true))
                .input("MobileNumber", MobileNumber)
                .input("Email", Email)
                .input("CountryId", cryptoEngine.ParamDecrypt(CountryId, true))
                .input("Address1", Address1)
                .input("Address2", Address2)
                .input("Address3", Address3)
                .input("City", City)
                .input("StateId", cryptoEngine.ParamDecrypt(StateId, true))
                .input("PinCode", PinCode);

            const result = await request.execute("InsertLead");
            Id = cryptoEngine.ParamEncrypt(result.output.Id, true);

        }
        else {
            const request = transaction.request();
            request.input("Id", cryptoEngine.ParamDecrypt(Id, true))
                .input("AssociateId", cryptoEngine.ParamDecrypt(AssociateId, true))
                .input("FirstName", FirstName)
                .input("LastName", LastName)
                .input("GenderId", cryptoEngine.ParamDecrypt(GenderId, true))
                .input("MobileNumber", MobileNumber)
                .input("Email", Email)
                .input("CountryId", cryptoEngine.ParamDecrypt(CountryId, true))
                .input("Address1", Address1)
                .input("Address2", Address2)
                .input("Address3", Address3)
                .input("City", City)
                .input("StateId", cryptoEngine.ParamDecrypt(StateId, true))
                .input("PinCode", PinCode)
            const result = await request.execute("UpdateLead");
        }

        if (cryptoEngine.ParamDecrypt(EmployeeId, true) != 0) {
            const leadAssociateEmployeeDetailsRequest = transaction.request();
            leadAssociateEmployeeDetailsRequest.input("LeadId", cryptoEngine.ParamDecrypt(Id, true))
            leadAssociateEmployeeDetailsRequest.input("EmployeeId", cryptoEngine.ParamDecrypt(EmployeeId, true))
            const LeadAssociateEmployeeDetailsResult = await leadAssociateEmployeeDetailsRequest.execute("InsertLeadAssociateEmployee");
        }
        await transaction.commit();

        // let activityData = {
        //     Id: '414E2B5048745659672B513D',
        //     TransactionId: Id,
        //     TransactionType: 'Associate',
        //     Status: TransactionMode,
        //     Description: ''
        // };

        // var activityId = await activityLogController.CreateActivityLog(req, res, activityData);
        res.status(200).send({ Status: true, Message: "Lead Saved Successfully.", Data: { Id: Id } });
    }
    catch (err) {
        console.log(err);
        try {
            await transaction.rollback();
        } catch (sqlerr) {
            console.log(sqlerr);
        }

        if (err.message.includes("UK_")) { errorMessage = "Duplicate record. Record already exists."; }

        res.status(500).send(errorMessage);
    }
};

exports.DeleteLead = async (req, res) => {
    var { Id } = req.body;

    var errorMessage = "Error while deleting lead data...";

    // let TransactionMode = 'Delete';

    const transaction = req.app.locals.db.transaction();

    try {
        await transaction.begin();

        const request = transaction.request();

        request.input("Id", cryptoEngine.ParamDecrypt(Id, true))
        const result = await request.execute("DeleteLead");
        await transaction.commit();

        // let activityData = {
        //     Id: '414E2B5048745659672B513D',
        //     TransactionId: Id,
        //     TransactionType: 'Associate',
        //     Status: TransactionMode,
        //     Description: ''
        // };

        // var activityId = await activityLogController.CreateActivityLog(req, res, activityData);

        res.status(200).send({ Status: true, Message: "Lead Deleted Successfully.", Data: {} });
    }
    catch (err) {
        console.log(err);
        try {
            await transaction.rollback();
        } catch (sqlerr) {
            console.log(sqlerr);
        }

        if (err.message.includes("FK_")) { errorMessage = "Reference exists. Cannot delete record."; }

        // console.log(errorMessage);

        res.status(500).send(errorMessage);
    }
};

// ---------------------------------------------------------------------------
// SERVER-SIDE PAGED ENDPOINTS for Leads / Introduction / Comprehensive tabs
//
// Strategy:
//   - Original SPs (GetLeads / GetLeadsIntroduction / GetLeadsComprehensive) return
//     the entire result set in one call. Changing the SPs on live SQL during
//     business hours is risky, so we keep them and cache the raw recordset per
//     (user_id, sp) for a short TTL. Each paged request serves a slice from
//     the cache: filter (role/search) -> sort -> paginate -> encrypt only the
//     slice (ParamEncrypt is the hot path when millions of rows are in play).
//   - Non-breaking: old endpoints (/leadlist, /leadintroductionlist,
//     /leadcomprehensivelist) are untouched. New paged ones live next to them
//     and the Angular UI can migrate independently.
// ---------------------------------------------------------------------------

const LEAD_CACHE_TTL_MS = 60 * 1000; // 60s per-user cache
const leadCache = new Map(); // key: `${userId}:${spKey}` -> { at, rows }

function cacheKey(userId, spKey) { return userId + ":" + spKey; }

async function fetchLeadRows(req, spName, cacheName, userId) {
    const k = cacheKey(userId, cacheName);
    const hit = leadCache.get(k);
    const now = Date.now();
    if (hit && (now - hit.at) < LEAD_CACHE_TTL_MS) {
        return hit.rows;
    }
    const readRequest = req.app.locals.db.request();
    readRequest.input("AppUserId", userId);
    const readResult = await readRequest.execute(spName);
    const rows = readResult.recordset || [];
    leadCache.set(k, { at: now, rows });
    return rows;
}

function sliceAndEncryptLeadRows(rows, req, page, pageSize, search, sortBy, sortDir) {
    // Role filter (employee sees only their own)
    let filtered = rows;
    if (req.User && req.User.user_role === 'Employee' && req.User.employee_id) {
        const empId = String(req.User.employee_id).toLowerCase();
        filtered = filtered.filter((r) => {
            // EmployeeId in the SP output is the raw int, but after old mapping it was encrypted.
            // We encrypt on demand below, so compare raw int -> encrypted equivalent.
            try {
                const encEmp = cryptoEngine.ParamEncrypt(r.EmployeeId, true);
                return encEmp && encEmp.toLowerCase() === empId;
            } catch (e) { return false; }
        });
    }
    // Search (case-insensitive, matches name / associate / city / family / date)
    if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter((r) => {
            if (r.FirstName && r.FirstName.toLowerCase().includes(q)) return true;
            if (r.LastName && r.LastName.toLowerCase().includes(q)) return true;
            if (r.FamilyName && r.FamilyName.toLowerCase().includes(q)) return true;
            if (r.AssociateName && r.AssociateName.toLowerCase().includes(q)) return true;
            if (r.City && r.City.toLowerCase().includes(q)) return true;
            // Date search in DD-MM-YYYY (matches the UI display format).
            if (r.LeadDate) {
                try {
                    const d = new Date(r.LeadDate);
                    if (!isNaN(d.getTime())) {
                        const dd = String(d.getDate()).padStart(2, '0');
                        const mm = String(d.getMonth() + 1).padStart(2, '0');
                        const yyyy = d.getFullYear();
                        const dateStr = `${dd}-${mm}-${yyyy}`;
                        if (dateStr.indexOf(q) !== -1) return true;
                    }
                } catch (e) { /* ignore */ }
            }
            return false;
        });
    }
    // Sort
    const dir = sortDir === 'desc' ? -1 : 1;
    const key = sortBy || 'LeadDate';
    filtered = filtered.slice().sort((a, b) => {
        const av = a[key]; const bv = b[key];
        if (av == null && bv == null) return 0;
        if (av == null) return 1 * dir;
        if (bv == null) return -1 * dir;
        if (av < bv) return -1 * dir;
        if (av > bv) return 1 * dir;
        return 0;
    });

    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);

    const data = slice.map((item) => {
        const Id = cryptoEngine.ParamEncrypt(item.Id, true);
        const ClientId = cryptoEngine.ParamEncrypt(item.ClientId, true);
        const AssociateId = cryptoEngine.ParamEncrypt(item.AssociateId, true);
        const GenderId = cryptoEngine.ParamEncrypt(item.GenderId, true);
        const CountryId = cryptoEngine.ParamEncrypt(item.CountryId, true);
        const StateId = cryptoEngine.ParamEncrypt(item.StateId, true);
        const EmployeeId = cryptoEngine.ParamEncrypt(item.EmployeeId, true);
        const AssociateData = 'Associate Code: ' + process.env.BSE_MEMBER_ID + '' + item.AssociateCode + '<br>Associate ARN: ARN-' + item.ARN + '<br>Associate EUIN: ' + ((item.EUIN != '') ? 'E' + item.EUIN : '');
        return { ...item, Id, ClientId, AssociateId, GenderId, CountryId, StateId, EmployeeId, AssociateData };
    });

    return { data, total };
}

function parsePagingParams(req) {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(req.query.pageSize, 10) || 10));
    const search = (req.query.search || '').toString().slice(0, 200);
    const sortBy = (req.query.sortBy || '').toString().slice(0, 40);
    const sortDir = (req.query.sortDir === 'desc') ? 'desc' : 'asc';
    return { page, pageSize, search, sortBy, sortDir };
}

exports.GetLeadListPaged = async (req, res) => {
    const UserId = cryptoEngine.ParamDecrypt(req.User.user_id, true);
    const { page, pageSize, search, sortBy, sortDir } = parsePagingParams(req);
    try {
        const rows = await fetchLeadRows(req, "GetLeads", "GetLeads", UserId);
        const { data, total } = sliceAndEncryptLeadRows(rows, req, page, pageSize, search, sortBy || 'LeadDate', sortDir);
        res.status(200).send({ Status: true, Message: "", Data: data, Page: page, PageSize: pageSize, TotalCount: total });
    } catch (err) {
        console.log("[GetLeadListPaged]", err && err.message ? err.message : err);
        res.status(500).send('Error while fetching lead list...');
    }
};

exports.GetLeadIntroductionListPaged = async (req, res) => {
    const UserId = cryptoEngine.ParamDecrypt(req.User.user_id, true);
    const { page, pageSize, search, sortBy, sortDir } = parsePagingParams(req);
    try {
        const rows = await fetchLeadRows(req, "GetLeadsIntroduction", "GetLeadsIntroduction", UserId);
        const { data, total } = sliceAndEncryptLeadRows(rows, req, page, pageSize, search, sortBy || 'LeadDate', sortDir);
        res.status(200).send({ Status: true, Message: "", Data: data, Page: page, PageSize: pageSize, TotalCount: total });
    } catch (err) {
        console.log("[GetLeadIntroductionListPaged]", err && err.message ? err.message : err);
        res.status(500).send('Error while fetching client introduction list...');
    }
};

exports.GetLeadComprehensiveListPaged = async (req, res) => {
    const UserId = cryptoEngine.ParamDecrypt(req.User.user_id, true);
    const { page, pageSize, search, sortBy, sortDir } = parsePagingParams(req);
    try {
        const rows = await fetchLeadRows(req, "GetLeadsComprehensive", "GetLeadsComprehensive", UserId);
        const { data, total } = sliceAndEncryptLeadRows(rows, req, page, pageSize, search, sortBy || 'LeadDate', sortDir);
        res.status(200).send({ Status: true, Message: "", Data: data, Page: page, PageSize: pageSize, TotalCount: total });
    } catch (err) {
        console.log("[GetLeadComprehensiveListPaged]", err && err.message ? err.message : err);
        res.status(500).send('Error while fetching comprehensive client list...');
    }
};
