# localChat

localChat displays your Twitch chat over your stream in OBS. It runs on your
computer and gives you a transparent overlay you can position anywhere in a
scene. New messages slide in at the bottom and push older ones up.

## One-time setup

1. Install [Node.js 24 LTS](https://nodejs.org/) and run `npm install` in the project folder.
2. [Register a Twitch app](https://dev.twitch.tv/console/apps) with `http://localhost:3000/callback` as the OAuth redirect URL. Choose **Confidential** so you can generate a client secret.
3. Create a `.env` file in the project folder with your app’s credentials:

   ```dotenv
   TWITCH_CLIENT_ID=your_client_id
   TWITCH_CLIENT_SECRET=your_client_secret
   ```

4. Run `npm run twitch:auth-setup`. In the browser, sign in with the Twitch account whose chat you want to display and approve read access.

Keep `.env` and `server/twitch-token.json` private. Git ignores both files.

## Show chat in OBS

1. Start the overlay with `npm run dev -- --background`.
2. Run `npm run chat:twitch` and leave it running while you stream.
3. In OBS, go to **Sources → + → Browser** and set the URL to `http://localhost:4321/overlay`.

The overlay starts blank. Send a message in your Twitch chat to check that it appears in OBS.
