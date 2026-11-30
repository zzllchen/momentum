/**
 * Sign-in with passkeys. After a passkey check the server sets a signed session cookie (HMAC with SESSION_SECRET).
 * There's one owner ("me"): every device you register with your setup code signs in as you.
 */
export interface Env {
  DB: D1Database;
  SESSION_SECRET?: string; // random key that signs the session cookie (Cloudflare secret)
  SETUP_CODE?: string; // your private code for registering a new device (Cloudflare secret)
  DEV_EMAIL?: string; // local testing only (.dev.vars), never set on Cloudflare
}

// minimal D1 types so this folder doesn't need extra packages
export interface D1Result<T> { results: T[] }
export interface D1Prepared {
  bind(...v: unknown[]): D1Prepared;
  first<T = unknown>(col?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<unknown>;
}
export interface D1Database {
  prepare(sql: string): D1Prepared;
  batch(stmts: D1Prepared[]): Promise<unknown>;
}

export const OWNER = "me";
const COOKIE = "mom_s";
export const SESSION_DAYS = 60;
const enc = new TextEncoder();

export const b64u = {
  enc: (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)),
};

async function sign(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u.enc(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

/** compare two strings without leaking where they differ */
export function sameText(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function sessionCookie(env: Env, url: URL) {
  const payload = b64u.enc(enc.encode(JSON.stringify({ sub: OWNER, exp: Date.now() + SESSION_DAYS * 86400_000 })));
  const value = `${payload}.${await sign(env.SESSION_SECRET!, payload)}`;
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

export async function signedIn(request: Request, env: Env) {
  if (!env.SESSION_SECRET) return false;
  const raw = request.headers.get("cookie")?.match(new RegExp(`${COOKIE}=([^;]+)`))?.[1];
  if (!raw) return false;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig || !sameText(sig, await sign(env.SESSION_SECRET, payload))) return false;
  try {
    const p = JSON.parse(new TextDecoder().decode(b64u.dec(payload)));
    return p.sub === OWNER && p.exp > Date.now();
  } catch {
    return false;
  }
}

/** the data owner for this request, or null if not signed in */
export async function whoIs(request: Request, env: Env): Promise<string | null> {
  if (await signedIn(request, env)) return OWNER;
  if (env.DEV_EMAIL) return env.DEV_EMAIL;
  return null;
}

export const reply = (body: unknown, status = 200, cookie?: string) => {
  const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store" };
  if (cookie) headers["set-cookie"] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
};
