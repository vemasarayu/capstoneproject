const crypto = require("crypto");

/** Deterministic JSON: object keys sorted recursively. */
function canonicalize(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** SHA-256 of canonical JSON, returned as 0x-prefixed bytes32. */
function hashCredential(credential) {
  return "0x" + crypto.createHash("sha256").update(canonicalize(credential)).digest("hex");
}

module.exports = { canonicalize, hashCredential };
