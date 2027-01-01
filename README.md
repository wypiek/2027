# 2027

A social network where the year is the interface.

![Today on 2027](docs/today.webp)

Every day gets its own page, in its own colour, with its number as big as it goes. You turn a dial to
move through the year. Turn it back and you see what your friends were up to. Turn it past today and
you are in the future, where the only thing you can find is mail: posts sealed until the day they open.

| | |
|---|---|
| ![A chat](docs/chat.webp) | ![The map](docs/map.webp) |
| ![A profile](docs/profile.webp) | ![Capsules in the future](docs/capsules.webp) |

## What it does

- **Days.** Photos, big words, voice notes and polls, for your friends or for everyone. Posts carry a place and a pin if you like.
- **Capsules.** Seal a post until any moment in the next five years. Nobody can peek, not even through the API.
- **Stickers.** Twenty of them, die-cut. Pick one up and smack it on a post exactly where you want it.
- **Faces.** Everybody builds one. They blink, watch your pointer, mouth along while they type and peek over the edge of their posts.
- **Chats.** Groups and one-to-one, photos, voice notes, replies, reactions, read receipts. Your friend leans over the message box while they have the chat open.
- **Boops.** Your friend’s face flies out of nowhere and bounces off the glass of your screen.
- **Map.** Friends where they are, with their battery and how long they have been there. Sharing is a switch with three stops: live, roughly, ghost. Everybody starts as a ghost.
- **Profiles.** A whole year as a field of dots. The days you said something on have grown into pictures.
- **The rest.** Find, friend requests, blocking, reports, activity, notifications, light and dark, a calm mode without the bouncing, and a home screen app.

## Put it on a server

You need a machine with Docker, and [Caddy installed on it](https://caddyserver.com/docs/install) the normal way.
Docker never pulls Caddy: the compose file only has the app, Postgres and Valkey in it, and it listens on `127.0.0.1` alone.

```sh
git clone https://github.com/wypiek/2027 && cd 2027
cp .env.example .env
```

Open `.env` and set two things: `DB_PASSWORD` (try `openssl rand -hex 24`) and `SITE`, the address people will type.
Point that address at your server, open ports 80 and 443, and then:

```sh
docker compose up -d --build                # the app, on 127.0.0.1:2027
sudo caddy run --envfile .env               # the outside world, with a certificate
```

That second line is for trying it out, and stops when you close it (if it says the port is taken, Caddy already runs as a service:
do this instead). To keep Caddy running as the service that came with its package:

```sh
sudo cp Caddyfile /etc/caddy/Caddyfile
sudo sed -i 's/{$SITE:localhost}/2027.example.com/' /etc/caddy/Caddyfile     # your address
sudo systemctl reload caddy
```

Already have a Caddyfile? All 2027 needs is `reverse_proxy 127.0.0.1:2027`.

The first time, join through the site and make yourself the one who sees reports:

```sh
docker compose exec app node dist/server/cli.js admin yourname
```

| | |
|---|---|
| Try it with people in it | `docker compose exec app node dist/server/cli.js seed`, then log in as `demo` / `demo2027`. Not on a site that is open to the world: everybody can read that password here. |
| Somebody forgot their password | `docker compose exec app node dist/server/cli.js reset theirname newpassword` |
| Only people you know | Set `INVITE_CODE` in `.env` and run `docker compose up -d` |
| Update | `git pull && docker compose up -d --build`. The database moves itself along. |
| Back up | `docker compose exec db pg_dump -U twentytwentyseven twentytwentyseven > 2027.sql`, and the `media` volume |

Location, the microphone and notifications only work over HTTPS (or on `localhost`). Browsers insist.

## Working on it

Node 22, a Postgres and a Redis or Valkey.

```sh
npm install
npm run seed        # eleven people and a few weeks of posts
npm run dev         # the site on :5173, the API on :2027
npm test            # needs a Postgres user that may create databases
npm run typecheck
```

Without settings it looks for `postgres://twentytwentyseven:dev@127.0.0.1:5432/twentytwentyseven` and
`redis://127.0.0.1:6379`. Set `DATABASE_URL` and `REDIS_URL` in `.env` to use others, and `TEST_DATABASE_URL` for the tests.

```
shared/     what both sides agree on: types, days and their colours, stickers
server/     Hono on Node. Plain SQL, one migration file per change, websockets over Redis pub/sub
web/        React, Vite, Tailwind, Motion, MapLibre
  src/ui/           our own parts: Face, StickerArt, Wordmark, DayDial, FitText
  src/components/   Liquid Glass and Analog UI, as their authors ship them
  src/screens/      one folder per screen
tests/      the rules that must not break: who can see what
```

The look lives on its own in [m5r-design](https://github.com/wypiek/m5r-design), to build other things with.

## Made with

[Liquid Glass](https://github.com/bilalgursen/liquid-glass) by Bilal Gursen and [Analog UI](https://github.com/TechSquidTV/Analog-UI)
by TechSquidTV (both MIT), [Google Sans Flex](https://fonts.google.com/specimen/Google+Sans+Flex) (SIL OFL),
[OpenFreeMap](https://openfreemap.org) and [OpenStreetMap](https://www.openstreetmap.org/copyright), and [Lucide](https://lucide.dev) (ISC).
Their licences are in [`third_party`](third_party). The demo photos are CC BY 2.0; who took them is in
[`server/demo/photos/credits.json`](server/demo/photos/credits.json).
