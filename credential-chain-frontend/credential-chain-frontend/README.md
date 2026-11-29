# credential-chain-frontend

React + Vite + Tailwind UI with three portals: University, Student Wallet, Verifier.

## Run

1. Start the backend first (see the backend zip's README): `npx hardhat node`, `npm run deploy`, `npm start`.
2. In this folder:

```bash
npm install
npm run dev
```

3. Open http://localhost:5173

## Demo flow

1. **University** tab: click "Issue Credential" (form is pre-filled).
2. **Verifier** tab: verify `AC-2026-000001` → VALID.
3. **University** tab: click Revoke on that row.
4. **Verifier** tab: verify again → REVOKED.

## Student Wallet (MetaMask)

The pre-filled holder is Hardhat account #2. To see it in the Student tab:
- MetaMask → Add network → RPC `http://127.0.0.1:8545`, Chain ID `31337`.
- Import account: private key `0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a` (public Hardhat test key — never use on a real network).
- Click "Connect MetaMask" in the Student tab.

## Config

Backend URL defaults to `http://localhost:4000`. Override with a `.env` file: `VITE_API_URL=http://your-host:4000`.
