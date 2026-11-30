/**
 * /api/auth/…  passkey sign-in
 *   GET  status             → are you signed in, are there passkeys yet
 *   POST register/options   → start adding a passkey (needs your setup code, or an active session)
 *   POST register/verify    → save the passkey and sign you in
 *   POST login/options      → start signing in
 *   POST login/verify       → check the passkey and sign you in
 *   POST logout
 *   GET  devices            → your registered passkeys
 *   POST devices/remove     → remove one
 */
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { b64u, clearCookie, reply, sameText, sessionCookie, signedIn, type Env } from "../../../server/auth";

interface Cred { id: string; public_key: string; counter: number; transports: string | null; name: string | null; created_at: number; last_used: number | null }
const MAX_TRIES = 5, WINDOW = 15 * 60_000, CHALLENGE_TTL = 5 * 60_000;
const uid = () => b64u.enc(crypto.getRandomValues(new Uint8Array(16)));
const transportsOf = (c: Cred) => {
  try {
    return JSON.parse(c.transports ?? "[]");
  } catch {
    return [];
  }
};

async function body<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}

async function saveChallenge(env: Env, kind: string, challenge: string) {
  const id = uid();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM challenges WHERE expires < ?").bind(Date.now()),
    env.DB.prepare("INSERT INTO challenges (id, challenge, kind, expires) VALUES (?, ?, ?, ?)").bind(id, challenge, kind, Date.now() + CHALLENGE_TTL),
  ]);
  return id;
}
async function takeChallenge(env: Env, id: string, kind: string) {
  const row = await env.DB.prepare("SELECT challenge, kind, expires FROM challenges WHERE id = ?").bind(id ?? "").first<{ challenge: string; kind: string; expires: number }>();
  await env.DB.prepare("DELETE FROM challenges WHERE id = ?").bind(id ?? "").run();
  return row && row.kind === kind && row.expires > Date.now() ? row.challenge : null;
}

async function tooManyTries(env: Env, key: string) {
  const row = await env.DB.prepare("SELECT count, reset_at FROM attempts WHERE key = ?").bind(key).first<{ count: number; reset_at: number }>();
  return !!row && row.reset_at > Date.now() && row.count >= MAX_TRIES;
}
async function recordFail(env: Env, key: string) {
  await env.DB.prepare(
    `INSERT INTO attempts (key, count, reset_at) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET count = CASE WHEN attempts.reset_at < ? THEN 1 ELSE attempts.count + 1 END,
                                    reset_at = CASE WHEN attempts.reset_at < ? THEN excluded.reset_at ELSE attempts.reset_at END`,
  ).bind(key, Date.now() + WINDOW, Date.now(), Date.now()).run();
}

export const onRequest = async ({ request, env, params }: { request: Request; env: Env; params: { path?: string[] } }) => {
  const url = new URL(request.url);
  const rpID = url.hostname, origin = url.origin;
  const route = `${request.method} ${(params.path ?? []).join("/")}`;
  const ready = !!env.SESSION_SECRET && !!env.SETUP_CODE;
  const creds = async () => (await env.DB.prepare("SELECT * FROM credentials ORDER BY created_at").all<Cred>()).results;

  if (route === "GET status") {
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM credentials").first<number>("n");
    return reply({ ready, signedIn: await signedIn(request, env), hasPasskeys: (n ?? 0) > 0 });
  }
  if (!ready) return reply({ error: "Sign-in isn't set up on the server yet." }, 503);

  if (route === "POST register/options") {
    const b = await body<{ setupCode?: string }>(request);
    if (!(await signedIn(request, env))) {
      const key = `setup:${request.headers.get("cf-connecting-ip") ?? "local"}`;
      if (await tooManyTries(env, key)) return reply({ error: "Too many wrong codes. Try again in 15 minutes." }, 429);
      if (!sameText(String(b.setupCode ?? "").trim(), env.SETUP_CODE!)) {
        await recordFail(env, key);
        return reply({ error: "That setup code isn't right." }, 403);
      }
    }
    const existing = await creds();
    const options = await generateRegistrationOptions({
      rpName: "Momentum", rpID, userName: "me", userDisplayName: "Momentum",
      userID: new TextEncoder().encode("momentum-owner"), attestationType: "none",
      excludeCredentials: existing.map((c) => ({ id: c.id, transports: transportsOf(c) })),
      authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
    });
    return reply({ challengeId: await saveChallenge(env, "reg", options.challenge), options });
  }

  if (route === "POST register/verify") {
    const b = await body<{ challengeId: string; response: any; deviceName?: string }>(request); // eslint-disable-line @typescript-eslint/no-explicit-any
    const challenge = await takeChallenge(env, b.challengeId, "reg");
    if (!challenge) return reply({ error: "That took too long. Please try again." }, 400);
    let v;
    try {
      v = await verifyRegistrationResponse({ response: b.response, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: false });
    } catch (e) {
      return reply({ error: `Passkey not accepted: ${(e as Error).message}` }, 400);
    }
    if (!v.verified || !v.registrationInfo) return reply({ error: "Passkey not accepted." }, 400);
    const c = v.registrationInfo.credential;
    await env.DB.prepare("INSERT OR REPLACE INTO credentials (id, public_key, counter, transports, name, created_at, last_used) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(c.id, b64u.enc(c.publicKey), c.counter, JSON.stringify(c.transports ?? b.response?.response?.transports ?? []),
        String(b.deviceName ?? "This device").slice(0, 60), Date.now(), Date.now()).run();
    return reply({ ok: true }, 200, await sessionCookie(env, url));
  }

  if (route === "POST login/options") {
    const existing = await creds();
    if (!existing.length) return reply({ error: "No passkeys yet. Set up this device first." }, 404);
    const options = await generateAuthenticationOptions({
      rpID, userVerification: "preferred", allowCredentials: existing.map((c) => ({ id: c.id, transports: transportsOf(c) })),
    });
    return reply({ challengeId: await saveChallenge(env, "login", options.challenge), options });
  }

  if (route === "POST login/verify") {
    const b = await body<{ challengeId: string; response: any }>(request); // eslint-disable-line @typescript-eslint/no-explicit-any
    const challenge = await takeChallenge(env, b.challengeId, "login");
    if (!challenge) return reply({ error: "That took too long. Please try again." }, 400);
    const cred = await env.DB.prepare("SELECT * FROM credentials WHERE id = ?").bind(String(b.response?.id ?? "")).first<Cred>();
    if (!cred) return reply({ error: "This passkey isn't registered here." }, 400);
    let v;
    try {
      v = await verifyAuthenticationResponse({
        response: b.response, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: false,
        credential: { id: cred.id, publicKey: b64u.dec(cred.public_key), counter: cred.counter, transports: transportsOf(cred) },
      });
    } catch (e) {
      return reply({ error: `Passkey not accepted: ${(e as Error).message}` }, 400);
    }
    if (!v.verified) return reply({ error: "Passkey not accepted." }, 400);
    await env.DB.prepare("UPDATE credentials SET counter = ?, last_used = ? WHERE id = ?").bind(v.authenticationInfo.newCounter, Date.now(), cred.id).run();
    return reply({ ok: true }, 200, await sessionCookie(env, url));
  }

  if (route === "POST logout") return reply({ ok: true }, 200, clearCookie);

  if (!(await signedIn(request, env))) return reply({ error: "Sign in first" }, 401);

  if (route === "GET devices")
    return reply({ devices: (await creds()).map((c) => ({ id: c.id, name: c.name, createdAt: c.created_at, lastUsed: c.last_used })) });

  if (route === "POST devices/remove") {
    const b = await body<{ id: string }>(request);
    await env.DB.prepare("DELETE FROM credentials WHERE id = ?").bind(String(b.id ?? "")).run();
    return reply({ ok: true });
  }

  return reply({ error: "Not found" }, 404);
};
