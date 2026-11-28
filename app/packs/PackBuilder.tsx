"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Game = {
  code_barre: string;
  nom: string;
  nombre_min: number | null;
  nombre_max: number | null;
  duree: string;
  age: number | null;
  disponibilite: string;
  prix_location: number | null;
  prix_caution: number | null;
  categories: string;
  image_url?: string;
};
type CartItem = { code_barre: string; nom: string; prix_location: number; prix_caution: number; categories?: string };
const CART_KEY = "chatperlipopette-panier-v1";
const MIN_GAMES = 3;

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function euro(value: number) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(value);
}
function available(game: Game) {
  return ["dispo", "disponible", "oui"].includes(normalize(game.disponibilite || ""));
}

export default function PackBuilder({ games }: { games: Game[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("toutes");
  const [message, setMessage] = useState("");

  useEffect(() => {
    try { setCart(JSON.parse(localStorage.getItem(CART_KEY) || "[]")); }
    catch { setCart([]); }
  }, []);

  const categories = useMemo(() => Array.from(new Set(games.flatMap(g => (g.categories || "").split(",").map(x => x.trim()).filter(Boolean)))).sort((a,b) => a.localeCompare(b,"fr")), [games]);
  const filtered = useMemo(() => games.filter(game => {
    const matchesSearch = normalize(game.nom).includes(normalize(search));
    const gameCategories = (game.categories || "").split(",").map(x => normalize(x.trim()));
    const matchesCategory = category === "toutes" || gameCategories.includes(normalize(category));
    return available(game) && matchesSearch && matchesCategory && Number(game.prix_location) >= 0;
  }), [games, search, category]);

  const selectedGames = games.filter(game => selected.includes(game.code_barre || game.nom));
  const pricePerDay = selectedGames.reduce((sum, game) => sum + Math.max(0, Number(game.prix_location) || 0), 0);
  const caution = selectedGames.reduce((sum, game) => sum + Math.max(0, Number(game.prix_caution) || 0), 0);
  const missing = selectedGames.filter(game => cart.some(item => item.code_barre === (game.code_barre || game.nom)));

  function toggle(game: Game) {
    const id = game.code_barre || game.nom;
    setMessage("");
    setSelected(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]);
  }

  function addPackToCart() {
    if (selected.length < MIN_GAMES) {
      setMessage("Sélectionne au moins 3 jeux pour composer ton pack.");
      return;
    }
    const items: CartItem[] = selectedGames.map(game => ({
      code_barre: game.code_barre || game.nom,
      nom: game.nom,
      prix_location: Math.max(0, Number(game.prix_location) || 0),
      prix_caution: Math.max(0, Number(game.prix_caution) || 0),
      categories: game.categories || "",
    }));
    const current: CartItem[] = (() => {
      try { return JSON.parse(localStorage.getItem(CART_KEY) || "[]"); } catch { return []; }
    })();
    const byId = new Map(current.map(item => [item.code_barre, item]));
    for (const item of items) byId.set(item.code_barre, item);
    const next = Array.from(byId.values());
    localStorage.setItem(CART_KEY, JSON.stringify(next));
    setCart(next);
    setMessage("Ton pack a été ajouté au panier. Les réductions applicables seront calculées dans le récapitulatif.");
    window.location.assign("/panier");
  }

  return (
    <main className="min-h-screen bg-[#FFF8E8] px-4 py-10 text-[#24211B]">
      <div className="mx-auto max-w-7xl">
        <Link href="/catalogue" className="font-bold hover:underline">← Retour au catalogue</Link>
        <section className="mt-5 overflow-hidden rounded-3xl bg-[#E8B223] p-7 sm:p-10">
          <p className="text-sm font-black uppercase tracking-[0.18em] text-[#604600]">À vous de composer</p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Compose ton pack de jeux 🎲</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-[#443719]">Choisis au moins 3 jeux parmi les jeux disponibles et crée une sélection qui te ressemble. Le tarif est calculé selon les jeux choisis et la durée de location.</p>
          <div className="mt-6 flex flex-wrap gap-3 text-sm font-bold">
            <span className="rounded-full bg-white/70 px-4 py-2">Minimum 3 jeux</span>
            <span className="rounded-full bg-white/70 px-4 py-2">Sélection libre</span>
            <span className="rounded-full bg-white/70 px-4 py-2">Caution affichée séparément</span>
          </div>
        </section>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
          <section>
            <div className="rounded-2xl border border-[#EADCB9] bg-white p-5 shadow-sm">
              <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
                <label className="text-sm font-bold">Rechercher un jeu
                  <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nom du jeu…" className="mt-2 w-full rounded-xl border p-3 font-normal"/>
                </label>
                <label className="text-sm font-bold">Catégorie
                  <select value={category} onChange={e=>setCategory(e.target.value)} className="mt-2 w-full rounded-xl border bg-white p-3 font-normal">
                    <option value="toutes">Toutes les catégories</option>
                    {categories.map(value=><option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              </div>
              <p className="mt-4 text-sm text-gray-600">{filtered.length} jeu(x) disponible(s) · {selected.length} sélectionné(s)</p>
            </div>

            {filtered.length === 0 ? (
              <div className="mt-5 rounded-2xl bg-white p-8 text-center">Aucun jeu disponible ne correspond à cette recherche.</div>
            ) : (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map(game => {
                  const id = game.code_barre || game.nom;
                  const isSelected = selected.includes(id);
                  const alreadyInCart = cart.some(item => item.code_barre === id);
                  return (
                    <article key={id} className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${isSelected ? "border-[#9A6B00] ring-2 ring-[#E8B223]" : "border-[#EADCB9]"}`}>
                      <div className="flex h-40 items-center justify-center bg-[#F8F3E7] p-3">
                        {game.image_url?.startsWith("https://") ? <img src={game.image_url} alt={`Boîte du jeu ${game.nom}`} className="h-full w-full object-contain" loading="lazy"/> : <span className="text-6xl">🎲</span>}
                      </div>
                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="font-black leading-tight">{game.nom}</h2>
                          {isSelected && <span aria-label="Sélectionné" className="text-xl">✓</span>}
                        </div>
                        <p className="mt-2 text-sm text-[#806000]">{game.categories || "Jeu de société"}</p>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs text-gray-600">
                          {game.nombre_min !== null && game.nombre_max !== null && <span>👥 {game.nombre_min}–{game.nombre_max}</span>}
                          {game.age !== null && <span>🎂 Dès {game.age} ans</span>}
                          {game.duree && <span>⏱️ {game.duree}</span>}
                        </div>
                        <div className="mt-4 flex items-end justify-between gap-2">
                          <div><p className="text-xs text-gray-500">Location / jour</p><p className="text-lg font-black">{euro(Number(game.prix_location) || 0)}</p><p className="text-xs text-gray-500">Caution : {euro(Number(game.prix_caution) || 0)}</p></div>
                          <button type="button" onClick={()=>toggle(game)} className={`rounded-xl px-3 py-2 text-sm font-bold ${isSelected ? "border border-gray-300 bg-white" : "bg-[#E8B223] hover:bg-[#D6A014]"}`}>{isSelected ? "Retirer" : "Choisir"}</button>
                        </div>
                        {alreadyInCart && <p className="mt-2 text-xs font-semibold text-green-700">Déjà présent dans ton panier</p>}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="h-fit rounded-2xl border-2 border-[#E8B223] bg-white p-5 shadow-sm lg:sticky lg:top-5">
            <p className="text-xs font-black uppercase tracking-widest text-[#9A6B00]">Ton pack</p>
            <h2 className="mt-2 text-2xl font-black">{selected.length} jeu(x)</h2>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#F3EBD7]"><div className="h-full rounded-full bg-[#E8B223] transition-all" style={{width:`${Math.min(100,selected.length/MIN_GAMES*100)}%`}}/></div>
            <p className="mt-2 text-sm text-gray-600">{selected.length < MIN_GAMES ? `Encore ${MIN_GAMES-selected.length} jeu(x) pour atteindre le minimum.` : "Minimum atteint : ton pack est prêt !"}</p>
            <div className="mt-4 space-y-2 border-t pt-4">
              {selectedGames.map(game=><div key={game.code_barre || game.nom} className="flex justify-between gap-2 text-sm"><span>{game.nom}</span><button type="button" onClick={()=>toggle(game)} className="font-bold text-gray-500 hover:text-red-600" aria-label={`Retirer ${game.nom}`}>×</button></div>)}
            </div>
            <div className="mt-4 space-y-2 border-t pt-4 text-sm">
              <p className="flex justify-between gap-2"><span>Total / jour</span><strong>{euro(pricePerDay)}</strong></p>
              <p className="flex justify-between gap-2"><span>Caution totale</span><strong>{euro(caution)}</strong></p>
              <p className="text-xs leading-5 text-gray-500">Les réductions panier existantes sont calculées dans le panier selon le nombre total de jeux. La caution reste séparée du prix de location.</p>
            </div>
            {missing.length > 0 && <p className="mt-3 text-xs text-amber-700">Certains jeux sont déjà dans ton panier : ils ne seront pas ajoutés une deuxième fois.</p>}
            {message && <p role="status" className="mt-3 text-sm font-semibold text-green-700">{message}</p>}
            <button type="button" disabled={selected.length < MIN_GAMES} onClick={addPackToCart} className="mt-5 w-full rounded-xl bg-[#24211B] px-4 py-3 font-black text-white disabled:cursor-not-allowed disabled:opacity-40">Ajouter mon pack au panier</button>
            <Link href="/panier" className="mt-3 block text-center text-sm font-bold underline">Voir mon panier ({cart.length})</Link>
          </aside>
        </div>
      </div>
    </main>
  );
}
