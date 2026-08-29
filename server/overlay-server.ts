// Broadcasts ViewerMessages to the OBS overlay page over Server-Sent
// Events. Platform-agnostic: any backend (Twitch today, others later) can
// call broadcast() once connected clients exist.

import http from "node:http";
import type { ViewerMessage } from "./viewer-message.ts";

const clients = new Set<http.ServerResponse>();

export function startOverlayServer(port: number): void {
  const server = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
      });
      res.flushHeaders();

      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }

    res.writeHead(404).end();
  });

  server.listen(port, () => {
    console.log(`Overlay server listening on http://localhost:${port}/events`);
  });
}

export function broadcast(message: ViewerMessage): void {
  const payload = `data: ${JSON.stringify(message)}\n\n`;
  for (const client of clients) {
    client.write(payload);
  }
}
