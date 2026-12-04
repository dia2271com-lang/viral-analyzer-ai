import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const redirectUri = process.env.TIKTOK_REDIRECT_URI || "https://viral-analyzer-ai.vercel.app/api/auth/tiktok/callback";

  if (!clientKey) {
    return NextResponse.redirect(new URL("/?tiktok=setup_required", "https://viral-analyzer-ai.vercel.app"));
  }

  const state = randomBytes(32).toString("hex");
  const authorizeUrl = new URL("https://www.tiktok.com/v2/auth/authorize/");
  authorizeUrl.searchParams.set("client_key", clientKey);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("scope", "user.info.basic,user.info.profile,user.info.stats,video.list");
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set("tiktok_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/auth/tiktok/callback",
    maxAge: 600,
  });
  return response;
}
