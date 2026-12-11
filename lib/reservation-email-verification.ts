import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const CHALLENGE_COOKIE = "cp_reservation_email_challenge";
const VERIFIED_COOKIE = "cp_reservation_email_verified";
const CODE_TTL = 10 * 60;
const VERIFIED_TTL = 30 * 60;

function secret() {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) throw new Error("Configuration Resend manquante.");
  return createHmac("sha256", key).update("chatperlipopette:reservation-email:v1").digest();
}
function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("hex");
}
function encode(payload: Record<string, unknown>) {
  const value = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return value + "." + sign(value);
}
function decode<T extends Record<string, unknown>>(value?: string): T | null {
  if (!value) return null;
  const [data, signature] = value.split(".");
  if (!data || !signature) return null;
  const expected = Buffer.from(sign(data), "hex");
  let actual: Buffer;
  try { actual = Buffer.from(signature, "hex"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try { return JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as T; } catch { return null; }
}
export function normalizedEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
export function setChallengeCookie(response: NextResponse, email: string, code: string, sentAt: number) {
  const payload = { email, hash: sign(code), exp: Math.floor(Date.now()/1000) + CODE_TTL, sentAt, attempts: 0 };
  response.cookies.set(CHALLENGE_COOKIE, encode(payload), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: CODE_TTL });
}
export function challengeFor(request: NextRequest) {
  return decode<{email:string;hash:string;exp:number;sentAt:number;attempts:number}>(request.cookies.get(CHALLENGE_COOKIE)?.value);
}
export function incrementChallengeAttempts(response: NextResponse, challenge: {email:string;hash:string;exp:number;sentAt:number;attempts:number}) {\n  const remaining = Math.max(1, challenge.exp - Math.floor(Date.now()/1000));\n  response.cookies.set(CHALLENGE_COOKIE, encode({ ...challenge, attempts: challenge.attempts + 1 }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: remaining });\n}\nexport function verifyCodeHash(code: string, hash: string) {
  const a = Buffer.from(sign(code), "hex"), b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a,b);
}
export function setVerifiedCookie(response: NextResponse, email: string) {
  response.cookies.set(VERIFIED_COOKIE, encode({ email, exp: Math.floor(Date.now()/1000) + VERIFIED_TTL }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: VERIFIED_TTL });
  response.cookies.set(CHALLENGE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
export function hasVerifiedEmail(request: NextRequest, email: string) {
  const payload = decode<{email:string;exp:number}>(request.cookies.get(VERIFIED_COOKIE)?.value);
  return Boolean(payload && payload.email === normalizedEmail(email) && payload.exp > Math.floor(Date.now()/1000));
}
export async function hasConfirmedCustomerEmail(request: NextRequest, email: string) {
  const token = request.cookies.get("cp_customer_access")?.value;
  if (!token) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const anon = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) return false;
  const response = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
  if (!response?.ok) return false;
  const user = await response.json().catch(() => ({}));
  return Boolean(user.email_confirmed_at && normalizedEmail(user.email) === normalizedEmail(email));
}
export async function requireReservationEmail(request: NextRequest, email: string) {
  return hasVerifiedEmail(request, email) || await hasConfirmedCustomerEmail(request, email);
}
