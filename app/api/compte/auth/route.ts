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

    if (action === "forgot_password") {
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: "Saisissez une adresse e-mail valide." }, { status: 400 });
      }
      const redirectTo = new URL("/compte/reinitialiser", process.env.NEXT_PUBLIC_SITE_URL?.trim() || request.nextUrl.origin).toString();
      const recoveryResponse = await fetch(`${url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: "POST",
        headers: { apikey: anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        cache: "no-store",
      });
      if (!recoveryResponse.ok) {
        const recoveryData = await recoveryResponse.json().catch(() => ({}));
        const message = recoveryData?.msg || recoveryData?.message || recoveryData?.error_description || "Impossible d'envoyer l'e-mail de réinitialisation.";
        return NextResponse.json({ error: message }, { status: recoveryResponse.status });
      }
      return NextResponse.json({ success: true, message: "Si un compte existe avec cette adresse, un e-mail de réinitialisation vient d'être envoyé. Pensez à vérifier vos courriers indésirables." });
    }

    if (action === "update_password") {
      const accessToken = typeof body?.accessToken === "string" ? body.accessToken : "";
      const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
      if (!accessToken || newPassword.length < 8 || newPassword.length > 128) {
        return NextResponse.json({ error: "Le nouveau mot de passe doit contenir au moins 8 caractères." }, { status: 400 });
      }
      const updateResponse = await fetch(`${url}/auth/v1/user`, {
        method: "PUT",
        headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
        cache: "no-store",
      });
      const updateData = await updateResponse.json().catch(() => ({}));
      if (!updateResponse.ok) {
        const message = updateData?.msg || updateData?.message || updateData?.error_description || "Le mot de passe n'a pas pu être modifié. Demandez un nouveau lien.";
        return NextResponse.json({ error: message }, { status: updateResponse.status });
      }
      return NextResponse.json({ success: true, message: "Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter." });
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
      const message =
        typeof data?.msg === "string" ? data.msg :
        typeof data?.message === "string" ? data.message :
        typeof data?.error_description === "string" ? data.error_description :
        typeof data?.error === "string" ? data.error :
        "Supabase a refusé la demande sans fournir de détail.";
      console.error("Supabase Auth a refusé la demande:", {
        status: authResponse.status,
        code: data?.code ?? data?.error_code ?? null,
        message,
      });
      const status = authResponse.status >= 400 && authResponse.status <= 599 ? authResponse.status : 502;
      return NextResponse.json({ error: message, code: data?.code ?? data?.error_code ?? null }, { status });
    }

    // Supabase peut répondre avec identities: [] lorsqu'un compte existe déjà.
    // Dans ce cas, signup ne renvoie pas forcément de nouvel e-mail : demander
    // explicitement un nouvel e-mail de confirmation pour les comptes non confirmés.
    if (signup && Array.isArray(data?.identities) && data.identities.length === 0) {
      const resendResponse = await fetch(`${url}/auth/v1/resend`, {
        method: "POST",
        headers: { apikey: anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ type: "signup", email }),
        cache: "no-store",
      });
      if (!resendResponse.ok) {
        const resendData = await resendResponse.json().catch(() => ({}));
        console.error("Supabase n'a pas pu relancer l'e-mail de confirmation:", {
          status: resendResponse.status,
          code: resendData?.code ?? resendData?.error_code ?? null,
          message: resendData?.message ?? resendData?.msg ?? resendData?.error ?? null,
        });
      }
      return NextResponse.json({
        success: true,
        connected: false,
        message: "Si cette adresse correspond à un compte non confirmé, un nouvel e-mail de confirmation vient d'être demandé. Si votre compte est déjà confirmé, connectez-vous directement.",
      });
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
    const detail = error instanceof Error ? error.message : String(error);
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : null;
    console.error("Authentification client — erreur technique:", { message: detail, cause });

    // Ces messages ne contiennent pas de clé API ni de jeton : ils permettent
    // d'identifier une variable absente, une URL invalide ou un échec réseau.
    let message = "Erreur technique pendant la communication avec le service d'authentification.";
    if (detail.includes("Configuration Supabase manquante")) {
      message = "Configuration Supabase manquante : vérifiez NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY dans Vercel.";
    } else if (/fetch failed|ENOTFOUND|ECONN|EAI_AGAIN|Invalid URL/i.test(detail + " " + (cause ?? ""))) {
      message = "Le serveur n'arrive pas à joindre Supabase. Vérifiez l'URL du projet et son accessibilité.";
    } else if (detail) {
      message = `Erreur technique : ${detail.slice(0, 180)}`;
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
