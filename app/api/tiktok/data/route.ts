import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

type Connection = {
  tiktok_open_id: string;
  display_name: string | null;
  access_token_encrypted: string;
  refresh_token_encrypted: string;
  access_token_expires_at: string;
  refresh_token_expires_at: string;
  scopes: string[];
};

function decryptToken(value: string, encodedKey: string): string {
  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== 32) throw new Error("Invalid encryption configuration.");
  const [ivPart, tagPart, dataPart] = value.split(".");
  if (!ivPart || !tagPart || !dataPart) throw new Error("Invalid encrypted token.");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

function readSession(value: string | undefined, encodedKey: string): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [openId, expires, signature] = parts;
  if (!openId || !/^\d+$/.test(expires) || Number(expires) < Date.now() || !signature) return null;
  const expected = createHmac("sha256", Buffer.from(encodedKey, "base64"))
    .update(`${openId}.${expires}`).digest();
  let actual: Buffer;
  try { actual = Buffer.from(signature, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  return openId;
}

async function supabaseRpc<T>(name: string, body: unknown): Promise<T> {
  const base = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !secret) throw new Error("Storage configuration unavailable.");
  const response = await fetch(`${base.replace(/\/$/, "")}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: secret, Authorization: `Bearer ${secret}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Secure storage request failed.");
  return response.json() as Promise<T>;
}

function encryptToken(value: string, encodedKey: string): string {
  const key = Buffer.from(encodedKey, "base64");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

async function refreshAccessToken(connection: Connection, encryptionKey: string): Promise<string> {
  if (Date.parse(connection.refresh_token_expires_at) <= Date.now()) {
    throw new Error("TikTok session expired. Reconnect your account.");
  }
  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  if (!clientKey || !clientSecret) throw new Error("TikTok configuration unavailable.");

  const refreshToken = decryptToken(connection.refresh_token_encrypted, encryptionKey);
  const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const payload = await response.json().catch(() => ({}));
  const token = payload?.data;
  if (!response.ok || payload?.error || !token?.access_token || !token?.refresh_token) {
    throw new Error("TikTok session expired. Reconnect your account.");
  }

  const base = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !secret) throw new Error("Storage configuration unavailable.");
  const stored = await fetch(`${base.replace(/\\/$/, "")}/rest/v1/rpc/store_tiktok_connection`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: secret, Authorization: `Bearer ${secret}` },
    body: JSON.stringify({
      p_tiktok_open_id: connection.tiktok_open_id,
      p_display_name: connection.display_name,
      p_access_token_encrypted: encryptToken(token.access_token, encryptionKey),
      p_refresh_token_encrypted: encryptToken(token.refresh_token, encryptionKey),
      p_access_token_expires_at: new Date(Date.now() + Number(token.expires_in || 86400) * 1000).toISOString(),
      p_refresh_token_expires_at: new Date(Date.now() + Number(token.refresh_expires_in || 0) * 1000).toISOString(),
      p_scopes: String(token.scope || (connection.scopes || []).join(",")).split(",").filter(Boolean),
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!stored.ok) throw new Error("Could not update the encrypted TikTok session.");
  return token.access_token as string;
}

export async function GET(request: NextRequest) {
  const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY;
  if (!encryptionKey) return NextResponse.json({ error: "Configuration serveur incomplète." }, { status: 503 });
  const openId = readSession(request.cookies.get("tiktok_session")?.value, encryptionKey);
  if (!openId) return NextResponse.json({ error: "Connecte ton compte TikTok pour continuer." }, { status: 401 });

  try {
    const rows = await supabaseRpc<Connection[]>("get_tiktok_connection", { p_tiktok_open_id: openId });
    const connection = Array.isArray(rows) ? rows[0] : undefined;
    if (!connection) return NextResponse.json({ error: "Connexion TikTok introuvable. Reconnecte ton compte." }, { status: 401 });

    const scopes = new Set(connection.scopes || []);
    const required = ["user.info.basic", "user.info.profile", "user.info.stats", "video.list"];
    const missing = required.filter((scope) => !scopes.has(scope));
    if (missing.length) {
      return NextResponse.json({ error: "Certaines autorisations manquent. Reconnecte TikTok après leur activation." }, { status: 403 });
    }

    const accessToken = Date.parse(connection.access_token_expires_at) <= Date.now()
      ? await refreshAccessToken(connection, encryptionKey)
      : decryptToken(connection.access_token_encrypted, encryptionKey);

    const profileUrl = new URL("https://open.tiktokapis.com/v2/user/info/");
    profileUrl.searchParams.set("fields", "open_id,avatar_url,display_name,bio_description,profile_deep_link,is_verified,username,follower_count,following_count,likes_count,video_count");
    const [profileResponse, videosResponse] = await Promise.all([
      fetch(profileUrl, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) }),
      fetch("https://open.tiktokapis.com/v2/video/list/?fields=id,create_time,cover_image_url,share_url,video_description,duration,title,embed_link,like_count,comment_count,share_count,view_count&max_count=20", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ max_count: 20 }),
        signal: AbortSignal.timeout(15000),
      }),
    ]);
    const [profilePayload, videosPayload] = await Promise.all([
      profileResponse.json().catch(() => ({})),
      videosResponse.json().catch(() => ({})),
    ]);

    if (!profileResponse.ok || profilePayload?.error?.code && profilePayload.error.code !== "ok") {
      return NextResponse.json({ error: "TikTok n'a pas autorisé la lecture du profil. Vérifie l'approbation des scopes." }, { status: 502 });
    }
    if (!videosResponse.ok || videosPayload?.error?.code && videosPayload.error.code !== "ok") {
      return NextResponse.json({ error: "TikTok n'a pas autorisé la lecture des vidéos. Vérifie Display API et le scope video.list." }, { status: 502 });
    }

    return NextResponse.json({
      profile: profilePayload?.data?.user || null,
      videos: videosPayload?.data?.videos || [],
      fetchedAt: new Date().toISOString(),
      hasMore: Boolean(videosPayload?.data?.has_more),
      cursor: videosPayload?.data?.cursor ?? null,
    }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Impossible de récupérer les données TikTok.";
    const status = message.includes("Reconnect") ? 401 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
