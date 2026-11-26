// Round to 2 decimals, avoiding float drift (e.g. 1.005).
exports.round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
