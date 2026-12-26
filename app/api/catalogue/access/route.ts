import { NextRequest, NextResponse } from "next/server";
import { CUSTOMER_ACCESS_COOKIE, supabaseConfig } from "@/lib/customer-auth";
import { getPartnerById, getPartnerSessionId } from "@/lib/partner-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  // Les partenaires actifs disposent de la consultation des jeux indisponibles.
  try {
    const partnerId = await getPartnerSessionId();
    if (partnerId && await getPartnerById(partnerId)) {
      return NextResponse.json({ canViewUnavailable: true, canRequestUnavailable: true });
    }
  } catch {
    // Une session partenaire non vérifiable ne donne aucun droit.
  }

  // Pour les clients, l'adresse e-mail est obtenue depuis le jeton Supabase,
  // jamais depuis un paramètre fourni par le navigateur.
  try {
    const accessToken = request.cookies.get(CUSTOMER_ACCESS_COOKIE)?.value;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const { url, anonKey } = supabaseConfig();
    if (!accessToken || !serviceKey) {
      return NextResponse.json({ canViewUnavailable: false, canRequestUnavailable: false });
    }

    const userResponse = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!userResponse.ok) {
      return NextResponse.json({ canViewUnavailable: false, canRequestUnavailable: false });
    }

    const user = await userResponse.json();
    const email = typeof user?.email === "string" && user.email_confirmed_at
      ? user.email.trim().toLowerCase()
      : "";
    if (!email) {
      return NextResponse.json({ canViewUnavailable: false, canRequestUnavailable: false });
    }

    const params = new URLSearchParams({
      select: "expires_at,catalogue_access_roles(can_view_unavailable,can_request_unavailable)",
      email: `eq.${email}`,
      limit: "1",
    });
    const response = await fetch(`${url}/rest/v1/customer_catalogue_access?${params.toString()}`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
    });
    if (!response.ok) {
      return NextResponse.json({ canViewUnavailable: false, canRequestUnavailable: false });
    }

    const rows = await response.json();
    const access = Array.isArray(rows) ? rows[0] : null;
    const active = access && (!access.expires_at || new Date(access.expires_at).getTime() > Date.now());
    const role = access?.catalogue_access_roles;
    return NextResponse.json({
      canViewUnavailable: Boolean(active && role?.can_view_unavailable),
      canRequestUnavailable: Boolean(active && role?.can_request_unavailable),
    });
  } catch {
    // Échec fermé : ne jamais afficher les indisponibles sans validation des droits.
    return NextResponse.json({ canViewUnavailable: false, canRequestUnavailable: false });
  }
}
