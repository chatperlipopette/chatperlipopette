"use client";

import { useState } from "react";

type Props = { email: string; onVerified: (email: string) => void; verified: boolean };

export default function ReservationEmailVerification({ email, onVerified, verified }: Props) {
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function sendCode() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/reservation/email-verification", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", email }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Envoi impossible.");
      setSent(true); setMessage(data.message || "Code envoyé.");
    } catch (e) { setError(e instanceof Error ? e.message : "Envoi impossible."); }
    finally { setBusy(false); }
  }

  async function verifyCode() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/reservation/email-verification", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", email, code }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Code invalide.");
      onVerified(email.trim().toLowerCase()); setMessage(data.message || "Adresse vérifiée.");
    } catch (e) { setError(e instanceof Error ? e.message : "Vérification impossible."); }
    finally { setBusy(false); }
  }

  return (
    <div className="mt-3 rounded-xl border border-[#EADCB9] bg-[#FFFDF7] p-4">
      {verified ? <p className="font-semibold text-green-700">✓ Adresse e-mail vérifiée</p> : <>
        <p className="text-sm text-gray-700">Pour sécuriser ta réservation, vérifie cette adresse e-mail avant de continuer.</p>
        {!sent ? <button type="button" onClick={sendCode} disabled={busy || !email.trim()} className="mt-3 rounded-lg bg-[#E8B223] px-4 py-2 font-bold disabled:opacity-50">{busy ? "Envoi…" : "Recevoir mon code par e-mail"}</button> : <>
          <label className="mt-3 block text-sm font-semibold">Code à 6 chiffres
            <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="mt-1 w-full rounded-lg border p-3 tracking-[0.3em]" placeholder="000000" />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={verifyCode} disabled={busy || code.length !== 6} className="rounded-lg bg-[#24211B] px-4 py-2 font-bold text-white disabled:opacity-50">{busy ? "Vérification…" : "Valider le code"}</button>
            <button type="button" onClick={sendCode} disabled={busy} className="rounded-lg border px-4 py-2 font-semibold">Renvoyer le code</button>
          </div>
        </>}
      </>}
      {message && <p className="mt-2 text-sm font-semibold text-green-700">{message}</p>}
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}
