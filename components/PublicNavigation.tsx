"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const links = [
  { href: "/", label: "Accueil" },
  { href: "/catalogue", label: "Catalogue" },
  { href: "/chasse-aux-codes", label: "Chasse aux codes" },
  { href: "/fidelite", label: "Fidélité" },
  { href: "/abonnement", label: "Abonnement" },
  { href: "/panier", label: "Panier" },
  { href: "/compte", label: "Mon compte" },
  { href: "/qui-suis-je", label: "Qui suis-je ?" },
  { href: "/partenaires", label: "Partenaires" },
];

export default function PublicNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  // La page d'accueil possède déjà son propre menu et l'administration
  // conserve sa navigation dédiée.
  if (pathname === "/" || pathname.startsWith("/admin")) return null;

  function goBack() {
    if (window.history.length > 1) router.back();
    else router.push("/");
  }

  return (
    <div className="sticky top-0 z-40 border-b border-[#D6A014] bg-[#FFF8E8]/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E8B223] bg-white px-4 py-2 text-sm font-bold text-[#5D4600] transition hover:bg-[#FFF1C7]"
          aria-label="Revenir à la page précédente"
        >
          <span aria-hidden="true" className="text-lg">←</span>
          <span>Retour</span>
        </button>

        <Link href="/" className="hidden text-sm font-extrabold text-[#5D4600] sm:block">
          Chat’Perlipopette
        </Link>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="public-site-menu"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#E8B223] px-4 py-2 text-sm font-extrabold text-[#29251E] transition hover:bg-[#D6A014]"
        >
          <span aria-hidden="true" className="text-lg">{menuOpen ? "✕" : "☰"}</span>
          <span>{menuOpen ? "Fermer" : "Menu"}</span>
        </button>
      </div>

      {menuOpen && (
        <nav id="public-site-menu" aria-label="Menu du site" className="border-t border-[#EADCB9] bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-4 py-4 sm:grid-cols-3 sm:px-8 lg:grid-cols-4">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                aria-current={pathname === link.href ? "page" : undefined}
                className="rounded-xl px-4 py-3 text-sm font-semibold text-[#40351F] transition hover:bg-[#FFF1C7] aria-[current=page]:bg-[#FFF1C7] aria-[current=page]:font-extrabold"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
