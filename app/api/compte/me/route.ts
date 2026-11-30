import { NextRequest, NextResponse } from "next/server";
import { CUSTOMER_ACCESS_COOKIE, CUSTOMER_REFRESH_COOKIE, clearCustomerCookies, setCustomerCookies, supabaseConfig } from "@/lib/customer-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { url, anonKey } = supabaseConfig();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    let accessToken = request.cookies.get(CUSTOMER_ACCESS_COOKIE)?.value;
    const refreshToken = request.cookies.get(CUSTOMER_REFRESH_COOKIE)?.value;
    if (!accessToken) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

    let userResponse = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    let refreshed: { access_token: string; refresh_token: string; expires_in?: number } | null = null;

    if (userResponse.status === 401 && refreshToken) {
      const refreshResponse = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
      });
      const refreshData = await refreshResponse.json().catch(() => ({}));
      if (refreshResponse.ok && refreshData.access_token && refreshData.refresh_token) {
        refreshed = refreshData;
        accessToken = refreshData.access_token;
        userResponse = await fetch(`${url}/auth/v1/user`, {
          headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        });
      }
    }

    if (!userResponse.ok) {
      const response = NextResponse.json({ error: "Votre session a expiré. Reconnectez-vous." }, { status: 401 });
      clearCustomerCookies(response);
      return response;
    }

    const user = await userResponse.json();
    const email = typeof user?.email === "string" ? user.email : "";
    if (!email || !user.email_confirmed_at) {
      const response = NextResponse.json({ error: "Confirmez votre adresse e-mail pour accéder à votre compte." }, { status: 403 });
      clearCustomerCookies(response);
      return response;
    }

    let reservations: Array<{ game_name: string; date_debut: string; date_retour: string; status: string }> = [];
    if (serviceKey) {
      const params = new URLSearchParams({
        select: "game_name,date_debut,date_retour,status",
        customer_email: `eq.${email}`,
        order: "date_debut.desc",
        limit: "100",
      });
      const reservationResponse = await fetch(`${url}/rest/v1/game_reservations?${params.toString()}`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
      });
      if (reservationResponse.ok) reservations = await reservationResponse.json();
      else console.error("Lecture historique client:", reservationResponse.status, (await reservationResponse.text()).slice(0, 250));
    }

    const response = NextResponse.json({
      user: { email, id: user.id },
      reservations,
      reservationsAvailable: Boolean(serviceKey),
    });
    if (refreshed) setCustomerCookies(response, refreshed);
    return response;
  } catch (error) {
    console.error("Compte client:", error);
    return NextResponse.json({ error: "Impossible de charger votre compte." }, { status: 500 });
  }
}
