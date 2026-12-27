import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getPartnerById, getPartnerSessionId } from "@/lib/partner-access";
import { requireReservationEmail } from "@/lib/reservation-email-verification";
import { canRequestUnavailable } from "@/lib/catalogue-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ReservationInput = {
  game_code?: unknown;
  game_name?: unknown;
};

export async function POST(request: NextRequest) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
      .replace(/\/rest\/v1\/?$/i, "")
      .replace(/\/+$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !key) {
      return NextResponse.json({ error: "Configuration Supabase manquante." }, { status: 500 });
    }

    const body = await request.json();
    const items: ReservationInput[] = Array.isArray(body?.items) ? body.items : [body];
    const dateDebut = typeof body?.date_debut === "string" ? body.date_debut : "";
    const dateRetour = typeof body?.date_retour === "string" ? body.date_retour : "";
    const email = typeof body?.customer_email === "string" ? body.customer_email.trim().toLowerCase() : "";
    const customerName = typeof body?.customer_name === "string" ? body.customer_name.trim() : "";
    const customerPhone = typeof body?.customer_phone === "string" ? body.customer_phone.trim() : "";

    if (!items.length || items.length > 30 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dateDebut) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dateRetour) ||
        dateRetour <= dateDebut ||
        !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Informations de réservation invalides." }, { status: 400 });
    }

    if (!(await requireReservationEmail(request, email))) {
      return NextResponse.json({ error: "Vérifie ton adresse e-mail avant de continuer." }, { status: 403 });
    }

    const rows = items.map((item) => ({
      game_code: typeof item.game_code === "string" ? item.game_code.trim() : "",
      game_name: typeof item.game_name === "string" ? item.game_name.trim() : "",
    }));
    if (rows.some((row) => !row.game_code || !row.game_name) ||
        new Set(rows.map((row) => row.game_code)).size !== rows.length) {
      return NextResponse.json({ error: "Un jeu est invalide ou présent plusieurs fois dans le panier." }, { status: 400 });
    }

    const allowWaitlist = await canRequestUnavailable(request);
    const reservationGroupId = randomUUID();
    const partnerId = await getPartnerSessionId();
    const partner = partnerId ? await getPartnerById(partnerId) : null;
    const huntCode = typeof body?.hunt_code === "string" ? body.hunt_code.trim().toUpperCase() : "";
    const response = await fetch(`${url}/rest/v1/rpc/create_game_reservations`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_items: rows,
        p_date_debut: dateDebut,
        p_date_retour: dateRetour,
        p_customer_email: email,
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_allow_waitlist: allowWaitlist,
      }),
      cache: "no-store",
    });

    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = typeof result?.message === "string" ? result.message : "";
      if (detail.includes("STOCK_NOT_CONFIGURED")) {
        return NextResponse.json({ error: "Ce jeu n'a pas encore de quantité renseignée. La réservation n'a pas été créée. Contacte Chat’Perlipopette pour vérifier sa disponibilité." }, { status: 409 });
      }
      if (detail.includes("STOCK_UNAVAILABLE")) {
        return NextResponse.json({ error: "Un ou plusieurs jeux n'ont plus assez d'exemplaires disponibles sur ces dates. Modifie les dates ou contacte-nous." }, { status: 409 });
      }
      if (detail.includes("DUPLICATE_GAME")) {
        return NextResponse.json({ error: "Un jeu apparaît plusieurs fois dans le panier." }, { status: 400 });
      }
      console.error("Création atomique réservation Supabase:", response.status, result);
      return NextResponse.json({ error: "Impossible d'enregistrer la demande de réservation." }, { status: 502 });
    }

    const reservationIds = Array.isArray(result?.reservation_ids) ? result.reservation_ids : [];
    if (!reservationIds.length) {
      return NextResponse.json({ error: "Supabase n'a retourné aucune réservation." }, { status: 502 });
    }

    const linked = await fetch(
      `${url}/rest/v1/game_reservations?id=in.(${reservationIds.map((id: number | string) => encodeURIComponent(String(id))).join(",")})`,
      {
        method: "PATCH",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          reservation_group_id: reservationGroupId,
          reservation_partner_id: partner?.id || null,
          reservation_partner_name: partner?.name || null,
          reservation_partner_discount_type: partner?.discount_type || null,
          reservation_partner_discount_percent: partner?.discount_percent ?? null,
          reservation_hunt_code: huntCode || null,
        }),
        cache: "no-store",
      },
    );
    const linkedRows = linked.ok ? await linked.json().catch(() => []) : [];
    if (!linked.ok || !Array.isArray(linkedRows) || linkedRows.length !== reservationIds.length) {
      console.error("Association du groupe de réservations impossible:", linked.status);
      return NextResponse.json({ error: "La demande a été créée mais son regroupement a échoué. Contacte l'administrateur avant tout paiement." }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      reservationIds,
      reservationGroupId,
      waitlisted: Boolean(result?.waitlisted),
    });
  } catch (error) {
    console.error("Erreur API réservations:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de traiter la réservation." }, { status: 500 });
  }
}
