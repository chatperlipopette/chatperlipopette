import Link from "next/link";
import { getGames } from "../../lib/games";
import { getCatalogueFlags, normalizeCatalogueKey } from "../../lib/catalogue-flags";
import CatalogueClient from "./CatalogueClient";

export const dynamic = "force-dynamic";

export default async function Catalogue() {
  try {
    const [sourceGames, flags] = await Promise.all([getGames(), getCatalogueFlags()]);
    const games = sourceGames.map((game) => {
      const key = normalizeCatalogueKey(game.code_barre || game.nom);
      const savedFlags = flags.get(key);
      return {
        ...game,
        // Les coups de cœur sont exclusivement ceux cochés dans l'administration
        // (table Supabase). Une valeur provenant du CSV ou d'une ancienne fiche
        // ne doit jamais faire apparaître un jeu classique dans cette sélection.
        nouveaute: savedFlags ? savedFlags.nouveaute : game.nouveaute === true,
        coup_de_coeur: savedFlags?.coup_de_coeur === true,
      };
    });

    return (
      <main className="min-h-screen bg-[#FFF8E8] p-6 md:p-10">
        <div className="mx-auto max-w-7xl">
          <Link href="/" className="mb-5 inline-flex items-center gap-2 rounded-xl border border-[#E8B223] bg-white px-4 py-2 font-bold text-[#5D4600] shadow-sm transition hover:bg-[#FFF1C7]" aria-label="Retour à la page d'accueil">
            <span aria-hidden="true">←</span> Accueil
          </Link>
          <h1 className="mb-8 text-4xl font-black text-gray-900">
            🎲 Catalogue ({games.length} jeux)
          </h1>
          <div className="mb-6 rounded-2xl border-2 border-[#E8B223] bg-white p-5 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-5">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-[#9A6B00]">Une sélection qui vous ressemble</p>
              <h2 className="mt-1 text-xl font-black">Composez votre propre pack de jeux</h2>
              <p className="mt-1 text-sm text-gray-600">Choisissez au moins 3 jeux disponibles et profitez de la réduction panier dès 3 jeux.</p>
            </div>
            <a href="/packs" className="mt-4 inline-flex shrink-0 rounded-xl bg-[#24211B] px-5 py-3 text-sm font-bold text-white hover:bg-black sm:mt-0">Composer mon pack →</a>
          </div>
          <CatalogueClient games={games} />
        </div>
      </main>
    );
  } catch (error) {
    console.error("Erreur catalogue :", error);
    return (
      <main className="min-h-screen bg-[#FFF8E8] p-6 md:p-10">
        <div className="mx-auto max-w-4xl">
          <div className="rounded-3xl bg-white p-10 text-center shadow-xl">
            <div className="text-7xl">🎲</div>
            <h1 className="mt-5 text-3xl font-black text-red-600">
              Impossible de charger le catalogue
            </h1>
            <p className="mt-4 text-gray-600">
              Une erreur est survenue lors de la récupération des jeux.
            </p>
            <p className="mt-2 text-sm text-gray-400">
              Consulte la console pour plus de détails.
            </p>
          </div>
        </div>
      </main>
    );
  }
}
