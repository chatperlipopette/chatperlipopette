import { NextRequest } from "next/server";
import { CUSTOMER_ACCESS_COOKIE, supabaseConfig } from "@/lib/customer-auth";
import { getPartnerById, getPartnerSessionId } from "@/lib/partner-access";

/** Vérifie côté serveur le droit de déposer une demande même lorsque le stock est épuisé. */
export async function canRequestUnavailable(request: NextRequest): Promise<boolean> {
  try {
    const partnerId = await getPartnerSessionId();
    if (partnerId && await getPartnerById(partnerId)) return true;
  } catch {
    // Une session partenaire non vérifiable ne donne aucun droit.
  }

  try {
    const accessToken = request.cookies.get(CUSTOMER_ACCESS_COOKIE)?.value;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const { url, anonKey } = supabaseConfig();
    if (!accessToken || !serviceKey) return false;

    const userResponse = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!userResponse.ok) return false;
    const user = await userResponse.json();
    const email = typeof user?.email === "string" && user.email_confirmed_at
      ? user.email.trim().toLowerCase()
      : "";
    if (!email) return false;

    const params = new URLSearchParams({
      select: "expires_at,catalogue_access_roles(can_request_unavailable)",
      email: `eq.${email}`,
      limit: "1",
    });
    const response = await fetch(`${url}/rest/v1/customer_catalogue_access?${params.toString()}`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
    });
    if (!response.ok) return false;
    const rows = await response.json();
    const access = Array.isArray(rows) ? rows[0] : null;
    const active = access && (!access.expires_at || new Date(access.expires_at).getTime() > Date.now());
    return Boolean(active && access?.catalogue_access_roles?.can_request_unavailable);
  } catch {
    return false;
  }
}
