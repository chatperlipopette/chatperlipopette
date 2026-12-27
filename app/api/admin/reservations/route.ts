import { NextRequest, NextResponse } from "next/server";
import { isAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Session administrateur invalide." }, { status: 401 });
  }

  try {
    const { id, status } = await request.json();
    if (!Number.isInteger(Number(id)) || !["pending", "confirmed", "cancelled"].includes(status)) {
      return NextResponse.json({ error: "Modification invalide." }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
      .replace(/\/rest\/v1\/?$/i, "")
      .replace(/\/+$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !key) return NextResponse.json({ error: "Configuration Supabase manquante." }, { status: 500 });

    if (status === "confirmed") {
      const confirmResponse = await fetch(`${url}/rest/v1/rpc/confirm_game_reservation`, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_reservation_id: Number(id) }),
        cache: "no-store",
      });
      if (!confirmResponse.ok) {
        const detail = await confirmResponse.text();
        if (detail.includes("STOCK_NOT_CONFIGURED")) {
          return NextResponse.json({ error: "Le nombre réel d'exemplaires de ce jeu n'est pas renseigné. Renseigne son stock dans Gestion des jeux avant de confirmer." }, { status: 409 });
        }
        if (detail.includes("STOCK_REDUCED_BELOW_RESERVED")) {
          return NextResponse.json({ error: "Le stock actuel est inférieur au nombre de demandes déjà enregistrées. Augmente le stock ou refuse une autre demande avant d'accepter celle-ci." }, { status: 409 });
        }
        if (detail.includes("RESERVATION_NOT_FOUND")) {
          return NextResponse.json({ error: "Réservation introuvable." }, { status: 404 });
        }
        console.error("Validation réservation:", confirmResponse.status, detail.slice(0, 300));
        return NextResponse.json({ error: "Impossible de valider cette réservation." }, { status: 502 });
      }
      const read = await fetch(`${url}/rest/v1/game_reservations?id=eq.${encodeURIComponent(String(id))}&select=*`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      });
      const rows = read.ok ? await read.json() : [];
      const reservation = rows[0] || { id, status: "confirmed" };
      let payment: Record<string, unknown> | null = null;
      let paymentError = "";
      const groupId = typeof reservation.reservation_group_id === "string" ? reservation.reservation_group_id : "";
      if (groupId) {
        const groupRead = await fetch(
          `${url}/rest/v1/game_reservations?reservation_group_id=eq.${encodeURIComponent(groupId)}&select=id,status,payment_url&order=id.asc`,
          { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" },
        );
        const groupRows = groupRead.ok ? await groupRead.json().catch(() => []) : [];
        const allConfirmed = Array.isArray(groupRows) && groupRows.length > 0 && groupRows.every((row: { status?: string }) => row.status === "confirmed");
        const existingPayment = Array.isArray(groupRows) ? groupRows.find((row: { payment_url?: string | null }) => row.payment_url) : null;
        if (allConfirmed && !existingPayment) {
          const paymentResponse = await fetch(new URL("/api/reservation/acompte", request.url), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(request.headers.get("cookie") ? { cookie: request.headers.get("cookie") as string } : {}),
            },
            body: JSON.stringify({ reservation_group_id: groupId }),
            cache: "no-store",
          });
          const paymentResult = await paymentResponse.json().catch(() => ({}));
          if (paymentResponse.ok) {
            payment = paymentResult;
            if (paymentResult.emailSent === false) paymentError = "Le lien SumUp a été créé et conservé, mais l'e-mail n'a pas été envoyé. Copie le lien depuis l'administration et transmets-le au client.";
          } else paymentError = paymentResult.error || "La réservation est acceptée, mais la création du paiement a échoué.";
        } else if (existingPayment?.payment_url) {
          payment = { checkoutUrl: existingPayment.payment_url, alreadyCreated: true };
        }
      }
      return NextResponse.json({ success: true, reservation, payment, paymentError });
    }

    const response = await fetch(
      `${url}/rest/v1/game_reservations?id=eq.${encodeURIComponent(String(id))}`,
      {
        method: "PATCH",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({ status }),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      console.error("Mise à jour réservation:", response.status, (await response.text()).slice(0, 300));
      return NextResponse.json({ error: "Supabase n'a pas pu modifier cette réservation." }, { status: 502 });
    }
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "Réservation introuvable." }, { status: 404 });
    }
    return NextResponse.json({ success: true, reservation: rows[0] });
  } catch {
    return NextResponse.json({ error: "Impossible de modifier la réservation." }, { status: 500 });
  }
}
