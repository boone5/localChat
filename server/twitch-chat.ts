// Persistent backend: connects to Twitch chat via EventSub and forwards
// messages to the overlay. See the plan comment in twitch-auth-setup.ts.
//
// Requires TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET env vars (see .env).
// Run with: node --env-file=.env server/twitch-chat.ts

import { readFile, writeFile } from "node:fs/promises";
import { startOverlayServer, broadcast } from "./overlay-server.ts";
import type { ViewerMessage } from "./viewer-message.ts";

const TOKEN_FILE = new URL("./twitch-token.json", import.meta.url);
const EVENTSUB_WS_URL = "wss://eventsub.wss.twitch.tv/ws";
const RECONNECT_DELAY_MS = 5000;
const OVERLAY_PORT = 8787;

const clientId = process.env.TWITCH_CLIENT_ID;
const clientSecret = process.env.TWITCH_CLIENT_SECRET;

if (!clientId || !clientSecret) {
  console.error("Missing TWITCH_CLIENT_ID or TWITCH_CLIENT_SECRET env vars.");
  process.exit(1);
}

let accessToken: string;

// Exchanges the saved refresh_token for a fresh access_token. Twitch
// rotates the refresh_token on every use, so the new one is saved back to
// TOKEN_FILE — otherwise the next run would be left with a stale token.
// Also used to re-authenticate mid-run if a Helix call reports the access
// token has expired.
async function refreshAccessToken(): Promise<string> {
  let refreshToken: string;
  try {
    const saved = JSON.parse(await readFile(TOKEN_FILE, "utf-8"));
    refreshToken = saved.refresh_token;
  } catch {
    throw new Error(
      `Could not read ${TOKEN_FILE.pathname}. Run "npm run twitch:auth-setup" first.`,
    );
  }

  const response = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    throw new Error(`Twitch token refresh failed: ${response.status} ${await response.text()}`);
  }

  const tokens = await response.json();
  await writeFile(TOKEN_FILE, JSON.stringify({ refresh_token: tokens.refresh_token }, null, 2));

  accessToken = tokens.access_token;
  return accessToken;
}

// Resolves the token owner's own Helix user id. Used as both
// broadcaster_user_id and user_id in the chat subscription, since this
// backend always watches the channel it authorized with.
async function getOwnUserId(): Promise<string> {
  const response = await fetch("https://api.twitch.tv/helix/users", {
    headers: { Authorization: `Bearer ${accessToken}`, "Client-Id": clientId },
  });

  if (!response.ok) {
    throw new Error(`Twitch get-users failed: ${response.status} ${await response.text()}`);
  }

  const { data } = await response.json();
  return data[0].id as string;
}

// Subscribes an EventSub session to this channel's chat messages. If the
// access token has expired, refreshes it once (step 9) and retries.
async function subscribeToChatMessages(sessionId: string, userId: string): Promise<void> {
  const body = JSON.stringify({
    type: "channel.chat.message",
    version: "1",
    condition: { broadcaster_user_id: userId, user_id: userId },
    transport: { method: "websocket", session_id: sessionId },
  });

  const post = () =>
    fetch("https://api.twitch.tv/helix/eventsub/subscriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Client-Id": clientId,
        "Content-Type": "application/json",
      },
      body,
    });

  let response = await post();

  if (response.status === 401) {
    await refreshAccessToken();
    response = await post();
  }

  if (!response.ok) {
    throw new Error(`Twitch chat subscription failed: ${response.status} ${await response.text()}`);
  }
}

function toViewerMessage(event: any, timestamp: number): ViewerMessage {
  return {
    platform: "twitch",
    id: event.message_id,
    username: event.chatter_user_login,
    displayName: event.chatter_user_name,
    text: event.message.text,
    color: event.color || null,
    timestamp,
  };
}

// Tracks each socket's own "unexpected close" handler so it can be
// unregistered before an intentional close (see session_reconnect below) —
// otherwise retiring the old socket during a graceful reconnect would
// itself be mistaken for a dropped connection and trigger a needless
// reconnect-from-scratch.
const closeHandlers = new WeakMap<WebSocket, () => void>();

function connectEventSub(url: string, userId: string, previousSocket?: WebSocket): void {
  const socket = new WebSocket(url);

  const handleClose = () => {
    console.error("Twitch EventSub connection closed unexpectedly, reconnecting...");
    setTimeout(() => connectEventSub(EVENTSUB_WS_URL, userId), RECONNECT_DELAY_MS);
  };
  closeHandlers.set(socket, handleClose);
  socket.addEventListener("close", handleClose);

  socket.addEventListener("error", (event) => {
    console.error("Twitch EventSub connection error:", event);
  });

  socket.addEventListener("message", async (raw) => {
    try {
      const message = JSON.parse(raw.data.toString());
      const messageType = message.metadata.message_type;

      switch (messageType) {
        case "session_welcome": {
          if (previousSocket) {
            // Graceful reconnect handshake: subscriptions carry over to the
            // new session automatically, so just retire the old socket.
            const previousHandleClose = closeHandlers.get(previousSocket);
            if (previousHandleClose) previousSocket.removeEventListener("close", previousHandleClose);
            previousSocket.close();
          } else {
            await subscribeToChatMessages(message.payload.session.id, userId);
          }
          console.log("Connected to Twitch chat.");
          break;
        }
        case "notification": {
          const timestamp = Date.parse(message.metadata.message_timestamp);
          const viewerMessage = toViewerMessage(message.payload.event, timestamp);
          console.log(viewerMessage);
          broadcast(viewerMessage);
          break;
        }
        case "session_reconnect": {
          connectEventSub(message.payload.session.reconnect_url, userId, socket);
          break;
        }
        case "session_keepalive":
          break;
      }
    } catch (err) {
      console.error("Failed to handle Twitch EventSub message:", err);
    }
  });
}

startOverlayServer(OVERLAY_PORT);

await refreshAccessToken();
console.log("Refreshed Twitch access token.");

const userId = await getOwnUserId();
connectEventSub(EVENTSUB_WS_URL, userId);
