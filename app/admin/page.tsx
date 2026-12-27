import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function Admin() {
  if (!(await isAdminSession())) redirect("/admin/catalogue/connexion");

  return (
    <main className="min-h-screen bg-[#FFF8E8] p-6 md:p-10">
      <div className="mx-auto max-w-7xl">
        <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-[#E8B223] bg-white px-4 py-2 font-bold text-[#5D4600] shadow-sm transition hover:bg-[#FFF1C7]">
          ← Accueil
        </Link>
        <h1 className="mb-10 mt-6 text-3xl font-bold md:text-5xl">
          🛠 Administration Chat’Perlipopette
        </h1>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Link href="/admin/annonces" className="rounded-2xl border-2 border-[#E8B223] bg-white p-6 shadow-lg transition hover:-translate-y-1 hover:shadow-xl">
            <h2 className="text-2xl font-bold">📣 Annonces & promotions</h2>
            <p className="mt-2">Publier des soldes, réductions et actualités visibles par les visiteurs.</p>
          </Link>
          <Link href="/admin/catalogue" className="rounded-2xl bg-white p-6 shadow-lg transition hover:shadow-xl">
            <h2 className="text-2xl font-bold">✨ Nouveautés & coups de cœur</h2>
            <p className="mt-2">Choisir les jeux mis en avant dans le catalogue public.</p>
          </Link>
          <Link href="/admin/acces" className="rounded-2xl border-2 border-[#E8B223] bg-white p-6 shadow-lg transition hover:-translate-y-1 hover:shadow-xl">
            <h2 className="text-2xl font-bold">⭐ Statuts clients & accès VIP</h2>
            <p className="mt-2">Passer un client en fidèle ou VIP et autoriser l’affichage des jeux indisponibles.</p>
          </Link>
          <Link href="/admin/scanner" className="rounded-2xl bg-white p-6 shadow-lg transition hover:shadow-xl">
            <h2 className="text-2xl font-bold">📷 Scanner un jeu</h2>
            <p className="mt-2">Ajouter automatiquement un jeu grâce au code-barres.</p>
          </Link>
          <Link href="/admin/jeux" className="rounded-2xl bg-white p-6 shadow-lg transition hover:shadow-xl">
            <h2 className="text-2xl font-bold">🎲 Gérer les jeux</h2>
            <p className="mt-2">Modifier les jeux, les prix et les disponibilités.</p>
          </Link>
          <Link href="/admin/feedback" className="rounded-2xl bg-white p-6 shadow-lg transition hover:shadow-xl">
            <h2 className="text-2xl font-bold">💬 Avis et questions</h2>
            <p className="mt-2">Modérer les avis des jeux et répondre aux questions des visiteurs.</p>
          </Link>
          <Link href="/admin/chasse" className="rounded-2xl border-2 border-[#E8B223] bg-white p-6 shadow-lg transition hover:-translate-y-1 hover:shadow-xl">
            <h2 className="text-2xl font-bold">🕵️ Chasse aux codes secrets</h2>
            <p className="mt-2">Créer des énigmes publiques et suivre les codes individuels de réduction de 10 %.</p>
          </Link>
          <Link href="/admin/partenaires" className="rounded-2xl bg-white p-6 shadow-lg transition hover:shadow-xl">
            <h2 className="text-2xl font-bold">🤝 Partenaires & avantages</h2>
            <p className="mt-2">Créer des comptes privés et des codes offrant des locations gratuites ou des réductions.</p>
          </Link>
          <Link href="/admin/reservations" className="rounded-2xl bg-white p-6 shadow-lg transition hover:shadow-xl">
            <h2 className="text-2xl font-bold">📅 Réservations</h2>
            <p className="mt-2">Voir les locations en cours.</p>
          </Link>
        </div>
      </div>
    </main>
  );
}
