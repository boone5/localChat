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

/* 
One-time setup (do once, manually):
  1. Register an app on the Twitch Developer Console (https://dev.twitch.tv/console) → get a Client ID (and Client Secret, needed for refreshing tokens).
  2. Register a redirect URI — http://localhost:3000/callback (or whatever port you pick).
  3. Write a disposable script that:
    - Opens a local HTTP server on that port
    - Sends you to Twitch's authorize URL with scope user:read:chat
    - Catches the redirect, grabs the code param
    - Exchanges the code for an access_token and refresh_token via POST https://id.twitch.tv/oauth2/token
    - Saves the refresh_token to a local file (gitignored — it's a secret) and exits
  4. Add that file to .gitignore before you forget.

  Persistent backend (runs every time you go live):
  5. On startup, read the saved refresh_token and exchange it for a fresh access_token (grant_type=refresh_token request) — no browser interaction needed.
  6. Open the EventSub WebSocket to wss://eventsub.wss.twitch.tv/ws, receive session_welcome with session.id.
  7. Subscribe via Helix — POST /helix/eventsub/subscriptions with type: "channel.chat.message", using the fresh access_token, Client-Id, and the session_id from step 6.
  8. Handle incoming socket messages: notification (the actual chat messages, as structured JSON — map into your ViewerMessage shape), session_keepalive, and session_reconnect (Twitch asks you to reconnect to a new URL periodically — you're expected to honor it).
  9. Handle expiry mid-run: if a Helix call ever fails with an expired-token error, refresh using the saved refresh_token (same call as step 5) and retry — don't wait for a hard failure to think about this.
*/