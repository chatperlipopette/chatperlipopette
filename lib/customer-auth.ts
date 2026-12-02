import { cookies } from "next/headers";

export const CUSTOMER_ACCESS_COOKIE = "cp_customer_access";
export const CUSTOMER_REFRESH_COOKIE = "cp_customer_refresh";

export type CustomerUser = {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
};

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  // Supabase's current key name is PUBLISHABLE_KEY; keep ANON_KEY as a
  // backward-compatible fallback for projects still using legacy keys.
  const anonKey =
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) throw new Error("Configuration Supabase manquante.");
  return { url, anonKey };
}

export async function customerSession() {
  const store = await cookies();
  return {
    accessToken: store.get(CUSTOMER_ACCESS_COOKIE)?.value,
    refreshToken: store.get(CUSTOMER_REFRESH_COOKIE)?.value,
  };
}

export function setCustomerCookies(response: Response, session: { access_token: string; refresh_token: string; expires_in?: number }) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const accessAge = Math.max(60, Math.min(session.expires_in ?? 3600, 60 * 60 * 24));
  response.headers.append("Set-Cookie", `${CUSTOMER_ACCESS_COOKIE}=${encodeURIComponent(session.access_token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${accessAge}${secure}`);
  response.headers.append("Set-Cookie", `${CUSTOMER_REFRESH_COOKIE}=${encodeURIComponent(session.refresh_token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`);
}

export function clearCustomerCookies(response: Response) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  for (const name of [CUSTOMER_ACCESS_COOKIE, CUSTOMER_REFRESH_COOKIE]) {
    response.headers.append("Set-Cookie", `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  }
}
