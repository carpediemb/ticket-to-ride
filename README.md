# Ticket to Ride (North America)

Faithful real-time multiplayer digital tabletop implementation of **Ticket to Ride (USA)** built as a zero-build Cloudflare Worker with Durable Objects.

- **Play Live:** https://ticket-to-ride.carpediem007.workers.dev
- **Fast Games Arcade:** https://jengames.com/fast/

## Features
- **Complete Official USA Map:** All 36 North American cities, 100 route segments (including all 22 double routes), and all 30 classic Destination Tickets.
- **Faithful Rules Engine:**
  - 110 Train Cards (12 × 8 colors + 14 Wild Locomotives) with automatic 3-wild face-up market reset and discard reshuffling.
  - 45 plastic trains per player, starting 4 train cards & 3 destination tickets (keep ≥ 2).
  - Double-route lock for 2–3 players and single-player double-track restriction for 4–5 players.
  - Final round trigger at ≤ 2 trains remaining (every player including trigger gets 1 last turn).
  - Exact BFS destination ticket evaluation (+/- points), exact DFS **Longest Continuous Path** (+10 bonus), and official tie-breakers.
- **Multi-Device Host + QR Join:** Authoritative Cloudflare Durable Object (`GameRoom`) with 4-letter room codes, scannable inline SVG QR code, `?room=XXXX` auto-fill, session reconnect, and smart Bot rivals for 1–5 player sessions.

## Deploy & Test
```bash
node test/rules.test.mjs
python3 .fast-game/scripts/fast_ship.py deploy \
  --name ticket-to-ride \
  --entry src/worker.js \
  --extra-module src/rules.js \
  --do-class GameRoom \
  --do-binding GAME_ROOM
```
