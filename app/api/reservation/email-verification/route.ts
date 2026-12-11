import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { challengeFor, incrementChallengeAttempts, normalizedEmail, setChallengeCookie, setVerifiedCookie, verifyCodeHash } from "@/lib/reservation-email-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = body?.action;
    const email = normalizedEmail(body?.email);
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Saisis une adresse e-mail valide." }, { status: 400 });
    }
    if (action === "send") {
      const previous = challengeFor(request);
      if (previous && previous.email === email && previous.exp > Math.floor(Date.now()/1000) && Date.now() - previous.sentAt < 60_000) {
        return NextResponse.json({ error: "Patiente une minute avant de demander un nouveau code." }, { status: 429 });
      }
      const apiKey = process.env.RESEND_API_KEY?.trim();
      if (!apiKey) return NextResponse.json({ error: "Le service d'e-mail n'est pas configuré." }, { status: 503 });
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "Chat’Perlipopette <reservation@thechatperlipopette.com>",
          to: [email],
          subject: "Ton code de vérification Chat’Perlipopette",
          html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#24211b"><h1>Vérifie ton adresse e-mail</h1><p>Voici ton code pour continuer ta réservation :</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#fff8e8;padding:18px;text-align:center;border-radius:12px">${code}</p><p>Ce code est valable 10 minutes. Si tu n'es pas à l'origine de cette demande, ignore ce message.</p></div>`,
        }),
        cache: "no-store",
      });
      if (!response.ok) {
        const detail = await response.text();
        console.error("Resend réservation:", response.status, detail.slice(0, 250));
        return NextResponse.json({ error: "L'e-mail n'a pas pu être envoyé. Réessaie dans un instant." }, { status: 502 });
      }
      const result = NextResponse.json({ success: true, message: "Code envoyé. Vérifie aussi tes courriers indésirables." });
      setChallengeCookie(result, email, code, Date.now());
      return result;
    }
    if (action === "verify") {
      const code = typeof body?.code === "string" ? body.code.trim() : "";
      const challenge = challengeFor(request);
      if (!challenge || challenge.email !== email || challenge.exp <= Math.floor(Date.now()/1000)) {
        return NextResponse.json({ error: "Le code a expiré. Demande-en un nouveau." }, { status: 400 });
      }
      if (challenge.attempts >= 5) {
        return NextResponse.json({ error: "Trop de tentatives. Demande un nouveau code." }, { status: 429 });
      }
      if (!/^\d{6}$/.test(code) || !verifyCodeHash(code, challenge.hash)) {
        const failed = NextResponse.json({ error: "Code incorrect. Vérifie les 6 chiffres reçus." }, { status: 400 });
        incrementChallengeAttempts(failed, challenge);
        return failed;
      }
      const result = NextResponse.json({ success: true, message: "Adresse e-mail vérifiée. Tu peux continuer." });
      setVerifiedCookie(result, email);
      return result;
    }
    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (error) {
    console.error("Vérification e-mail réservation:", error);
    return NextResponse.json({ error: "Impossible de vérifier l'adresse e-mail." }, { status: 500 });
  }
}
