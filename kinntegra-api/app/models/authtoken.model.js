const jwt = require("jsonwebtoken");

// SEC-004: fail-fast if TOKEN_KEY is missing/weak. Must run after dotenv.config() in index.js.
const key = process.env.TOKEN_KEY;
if (!key || typeof key !== "string" || key.length < 32) {
    console.error("[authtoken.model] FATAL: TOKEN_KEY is missing or shorter than 32 chars. Refusing to start.");
    process.exit(1);
}

const SIGN_OPTS = { algorithm: "HS256" };
const VERIFY_OPTS = { algorithms: ["HS256"] };

const AuthToken = function () { }

AuthToken.GenerateMidToken = (id, username) => {
    const token = jwt.sign(
        { user_id: id, user_name: username },
        process.env.TOKEN_KEY,
        Object.assign({ expiresIn: "1h" }, SIGN_OPTS)
    );

    return token;
};

AuthToken.GenerateToken = (id, username, userrole, associateid, employeeid, clientid) => {
    const token = jwt.sign(
        { user_id: id, user_name: username, user_role: userrole, associate_id: associateid, employee_id: employeeid, client_id: clientid },
        process.env.TOKEN_KEY,
        Object.assign({ expiresIn: "8h" }, SIGN_OPTS)
    );

    return token;
};

AuthToken.GeneratePublicToken = (id, username) => {
    const token = jwt.sign(
        { user_id: id, user_name: username },
        process.env.TOKEN_KEY,
        Object.assign({ expiresIn: "1h" }, SIGN_OPTS)
    );

    return token;
};

AuthToken.VerifyMidToken = (token) => {
    const decoded = jwt.verify(token, process.env.TOKEN_KEY, VERIFY_OPTS);
    return decoded;
};

module.exports = AuthToken;
