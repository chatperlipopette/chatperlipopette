import { NextRequest, NextResponse } from "next/server";
import { isAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function config() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const url = raw?.replace(/\/rest\/v1$/i, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

async function db(path: string, init: RequestInit = {}) {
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
  const body = await response.text();
  if (!response.ok) throw new Error(`Supabase (${response.status}) : ${body.slice(0, 250)}`);
  return body ? JSON.parse(body) : [];
}

export async function GET() {
  if (!(await isAdminSession())) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  try {
    const [roles, access, reservations] = await Promise.all([
      db("catalogue_access_roles?select=id,code,label,can_view_unavailable,can_request_unavailable&order=label.asc"),
      db("customer_catalogue_access?select=email,role_id,expires_at,updated_at&order=email.asc"),
      db("game_reservations?select=customer_email&customer_email=not.is.null&order=created_at.desc&limit=500"),
    ]);
    const known = new Set((access as Array<{email:string}>).map(x => x.email.toLowerCase()));
    const customers = Array.from(new Set((reservations as Array<{customer_email:string}>)
      .map(x => (x.customer_email || "").trim().toLowerCase()).filter(Boolean)))
      .filter(email => !known.has(email));
    return NextResponse.json({ roles, access, customers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Chargement impossible." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAdminSession())) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Requête refusée." }, { status: 403 });
  try {
    const body = await request.json();
    if (body.action === "create_role") {
      const code = typeof body.code === "string" ? body.code.trim().toLowerCase() : "";
      const label = typeof body.label === "string" ? body.label.trim() : "";
      if (!/^[a-z0-9_-]{2,40}$/.test(code) || !label || label.length > 60 ||
          typeof body.can_view_unavailable !== "boolean" || typeof body.can_request_unavailable !== "boolean") {
        return NextResponse.json({ error: "Paramètres du statut invalides." }, { status: 400 });
      }
      const roles = await db("catalogue_access_roles", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify([{ code, label, can_view_unavailable: body.can_view_unavailable, can_request_unavailable: body.can_request_unavailable }]),
      });
      return NextResponse.json({ role: roles[0] }, { status: 201 });
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const roleId = typeof body.role_id === "string" ? body.role_id : "";
    const expiresAt = typeof body.expires_at === "string" && body.expires_at ? body.expires_at : null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !roleId) {
      return NextResponse.json({ error: "Adresse e-mail ou statut invalide." }, { status: 400 });
    }
    const rows = await db("customer_catalogue_access?on_conflict=email", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify([{ email, role_id: roleId, expires_at: expiresAt, updated_at: new Date().toISOString() }]),
    });
    return NextResponse.json({ access: rows[0] }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Enregistrement impossible.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await isAdminSession())) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Requête refusée." }, { status: 403 });
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });
    await db(`customer_catalogue_access?email=eq.${encodeURIComponent(email)}`, { method: "DELETE" });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Suppression impossible." }, { status: 502 });
  }
}
