"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminNavigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigation administration" className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-[#EADCB9] bg-[#FFF8E8]/95 px-4 py-3 shadow-sm backdrop-blur md:px-8">
      {pathname !== "/admin" ? (
        <Link href="/admin" className="inline-flex items-center gap-2 rounded-xl border border-[#E8B223] bg-white px-4 py-2 font-bold text-[#5D4600] transition hover:bg-[#FFF1C7]">
          <span aria-hidden="true">←</span> Menu administration
        </Link>
      ) : (
        <span className="font-black text-[#5D4600]">🛠 Menu administration</span>
      )}
      <Link href="/" className="inline-flex items-center gap-2 rounded-xl px-4 py-2 font-semibold text-gray-700 transition hover:bg-white">
        <span aria-hidden="true">←</span> Accueil du site
      </Link>
    </nav>
  );
}
