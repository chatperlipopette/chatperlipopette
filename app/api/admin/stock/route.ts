import { NextRequest, NextResponse } from "next/server";
import { isAdminSession } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\\/rest\\/v1\\/?$/i, "").replace(/\\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

async function database(path: string, init: RequestInit = {}) {
  const cfg = config();
  if (!cfg) throw new Error("Configuration Supabase manquante.");
  const response = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`Supabase (${response.status}) : ${raw.slice(0, 250)}`);
  return raw ? JSON.parse(raw) : [];
}

export async function GET() {
  if (!(await isAdminSession())) return NextResponse.json({ error: "Session administrateur invalide." }, { status: 401 });
  try {
    const rows = await database("catalogue_game_stock?select=game_code,game_name,quantity");
    return NextResponse.json({ stock: rows });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Lecture du stock impossible." }, { status: 502 });
  }
}

export async function PUT(request: NextRequest) {
  if (!(await isAdminSession())) return NextResponse.json({ error: "Session administrateur invalide." }, { status: 401 });
  try {
    const body = await request.json();
    const gameCode = typeof body.game_code === "string" ? body.game_code.trim() : "";
    const gameName = typeof body.game_name === "string" ? body.game_name.trim() : "";
    const quantity = Number(body.quantity);
    if (!gameCode || !gameName || !Number.isSafeInteger(quantity) || quantity < 0 || quantity > 10000) {
      return NextResponse.json({ error: "Renseigne un jeu et un nombre d'exemplaires entier compris entre 0 et 10 000." }, { status: 400 });
    }
    const rows = await database("catalogue_game_stock?on_conflict=game_code", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify([{ game_code: gameCode, game_name: gameName, quantity, updated_at: new Date().toISOString() }]),
    });
    return NextResponse.json({ success: true, stock: rows[0] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Enregistrement du stock impossible." }, { status: 502 });
  }
}
