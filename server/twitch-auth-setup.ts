// One-time setup script: gets a Twitch refresh_token via OAuth and saves it
// locally so the real backend can use it without a browser every time.
//
// Requires TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET env vars (see .env).
// Run with: node --env-file=.env server/twitch-auth-setup.ts

import http from "node:http";
import { exec } from "node:child_process";
import { writeFile } from "node:fs/promises";

const PORT = 3000;
const REDIRECT_URI = `http://localhost:${PORT}/callback`;
const SCOPE = "user:read:chat";
const TOKEN_FILE = new URL("./twitch-token.json", import.meta.url);

const clientId = process.env.TWITCH_CLIENT_ID;
const clientSecret = process.env.TWITCH_CLIENT_SECRET;

if (!clientId || !clientSecret) {
  console.error("Missing TWITCH_CLIENT_ID or TWITCH_CLIENT_SECRET env vars.");
  process.exit(1);
}

const authorizeUrl = new URL("https://id.twitch.tv/oauth2/authorize");
authorizeUrl.searchParams.set("client_id", clientId);
authorizeUrl.searchParams.set("redirect_uri", REDIRECT_URI);
authorizeUrl.searchParams.set("response_type", "code");
authorizeUrl.searchParams.set("scope", SCOPE);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);

  if (url.pathname !== "/callback") {
    res.writeHead(404).end();
    return;
  }

  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");

  if (error || !code) {
    res.writeHead(400).end(`Authorization failed: ${error ?? "no code returned"}`);
    console.error("Authorization failed:", error ?? "no code returned");
    server.close();
    process.exit(1);
  }

  try {
    const tokenResponse = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: REDIRECT_URI,
      }),
    });

    if (!tokenResponse.ok) {
      throw new Error(`Twitch token exchange failed: ${tokenResponse.status} ${await tokenResponse.text()}`);
    }

    const tokens = await tokenResponse.json();
    await writeFile(TOKEN_FILE, JSON.stringify({ refresh_token: tokens.refresh_token }, null, 2));

    res.writeHead(200).end("Success! You can close this tab.");
    console.log(`Saved refresh token to ${TOKEN_FILE.pathname}`);
  } catch (err) {
    res.writeHead(500).end("Something went wrong — check the terminal.");
    console.error(err);
  } finally {
    server.close();
  }
});

server.listen(PORT, () => {
  console.log(`Listening on ${REDIRECT_URI}`);
  console.log(`Opening authorize URL:\n${authorizeUrl}`);

  const openCommand = process.platform === "win32" ? `start "" "${authorizeUrl}"` : `open "${authorizeUrl}"`;
  exec(openCommand);
});
