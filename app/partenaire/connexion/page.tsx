"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function PartnerLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [professionalName, setProfessionalName] = useState("");
  const [company, setCompany] = useState("");
  const [professionalEmail, setProfessionalEmail] = useState("");
  const [professionalPhone, setProfessionalPhone] = useState("");
  const [proposal, setProposal] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = code.trim()
        ? { code: code.trim() }
        : { username: username.trim(), password };
      const response = await fetch("/api/partner/connexion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Connexion impossible.");
      router.push("/panier");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  function contactProfessional(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = `Demande de partenariat – ${company.trim()}`;
    const body = [
      "Bonjour,",
      "",
      "Je souhaite vous contacter au sujet d'un partenariat avec Chat’Perlipopette.",
      "",
      `Nom : ${professionalName.trim()}`,
      `Entreprise / association : ${company.trim()}`,
      `E-mail : ${professionalEmail.trim()}`,
      `Téléphone : ${professionalPhone.trim() || "Non renseigné"}`,
      "",
      "Ma proposition :",
      proposal.trim(),
      "",
      "Cordialement,",
      professionalName.trim(),
    ].join("\n");
    window.location.href = `mailto:chatperlipopette31@outlook.fr?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  return (
    <main className="min-h-screen bg-[#FFF8E8] px-4 py-12 text-[#24211B]">
      <div className="mx-auto max-w-5xl">
        <Link href="/panier" className="font-bold hover:underline">← Retour au panier</Link>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#EADCB9] bg-white p-6 shadow-sm sm:p-8">
            <div className="text-4xl">🤝</div>
            <h1 className="mt-3 text-3xl font-black">Espace partenaire</h1>
            <p className="mt-2 text-gray-600">Connecte-toi avec les accès transmis par Chat’Perlipopette pour activer ton avantage sur tes locations.</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-sm font-bold">Identifiant
                <input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" placeholder="Ton identifiant partenaire" className="mt-1 w-full rounded-xl border p-3 font-normal" />
              </label>
              <label className="block text-sm font-bold">Mot de passe
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" placeholder="Ton mot de passe partenaire" className="mt-1 w-full rounded-xl border p-3 font-normal" />
              </label>
              <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-gray-400"><span className="h-px flex-1 bg-gray-200" />ou avec un code<span className="h-px flex-1 bg-gray-200" /></div>
              <label className="block text-sm font-bold">Code partenaire
                <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Ex. CLUB31" className="mt-1 w-full rounded-xl border p-3 font-normal uppercase" />
              </label>
              {error && <p role="alert" className="rounded-xl bg-red-100 p-3 text-sm text-red-800">{error}</p>}
              <button disabled={busy || (!code.trim() && (!username.trim() || !password))} className="w-full rounded-xl bg-[#24211B] px-5 py-3 font-bold text-white disabled:opacity-50">
                {busy ? "Connexion…" : "Activer mon avantage"}
              </button>
            </form>
            <p className="mt-4 text-xs text-gray-500">Cet espace est indépendant de l’administration. Tu n’as pas besoin du mot de passe administrateur.</p>
          </section>

          <section id="devenir-partenaire" className="rounded-2xl border border-[#EADCB9] bg-white p-6 shadow-sm sm:p-8">
            <div className="text-4xl">🌟</div>
            <p className="mt-3 text-sm font-extrabold uppercase tracking-[.15em] text-[#A87900]">Professionnels et associations</p>
            <h2 className="mt-2 text-2xl font-black">Devenons partenaires !</h2>
            <p className="mt-2 leading-6 text-gray-600">Vous êtes une entreprise, un commerce, une association ou un acteur local ? Présentez-nous votre activité et votre idée de partenariat. Nous vous recontacterons pour en discuter.</p>

            <form onSubmit={contactProfessional} className="mt-6 space-y-4">
              <label className="block text-sm font-bold">Votre nom *
                <input required value={professionalName} onChange={e => setProfessionalName(e.target.value)} autoComplete="name" placeholder="Prénom et nom" className="mt-1 w-full rounded-xl border border-gray-300 p-3 font-normal outline-none focus:border-[#D9A900]" />
              </label>
              <label className="block text-sm font-bold">Entreprise ou association *
                <input required value={company} onChange={e => setCompany(e.target.value)} autoComplete="organization" placeholder="Nom de votre structure" className="mt-1 w-full rounded-xl border border-gray-300 p-3 font-normal outline-none focus:border-[#D9A900]" />
              </label>
              <label className="block text-sm font-bold">Adresse e-mail *
                <input required type="email" value={professionalEmail} onChange={e => setProfessionalEmail(e.target.value)} autoComplete="email" placeholder="vous@entreprise.fr" className="mt-1 w-full rounded-xl border border-gray-300 p-3 font-normal outline-none focus:border-[#D9A900]" />
              </label>
              <label className="block text-sm font-bold">Téléphone
                <input type="tel" value={professionalPhone} onChange={e => setProfessionalPhone(e.target.value)} autoComplete="tel" placeholder="Votre numéro de téléphone" className="mt-1 w-full rounded-xl border border-gray-300 p-3 font-normal outline-none focus:border-[#D9A900]" />
              </label>
              <label className="block text-sm font-bold">Parlez-nous de votre projet *
                <textarea required minLength={10} rows={4} value={proposal} onChange={e => setProposal(e.target.value)} placeholder="Quel type de partenariat aimeriez-vous proposer ?" className="mt-1 w-full rounded-xl border border-gray-300 p-3 font-normal outline-none focus:border-[#D9A900]" />
              </label>
              <button type="submit" className="w-full rounded-xl bg-[#E8B223] px-5 py-3 font-black text-[#24211B] transition hover:bg-[#F7D96C]">
                Envoyer ma demande de partenariat →
              </button>
            </form>
            <p className="mt-3 text-xs leading-5 text-gray-500">Le bouton ouvre votre logiciel de messagerie avec votre demande préremplie, à envoyer à chatperlipopette31@outlook.fr. Vos informations ne sont pas enregistrées sur le site.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
