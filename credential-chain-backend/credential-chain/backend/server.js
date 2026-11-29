const fs = require("fs");
const express = require("express");
const cors = require("cors");
const { ethers } = require("ethers");
const { hashCredential } = require("./hashing");

const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8545";
// Hardhat dev account #1 (public test key) - NEVER use on a real network.
const ISSUER_KEY = process.env.ISSUER_KEY ||
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const INSTITUTION = process.env.INSTITUTION || "ABC University";

const { address: CONTRACT } = JSON.parse(fs.readFileSync("deployment.json", "utf8"));
const ABI = [
  "function issueCredential(string,bytes32,address) returns (uint256)",
  "function revokeCredential(string)",
  "function isIssuer(address) view returns (bool)",
  "function getCredential(string) view returns (tuple(uint256 tokenId,bytes32 hash,address issuer,address holder,uint8 status,uint64 issuedAt,uint64 revokedAt))",
];

const provider = new ethers.JsonRpcProvider(RPC_URL);
const wallet = new ethers.Wallet(ISSUER_KEY, provider);
const registry = new ethers.Contract(CONTRACT, ABI, wallet);
const issuerDid = `did:ethr:${wallet.address}`;

// Off-chain store (swap for PostgreSQL/Prisma later). Holds the full credential + signature.
const DB_FILE = "data.json";
const db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, "utf8")) : { counter: 0, creds: {} };
const save = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));

const app = express();
app.use(cors(), express.json());

const REQUIRED = ["studentId", "studentName", "degree", "program", "academicYear", "grade", "holderAddress"];

// ISSUE: build VC -> canonical hash -> sign -> anchor on-chain
app.post("/api/credentials", async (req, res) => {
  try {
    const missing = REQUIRED.filter((f) => !req.body[f]);
    if (missing.length) return res.status(400).json({ error: `Missing: ${missing.join(", ")}` });
    if (!ethers.isAddress(req.body.holderAddress)) return res.status(400).json({ error: "Invalid holderAddress" });

    const b = req.body;
    const credentialId = `AC-${b.academicYear}-${String(++db.counter).padStart(6, "0")}`;
    const credential = {
      type: ["VerifiableCredential", "AcademicCredential"],
      credentialId,
      issuer: { did: issuerDid, address: wallet.address },
      holder: { did: `did:ethr:${b.holderAddress}`, address: b.holderAddress },
      credentialSubject: {
        studentId: b.studentId, studentName: b.studentName, degree: b.degree,
        program: b.program, institution: b.institution || INSTITUTION,
        academicYear: b.academicYear, grade: b.grade,
      },
      issuanceDate: new Date().toISOString().slice(0, 10),
    };

    const hash = hashCredential(credential);
    const signature = await wallet.signMessage(hash); // ECDSA over the hash
    const tx = await registry.issueCredential(credentialId, hash, b.holderAddress);
    const receipt = await tx.wait();
    const onchain = await registry.getCredential(credentialId);

    db.creds[credentialId] = {
      credential, hash, signature,
      tokenId: onchain.tokenId.toString(), txHash: receipt.hash, gasUsed: receipt.gasUsed.toString(),
    };
    save();
    res.status(201).json({ credentialId, tokenId: onchain.tokenId.toString(), hash, txHash: receipt.hash, gasUsed: receipt.gasUsed.toString() });
  } catch (e) {
    db.counter = Math.max(0, db.counter - 1);
    res.status(500).json({ error: e.shortMessage || e.message });
  }
});

// REVOKE
app.post("/api/credentials/:id/revoke", async (req, res) => {
  try {
    const tx = await registry.revokeCredential(req.params.id);
    const receipt = await tx.wait();
    res.json({ credentialId: req.params.id, status: "REVOKED", txHash: receipt.hash });
  } catch (e) {
    res.status(400).json({ error: e.reason || e.shortMessage || e.message });
  }
});

// VERIFY: recompute hash, compare with chain, check signature, issuer, status
app.get("/api/verify/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const rec = db.creds[id];
    if (!rec) return res.status(404).json({ result: "INVALID", reason: "Credential not found" });

    const chain = await registry.getCredential(id);
    if (Number(chain.status) === 0) return res.json({ result: "INVALID", reason: "Not anchored on-chain" });

    const recomputed = hashCredential(rec.credential);
    let signer = null;
    try { signer = ethers.verifyMessage(recomputed, rec.signature); } catch {}

    const checks = {
      hashMatch: recomputed === chain.hash,
      signatureValid: !!signer && signer.toLowerCase() === chain.issuer.toLowerCase(),
      issuerAuthorised: await registry.isIssuer(chain.issuer),
      holderMatch: rec.credential.holder.address.toLowerCase() === chain.holder.toLowerCase(),
      tokenValid: chain.tokenId.toString() === rec.tokenId,
    };

    let result = "VALID", reason;
    if (Number(chain.status) === 2) { result = "REVOKED"; reason = "Credential was revoked by issuer"; }
    else if (!checks.hashMatch) { result = "INVALID"; reason = "Credential hash mismatch"; }
    else if (Object.values(checks).some((v) => !v)) {
      result = "INVALID"; reason = `Failed: ${Object.keys(checks).filter((k) => !checks[k]).join(", ")}`;
    }

    res.json({ result, reason, credentialId: id, tokenId: chain.tokenId.toString(), checks });
  } catch (e) {
    res.status(500).json({ error: e.shortMessage || e.message });
  }
});

// LIST (issuer dashboard) or ?holder=0x... (student wallet). Status is read live from the chain.
app.get("/api/credentials", async (req, res) => {
  try {
    const names = ["NONE", "ACTIVE", "REVOKED"];
    const rows = await Promise.all(Object.keys(db.creds).map(async (id) => {
      const r = db.creds[id], s = r.credential.credentialSubject;
      const c = await registry.getCredential(id);
      return { credentialId: id, tokenId: r.tokenId, txHash: r.txHash, studentName: s.studentName,
        degree: s.degree, program: s.program, institution: s.institution, academicYear: s.academicYear,
        holder: r.credential.holder.address, status: names[Number(c.status)] };
    }));
    const h = req.query.holder?.toLowerCase();
    res.json(h ? rows.filter((x) => x.holder.toLowerCase() === h) : rows);
  } catch (e) {
    res.status(500).json({ error: e.shortMessage || e.message });
  }
});

// Full credential (holder presenting the whole thing)
app.get("/api/credentials/:id", (req, res) => {
  const rec = db.creds[req.params.id];
  rec ? res.json(rec) : res.status(404).json({ error: "Not found" });
});

app.listen(4000, () => console.log(`API on :4000 | registry ${CONTRACT} | issuer ${issuerDid}`));
