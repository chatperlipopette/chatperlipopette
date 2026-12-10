"use client";

import Link from "next/link";

export default function FidelitePage() {
  return (
    <main className="min-h-screen bg-[#FFF8E8] px-5 py-12 text-[#29251E] sm:px-8 sm:py-16">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="font-bold underline underline-offset-4">← Retour à l’accueil</Link>
        <section className="mt-10 overflow-hidden rounded-[2rem] bg-[#F7D96C] px-7 py-12 sm:px-12 sm:py-16">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#6C5010]">Chat’Perlipopette</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-black sm:text-5xl">Le programme fidélité 🐾</h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-[#4A3914]">Chaque location vous rapproche d’une récompense ! Cumulez des points en louant vos jeux préférés.</p>
        </section>
        <section className="mt-8 grid gap-5 sm:grid-cols-2">
          <article className="rounded-3xl border border-[#EADCB9] bg-white p-7 shadow-sm">
            <p className="text-sm font-extrabold uppercase tracking-wider text-[#8A6500]">Vous gagnez</p>
            <p className="mt-3 text-5xl font-black">1 point</p>
            <p className="mt-2 text-lg font-bold">pour chaque tranche de 10 €</p>
            <p className="mt-3 leading-6 text-[#5B5140]">Les points sont calculés sur le montant de la location des jeux, hors caution.</p>
          </article>
          <article className="rounded-3xl border border-[#EADCB9] bg-white p-7 shadow-sm">
            <p className="text-sm font-extrabold uppercase tracking-wider text-[#8A6500]">Votre récompense</p>
            <p className="mt-3 text-5xl font-black">20 %</p>
            <p className="mt-2 text-lg font-bold">dès 20 points</p>
            <p className="mt-3 leading-6 text-[#5B5140]">Utilisez vos 20 points pour obtenir 20 % de réduction sur une prochaine location, hors caution.</p>
          </article>
        </section>
        <section className="mt-8 rounded-3xl border border-[#EADCB9] bg-white p-7 sm:p-9">
          <h2 className="text-2xl font-black">Comment ça marche ?</h2>
          <ol className="mt-5 space-y-3 leading-7 text-[#5B5140]">
            <li><strong>1.</strong> Créez votre compte client ou connectez-vous.</li>
            <li><strong>2.</strong> Cumulez 1 point par tranche complète de 10 € de location.</li>
            <li><strong>3.</strong> À 20 points, profitez de 20 % de réduction sur une prochaine location.</li>
          </ol>
          <p className="mt-6 rounded-2xl bg-[#FFF8E8] p-4 text-sm leading-6 text-[#6B6253]">Le compteur personnel, l’historique des points et l’utilisation de la récompense seront activés après le raccordement du programme au suivi des paiements et des réservations.</p>
          <Link href="/compte" className="mt-6 inline-flex rounded-xl bg-[#24211B] px-6 py-3.5 text-sm font-extrabold text-white transition hover:bg-black">Accéder à mon compte</Link>
        </section>
      </div>
    </main>
  );
}
