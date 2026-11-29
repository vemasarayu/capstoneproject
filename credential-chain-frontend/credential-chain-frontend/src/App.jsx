import { useState, useEffect, useCallback } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

async function call(path, opts) {
  const r = await fetch(API + path, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.result) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}
const post = (p, body) =>
  call(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

const COLORS = {
  VALID: "bg-green-100 text-green-800", ACTIVE: "bg-green-100 text-green-800",
  REVOKED: "bg-amber-100 text-amber-800", INVALID: "bg-red-100 text-red-800",
};
const Badge = ({ v }) => <span className={`px-2 py-0.5 rounded text-xs font-semibold ${COLORS[v] || "bg-slate-100"}`}>{v}</span>;
const Card = ({ title, children }) => (
  <section className="bg-white rounded-lg shadow-sm border border-slate-200 p-5 mb-6">
    {title && <h2 className="font-semibold text-lg mb-3">{title}</h2>}
    {children}
  </section>
);
const Err = ({ msg }) => msg ? <p className="text-red-600 text-sm mt-2">{msg}</p> : null;
const inputCls = "border border-slate-300 rounded px-3 py-2 w-full text-sm";
const btnCls = "bg-indigo-600 hover:bg-indigo-700 text-white rounded px-4 py-2 text-sm font-medium disabled:opacity-50";

/* ---------- University (Issuer) ---------- */
const FIELDS = [
  ["studentId", "Student ID"], ["studentName", "Student Name"], ["degree", "Degree"],
  ["program", "Program"], ["academicYear", "Academic Year"], ["grade", "Grade / Result"],
  ["holderAddress", "Student Wallet Address"],
];
const DEMO = {
  studentId: "STU001", studentName: "Asha Rao", degree: "Bachelor of Technology",
  program: "Computer Science and Engineering", academicYear: "2026", grade: "A",
  holderAddress: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
};

function Issuer() {
  const [form, setForm] = useState(DEMO);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => call("/api/credentials").then(setRows).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const issue = async () => {
    setBusy(true); setErr(""); setOut(null);
    try { setOut(await post("/api/credentials", form)); await load(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const revoke = async (id) => {
    if (!confirm(`Revoke ${id}? This is recorded on-chain.`)) return;
    try { await post(`/api/credentials/${id}/revoke`); await load(); } catch (e) { setErr(e.message); }
  };

  return (
    <>
      <Card title="Issue Credential">
        <div className="grid sm:grid-cols-2 gap-3">
          {FIELDS.map(([k, label]) => (
            <label key={k} className="text-sm">
              {label}
              <input className={inputCls} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            </label>
          ))}
        </div>
        <button className={`${btnCls} mt-4`} disabled={busy} onClick={issue}>{busy ? "Issuing on-chain..." : "Issue Credential"}</button>
        <Err msg={err} />
        {out && (
          <div className="mt-4 text-sm bg-green-50 border border-green-200 rounded p-3 break-all">
            <b>Issued {out.credentialId}</b> · Token #{out.tokenId} · Gas {out.gasUsed}<br />
            Hash: {out.hash}<br />Tx: {out.txHash}
          </div>
        )}
      </Card>
      <Card title="Issued Credentials">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-1">ID</th><th>Token</th><th>Student</th><th>Degree</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.credentialId} className="border-t">
                  <td className="py-2 font-mono">{r.credentialId}</td><td>#{r.tokenId}</td>
                  <td>{r.studentName}</td><td>{r.degree}</td><td><Badge v={r.status} /></td>
                  <td>{r.status === "ACTIVE" && <button className="text-red-600 hover:underline" onClick={() => revoke(r.credentialId)}>Revoke</button>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan="6" className="py-3 text-slate-400">No credentials issued yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

/* ---------- Student Wallet (Holder) ---------- */
function Student() {
  const [account, setAccount] = useState("");
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState("");

  const load = (addr) => call(`/api/credentials?holder=${addr}`).then(setRows).catch((e) => setErr(e.message));
  const connect = async () => {
    setErr("");
    if (!window.ethereum) return setErr("MetaMask not found. Install the MetaMask extension.");
    try {
      const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
      setAccount(addr); load(addr);
    } catch (e) { setErr(e.message); }
  };

  return (
    <Card title="My Credentials (Student Wallet)">
      {!account ? <button className={btnCls} onClick={connect}>Connect MetaMask</button> : (
        <p className="text-sm mb-3">Wallet: <span className="font-mono">{account}</span><br />
          DID: <span className="font-mono">did:ethr:{account}</span></p>
      )}
      <Err msg={err} />
      <div className="grid gap-3 mt-3">
        {rows.map((r) => (
          <div key={r.credentialId} className="border rounded p-4">
            <div className="flex justify-between"><b>{r.degree}</b><Badge v={r.status} /></div>
            <p className="text-sm text-slate-600">{r.program} · {r.institution} · {r.academicYear}</p>
            <p className="text-sm mt-1">Credential ID: <span className="font-mono">{r.credentialId}</span> · Token #{r.tokenId}</p>
            <p className="text-xs text-slate-400 break-all">Tx: {r.txHash}</p>
          </div>
        ))}
        {account && !rows.length && <p className="text-slate-400 text-sm">No credentials found for this wallet.</p>}
      </div>
    </Card>
  );
}

/* ---------- Employer (Verifier) ---------- */
function Verifier() {
  const [id, setId] = useState("AC-2026-000001");
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const verify = async () => {
    setBusy(true); setErr(""); setRes(null);
    try { setRes(await call(`/api/verify/${encodeURIComponent(id.trim())}`)); } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <Card title="Verify Credential">
      <div className="flex gap-2">
        <input className={inputCls} value={id} onChange={(e) => setId(e.target.value)} placeholder="AC-2026-000001" />
        <button className={btnCls} disabled={busy} onClick={verify}>{busy ? "..." : "Verify"}</button>
      </div>
      <Err msg={err} />
      {res && (
        <div className="mt-4 border rounded p-4">
          <div className="flex items-center gap-3 text-lg font-semibold">
            {res.result === "VALID" ? "✓" : res.result === "REVOKED" ? "⚠" : "✗"} <Badge v={res.result} />
          </div>
          {res.reason && <p className="text-sm mt-1">Reason: {res.reason}</p>}
          {res.tokenId && <p className="text-sm mt-1">Token ID: #{res.tokenId}</p>}
          {res.checks && (
            <ul className="mt-3 text-sm grid sm:grid-cols-2 gap-1">
              {Object.entries(res.checks).map(([k, v]) => (
                <li key={k}>{v ? "✅" : "❌"} {k}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

/* ---------- Shell ---------- */
const TABS = [["issuer", "University", Issuer], ["student", "Student Wallet", Student], ["verifier", "Verifier", Verifier]];

export default function App() {
  const [tab, setTab] = useState("issuer");
  const Page = TABS.find((t) => t[0] === tab)[2];
  return (
    <div className="max-w-4xl mx-auto p-4">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Credential Chain</h1>
        <p className="text-sm text-slate-500">Tokenized, privacy-preserving academic credential verification</p>
        <nav className="flex gap-2 mt-4">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`px-4 py-2 rounded text-sm font-medium ${tab === k ? "bg-indigo-600 text-white" : "bg-white border"}`}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <Page />
    </div>
  );
}
