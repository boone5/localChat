## Project Overview

A streaming chat aggregator and OBS overlay. It combines live chat from multiple
streaming platforms—initially Twitch and YouTube, with TikTok considered later—into
one normalized interface that can be displayed on stream via an OBS Browser Source.

This is also a learning project for modern web development. Prefer clear, idiomatic
solutions over abstract architecture; avoid over-engineering for platforms or features
that aren't implemented yet.

## Tech Stack

- TypeScript
- Node.js — long-running platform connections, OAuth, and real-time event handling
- Astro — web application and OBS overlay
- HTML/CSS — overlay styling and animations
- WebSockets or Server-Sent Events — realtime communication between the Node backend and the overlay/frontend

Optional, add only once Astro components are insufficient or local persistence is needed:

- React or Svelte — for interactive UI Astro can't handle on its own
- SQLite — local settings, accounts, or saved overlay configuration

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Important
- The user is learning web technologies. 
- The user has professional experience writing in Swift for iOS apps.