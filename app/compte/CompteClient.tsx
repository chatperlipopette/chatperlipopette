"use client";

import { FormEvent, useEffect, useState } from "react";

type Reservation = { game_name: string; date_debut: string; date_retour: string; status: string };
type AccountData = { user: { email: string }; reservations: Reservation[]; reservationsAvailable: boolean };

export default function CompteClient() {
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [account, setAccount] = useState<AccountData | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadAccount() {
    const response = await fetch("/api/compte/me", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setAccount(data);
  }

  useEffect(() => { void loadAccount(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/compte/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode === "forgot" ? "forgot_password" : mode, email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Une erreur est survenue.");
      if (data.connected) {
        await loadAccount();
        setMessage("Vous êtes connecté.");
      } else {
        setMessage(data.message || "Vérifiez votre boîte e-mail.");
        if (mode !== "forgot") setMode("login");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    await fetch("/api/compte/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) });
    setAccount(null); setPassword(""); setMessage("Vous êtes déconnecté."); setBusy(false);
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-12 sm:px-8">
      <div className="rounded-3xl bg-[#24211B] p-8 text-white sm:p-10">
        <p className="font-bold uppercase tracking-[.2em] text-[#F7D96C]">Chat’Perlipopette</p>
        <h1 className="mt-3 text-3xl font-black sm:text-4xl">Mon compte joueur</h1>
        <p className="mt-3 max-w-2xl text-white/75">Retrouvez vos réservations et préparez vos prochaines découvertes ludiques.</p>
      </div>

      {account ? (
        <section className="mt-8 rounded-3xl border border-[#E8D9B6] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div><p className="text-sm font-semibold text-gray-500">Connecté avec</p><p className="text-lg font-bold">{account.user.email}</p></div>
            <button onClick={logout} disabled={busy} className="rounded-xl border border-gray-300 px-4 py-2 font-bold hover:bg-gray-50 disabled:opacity-50">Se déconnecter</button>
          </div>
          <h2 className="mt-8 text-2xl font-black">Mes réservations</h2>
          {account.reservations.length ? (
            <div className="mt-4 grid gap-3">
              {account.reservations.map((item, index) => (
                <article key={`${item.game_name}-${item.date_debut}-${index}`} className="rounded-2xl border border-[#E8D9B6] bg-[#FFF8E8] p-4">
                  <h3 className="font-extrabold">{item.game_name}</h3>
                  <p className="mt-1 text-sm text-gray-700">Du {new Date(item.date_debut + "T00:00:00").toLocaleDateString("fr-FR")} au {new Date(item.date_retour + "T00:00:00").toLocaleDateString("fr-FR")}</p>
                  <p className="mt-1 text-sm font-semibold text-[#8A6500]">Statut : {item.status}</p>
                </article>
              ))}
            </div>
          ) : <p className="mt-3 text-gray-600">Aucune réservation retrouvée pour cette adresse e-mail.</p>}
          {!account.reservationsAvailable && <p className="mt-3 text-sm text-amber-700">L’historique sera disponible lorsque la clé serveur Supabase sera configurée.</p>}
        </section>
      ) : (
        <section className="mx-auto mt-8 max-w-xl rounded-3xl border border-[#E8D9B6] bg-white p-6 shadow-sm sm:p-8">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#FFF8E8] p-1">
            <button type="button" onClick={() => { setMode("login"); setError(""); setMessage(""); }} className={`rounded-lg px-3 py-3 font-bold ${mode === "login" ? "bg-[#24211B] text-white" : "text-gray-700"}`}>Connexion</button>
            <button type="button" onClick={() => { setMode("signup"); setError(""); setMessage(""); }} className={`rounded-lg px-3 py-3 font-bold ${mode === "signup" ? "bg-[#24211B] text-white" : "text-gray-700"}`}>Créer un compte</button>
          </div>
          <h2 className="mt-6 text-2xl font-black">{mode === "login" ? "Ravi de vous revoir !" : mode === "signup" ? "Rejoignez le club des joueurs" : "Mot de passe oublié ?"}</h2>
          {mode === "forgot" && <p className="mt-2 text-sm text-gray-600">Saisissez votre adresse e-mail. Nous vous enverrons un lien pour choisir un nouveau mot de passe.</p>}
          <form onSubmit={submit} className="mt-5 space-y-4">
            <div><label htmlFor="account-email" className="mb-1 block font-semibold">Adresse e-mail</label><input id="account-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="w-full rounded-xl border border-gray-300 bg-white p-3 outline-none focus:border-[#D9A900]" placeholder="vous@exemple.fr" /></div>
            {mode !== "forgot" && <div><label htmlFor="account-password" className="mb-1 block font-semibold">Mot de passe</label><input id="account-password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)} className="w-full rounded-xl border border-gray-300 bg-white p-3 outline-none focus:border-[#D9A900]" placeholder="8 caractères minimum" /></div>}
            <button disabled={busy} className="w-full rounded-xl bg-[#E8B223] px-5 py-3 font-black text-[#24211B] transition hover:bg-[#F7D96C] disabled:opacity-50">{busy ? "Veuillez patienter…" : mode === "login" ? "Me connecter" : mode === "signup" ? "Créer mon compte" : "Envoyer le lien de réinitialisation"}</button>
          </form>
          {mode === "login" && <button type="button" onClick={() => { setMode("forgot"); setError(""); setMessage(""); }} className="mt-4 text-sm font-bold text-[#8A6500] underline underline-offset-4 hover:text-[#24211B]">Mot de passe oublié ?</button>}
          {mode === "forgot" && <button type="button" onClick={() => { setMode("login"); setError(""); setMessage(""); }} className="mt-4 text-sm font-bold text-[#8A6500] underline underline-offset-4 hover:text-[#24211B]">Retour à la connexion</button>}
          {message && <p role="status" className="mt-4 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">{message}</p>}
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          <p className="mt-5 text-xs leading-5 text-gray-500">La création de compte peut nécessiter une confirmation par e-mail selon les réglages de sécurité de Supabase.</p>
        </section>
      )}
      {message && account && <p role="status" className="mt-4 text-center font-semibold text-green-800">{message}</p>}
      {error && account && <p role="alert" className="mt-4 text-center font-semibold text-red-700">{error}</p>}
    </main>
  );
}
