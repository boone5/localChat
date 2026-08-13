// Step 1: connect to Twitch chat and log messages to the console.
// Twitch's IRC-over-WebSocket endpoint allows anonymous read-only access —
// no OAuth token needed just to receive chat messages.

const channel = process.argv[2];
if (!channel) {
  console.error("Usage: node server/twitch-chat.ts <channel>");
  process.exit(1);
}

const anonymousNick = `justinfan${Math.floor(Math.random() * 100000)}`;
const socket = new WebSocket("wss://irc-ws.chat.twitch.tv:443");

socket.addEventListener("open", () => {
  socket.send("PASS SCHMOOPIIE");
  socket.send(`NICK ${anonymousNick}`);
  socket.send(`JOIN #${channel.toLowerCase()}`);
});

socket.addEventListener("message", (event) => {
  const lines = String(event.data).split("\r\n").filter(Boolean);

  for (const line of lines) {
    if (line.startsWith("PING")) {
      socket.send("PONG :tmi.twitch.tv");
      continue;
    }

    const privmsg = line.match(/^:(\w+)!\w+@\S+ PRIVMSG #\w+ :(.*)$/);
    if (privmsg) {
      const [, username, message] = privmsg;
      console.log(`${username}: ${message}`);
    }
  }
});

socket.addEventListener("close", () => {
  console.log("Disconnected from Twitch chat.");
});

socket.addEventListener("error", (event) => {
  console.error("Twitch chat connection error:", event);
});
