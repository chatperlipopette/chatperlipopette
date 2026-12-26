import { NextRequest, NextResponse } from "next/server";
import { requireReservationEmail } from "@/lib/reservation-email-verification";
import { canRequestUnavailable } from "@/lib/catalogue-access";

export const dynamic = "force-dynamic";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

async function db(path: string, init: RequestInit = {}) {
  const cfg = config();
  if (!cfg) throw new Error("Configuration Supabase manquante.");
  const response = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Supabase (${response.status}) : ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : [];
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const gameCode = String(body.code_barre || "").trim();
    const gameName = String(body.jeu || "").trim();
    const start = String(body.date_debut || "");
    const end = String(body.date_retour || "");
    const email = String(body.email || "").trim();
    if (!gameCode || !gameName || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Jeu ou dates de réservation invalides." }, { status: 400 });
    }

    if (!(await requireReservationEmail(request, email))) {
      return NextResponse.json({ error: "Vérifie ton adresse e-mail avant de réserver." }, { status: 403 });
    }

    const blocks = await db(`catalogue_game_availability?game_code=eq.${encodeURIComponent(gameCode)}&select=blocked_manually,block_reason`);
    if (blocks[0]?.blocked_manually) {
      return NextResponse.json({ error: `Ce jeu est bloqué manuellement.${blocks[0].block_reason ? " Motif : " + blocks[0].block_reason : ""}` }, { status: 409 });
    }

    const allowWaitlist = await canRequestUnavailable(request);
    const inserted = await db("rpc/create_game_reservations", {
      method: "POST",
      body: JSON.stringify({
        p_items: [{ game_code: gameCode, game_name: gameName }],
        p_date_debut: start,
        p_date_retour: end,
        p_customer_email: email.toLowerCase(),
        p_customer_name: null,
        p_customer_phone: null,
        p_allow_waitlist: allowWaitlist,
      }),
    });
    return NextResponse.json({ ok: true, reservationIds: inserted?.reservation_ids || [], waitlisted: Boolean(inserted?.waitlisted) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Impossible de vérifier la disponibilité.";
    if (message.includes("STOCK_UNAVAILABLE")) return NextResponse.json({ error: "Ce jeu n'a plus d'exemplaire disponible sur ces dates." }, { status: 409 });
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
