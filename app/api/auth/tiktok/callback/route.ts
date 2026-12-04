import { createCipheriv, createHmac, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

function encryptToken(value: string, encodedKey: string): string {
  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString("base64url")).join(".");
}

function signedSession(openId: string, encodedKey: string): string {
  const expires = String(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const payload = `${openId}.${expires}`;
  const key = Buffer.from(encodedKey, "base64");
  const signature = createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function homeUrl(status: string) {
  const url = new URL("/", "https://viral-analyzer-ai.vercel.app");
  url.searchParams.set("tiktok", status);
  return url;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const providerError = url.searchParams.get("error");
  const expectedState = request.cookies.get("tiktok_oauth_state")?.value;

  const redirect = (status: string) => {
    const response = NextResponse.redirect(homeUrl(status));
    response.cookies.delete("tiktok_oauth_state");
    return response;
  };

  if (providerError) return redirect("denied");
  if (!state || !expectedState || state !== expectedState || !code) return redirect("invalid_state");

  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  const redirectUri = process.env.TIKTOK_REDIRECT_URI || "https://viral-analyzer-ai.vercel.app/api/auth/tiktok/callback";
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const encryptionKey = process.env.TOKEN_ENCRYPTION_KEY;

  if (!clientKey || !clientSecret || !supabaseUrl || !supabaseSecret || !encryptionKey) {
    return redirect("setup_required");
  }

  try {
    const tokenResponse = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(20000),
    });

    const tokenPayload = await tokenResponse.json();
    if (!tokenResponse.ok || tokenPayload?.error || !tokenPayload?.data?.access_token ||
        !tokenPayload?.data?.refresh_token || !tokenPayload?.data?.open_id) {
      return redirect("token_error");
    }

    const token = tokenPayload.data;
    const profileResponse = await fetch(
      "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name",
      { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(12000) }
    );
    const profilePayload = await profileResponse.json().catch(() => ({}));
    const displayName = profileResponse.ok && typeof profilePayload?.data?.user?.display_name === "string"
      ? profilePayload.data.user.display_name
      : null;

    const stored = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/store_tiktok_connection`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseSecret,
        Authorization: `Bearer ${supabaseSecret}`,
      },
      body: JSON.stringify({
        p_tiktok_open_id: token.open_id,
        p_display_name: displayName,
        p_access_token_encrypted: encryptToken(token.access_token, encryptionKey),
        p_refresh_token_encrypted: encryptToken(token.refresh_token, encryptionKey),
        p_access_token_expires_at: new Date(Date.now() + Number(token.expires_in || 0) * 1000).toISOString(),
        p_refresh_token_expires_at: new Date(Date.now() + Number(token.refresh_expires_in || 0) * 1000).toISOString(),
        p_scopes: String(token.scope || "").split(",").filter(Boolean),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!stored.ok) return redirect("storage_error");
    const response = NextResponse.redirect(homeUrl("connected"));
    response.cookies.delete("tiktok_oauth_state");
    response.cookies.set("tiktok_session", signedSession(token.open_id, encryptionKey), {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 30 * 24 * 60 * 60,
    });
    return response;
  } catch {
    return redirect("connection_error");
  }
}
