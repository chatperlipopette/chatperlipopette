import { NextRequest, NextResponse } from "next/server";
import { clearCustomerCookies, setCustomerCookies, supabaseConfig } from "@/lib/customer-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body?.action;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const { url, anonKey } = supabaseConfig();

    if (action === "logout") {
      const token = request.cookies.get("cp_customer_access")?.value;
      if (token) {
        await fetch(`${url}/auth/v1/logout`, {
          method: "POST",
          headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
          cache: "no-store",
        }).catch(() => undefined);
      }
      const response = NextResponse.json({ success: true });
      clearCustomerCookies(response);
      return response;
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: "Adresse e-mail ou mot de passe invalide. Le mot de passe doit contenir au moins 8 caractères." }, { status: 400 });
    }

    const signup = action === "signup";
    if (!signup && action !== "login") {
      return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    }

    const endpoint = signup ? "/auth/v1/signup" : "/auth/v1/token?grant_type=password";
    const authResponse = await fetch(`${url}${endpoint}`, {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
    const data = await authResponse.json().catch(() => ({}));

    if (!authResponse.ok) {
      const message = typeof data?.msg === "string" ? data.msg : typeof data?.message === "string" ? data.message : "Impossible de traiter la demande.";
      return NextResponse.json({ error: message }, { status: authResponse.status === 400 ? 400 : 401 });
    }

    if (data?.access_token && data?.refresh_token) {
      const response = NextResponse.json({ success: true, connected: true });
      setCustomerCookies(response, data);
      return response;
    }

    return NextResponse.json({
      success: true,
      connected: false,
      message: "Compte créé. Consultez votre boîte e-mail pour confirmer votre adresse avant de vous connecter.",
    });
  } catch (error) {
    console.error("Authentification client:", error);
    return NextResponse.json({ error: "Service momentanément indisponible. Réessayez plus tard." }, { status: 500 });
  }
}
