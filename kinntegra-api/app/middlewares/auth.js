const jwt = require("jsonwebtoken");

// SEC-004: pin algorithm allowlist (prevents alg=none / alg-confusion attacks).
const VERIFY_OPTS = { algorithms: ["HS256"] };

const verifyToken = (req, res, next) => {
    const token = req.body.token || req.query.token || req.headers["x-access-token"];

    if(!token)
    {
        return res.status(403).send("Invalid request...");
    }

    try
    {
        const decoded = jwt.verify(token, process.env.TOKEN_KEY, VERIFY_OPTS);
        req.User = decoded;
    }
    catch(err){
        if (err && err.name === "TokenExpiredError") {
            return res.status(401).send("Session expired...");
        }
        return res.status(401).send("Invalid session...");
    }

    return next();
};

module.exports = verifyToken;
