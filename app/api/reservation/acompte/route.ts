import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getGames, type Game } from "@/lib/games";
import { getConfig } from "@/lib/partner-access";
import { bestPromotion, type SitePromotion } from "@/lib/promotions";
import { isAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Le paiement ne peut être préparé qu'après validation administrative." }, { status: 401 });
  }

  try {

    const body = await request.json();
    const reservationGroupId = typeof body?.reservation_group_id === "string" ? body.reservation_group_id.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reservationGroupId)) {
      return NextResponse.json({ error: "Un paiement doit être rattaché à un panier de réservations." }, { status: 400 });
    }
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !supabaseKey) return NextResponse.json({ error: "Configuration Supabase manquante." }, { status: 500 });
    const groupResponse = await fetch(supabaseUrl + "/rest/v1/game_reservations?reservation_group_id=eq." + encodeURIComponent(reservationGroupId) + "&select=id,status,game_code,date_debut,date_retour,customer_email,payment_url,payment_checkout_id,payment_reference,reservation_partner_id,reservation_partner_name,reservation_partner_discount_type,reservation_partner_discount_percent,reservation_hunt_code&order=id.asc", {
      headers: { apikey: supabaseKey, Authorization: "Bearer " + supabaseKey }, cache: "no-store",
    });
    const groupRows = groupResponse.ok ? await groupResponse.json().catch(() => []) : [];
    if (!groupResponse.ok) return NextResponse.json({ error: "Impossible de vérifier le panier dans Supabase." }, { status: 502 });
    if (!Array.isArray(groupRows) || groupRows.length === 0) return NextResponse.json({ error: "Panier de réservation introuvable." }, { status: 404 });
    if (groupRows.some((row: { status?: string }) => row.status !== "confirmed")) {
      return NextResponse.json({ error: "Paiement bloqué : tous les jeux du panier doivent être acceptés par l'administration." }, { status: 409 });
    }
    const existingPayment = groupRows.find((row: { payment_url?: string | null }) => row.payment_url);
    if (existingPayment?.payment_url) return NextResponse.json({ checkoutUrl: existingPayment.payment_url, checkoutId: existingPayment.payment_checkout_id, reference: existingPayment.payment_reference, alreadyCreated: true });
    const startDate = String(groupRows[0].date_debut || "");
    const endDate = String(groupRows[0].date_retour || "");
    if (groupRows.some((row: { date_debut?: string; date_retour?: string; customer_email?: string }) => row.date_debut !== startDate || row.date_retour !== endDate || row.customer_email !== groupRows[0].customer_email)) {
      return NextResponse.json({ error: "Les informations du panier sont incohérentes." }, { status: 409 });
    }
    body.items = groupRows.map((row: { game_code?: string }) => ({ code_barre: row.game_code || "" }));
    body.date_debut = startDate;
    body.date_retour = endDate;
    body.hunt_code = typeof groupRows[0].reservation_hunt_code === "string" ? groupRows[0].reservation_hunt_code : "";

    const items = Array.isArray(body?.items) ? body.items : [];
    if (items.length === 0 && body?.amount !== undefined && body?.game) {
      const legacyAmount = Number(body.amount);
      const legacyGame = String(body.game).trim();
      if (!Number.isFinite(legacyAmount) || legacyAmount < 0.01 || legacyAmount > 10000 || !legacyGame) {
        return NextResponse.json({ error: "Montant ou jeu invalide pour l'acompte." }, { status: 400 });
      }
      return createLegacyCheckout(request, legacyAmount, legacyGame);
    }
    const start = typeof body?.date_debut === "string" ? body.date_debut : "";
    const end = typeof body?.date_retour === "string" ? body.date_retour : "";
    if (!items.length || items.length > 30 || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end <= start) {
      return NextResponse.json({ error: "Panier ou dates de location invalides." }, { status: 400 });
    }
    const days = Math.max(1, Math.ceil((new Date(end + "T00:00:00").getTime() - new Date(start + "T00:00:00").getTime()) / 86400000));
    if (!Number.isFinite(days) || days > 365) return NextResponse.json({ error: "Durée de location invalide." }, { status: 400 });

    const requestedCodes = items.map((item: { code_barre?: unknown }) => typeof item?.code_barre === "string" ? item.code_barre.trim() : "");
    if (requestedCodes.some((code: string) => !code) || new Set(requestedCodes).size !== requestedCodes.length) {
      return NextResponse.json({ error: "Un ou plusieurs identifiants de jeux sont invalides." }, { status: 400 });
    }
    const games: Game[] = await getGames();
    const selected: (Game | undefined)[] = requestedCodes.map((code: string) => games.find((game: Game) => (game.code_barre || game.nom) === code));
    if (selected.some(game => !game)) return NextResponse.json({ error: "Un jeu du panier n'existe plus dans le catalogue. Recharge ton panier." }, { status: 400 });
    const chosen: Game[] = selected.filter((game): game is Game => Boolean(game));
    if (chosen.some((game: Game) => !Number.isFinite(Number(game.prix_location)) || Number(game.prix_location) < 0)) {
      return NextResponse.json({ error: "Un jeu du panier n'a pas de prix de location valide." }, { status: 400 });
    }
    const subtotal = Math.round(chosen.reduce((sum: number, game: Game) => sum + Number(game.prix_location || 0), 0) * days * 100) / 100;
    const promotions = await getActivePromotions();
    const promotionDiscount = Math.round(chosen.reduce((sum: number, game: Game) => {
      const deal = bestPromotion(Number(game.prix_location || 0), game.categories, promotions);
      return sum + deal.discount * days;
    }, 0) * 100) / 100;
    const afterPromotions = Math.max(0, subtotal - promotionDiscount);
    const basketRate = chosen.length >= 3 ? 0.05 : chosen.length === 2 ? 0.02 : 0;
    const basketDiscount = Math.round(afterPromotions * basketRate * 100) / 100;
    const afterBasket = Math.max(0, afterPromotions - basketDiscount);

    const storedPartnerId = typeof groupRows[0].reservation_partner_id === "string" ? groupRows[0].reservation_partner_id : "";
    const partner = storedPartnerId ? {
      id: storedPartnerId,
      name: groupRows[0].reservation_partner_name || null,
      discount_type: groupRows[0].reservation_partner_discount_type,
      discount_percent: groupRows[0].reservation_partner_discount_percent,
    } : null;
    const partnerRate = partner?.discount_type === "free" ? 1 : partner?.discount_type === "percent" ? Math.min(100, Math.max(0, Number(partner.discount_percent) || 0)) / 100 : 0;
    const partnerDiscount = Math.round(afterBasket * partnerRate * 100) / 100;
    const afterPartner = Math.max(0, Math.round((afterBasket - partnerDiscount) * 100) / 100);
    const huntCode = typeof body?.hunt_code === "string" ? body.hunt_code.trim().toUpperCase() : "";
    let huntDiscount = 0;
    if (huntCode) {
      if (!/^[A-Z0-9]{8,20}$/.test(huntCode)) return NextResponse.json({ error: "Code de chasse invalide." }, { status: 400 });
      const config = getConfig();
      if (!config) return NextResponse.json({ error: "Configuration Supabase manquante." }, { status: 503 });
      const codeResponse = await fetch(`${config.url}/rest/v1/hunt_codes?code=eq.${encodeURIComponent(huntCode)}&select=id,discount_percent,used_at,created_at,valid_until`, {
        headers: { apikey: config.key, Authorization: `Bearer ${config.key}` }, cache: "no-store",
      });
      if (!codeResponse.ok) return NextResponse.json({ error: "Impossible de vérifier le code de chasse." }, { status: 502 });
      const codeRows = await codeResponse.json();
      const codeRow = codeRows?.[0];
      const huntExpiry = codeRow?.valid_until || (codeRow?.created_at ? new Date(new Date(codeRow.created_at).getTime() + 90 * 86400000).toISOString() : null);
      if (!codeRow || codeRow.used_at || !huntExpiry || new Date(huntExpiry).getTime() <= Date.now()) {
        return NextResponse.json({ error: "Ce code est inconnu, expiré ou déjà utilisé." }, { status: 400 });
      }
      huntDiscount = Math.round(afterPartner * (Number(codeRow.discount_percent) / 100) * 100) / 100;
    }
    const total = Math.max(0, Math.round((afterPartner - huntDiscount) * 100) / 100);
    const deposit = Math.round(total * 0.3 * 100) / 100;
    const caution = Math.round(chosen.reduce((sum: number, game: Game) => sum + Math.max(0, Number(game.prix_caution) || 0), 0) * 100) / 100;
    const gameNames = chosen.map((game: Game) => game.nom).join(", ");
    const checkoutReference = `cp-acompte-${randomUUID()}`;
    const configForHunt = huntCode ? getConfig() : null;
    if (huntCode) {
      const claim = await fetch(`${configForHunt!.url}/rest/v1/rpc/claim_hunt_code`, {
        method: "POST",
        headers: { apikey: configForHunt!.key, Authorization: `Bearer ${configForHunt!.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_code: huntCode, p_reference: checkoutReference }),
        cache: "no-store",
      });
      const claimed = claim.ok ? await claim.json().catch(() => []) : [];
      if (!claim.ok || !Array.isArray(claimed) || claimed.length === 0) {
        return NextResponse.json({ error: "Ce code vient d'être utilisé par quelqu'un d'autre. Essaie un autre code." }, { status: 409 });
      }
    }

    if (total === 0) {
      if (partner) await incrementPartnerUsage(partner.id);
      return NextResponse.json({ free: true, days, subtotal, promotionDiscount, afterPromotions, basketDiscount, basketRate: basketRate * 100, partnerDiscount, huntDiscount, huntCode: huntCode || null, partnerName: partner?.name || null, total, deposit: 0, caution, gameNames });
    }
    const apiKey = process.env.SUMUP_API_KEY?.trim();
    const merchantCode = process.env.SUMUP_MERCHANT_CODE?.trim();
    if (!apiKey || !merchantCode) {
      if (huntCode) await releaseHuntCode(huntCode, checkoutReference);
      return NextResponse.json({ error: "Configuration SumUp incomplète dans Vercel." }, { status: 500 });
    }
    const origin = new URL(request.url).origin;
    const paymentResponse = await fetch("https://api.sumup.com/v0.1/checkouts", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        checkout_reference: checkoutReference,
        amount: deposit,
        currency: "EUR",
        merchant_code: merchantCode,
        description: `Chat'Perlipopette - acompte location - ${gameNames.slice(0, 80)}`,
        redirect_url: `${origin}/reservation/retour?reference=${encodeURIComponent(checkoutReference)}`,
        hosted_checkout: { enabled: true },
      }),
      cache: "no-store",
    }).catch(async (error) => {
      if (huntCode) await releaseHuntCode(huntCode, checkoutReference);
      throw error;
    });
    const payment = await paymentResponse.json().catch(() => ({}));
    if (!paymentResponse.ok || !payment.hosted_checkout_url || !payment.id) {
      console.error("SumUp deposit checkout error:", paymentResponse.status, payment);
      if (huntCode) await releaseHuntCode(huntCode, checkoutReference);
      return NextResponse.json({ error: "SumUp n'a pas pu créer le paiement de l'acompte. Réessaie plus tard." }, { status: 502 });
    }
    const savedPayment = await fetch(supabaseUrl + "/rest/v1/game_reservations?reservation_group_id=eq." + encodeURIComponent(reservationGroupId), {
      method: "PATCH",
      headers: { apikey: supabaseKey, Authorization: "Bearer " + supabaseKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        payment_url: payment.hosted_checkout_url,
        payment_checkout_id: String(payment.id),
        payment_reference: checkoutReference,
        payment_created_at: new Date().toISOString(),
      }),
      cache: "no-store",
    });
    if (!savedPayment.ok) {
      console.error("Lien SumUp créé mais non enregistré:", savedPayment.status, await savedPayment.text());
      return NextResponse.json({ error: "SumUp a créé le paiement, mais son lien n'a pas pu être enregistré. Ne relance pas le paiement avant vérification.", checkoutUrl: payment.hosted_checkout_url, checkoutId: payment.id, reference: checkoutReference }, { status: 502 });
    }

    let emailSent = false;
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const customerEmail = String(groupRows[0].customer_email || "");
    if (resendKey && customerEmail) {
      const safeNames = gameNames.replace(/[&<>"']/g, (character: string) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character] || character));
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "Chat’Perlipopette <reservation@thechatperlipopette.com>",
          to: [customerEmail],
          subject: "Votre réservation Chat’Perlipopette est acceptée",
          html: "<p>Bonjour,</p><p>Votre demande pour " + safeNames + " a été acceptée.</p><p>Votre acompte est de <strong>" + deposit.toFixed(2) + " €</strong>.</p><p><a href=\"" + payment.hosted_checkout_url + "\">Régler mon acompte avec SumUp</a></p><p>Merci,<br>Chat’Perlipopette</p>",
        }),
        cache: "no-store",
      }).catch(() => null);
      emailSent = Boolean(emailResponse?.ok);
      if (!emailSent) console.error("E-mail de paiement non envoyé via Resend:", emailResponse?.status);
    } else {
      console.error("E-mail de paiement non envoyé : RESEND_API_KEY ou e-mail client manquant.");
    }

    if (partner) await incrementPartnerUsage(partner.id);
    return NextResponse.json({
      checkoutUrl: payment.hosted_checkout_url, checkoutId: payment.id, reference: checkoutReference,
      days, subtotal, promotionDiscount, afterPromotions, basketDiscount, basketRate: basketRate * 100, partnerDiscount, huntDiscount, huntCode: huntCode || null,
      partnerName: partner?.name || null, total, deposit, caution, gameNames, emailSent,
    });
  } catch (error) {
    console.error("Reservation deposit checkout error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de préparer le paiement." }, { status: 500 });
  }
}

async function getActivePromotions(): Promise<SitePromotion[]> {
  const config = getConfig();
  if (!config) return [];
  try {
    const response = await fetch(
      `${config.url}/rest/v1/site_announcements?select=id,title,message,badge,discount,category,starts_at,ends_at&active=eq.true`,
      { headers: { apikey: config.key, Authorization: `Bearer ${config.key}` }, cache: "no-store" }
    );
    if (!response.ok) return [];
    const rows = await response.json() as SitePromotion[];
    const now = Date.now();
    return rows.filter((item) =>
      (!item.starts_at || new Date(item.starts_at).getTime() <= now) &&
      (!item.ends_at || new Date(item.ends_at).getTime() >= now)
    );
  } catch {
    return [];
  }
}

async function incrementPartnerUsage(id: string) {
  const config = getConfig();
  if (!config) return;
  // Une utilisation est comptabilisée lorsqu'un checkout est créé (ou que la location est gratuite).
  const read = await fetch(`${config.url}/rest/v1/partners?id=eq.${encodeURIComponent(id)}&select=usage_count`, {
    headers: { apikey: config.key, Authorization: `Bearer ${config.key}` }, cache: "no-store",
  });
  if (!read.ok) return;
  const rows = await read.json();
  const count = Number(rows?.[0]?.usage_count || 0);
  await fetch(`${config.url}/rest/v1/partners?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { apikey: config.key, Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ usage_count: count + 1 }), cache: "no-store",
  });
}

async function releaseHuntCode(code: string, reference: string) {
  const config = getConfig();
  if (!config) return;
  await fetch(`${config.url}/rest/v1/rpc/release_hunt_code`, {
    method: "POST",
    headers: { apikey: config.key, Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_code: code, p_reference: reference }),
    cache: "no-store",
  }).catch(() => {});
}

async function createLegacyCheckout(request: NextRequest, amount: number, game: string) {
  const apiKey = process.env.SUMUP_API_KEY?.trim();
  const merchantCode = process.env.SUMUP_MERCHANT_CODE?.trim();
  if (!apiKey || !merchantCode) return NextResponse.json({ error: "Configuration SumUp incomplète dans Vercel." }, { status: 500 });
  const origin = new URL(request.url).origin;
  const checkoutReference = `cp-acompte-${randomUUID()}`;
  const response = await fetch("https://api.sumup.com/v0.1/checkouts", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ checkout_reference: checkoutReference, amount: Math.round(amount * 100) / 100, currency: "EUR", merchant_code: merchantCode, description: `Chat'Perlipopette - acompte location - ${game.slice(0, 80)}`, redirect_url: `${origin}/reservation/retour?reference=${encodeURIComponent(checkoutReference)}`, hosted_checkout: { enabled: true } }),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.hosted_checkout_url || !data.id) return NextResponse.json({ error: "SumUp n'a pas pu créer le paiement de l'acompte. Réessaie plus tard." }, { status: 502 });
  return NextResponse.json({ checkoutUrl: data.hosted_checkout_url, checkoutId: data.id, reference: checkoutReference, amount: Math.round(amount * 100) / 100 });
}
