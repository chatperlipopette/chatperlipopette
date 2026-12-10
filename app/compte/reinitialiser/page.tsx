"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

export default function ReinitialiserMotDePassePage() {
  const [accessToken, setAccessToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (params.get("type") === "recovery") {
      setAccessToken(params.get("access_token") || "");
    }
    const queryError = params.get("error_description");
    if (queryError) setError("Ce lien de réinitialisation n'est plus valide. Demandez un nouvel e-mail.");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!accessToken) {
      setError("Le lien est invalide ou a expiré. Demandez un nouvel e-mail de réinitialisation.");
      return;
    }
    if (password.length < 8) {
      setError("Le nouveau mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (password !== confirmation) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/compte/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_password", accessToken, newPassword: password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible de modifier le mot de passe.");
      setMessage(data.message || "Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.");
      setPassword("");
      setConfirmation("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-12 sm:px-8">
      <section className="rounded-3xl border border-[#E8D9B6] bg-white p-6 shadow-sm sm:p-8">
        <p className="font-bold uppercase tracking-[.2em] text-[#8A6500]">Chat’Perlipopette</p>
        <h1 className="mt-3 text-3xl font-black text-[#24211B]">Choisir un nouveau mot de passe</h1>
        <p className="mt-3 text-gray-600">Saisissez votre nouveau mot de passe pour retrouver votre espace joueur.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="new-password" className="mb-1 block font-semibold">Nouveau mot de passe</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)} className="w-full rounded-xl border border-gray-300 bg-white p-3 outline-none focus:border-[#D9A900]" placeholder="8 caractères minimum" />
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-1 block font-semibold">Confirmer le mot de passe</label>
            <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={e => setConfirmation(e.target.value)} className="w-full rounded-xl border border-gray-300 bg-white p-3 outline-none focus:border-[#D9A900]" placeholder="Saisissez-le une seconde fois" />
          </div>
          <button disabled={busy || !accessToken} className="w-full rounded-xl bg-[#E8B223] px-5 py-3 font-black text-[#24211B] transition hover:bg-[#F7D96C] disabled:opacity-50">{busy ? "Veuillez patienter…" : "Enregistrer mon nouveau mot de passe"}</button>
        </form>
        {message && <p role="status" className="mt-4 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">{message}</p>}
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <Link href="/compte" className="mt-5 inline-block text-sm font-bold text-[#8A6500] underline underline-offset-4">Retour à mon compte joueur</Link>
      </section>
    </main>
  );
}
