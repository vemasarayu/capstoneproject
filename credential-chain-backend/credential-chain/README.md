# credential-chain — core lifecycle (Phases 2–5)

Issue → hash → sign → soulbound token on-chain → verify → revoke.

## Run

```bash
npm install
npm test                     # contract tests
npx hardhat node             # terminal 1 (local chain)
npm run deploy               # terminal 2 (writes deployment.json)
npm start                    # terminal 2 (API on :4000)
```

## Demo

```bash
# Issue (holderAddress = Hardhat account #2)
curl -X POST localhost:4000/api/credentials -H "Content-Type: application/json" -d '{
  "studentId":"STU001","studentName":"Asha Rao","degree":"Bachelor of Technology",
  "program":"Computer Science and Engineering","academicYear":"2026","grade":"A",
  "holderAddress":"0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"}'

curl localhost:4000/api/verify/AC-2026-000001                        # VALID
curl -X POST localhost:4000/api/credentials/AC-2026-000001/revoke
curl localhost:4000/api/verify/AC-2026-000001                        # REVOKED
```

Tamper test: edit a field of the credential inside `data.json`, restart, verify → `Credential hash mismatch`.

## Design notes

- On-chain: credential ID, token ID, hash, issuer, holder, status, timestamps. No personal data.
- Off-chain (`data.json`): full credential + signature. Replace with PostgreSQL/Prisma.
- Signature: ECDSA (secp256k1) over the SHA-256 credential hash; issuer DID is `did:ethr:<address>`.
- Soulbound: the contract has no working transfer; `transferFrom` always reverts.
- Dev key in `server.js` is Hardhat's public test key — override with `ISSUER_KEY`.
