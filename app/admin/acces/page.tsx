import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdminSession } from "@/lib/admin-auth";
import CatalogueAccessAdmin from "./CatalogueAccessAdmin";

export const dynamic = "force-dynamic";

export default async function CatalogueAccessPage() {
  if (!(await isAdminSession())) redirect("/admin/catalogue/connexion");
  return (
    <main className="min-h-screen bg-[#FFF8E8] p-4 md:p-10">
      <div className="mx-auto max-w-6xl">
        <Link href="/admin" className="inline-flex rounded-lg bg-white px-4 py-2 font-semibold shadow-sm">← Retour à l’administration</Link>
        <h1 className="mt-6 text-3xl font-black">⭐ Accès privilégiés au catalogue</h1>
        <p className="mt-2 text-gray-700">Attribue un statut à un client avec son adresse e-mail et définis les droits d’accès aux jeux indisponibles.</p>
        <CatalogueAccessAdmin />
      </div>
    </main>
  );
}
