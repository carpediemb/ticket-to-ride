/**
 * Ticket to Ride (USA) — Realtime Multiplayer Cloudflare Worker + Durable Object
 * Zero-build ES Module with Authoritative GameRoom DO, ISO-18004 SVG QR Code,
 * Interactive North American Rail Map, and Responsive Tabletop UI.
 */

import {
  CITIES,
  ROUTES,
  TRAIN_COLORS,
  ROUTE_POINTS,
  createInitialState,
  getLegalActions,
  applyAction,
  chooseBotAction,
  getPublicView,
} from "./rules.js";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode() {
  let out = "";
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 4; i++) out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  return out;
}

function makeId(prefix = "p") {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

// ============================================================================
// Durable Object: Authoritative Realtime Room (Host + QR Join + Bots)
// ============================================================================
export class GameRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sockets = new Map(); // WebSocket -> { playerId }
    this.roomCode = "";
    this.phase = "lobby"; // "lobby" | "playing" | "finished"
    this.players = []; // [{ id, name, token, isHost, isBot, connected }]
    this.game = null;
    this.botTimer = null;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/init")) {
      const { code } = await request.json().catch(() => ({}));
      if (code && !this.roomCode) this.roomCode = code.toUpperCase();
      return Response.json({ ok: true, code: this.roomCode, players: this.players.length });
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }

    const codeParam = (url.searchParams.get("code") || "").toUpperCase();
    if (codeParam && !this.roomCode) this.roomCode = codeParam;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.sockets.set(server, { playerId: null });

    server.addEventListener("message", (evt) => {
      try {
        const msg = JSON.parse(typeof evt.data === "string" ? evt.data : "{}");
        this.handleMessage(server, msg);
      } catch (_) {
        this.sendTo(server, { type: "error", message: "Invalid message format." });
      }
    });

    server.addEventListener("close", () => this.handleClose(server));
    server.addEventListener("error", () => this.handleClose(server));

    return new Response(null, { status: 101, webSocket: client });
  }

  sendTo(ws, payload) {
    try {
      if (ws.readyState === 1) ws.send(JSON.stringify(payload));
    } catch (_) {}
  }

  broadcast() {
    for (const [ws, meta] of this.sockets.entries()) {
      const pid = meta.playerId;
      this.sendTo(ws, {
        type: "state",
        roomCode: this.roomCode,
        phase: this.phase,
        youId: pid,
        players: this.players.map((p) => ({
          id: p.id,
          name: p.name,
          isHost: p.isHost,
          isBot: p.isBot,
          connected: p.connected,
        })),
        game: this.game ? getPublicView(this.game, pid) : null,
      });
    }
  }

  handleMessage(ws, msg) {
    const meta = this.sockets.get(ws);
    if (!meta) return;

    if (msg.type === "ping") {
      this.sendTo(ws, { type: "pong" });
      return;
    }

    if (msg.type === "join") {
      const cleanName = String(msg.name || "Conductor").trim().slice(0, 18) || "Conductor";
      const token = typeof msg.token === "string" ? msg.token : "";

      let player = token ? this.players.find((p) => p.token === token && !p.isBot) : null;
      if (player) {
        player.connected = true;
        if (cleanName) player.name = cleanName;
      } else {
        if (this.phase !== "lobby") {
          this.sendTo(ws, { type: "error", message: "Match already in progress." });
          return;
        }
        if (this.players.length >= 5) {
          this.sendTo(ws, { type: "error", message: "Room is full (max 5 players)." });
          return;
        }
        const isFirst = this.players.filter((p) => !p.isBot).length === 0;
        player = {
          id: makeId("p"),
          name: cleanName,
          token: crypto.randomUUID(),
          isHost: isFirst,
          isBot: false,
          connected: true,
        };
        this.players.push(player);
      }

      meta.playerId = player.id;
      this.sendTo(ws, {
        type: "welcome",
        roomCode: this.roomCode,
        playerId: player.id,
        token: player.token,
        isHost: player.isHost,
      });
      this.broadcast();
      return;
    }

    const sender = this.players.find((p) => p.id === meta.playerId);
    if (!sender) {
      this.sendTo(ws, { type: "error", message: "Join the room first." });
      return;
    }

    if (msg.type === "add_bot") {
      if (!sender.isHost || this.phase !== "lobby") return;
      if (this.players.length >= 5) {
        this.sendTo(ws, { type: "error", message: "Maximum 5 players per table." });
        return;
      }
      const botNames = ["Pacific Bot", "Orient Bot", "Zephyr Bot", "Starlight Bot"];
      const botNum = this.players.filter((p) => p.isBot).length;
      this.players.push({
        id: makeId("bot"),
        name: botNames[botNum] || `Bot ${botNum + 1}`,
        token: "",
        isHost: false,
        isBot: true,
        connected: true,
      });
      this.broadcast();
      return;
    }

    if (msg.type === "remove_bot") {
      if (!sender.isHost || this.phase !== "lobby") return;
      let idx = -1;
      for (let i = this.players.length - 1; i >= 0; i--) {
        if (this.players[i].isBot) {
          idx = i;
          break;
        }
      }
      if (idx >= 0) this.players.splice(idx, 1);
      this.broadcast();
      return;
    }

    if (msg.type === "start_game" || msg.type === "play_again") {
      if (!sender.isHost) return;
      if (this.players.length < 2) {
        this.sendTo(ws, { type: "error", message: "Need at least 2 players (or add a Bot)." });
        return;
      }
      this.phase = "playing";
      this.game = createInitialState(this.players, msg.options || {});
      this.broadcast();
      this.scheduleBotIfNeeded();
      return;
    }

    if (msg.type === "action") {
      if (this.phase !== "playing" || !this.game) return;
      const res = applyAction(this.game, sender.id, msg.action || {});
      if (!res || !res.ok) {
        this.sendTo(ws, { type: "error", message: (res && res.error) || "Invalid move." });
        return;
      }
      this.game = res.state;
      if (this.game.winner || this.game.gameOver) this.phase = "finished";
      this.broadcast();
      this.scheduleBotIfNeeded();
    }
  }

  scheduleBotIfNeeded() {
    if (this.botTimer) clearTimeout(this.botTimer);
    if (this.phase !== "playing" || !this.game) return;
    const activeBot = this.players.find(
      (p) => p.isBot && getLegalActions(this.game, p.id).length > 0
    );
    if (!activeBot) return;
    const delay = this.game.phase === "initial_tickets" ? 280 : 620;
    this.botTimer = setTimeout(() => {
      if (this.phase !== "playing" || !this.game) return;
      const action = chooseBotAction(this.game, activeBot.id);
      if (!action) return;
      const res = applyAction(this.game, activeBot.id, action);
      if (res && res.ok) {
        this.game = res.state;
        if (this.game.winner || this.game.gameOver) this.phase = "finished";
        this.broadcast();
        this.scheduleBotIfNeeded();
      }
    }, delay);
  }

  handleClose(ws) {
    const meta = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (!meta || !meta.playerId) return;
    const stillConnected = [...this.sockets.values()].some((m) => m.playerId === meta.playerId);
    const player = this.players.find((p) => p.id === meta.playerId);
    if (player && !stillConnected) {
      player.connected = false;
      this.broadcast();
    }
  }
}

// ============================================================================
// Worker Entrypoint: HTML + Room API + WebSocket Upgrade
// ============================================================================
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const code = generateRoomCode();
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));
      await stub.fetch("https://room.internal/init", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      return Response.json({ code });
    }

    const wsMatch = url.pathname.match(/^\/api\/room\/([A-Za-z0-9]{4,6})\/ws$/);
    if (wsMatch) {
      const code = wsMatch[1].toUpperCase();
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));
      const fwdUrl = new URL(request.url);
      fwdUrl.searchParams.set("code", code);
      return stub.fetch(new Request(fwdUrl.toString(), request));
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(renderGameHtml(), {
        headers: {
          "content-type": "text/html; charset=UTF-8",
          "cache-control": "no-cache",
        },
      });
    }

    return new Response("Not Found", { status: 404 });
  },
};

function renderGameHtml() {
  const staticData = JSON.stringify({
    cities: CITIES,
    routes: ROUTES,
    trainColors: TRAIN_COLORS,
    routePoints: ROUTE_POINTS,
  }).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
<title>Ticket to Ride — Cross-Country Rail Adventure</title>
<style>
  :root {
    --bg: #1e1812;
    --bg-panel: #292018;
    --parchment: #f4e8ce;
    --parchment-deep: #e6d4ae;
    --parchment-border: #b89865;
    --ink: #24190f;
    --ink-soft: #5c4631;
    --cream: #fbf4e4;
    --gold: #d9a036;
    --gold-bright: #f2be54;
    --crimson: #9f2d24;
    --teal: #1d5d53;
    --teal-bright: #2a7d70;
    --radius: 12px;
    --shadow: 0 10px 28px rgba(0,0,0,0.38);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    background: radial-gradient(circle at 20% 0%, #34271c 0%, #1a140e 72%);
    color: var(--cream);
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    min-height: 100vh;
    overflow-x: hidden;
  }
  button {
    font-family: inherit;
    cursor: pointer;
    border: none;
    transition: transform 0.12s ease, filter 0.12s ease, background-color 0.15s ease, box-shadow 0.15s ease;
  }
  button:disabled { opacity: 0.45; cursor: not-allowed; transform: none !important; }
  button:not(:disabled):active { transform: translateY(1px); }

  .hidden { display: none !important; }

  /* Top Header */
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 16px;
    background: linear-gradient(180deg, #2f2318 0%, #221912 100%);
    border-bottom: 2px solid #594128;
    position: sticky;
    top: 0;
    z-index: 40;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .brand-emblem {
    width: 34px; height: 34px;
    border-radius: 9px;
    background: linear-gradient(135deg, var(--crimson), #6d1d16);
    border: 1.5px solid var(--gold);
    display: grid; place-items: center;
    font-size: 18px;
    flex-shrink: 0;
    box-shadow: 0 2px 8px rgba(0,0,0,0.35);
  }
  .brand-title {
    font-family: Georgia, "Times New Roman", serif;
    font-weight: 700;
    font-size: 1.12rem;
    letter-spacing: 0.03em;
    color: var(--gold-bright);
    white-space: nowrap;
  }
  .brand-sub {
    font-size: 0.72rem;
    color: #c8b28d;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }
  .pill-code {
    background: #3a2b1d;
    border: 1px solid var(--gold);
    color: var(--gold-bright);
    padding: 5px 10px;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.08em;
  }
  .btn-ghost {
    background: rgba(255,244,224,0.09);
    color: var(--cream);
    border: 1px solid rgba(217,160,54,0.4);
    padding: 6px 12px;
    border-radius: 8px;
    font-size: 0.82rem;
    font-weight: 600;
  }
  .btn-ghost:hover:not(:disabled) { background: rgba(255,244,224,0.16); }
  .btn-primary {
    background: linear-gradient(180deg, #dfab3f 0%, #bc8321 100%);
    color: #1c1208;
    font-weight: 800;
    padding: 11px 18px;
    border-radius: 10px;
    font-size: 0.94rem;
    box-shadow: 0 3px 12px rgba(217,160,54,0.35);
  }
  .btn-primary:hover:not(:disabled) { filter: brightness(1.07); }
  .btn-teal {
    background: linear-gradient(180deg, #2d8274 0%, #1d5d53 100%);
    color: #fffaf0;
    font-weight: 700;
    padding: 10px 16px;
    border-radius: 10px;
    font-size: 0.9rem;
    border: 1px solid rgba(255,255,255,0.16);
  }
  .btn-teal:hover:not(:disabled) { filter: brightness(1.08); }
  .btn-crimson {
    background: linear-gradient(180deg, #b83a2f 0%, #8e241b 100%);
    color: #fffaf0;
    font-weight: 700;
    padding: 9px 14px;
    border-radius: 9px;
    font-size: 0.86rem;
  }

  /* Toast */
  .toast {
    position: fixed;
    bottom: 18px;
    left: 50%;
    transform: translateX(-50%);
    background: #8e241b;
    color: #fff;
    border: 1px solid #f2be54;
    padding: 10px 18px;
    border-radius: 999px;
    font-size: 0.86rem;
    font-weight: 600;
    z-index: 120;
    box-shadow: 0 8px 24px rgba(0,0,0,0.45);
    max-width: 92vw;
    text-align: center;
  }

  /* Home / Landing */
  .home-wrap {
    max-width: 1040px;
    margin: 0 auto;
    padding: 26px 16px 40px;
  }
  .hero-card {
    background: linear-gradient(145deg, #35271a 0%, #241a12 100%);
    border: 1.5px solid #6a4f32;
    border-radius: 18px;
    padding: 28px;
    box-shadow: var(--shadow);
    display: grid;
    grid-template-columns: 1.15fr 0.85fr;
    gap: 24px;
    align-items: center;
  }
  .hero-kicker {
    display: inline-block;
    background: rgba(217,160,54,0.16);
    border: 1px solid rgba(217,160,54,0.45);
    color: var(--gold-bright);
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 10px;
  }
  .hero-title {
    font-family: Georgia, "Times New Roman", serif;
    font-size: clamp(1.85rem, 3.6vw, 2.75rem);
    margin: 0 0 10px;
    color: #fff5df;
    line-height: 1.1;
  }
  .hero-desc {
    color: #d7c5a6;
    line-height: 1.55;
    font-size: 0.96rem;
    margin: 0 0 18px;
  }
  .hero-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 18px;
  }
  .hero-badge {
    background: rgba(244,232,206,0.08);
    border: 1px solid rgba(244,232,206,0.18);
    color: #efe1c6;
    font-size: 0.78rem;
    padding: 5px 10px;
    border-radius: 8px;
    font-weight: 600;
  }
  .entry-box {
    background: var(--parchment);
    color: var(--ink);
    border: 2px solid var(--parchment-border);
    border-radius: 14px;
    padding: 20px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.3);
  }
  .entry-box h2 {
    font-family: Georgia, "Times New Roman", serif;
    margin: 0 0 12px;
    font-size: 1.15rem;
    color: #3d2410;
  }
  .field { margin-bottom: 12px; }
  .field label {
    display: block;
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-soft);
    margin-bottom: 5px;
  }
  .field input {
    width: 100%;
    padding: 10px 12px;
    border-radius: 9px;
    border: 1.5px solid #b89865;
    background: #fffaf0;
    color: var(--ink);
    font-size: 0.96rem;
    font-weight: 600;
    outline: none;
  }
  .field input:focus { border-color: var(--teal); box-shadow: 0 0 0 3px rgba(29,93,83,0.18); }
  .entry-divider {
    display: flex; align-items: center; gap: 10px;
    margin: 14px 0;
    color: #7b6040;
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .entry-divider::before, .entry-divider::after {
    content: ""; flex: 1; height: 1px; background: #ccb386;
  }
  .join-row {
    display: flex;
    gap: 8px;
  }
  .join-row input {
    text-transform: uppercase;
    letter-spacing: 0.16em;
    text-align: center;
    font-weight: 800;
    flex: 1;
    min-width: 0;
  }
  .rules-strip {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
    margin-top: 18px;
  }
  .rule-card {
    background: rgba(41,32,24,0.88);
    border: 1px solid #594128;
    border-radius: 12px;
    padding: 14px 16px;
  }
  .rule-card h3 {
    margin: 0 0 5px;
    font-size: 0.92rem;
    color: var(--gold-bright);
    font-family: Georgia, serif;
  }
  .rule-card p {
    margin: 0;
    font-size: 0.82rem;
    color: #d0bea0;
    line-height: 1.45;
  }

  /* Lobby */
  .lobby-wrap {
    max-width: 880px;
    margin: 24px auto;
    padding: 0 16px 32px;
  }
  .lobby-card {
    background: linear-gradient(155deg, #322519 0%, #221912 100%);
    border: 1.5px solid #6b4f30;
    border-radius: 18px;
    padding: 24px;
    display: grid;
    grid-template-columns: 240px 1fr;
    gap: 24px;
    box-shadow: var(--shadow);
  }
  .qr-panel {
    background: var(--parchment);
    color: var(--ink);
    border-radius: 14px;
    padding: 16px;
    text-align: center;
    border: 2px solid var(--parchment-border);
  }
  .room-code-big {
    font-family: "Courier New", monospace;
    font-size: 2rem;
    font-weight: 900;
    letter-spacing: 0.2em;
    color: var(--crimson);
    margin: 4px 0 8px;
  }
  .qr-box {
    background: #fff;
    padding: 8px;
    border-radius: 10px;
    display: inline-block;
    border: 1px solid #d7c097;
  }
  .qr-box svg { display: block; width: 176px; height: 176px; }
  .qr-hint { font-size: 0.74rem; color: var(--ink-soft); margin-top: 8px; }
  .lobby-right h2 {
    font-family: Georgia, serif;
    margin: 0 0 6px;
    color: var(--gold-bright);
  }
  .lobby-sub { font-size: 0.86rem; color: #cbb796; margin: 0 0 14px; }
  .player-roster {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 16px;
  }
  .roster-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: rgba(255,245,225,0.06);
    border: 1px solid rgba(217,160,54,0.28);
    border-radius: 10px;
    padding: 10px 14px;
  }
  .roster-left { display: flex; align-items: center; gap: 10px; font-weight: 700; }
  .color-dot {
    width: 14px; height: 14px; border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.8);
    flex-shrink: 0;
  }
  .tag-pill {
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(217,160,54,0.2);
    color: var(--gold-bright);
  }
  .lobby-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
  }

  /* Game Workspace */
  .game-shell {
    max-width: 1440px;
    margin: 0 auto;
    padding: 10px 12px 18px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .turn-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: linear-gradient(90deg, #322417 0%, #261c13 100%);
    border: 1.5px solid #6b4e2f;
    border-radius: 12px;
    padding: 8px 14px;
    flex-wrap: wrap;
  }
  .turn-banner.your-turn {
    border-color: var(--gold-bright);
    background: linear-gradient(90deg, #3f2d14 0%, #2b2114 60%, #1d3c36 100%);
    box-shadow: 0 0 0 1px rgba(242,190,84,0.28);
  }
  .turn-status-text {
    font-weight: 700;
    font-size: 0.94rem;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .turn-last {
    font-size: 0.8rem;
    color: #cdb894;
  }
  .final-pill {
    background: #b83a2f;
    color: #fff;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  /* Main 2-column tabletop layout */
  .board-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 330px;
    gap: 12px;
    align-items: start;
  }

  /* Map Container */
  .map-card {
    background: var(--parchment);
    border: 2.5px solid #8a693c;
    border-radius: 14px;
    overflow: hidden;
    position: relative;
    box-shadow: var(--shadow);
  }
  .map-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 12px;
    background: #3a2a1b;
    color: #ead8b8;
    font-size: 0.76rem;
    border-bottom: 1.5px solid #6c4f2d;
  }
  .map-legend { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .map-svg-wrap {
    width: 100%;
    aspect-ratio: 1000 / 620;
    background: radial-gradient(ellipse at 48% 45%, #f5ebd4 0%, #e5d2ab 70%, #d3ba8a 100%);
    position: relative;
  }
  .map-svg-wrap svg {
    width: 100%;
    height: 100%;
    display: block;
    user-select: none;
  }
  .route-hit { cursor: pointer; }
  .route-hit.disabled { cursor: default; }
  .route-glow {
    opacity: 0;
    transition: opacity 0.14s ease;
    pointer-events: none;
  }
  .route-group:hover .route-glow,
  .route-group.claimable .route-glow {
    opacity: 0.9;
  }
  .route-group.selected .route-glow {
    opacity: 1;
  }

  /* Route Claim Popover */
  .claim-popover {
    position: absolute;
    bottom: 12px;
    left: 50%;
    transform: translateX(-50%);
    background: #231911;
    border: 2px solid var(--gold-bright);
    border-radius: 12px;
    padding: 12px 14px;
    box-shadow: 0 12px 32px rgba(0,0,0,0.6);
    z-index: 25;
    min-width: 280px;
    max-width: calc(100% - 24px);
    color: var(--cream);
  }
  .claim-pop-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
  }
  .claim-pop-title { font-family: Georgia, serif; font-weight: 700; color: var(--gold-bright); font-size: 0.96rem; }
  .claim-options { display: flex; flex-wrap: wrap; gap: 6px; }
  .claim-opt-btn {
    background: #3a2b1d;
    border: 1.5px solid #967346;
    color: #fff6e6;
    padding: 7px 11px;
    border-radius: 8px;
    font-size: 0.8rem;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .claim-opt-btn:hover { background: #4d3926; border-color: var(--gold-bright); }

  /* Right Sidebar */
  .sidebar {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }
  .panel {
    background: var(--bg-panel);
    border: 1.5px solid #594128;
    border-radius: 12px;
    padding: 11px 12px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.24);
  }
  .panel-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.74rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--gold-bright);
    margin: 0 0 8px;
  }

  /* Scoreboard */
  .players-list { display: flex; flex-direction: column; gap: 6px; }
  .player-row {
    display: grid;
    grid-template-columns: 12px 1fr auto;
    align-items: center;
    gap: 8px;
    padding: 7px 9px;
    border-radius: 9px;
    background: rgba(255,246,230,0.05);
    border: 1px solid transparent;
    font-size: 0.82rem;
  }
  .player-row.active {
    background: rgba(217,160,54,0.16);
    border-color: var(--gold-bright);
  }
  .p-name { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .p-meta { font-size: 0.72rem; color: #cbb695; display: flex; gap: 8px; margin-top: 2px; }
  .p-score {
    font-family: Georgia, serif;
    font-size: 1.05rem;
    font-weight: 800;
    color: #fff4dd;
    text-align: right;
  }

  /* Train Card Market */
  .market-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }
  .train-card-btn {
    border-radius: 9px;
    padding: 8px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 58px;
    border: 2px solid rgba(255,255,255,0.22);
    font-weight: 800;
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    position: relative;
    box-shadow: 0 2px 6px rgba(0,0,0,0.3);
  }
  .train-card-btn:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 5px 12px rgba(0,0,0,0.42);
    border-color: #fff;
  }
  .train-card-btn .tc-icon { font-size: 1.05rem; line-height: 1; }
  .train-card-deck {
    background: linear-gradient(145deg, #4b3523, #2d1e13);
    color: var(--gold-bright);
    border-color: var(--gold);
  }

  /* Tickets */
  .ticket-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 185px;
    overflow-y: auto;
  }
  .ticket-item {
    background: var(--parchment);
    color: var(--ink);
    border: 1.5px solid var(--parchment-border);
    border-left: 5px solid #9f2d24;
    border-radius: 8px;
    padding: 7px 9px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .ticket-item.done {
    border-left-color: #227a4b;
    background: #eef6e8;
  }
  .ticket-item.highlighted {
    outline: 2px solid var(--gold-bright);
  }
  .ticket-cities { font-weight: 700; line-height: 1.2; }
  .ticket-pts {
    font-family: Georgia, serif;
    font-weight: 900;
    font-size: 0.95rem;
    background: #2c1e12;
    color: var(--gold-bright);
    padding: 3px 8px;
    border-radius: 999px;
    flex-shrink: 0;
  }
  .ticket-item.done .ticket-pts { background: #227a4b; color: #fff; }

  /* Player Hand Rack (bottom strip) */
  .hand-bar {
    background: linear-gradient(180deg, #2d2218 0%, #211811 100%);
    border: 1.5px solid #63492c;
    border-radius: 12px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .hand-cards {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    flex: 1;
  }
  .hand-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 9px;
    font-size: 0.78rem;
    font-weight: 800;
    border: 1.5px solid rgba(255,255,255,0.22);
    min-width: 72px;
    justify-content: space-between;
  }
  .hand-chip.zero { opacity: 0.32; }
  .hand-count {
    background: rgba(0,0,0,0.38);
    color: #fff;
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 0.76rem;
  }

  /* Card Color Swatches */
  .cc-purple { background: #9b4dca; color: #fff; }
  .cc-white  { background: #f3efe6; color: #24190f; border-color: #bfb39b !important; }
  .cc-blue   { background: #256ec2; color: #fff; }
  .cc-yellow { background: #e8b923; color: #24190f; }
  .cc-orange { background: #df6d1d; color: #fff; }
  .cc-black  { background: #2d3038; color: #fff; border-color: #6b7280 !important; }
  .cc-red    { background: #c5342b; color: #fff; }
  .cc-green  { background: #29874f; color: #fff; }
  .cc-wild   { background: linear-gradient(135deg, #d93829 0%, #e8b923 32%, #29874f 64%, #256ec2 100%); color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,0.65); }

  /* Modals */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(12, 8, 5, 0.78);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 90;
  }
  .modal-card {
    background: var(--parchment);
    color: var(--ink);
    border: 2.5px solid var(--parchment-border);
    border-radius: 16px;
    max-width: 560px;
    width: 100%;
    max-height: 88vh;
    overflow-y: auto;
    padding: 20px 22px;
    box-shadow: 0 20px 50px rgba(0,0,0,0.6);
  }
  .modal-card h2 {
    font-family: Georgia, serif;
    margin: 0 0 8px;
    color: #3a1f0d;
  }
  .modal-sub { font-size: 0.86rem; color: var(--ink-soft); margin: 0 0 14px; line-height: 1.45; }
  .pick-tickets-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
  .pick-ticket-btn {
    width: 100%;
    text-align: left;
    background: #fffaf0;
    color: var(--ink);
    border: 2px solid #c9ae7e;
    border-radius: 11px;
    padding: 11px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .pick-ticket-btn.selected {
    background: #e7f4ec;
    border-color: #1f7a4c;
    box-shadow: 0 0 0 2px rgba(31,122,76,0.22);
  }
  .check-box {
    width: 22px; height: 22px;
    border-radius: 6px;
    border: 2px solid #96784b;
    display: grid; place-items: center;
    font-weight: 900;
    font-size: 0.85rem;
    flex-shrink: 0;
  }
  .pick-ticket-btn.selected .check-box {
    background: #1f7a4c;
    border-color: #1f7a4c;
    color: #fff;
  }

  /* End-game standings table */
  .standings-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.82rem;
    margin: 10px 0 14px;
  }
  .standings-table th, .standings-table td {
    padding: 7px 6px;
    border-bottom: 1px solid #d5bc8f;
    text-align: left;
  }
  .standings-table th {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ink-soft);
  }
  .standings-table tr.win-row { background: rgba(217,160,54,0.22); font-weight: 700; }

  .log-list {
    font-size: 0.74rem;
    color: #c7b493;
    max-height: 92px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  /* Responsive Mobile */
  @media (max-width: 960px) {
    .hero-card { grid-template-columns: 1fr; padding: 18px; }
    .rules-strip { grid-template-columns: 1fr; }
    .lobby-card { grid-template-columns: 1fr; text-align: center; }
    .lobby-controls { justify-content: center; }
    .board-layout { grid-template-columns: 1fr; }
  }
  @media (max-width: 520px) {
    .topbar { padding: 7px 10px; gap: 6px; }
    .brand { gap: 7px; flex: 1; min-width: 0; overflow: hidden; }
    .brand-emblem { width: 28px; height: 28px; font-size: 15px; }
    .brand-sub { display: none; }
    .brand-title { font-size: 0.92rem; overflow: hidden; text-overflow: ellipsis; }
    .topbar-actions { gap: 5px; }
    .pill-code { padding: 4px 7px; font-size: 0.7rem; letter-spacing: 0.05em; }
    .topbar .btn-ghost { padding: 5px 8px; font-size: 0.74rem; }
    .hide-xs { display: none; }
    .game-shell { padding: 8px; gap: 8px; }
    .market-grid { grid-template-columns: repeat(3, 1fr); }
    .hand-chip { min-width: 64px; padding: 5px 8px; font-size: 0.74rem; }
  }
</style>
</head>
<body>

<header class="topbar">
  <div class="brand">
    <div class="brand-emblem">🚂</div>
    <div style="min-width:0;overflow:hidden">
      <div class="brand-title">Ticket to Ride</div>
      <div class="brand-sub">North America · Classic 1904 Rules</div>
    </div>
  </div>
  <div class="topbar-actions">
    <span id="topRoomBadge" class="pill-code hidden"></span>
    <button id="howToPlayBtn" class="btn-ghost" type="button">Rules<span class="hide-xs"> / How to Play</span></button>
    <button id="leaveRoomBtn" class="btn-ghost hidden" type="button">Leave</button>
  </div>
</header>

<div id="toast" class="toast hidden"></div>

<!-- HOME SCREEN -->
<main id="homeView" class="home-wrap">
  <section class="hero-card">
    <div>
      <span class="hero-kicker">2–5 Players · Multi-Device + Bots</span>
      <h1 class="hero-title">Build Iconic Railroads Across North America</h1>
      <p class="hero-desc">
        Faithful digital tabletop adaptation of the classic Ticket to Ride board game. Collect matching train cards, claim colored and double routes across 36 cities, complete secret Destination Tickets, and race for the Longest Continuous Path bonus.
      </p>
      <div class="hero-badges">
        <span class="hero-badge">🗺️ All 36 USA Cities &amp; 100 Routes</span>
        <span class="hero-badge">🎫 All 30 Official Tickets</span>
        <span class="hero-badge">📱 Host + QR Join</span>
        <span class="hero-badge">🤖 Smart Bot Rivals</span>
      </div>
    </div>

    <div class="entry-box">
      <h2>All Aboard</h2>
      <div class="field">
        <label for="playerNameInput">Conductor Name</label>
        <input id="playerNameInput" data-testid="player-name-input" type="text" maxlength="18" placeholder="Enter your name" value="Conductor" />
      </div>
      <button id="hostGameBtn" data-testid="host-game-btn" class="btn-primary" style="width:100%" type="button">
        Host New Table (Get QR Code)
      </button>

      <div class="entry-divider">or join a room</div>

      <div class="join-row">
        <input id="joinCodeInput" data-testid="join-code-input" type="text" maxlength="6" placeholder="CODE" />
        <button id="joinSubmitBtn" data-testid="join-submit-btn" class="btn-teal" type="button">Join Table</button>
      </div>
    </div>
  </section>

  <section class="rules-strip">
    <div class="rule-card">
      <h3>1. Draw Train Cards</h3>
      <p>Take 2 cards from the 5 face-up tracks or blind deck. Wild Locomotives count as any color — taking one face-up uses your entire turn.</p>
    </div>
    <div class="rule-card">
      <h3>2. Claim Routes</h3>
      <p>Play matching color cards (plus any Wilds) equal to a route's length. Longer tracks score up to 15 points! Double routes open at 4–5 players.</p>
    </div>
    <div class="rule-card">
      <h3>3. Complete Tickets</h3>
      <p>Connect your secret Destination cities for big end-game bonuses — unfinished tickets subtract points. Watch for the 10-pt Longest Path!</p>
    </div>
  </section>
</main>

<!-- LOBBY SCREEN -->
<section id="lobbyView" class="lobby-wrap hidden">
  <div class="lobby-card">
    <div class="qr-panel">
      <div style="font-size:0.74rem;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:#6c5233">Room Code</div>
      <div id="lobbyRoomCode" data-testid="room-code" class="room-code-big">----</div>
      <div id="lobbyQrWrap" class="qr-box"></div>
      <div class="qr-hint">Scan on any phone to join this table instantly</div>
      <button id="copyInviteBtn" class="btn-ghost" style="margin-top:8px;width:100%;color:#24190f;border-color:#b89865;background:#fffaf0" type="button">Copy Invite Link</button>
    </div>

    <div class="lobby-right">
      <h2>Station Lobby</h2>
      <p class="lobby-sub">2 to 5 conductors can join. Add Bot rivals to play solo or fill seats.</p>
      <div id="lobbyPlayers" class="player-roster"></div>
      <div id="hostControls" class="lobby-controls hidden">
        <button id="addBotBtn" data-testid="add-bot-btn" class="btn-teal" type="button">+ Add Bot</button>
        <button id="removeBotBtn" class="btn-ghost" type="button">Remove Bot</button>
        <button id="startGameBtn" data-testid="start-game-btn" class="btn-primary" type="button">Start Journey</button>
      </div>
      <p id="guestWaitMsg" class="lobby-sub hidden" style="margin-top:10px;color:#f2be54">Waiting for the host to start the journey…</p>
    </div>
  </div>
</section>

<!-- ACTIVE GAME SCREEN -->
<main id="gameView" class="game-shell hidden">
  <div id="turnBanner" class="turn-banner">
    <div class="turn-status-text">
      <span id="turnStatusLabel">Connecting…</span>
      <span id="finalRoundBadge" class="final-pill hidden">Final Round</span>
    </div>
    <div id="lastActionText" class="turn-last"></div>
  </div>

  <div class="board-layout">
    <!-- Interactive North American Rail Map -->
    <div class="map-card">
      <div class="map-toolbar">
        <div class="map-legend">
          <span><strong>Click a highlighted route</strong> on your turn to claim it</span>
          <span id="doubleRuleHint"></span>
        </div>
        <div id="routePointsHint" style="color:#f2be54;font-weight:700">1→1 · 2→2 · 3→4 · 4→7 · 5→10 · 6→15 pts</div>
      </div>
      <div class="map-svg-wrap">
        <svg id="railMap" viewBox="0 0 1000 620" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ticket to Ride North America Map"></svg>
        <div id="claimPopover" class="claim-popover hidden"></div>
      </div>
    </div>

    <!-- Right Sidebar: Scoreboard, Train Market, Tickets -->
    <aside class="sidebar">
      <div class="panel">
        <div class="panel-title">
          <span>Conductors</span>
          <span id="decksSummary">Deck: 0</span>
        </div>
        <div id="playersBoard" class="players-list"></div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>Train Card Market</span>
          <span id="drawStatusHint">Pick 2 cards</span>
        </div>
        <div id="marketGrid" class="market-grid"></div>
        <div style="margin-top:8px;display:flex;gap:6px">
          <button id="drawTicketsBtn" class="btn-teal" style="flex:1;padding:8px 10px;font-size:0.8rem" type="button">
            🎫 Draw Tickets (<span id="ticketDeckCount">0</span>)
          </button>
          <button id="endDrawBtn" class="btn-ghost hidden" style="padding:8px 10px;font-size:0.8rem" type="button">
            End Draw
          </button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title">
          <span>Your Destination Tickets</span>
          <span style="font-weight:500;color:#c7b392;text-transform:none;letter-spacing:0">Tap to highlight</span>
        </div>
        <div id="myTicketsList" class="ticket-list"></div>
      </div>

      <div class="panel">
        <div class="panel-title"><span>Dispatch Log</span></div>
        <div id="dispatchLog" class="log-list"></div>
      </div>
    </aside>
  </div>

  <!-- Player Hand Rack -->
  <section class="hand-bar">
    <div style="font-size:0.76rem;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:var(--gold-bright)">
      Your Hand (<span id="myHandTotal">0</span>)
    </div>
    <div id="myHandRack" class="hand-cards"></div>
  </section>
</main>

<!-- TICKET SELECTION MODAL -->
<div id="ticketModal" class="modal-backdrop hidden">
  <div class="modal-card">
    <h2 id="ticketModalTitle">Select Destination Tickets</h2>
    <p id="ticketModalSub" class="modal-sub">Keep at least 2 tickets to begin your cross-country network.</p>
    <div id="ticketChoices" class="pick-tickets-list"></div>
    <button id="confirmTicketsBtn" data-testid="primary-action" class="btn-primary" style="width:100%" type="button">
      Confirm Selected Tickets
    </button>
  </div>
</div>

<!-- END GAME MODAL -->
<div id="endModal" class="modal-backdrop hidden">
  <div class="modal-card">
    <h2 id="endWinnerTitle">Journey Complete!</h2>
    <p id="endWinnerSub" class="modal-sub"></p>
    <table class="standings-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Conductor</th>
          <th>Routes</th>
          <th>Tickets</th>
          <th>Longest</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody id="standingsBody"></tbody>
    </table>
    <div id="endTicketBreakdown" style="font-size:0.78rem;color:#5c4631;margin-bottom:14px"></div>
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button id="closeEndModalBtn" class="btn-ghost" style="color:#24190f;border-color:#b89865" type="button">Inspect Map</button>
      <button id="playAgainBtn" class="btn-primary hidden" type="button">Play Again</button>
    </div>
  </div>
</div>

<!-- HOW TO PLAY MODAL -->
<div id="howToModal" class="modal-backdrop hidden">
  <div class="modal-card">
    <h2>How to Play Ticket to Ride</h2>
    <p class="modal-sub">Faithful classic North America (USA) rules for 2–5 players.</p>
    <ul style="padding-left:18px;font-size:0.86rem;line-height:1.55;margin:0 0 14px">
      <li><strong>Setup:</strong> Each player gets 45 trains, 4 train cards, and 3 Destination Tickets (keep at least 2).</li>
      <li><strong>On Your Turn, choose 1 of 3 actions:</strong>
        <ol style="padding-left:18px;margin-top:4px">
          <li><strong>Draw Train Cards:</strong> Draw 2 cards (face-up or blind deck). Taking a face-up <em>Wild Locomotive</em> counts as both draws. If 3+ Wilds appear face-up, all 5 reset automatically.</li>
          <li><strong>Claim a Route:</strong> Click any glowing route on the map and play matching color cards (plus Wilds) equal to its length. Gray routes accept any single color. In 2–3 player games, only one track of a double route may be claimed.</li>
          <li><strong>Draw Destination Tickets:</strong> Draw 3 new tickets and keep at least 1.</li>
        </ol>
      </li>
      <li><strong>Endgame &amp; Scoring:</strong> When any player drops to 2 or fewer trains, everyone (including that player) takes 1 final turn. Score route points (1→1, 2→2, 3→4, 4→7, 5→10, 6→15), add completed tickets, subtract failed tickets, and award <strong>+10 pts</strong> for the Longest Continuous Path!</li>
    </ul>
    <button id="closeHowToBtn" class="btn-primary" style="width:100%" type="button">Got It — Back to Map</button>
  </div>
</div>

<script>
const STATIC = ${staticData};
const CITY_MAP = Object.fromEntries(STATIC.cities.map(c => [c.id, c]));
const ROUTE_MAP = Object.fromEntries(STATIC.routes.map(r => [r.id, r]));

const COLOR_HEX = {
  purple: "#a64fd4",
  white: "#f3efe5",
  blue: "#256ec2",
  yellow: "#eab922",
  orange: "#e06d1b",
  black: "#2e313a",
  red: "#c8352c",
  green: "#298a50",
  gray: "#9c9484",
  wild: "#d9a036",
};

const PLAYER_HEX = {
  red: "#d6382f",
  blue: "#2272d6",
  green: "#258f53",
  yellow: "#e5ad1e",
  black: "#282b33",
};

const COLOR_LABEL = {
  purple: "Pink",
  white: "White",
  blue: "Blue",
  yellow: "Yellow",
  orange: "Orange",
  black: "Black",
  red: "Red",
  green: "Green",
  wild: "Wild",
  gray: "Gray",
};

// Verified ISO-18004 pure-JS SVG QR Code generator (V1-V5, EC-L)
function renderQrSvg(text, pixelSize = 176) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const SPECS = [
    [1, 21, 19, 7, 0],
    [2, 25, 34, 10, 18],
    [3, 29, 55, 15, 22],
    [4, 33, 80, 20, 26],
    [5, 37, 108, 26, 30],
  ];
  const spec = SPECS.find((s) => bytes.length <= s[2] - 2);
  if (!spec) return "";
  const [ver, size, dataCW, ecCW, align] = spec;
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x; LOG[x] = i;
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  let gen = [1];
  for (let i = 0; i < ecCW; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], EXP[i]);
    }
    gen = next;
  }
  const bits = [];
  const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = dataCW * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  let padToggle = 0;
  while (data.length < dataCW) data.push(padToggle++ % 2 === 0 ? 0xec : 0x11);
  const rem = data.concat(new Array(ecCW).fill(0));
  for (let i = 0; i < dataCW; i++) {
    const factor = rem[i];
    if (factor !== 0) for (let j = 0; j < gen.length; j++) rem[i + j] ^= gfMul(gen[j], factor);
  }
  const codewords = data.concat(rem.slice(dataCW));
  const mat = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
  const setFunc = (r, c, v) => {
    if (r >= 0 && r < size && c >= 0 && c < size) { mat[r][c] = v ? 1 : 0; isFunc[r][c] = 1; }
  };
  const placeFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      setFunc(tr + dr, tc + dc, inside && (border || core));
    }
  };
  placeFinder(0, 0); placeFinder(0, size - 7); placeFinder(size - 7, 0);
  if (align) {
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      setFunc(align + dr, align + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
  }
  for (let i = 8; i < size - 8; i++) { setFunc(6, i, i % 2 === 0); setFunc(i, 6, i % 2 === 0); }
  setFunc(4 * ver + 9, 8, 1);
  for (let i = 0; i <= 8; i++) { if (!isFunc[8][i]) isFunc[8][i] = 1; if (!isFunc[i][8]) isFunc[i][8] = 1; }
  for (let i = 0; i < 8; i++) {
    if (!isFunc[8][size - 1 - i]) isFunc[8][size - 1 - i] = 1;
    if (!isFunc[size - 1 - i][8]) isFunc[size - 1 - i][8] = 1;
  }
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) { bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1; bitIdx++; }
        if ((r + c) % 2 === 0) bit ^= 1;
        mat[r][c] = bit;
      }
    }
    upward = !upward;
  }
  const fmt = 0x77c4;
  const fmtBit = (i) => (fmt >> i) & 1;
  const f1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  for (let i = 0; i < 15; i++) mat[f1[i][0]][f1[i][1]] = fmtBit(14 - i);
  for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = fmtBit(14 - i);
  for (let i = 0; i < 8; i++) mat[8][size - 8 + i] = fmtBit(7 - i);
  const quiet = 4, dim = size + quiet * 2, paths = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    if (mat[r][c] === 1) paths.push(\`M\${c + quiet},\${r + quiet}h1v1h-1z\`);
  }
  return \`<svg data-testid="room-qr" aria-label="Room Join QR Code" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 \${dim} \${dim}" width="\${pixelSize}" height="\${pixelSize}" shape-rendering="crispEdges"><rect width="\${dim}" height="\${dim}" fill="#ffffff"/><path d="\${paths.join("")}" fill="#111111"/></svg>\`;
}

// ============================================================================
// Client State & WebSocket Connection
// ============================================================================
let ws = null;
let roomState = null;
let myRoomCode = "";
let myPlayerId = "";
let selectedRouteId = null;
let highlightedTicketId = null;
let selectedPendingIds = new Set();
let pendingSignature = "";
let dismissedEndModal = false;
let toastTimer = null;

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function sendWs(payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function connectToRoom(code, name) {
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleanCode.length < 4) {
    showToast("Enter a valid 4-character room code.");
    return;
  }
  myRoomCode = cleanCode;
  const savedToken = sessionStorage.getItem("ttr_token_" + cleanCode) || "";
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = \`\${proto}//\${location.host}/api/room/\${cleanCode}/ws\`;
  if (ws) { try { ws.close(); } catch (_) {} }
  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    sendWs({ type: "join", name: name || "Conductor", token: savedToken });
  };
  ws.onmessage = (evt) => {
    const msg = JSON.parse(evt.data);
    if (msg.type === "error") {
      showToast(msg.message || "Action failed.");
      return;
    }
    if (msg.type === "welcome") {
      myPlayerId = msg.playerId;
      myRoomCode = msg.roomCode;
      sessionStorage.setItem("ttr_token_" + msg.roomCode, msg.token);
      sessionStorage.setItem("ttr_last_room", msg.roomCode);
      sessionStorage.setItem("ttr_last_name", name || "Conductor");
      history.replaceState(null, "", "/?room=" + msg.roomCode);
      return;
    }
    if (msg.type === "state") {
      roomState = msg;
      renderAll();
    }
  };
  ws.onclose = () => {};
}

async function hostNewRoom() {
  const name = $("playerNameInput").value.trim() || "Conductor";
  $("hostGameBtn").disabled = true;
  try {
    const res = await fetch("/api/rooms", { method: "POST" });
    const data = await res.json();
    if (!data.code) throw new Error("Could not create room");
    connectToRoom(data.code, name);
  } catch (err) {
    showToast("Unable to create room. Please retry.");
  } finally {
    $("hostGameBtn").disabled = false;
  }
}

function leaveRoom() {
  if (ws) { try { ws.close(); } catch (_) {} ws = null; }
  roomState = null;
  myRoomCode = "";
  selectedRouteId = null;
  highlightedTicketId = null;
  dismissedEndModal = false;
  sessionStorage.removeItem("ttr_last_room");
  history.replaceState(null, "", "/");
  renderAll();
}

// ============================================================================
// Rendering
// ============================================================================
function renderAll() {
  const hasRoom = !!roomState;
  $("topRoomBadge").classList.toggle("hidden", !hasRoom);
  $("leaveRoomBtn").classList.toggle("hidden", !hasRoom);
  if (hasRoom) $("topRoomBadge").textContent = "ROOM " + roomState.roomCode;

  if (!hasRoom) {
    $("homeView").classList.remove("hidden");
    $("lobbyView").classList.add("hidden");
    $("gameView").classList.add("hidden");
    $("ticketModal").classList.add("hidden");
    $("endModal").classList.add("hidden");
    return;
  }

  $("homeView").classList.add("hidden");

  if (roomState.phase === "lobby") {
    $("lobbyView").classList.remove("hidden");
    $("gameView").classList.add("hidden");
    $("ticketModal").classList.add("hidden");
    $("endModal").classList.add("hidden");
    dismissedEndModal = false;
    renderLobby();
    return;
  }

  $("lobbyView").classList.add("hidden");
  $("gameView").classList.remove("hidden");
  renderGame();
}

function renderLobby() {
  const code = roomState.roomCode;
  $("lobbyRoomCode").textContent = code;
  const joinUrl = \`\${location.origin}/?room=\${code}\`;
  $("lobbyQrWrap").innerHTML = renderQrSvg(joinUrl, 176);

  const colorList = ["red", "blue", "green", "yellow", "black"];
  $("lobbyPlayers").innerHTML = roomState.players.map((p, i) => {
    const hex = PLAYER_HEX[colorList[i]] || "#d9a036";
    const badges = [];
    if (p.isHost) badges.push('<span class="tag-pill">Host</span>');
    if (p.isBot) badges.push('<span class="tag-pill" style="background:rgba(42,125,112,0.28);color:#7fe0cf">Bot</span>');
    if (p.id === roomState.youId) badges.push('<span class="tag-pill" style="background:rgba(255,255,255,0.14);color:#fff">You</span>');
    return \`<div class="roster-item">
      <div class="roster-left">
        <span class="color-dot" style="background:\${hex}"></span>
        <span>\${escapeHtml(p.name)}</span>
      </div>
      <div style="display:flex;gap:6px;align-items:center">\${badges.join("")}</div>
    </div>\`;
  }).join("");

  const me = roomState.players.find(p => p.id === roomState.youId);
  const isHost = !!(me && me.isHost);
  $("hostControls").classList.toggle("hidden", !isHost);
  $("guestWaitMsg").classList.toggle("hidden", isHost);
  if (isHost) {
    $("addBotBtn").disabled = roomState.players.length >= 5;
    $("removeBotBtn").disabled = !roomState.players.some(p => p.isBot);
    $("startGameBtn").disabled = roomState.players.length < 2;
  }
}

function renderGame() {
  const g = roomState.game;
  if (!g) return;
  const you = g.you;
  const activePlayer = g.players.find(p => p.id === g.activePlayerId);
  const isMyTurn = !!(you && you.canAct);

  // Turn banner
  const banner = $("turnBanner");
  banner.classList.toggle("your-turn", isMyTurn);
  $("finalRoundBadge").classList.toggle("hidden", !g.finalRound || g.gameOver);

  if (g.phase === "initial_tickets") {
    if (you && you.pendingTickets && you.pendingTickets.length > 0) {
      $("turnStatusLabel").textContent = "Choose at least 2 starting Destination Tickets";
    } else {
      $("turnStatusLabel").textContent = "Waiting for other conductors to choose starting tickets…";
    }
  } else if (g.phase === "finished") {
    $("turnStatusLabel").textContent = g.winner ? \`🏆 \${g.winner.name} wins with \${g.winner.totalScore} points!\` : "Journey Complete!";
  } else if (isMyTurn) {
    if (g.turnSubphase === "draw_second") {
      $("turnStatusLabel").textContent = "Your Turn — Draw 1 more Train Card (no face-up Wild)";
    } else if (g.turnSubphase === "keep_tickets") {
      $("turnStatusLabel").textContent = "Your Turn — Keep at least 1 drawn Destination Ticket";
    } else {
      $("turnStatusLabel").textContent = "Your Turn — Draw Train Cards, Claim a Route, or Draw Tickets";
    }
  } else {
    $("turnStatusLabel").textContent = activePlayer ? \`\${activePlayer.name}'s Turn…\` : "In Progress";
  }

  $("lastActionText").textContent = g.lastAction || "";
  $("decksSummary").textContent = \`Deck: \${g.trainDeckCount} · Discard: \${g.trainDiscardCount}\`;
  $("ticketDeckCount").textContent = String(g.ticketDeckCount);
  $("doubleRuleHint").textContent = g.players.length <= 3
    ? "· 2–3P: Single track on double routes"
    : "· 4–5P: Both double tracks open";

  // Players scoreboard
  const playerColorById = {};
  g.players.forEach(p => { playerColorById[p.id] = p.color; });
  $("playersBoard").innerHTML = g.players.map(p => {
    const isAct = g.phase === "playing" && p.id === g.activePlayerId;
    const isMe = p.id === roomState.youId;
    return \`<div class="player-row \${isAct ? "active" : ""}">
      <span class="color-dot" style="background:\${PLAYER_HEX[p.color] || "#999"}"></span>
      <div style="min-width:0">
        <div class="p-name">\${escapeHtml(p.name)}\${isMe ? " (You)" : ""}\${p.isBot ? " 🤖" : ""}</div>
        <div class="p-meta">
          <span>🚂 \${p.trains}</span>
          <span>🃏 \${p.handCount}</span>
          <span>🎫 \${p.ticketCount}</span>
        </div>
      </div>
      <div class="p-score">\${p.score}</div>
    </div>\`;
  }).join("");

  // Market (deck + 5 face-up cards)
  const canDrawDeck = !!(you && you.canDrawDeck);
  const canDrawFaceUp = (you && you.canDrawFaceUp) || [false, false, false, false, false];
  $("drawStatusHint").textContent = g.turnSubphase === "draw_second" && isMyTurn ? "1 draw left" : "Draw 2 (or 1 Wild)";

  const deckPrimaryAttr = (g.phase === "playing" && isMyTurn && canDrawDeck) ? 'data-testid="primary-action"' : "";
  let marketHtml = \`<button class="train-card-btn train-card-deck" \${deckPrimaryAttr} data-draw-deck="1" \${canDrawDeck ? "" : "disabled"} type="button">
    <span class="tc-icon">🂠</span>
    <span>Deck (\${g.trainDeckCount})</span>
  </button>\`;

  for (let i = 0; i < 5; i++) {
    const c = g.faceUp[i];
    if (!c) {
      marketHtml += \`<button class="train-card-btn" disabled style="background:#241b13;color:#7a674d" type="button"><span>Empty</span></button>\`;
    } else {
      const icon = c === "wild" ? "🚂" : "🚃";
      const ok = !!canDrawFaceUp[i];
      marketHtml += \`<button class="train-card-btn cc-\${c}" data-faceup-idx="\${i}" \${ok ? "" : "disabled"} type="button">
        <span class="tc-icon">\${icon}</span>
        <span>\${COLOR_LABEL[c] || c}</span>
      </button>\`;
    }
  }
  $("marketGrid").innerHTML = marketHtml;

  const drawTixBtn = $("drawTicketsBtn");
  drawTixBtn.disabled = !(you && you.canDrawTickets);
  const endDrawBtn = $("endDrawBtn");
  endDrawBtn.classList.toggle("hidden", !(you && you.canEndDraw));

  // My Tickets
  const myTickets = (you && you.tickets) || [];
  if (myTickets.length === 0) {
    $("myTicketsList").innerHTML = '<div style="font-size:0.78rem;color:#b8a382">No tickets kept yet.</div>';
  } else {
    $("myTicketsList").innerHTML = myTickets.map(t => {
      const fromName = CITY_MAP[t.from]?.name || t.from;
      const toName = CITY_MAP[t.to]?.name || t.to;
      const hl = highlightedTicketId === t.id ? "highlighted" : "";
      return \`<div class="ticket-item \${t.completed ? "done" : ""} \${hl}" data-ticket-hl="\${t.id}">
        <div class="ticket-cities">\${t.completed ? "✓ " : ""}\${escapeHtml(fromName)} → \${escapeHtml(toName)}</div>
        <div class="ticket-pts">\${t.points}</div>
      </div>\`;
    }).join("");
  }

  // Dispatch log
  $("dispatchLog").innerHTML = (g.log || []).slice().reverse().map(line =>
    \`<div>• \${escapeHtml(line)}</div>\`
  ).join("");

  // My Hand Rack
  const hand = (you && you.hand) || {};
  const allColors = [...STATIC.trainColors, "wild"];
  let handTotal = 0;
  $("myHandRack").innerHTML = allColors.map(c => {
    const cnt = hand[c] || 0;
    handTotal += cnt;
    return \`<div class="hand-chip cc-\${c} \${cnt === 0 ? "zero" : ""}">
      <span>\${c === "wild" ? "🚂 " : ""}\${COLOR_LABEL[c]}</span>
      <span class="hand-count">\${cnt}</span>
    </div>\`;
  }).join("");
  $("myHandTotal").textContent = String(handTotal);

  // Map & Claim Popover
  renderMap(g, playerColorById);
  renderClaimPopover(g);

  // Pending Ticket Modal
  renderTicketModal(g);

  // End Game Modal
  renderEndModal(g);
}

function renderMap(g, playerColorById) {
  const claimable = (g.you && g.you.claimableRoutes) || {};
  const hlTicket = (g.you && g.you.tickets || []).find(t => t.id === highlightedTicketId) || null;

  let parts = [];

  // Subtle vintage parchment landmass silhouette + compass rose decoration
  parts.push(\`
    <defs>
      <filter id="cityShadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="1" stdDeviation="1.2" flood-color="#000" flood-opacity="0.4"/>
      </filter>
    </defs>
    <path d="M40,42 L255,34 L485,38 L715,52 L895,48 L962,135 L916,245 L872,380 L885,575 L828,582 L780,505 L665,552 L555,564 L478,512 L338,535 L188,504 L95,455 L34,325 L42,160 Z"
      fill="#f8efd9" stroke="#cbb282" stroke-width="2" opacity="0.72" />
    <g opacity="0.16" stroke="#8a6c40" stroke-width="1" fill="none">
      <line x1="0" y1="155" x2="1000" y2="155" stroke-dasharray="6 8"/>
      <line x1="0" y1="310" x2="1000" y2="310" stroke-dasharray="6 8"/>
      <line x1="0" y1="465" x2="1000" y2="465" stroke-dasharray="6 8"/>
      <line x1="250" y1="0" x2="250" y2="620" stroke-dasharray="6 8"/>
      <line x1="500" y1="0" x2="500" y2="620" stroke-dasharray="6 8"/>
      <line x1="750" y1="0" x2="750" y2="620" stroke-dasharray="6 8"/>
    </g>
    <g transform="translate(88, 558)" opacity="0.38">
      <circle r="28" fill="none" stroke="#6f532c" stroke-width="1.4"/>
      <polygon points="0,-24 5,-5 24,0 5,5 0,24 -5,5 -24,0 -5,-5" fill="#7c5d32"/>
      <text x="0" y="-29" text-anchor="middle" font-size="9" font-family="Georgia,serif" font-weight="700" fill="#5e4422">N</text>
    </g>
  \`);

  // Routes
  for (const r of STATIC.routes) {
    const a = CITY_MAP[r.from];
    const b = CITY_MAP[r.to];
    if (!a || !b) continue;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;
    const off = (r.offset || 0) * 6.5;

    const x1 = a.x + nx * off;
    const y1 = a.y + ny * off;
    const x2 = b.x + nx * off;
    const y2 = b.y + ny * off;

    const ownerId = g.claimedRoutes[r.id];
    const canClaim = !ownerId && Array.isArray(claimable[r.id]) && claimable[r.id].length > 0;
    const isSelected = selectedRouteId === r.id;

    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    const pad = Math.min(18, dist * 0.22);
    const usable = Math.max(12, dist - pad * 2);
    const step = usable / r.length;
    const segW = Math.max(8, Math.min(20, step * 0.78));
    const segH = ownerId ? 8.5 : 7.2;

    const fillColor = ownerId
      ? (PLAYER_HEX[playerColorById[ownerId]] || "#d9a036")
      : (COLOR_HEX[r.color] || "#9c9484");
    const strokeColor = ownerId ? "#fff8e8" : (r.color === "white" ? "#6c5d46" : "#2a1e13");

    let segs = "";
    for (let i = 0; i < r.length; i++) {
      const t = pad + step * (i + 0.5);
      const sx = x1 + ux * t;
      const sy = y1 + uy * t;
      segs += \`<rect x="\${(sx - segW / 2).toFixed(1)}" y="\${(sy - segH / 2).toFixed(1)}" width="\${segW.toFixed(1)}" height="\${segH.toFixed(1)}" rx="2.2" transform="rotate(\${angle.toFixed(1)} \${sx.toFixed(1)} \${sy.toFixed(1)})" fill="\${fillColor}" stroke="\${strokeColor}" stroke-width="\${ownerId ? 1.5 : 1.1}"/>\`;
    }

    const groupCls = \`route-group \${canClaim ? "claimable" : ""} \${isSelected ? "selected" : ""}\`;
    const glowStroke = isSelected ? "#ffdf6b" : "#27c27c";

    parts.push(\`<g class="\${groupCls}" data-route-id="\${r.id}">
      <line x1="\${x1.toFixed(1)}" y1="\${y1.toFixed(1)}" x2="\${x2.toFixed(1)}" y2="\${y2.toFixed(1)}" stroke="\${glowStroke}" stroke-width="\${isSelected ? 14 : 11}" stroke-linecap="round" class="route-glow" opacity="0.45"/>
      <line x1="\${x1.toFixed(1)}" y1="\${y1.toFixed(1)}" x2="\${x2.toFixed(1)}" y2="\${y2.toFixed(1)}" stroke="#6e5638" stroke-width="1.4" opacity="0.45"/>
      \${segs}
      <line x1="\${x1.toFixed(1)}" y1="\${y1.toFixed(1)}" x2="\${x2.toFixed(1)}" y2="\${y2.toFixed(1)}" stroke="transparent" stroke-width="16" class="route-hit \${canClaim ? "" : "disabled"}"/>
    </g>\`);
  }

  // Highlighted Ticket dashed arc
  if (hlTicket && CITY_MAP[hlTicket.from] && CITY_MAP[hlTicket.to]) {
    const c1 = CITY_MAP[hlTicket.from], c2 = CITY_MAP[hlTicket.to];
    parts.push(\`<line x1="\${c1.x}" y1="\${c1.y}" x2="\${c2.x}" y2="\${c2.y}" stroke="\${hlTicket.completed ? "#1f8a4c" : "#d92d20"}" stroke-width="3.2" stroke-dasharray="8 6" opacity="0.9" pointer-events="none"/>\`);
  }

  // Cities & labels
  for (const c of STATIC.cities) {
    const isTarget = hlTicket && (hlTicket.from === c.id || hlTicket.to === c.id);
    const lx = c.x + (c.labelDx || 0);
    const ly = c.y + (c.labelDy || -13);
    parts.push(\`<g pointer-events="none">
      \${isTarget ? \`<circle cx="\${c.x}" cy="\${c.y}" r="14" fill="none" stroke="#d92d20" stroke-width="3" opacity="0.95"/>\` : ""}
      <circle cx="\${c.x}" cy="\${c.y}" r="6.2" fill="#fbf3df" stroke="#2c1c0f" stroke-width="2.2" filter="url(#cityShadow)"/>
      <circle cx="\${c.x}" cy="\${c.y}" r="2.2" fill="#9f2d24"/>
      <text x="\${lx}" y="\${ly}" text-anchor="middle" font-size="10.8" font-weight="800" fill="#23160c" stroke="#f7edd6" stroke-width="3.2" paint-order="stroke">\${escapeHtml(c.name)}</text>
    </g>\`);
  }

  $("railMap").innerHTML = parts.join("");
}

function renderClaimPopover(g) {
  const pop = $("claimPopover");
  const claimable = (g.you && g.you.claimableRoutes) || {};
  if (!selectedRouteId || !claimable[selectedRouteId]) {
    selectedRouteId = null;
    pop.classList.add("hidden");
    return;
  }
  const r = ROUTE_MAP[selectedRouteId];
  const opts = claimable[selectedRouteId];
  const fromName = CITY_MAP[r.from]?.name || r.from;
  const toName = CITY_MAP[r.to]?.name || r.to;
  const pts = STATIC.routePoints[r.length] || 0;

  pop.innerHTML = \`
    <div class="claim-pop-head">
      <div class="claim-pop-title">\${escapeHtml(fromName)} — \${escapeHtml(toName)} (\${r.length} trains · +\${pts} pts)</div>
      <button id="closeClaimPop" class="btn-ghost" style="padding:3px 8px;font-size:0.75rem" type="button">✕</button>
    </div>
    <div class="claim-options">
      \${opts.map((o, idx) => {
        const parts = [];
        if (o.colorCount > 0) parts.push(\`\${o.colorCount} \${COLOR_LABEL[o.color]}\`);
        if (o.wilds > 0) parts.push(\`\${o.wilds} Wild\`);
        return \`<button class="claim-opt-btn" data-claim-opt="\${idx}" type="button">Pay \${parts.join(" + ")}</button>\`;
      }).join("")}
    </div>
  \`;
  pop.classList.remove("hidden");
}

function renderTicketModal(g) {
  const you = g.you;
  const pending = (you && you.pendingTickets) || [];
  const modal = $("ticketModal");
  if (!pending.length || g.phase === "finished") {
    modal.classList.add("hidden");
    pendingSignature = "";
    return;
  }

  const sig = pending.map(t => t.id).join(",");
  if (sig !== pendingSignature) {
    pendingSignature = sig;
    selectedPendingIds = new Set(pending.map(t => t.id));
  }

  const minKeep = you.minKeepTickets || 1;
  $("ticketModalTitle").textContent = g.phase === "initial_tickets"
    ? "Choose Starting Destination Tickets"
    : "Choose Drawn Destination Tickets";
  $("ticketModalSub").textContent = \`Select at least \${minKeep} ticket\${minKeep > 1 ? "s" : ""} to keep. Unkept tickets return to the bottom of the deck.\`;

  $("ticketChoices").innerHTML = pending.map(t => {
    const sel = selectedPendingIds.has(t.id);
    const fromName = CITY_MAP[t.from]?.name || t.from;
    const toName = CITY_MAP[t.to]?.name || t.to;
    return \`<button class="pick-ticket-btn \${sel ? "selected" : ""}" data-pick-ticket="\${t.id}" type="button">
      <div style="display:flex;align-items:center;gap:10px">
        <span class="check-box">\${sel ? "✓" : ""}</span>
        <div>
          <div style="font-weight:800;font-size:0.94rem">\${escapeHtml(fromName)} → \${escapeHtml(toName)}</div>
          <div style="font-size:0.76rem;color:#6c5233">Connect these cities to score +\${t.points} pts (or -\${t.points} pts if incomplete)</div>
        </div>
      </div>
      <span class="ticket-pts">\${t.points}</span>
    </button>\`;
  }).join("");

  const btn = $("confirmTicketsBtn");
  btn.disabled = selectedPendingIds.size < minKeep;
  btn.textContent = \`Keep \${selectedPendingIds.size} Ticket\${selectedPendingIds.size === 1 ? "" : "s"}\`;
  modal.classList.remove("hidden");
}

function renderEndModal(g) {
  const modal = $("endModal");
  if (g.phase !== "finished" || dismissedEndModal) {
    modal.classList.add("hidden");
    return;
  }
  const standings = g.standings || [];
  const winner = g.winner || standings[0];
  $("endWinnerTitle").textContent = winner ? \`🏆 \${winner.name} Wins!\` : "Journey Complete!";
  const lpNames = (g.longestPathWinners || []).map(id => {
    const p = g.players.find(x => x.id === id);
    return p ? p.name : "";
  }).filter(Boolean);
  $("endWinnerSub").textContent = lpNames.length
    ? \`Longest Continuous Path (+10 pts): \${lpNames.join(", ")}\`
    : "Final cross-country tally:";

  $("standingsBody").innerHTML = standings.map((s, idx) => \`
    <tr class="\${idx === 0 ? "win-row" : ""}">
      <td>\${idx + 1}</td>
      <td><span class="color-dot" style="display:inline-block;width:10px;height:10px;background:\${PLAYER_HEX[s.color]};margin-right:6px"></span>\${escapeHtml(s.name)}</td>
      <td>\${s.routePoints}</td>
      <td>\${s.ticketPoints >= 0 ? "+" : ""}\${s.ticketPoints} (\${s.completedTickets}/\${s.completedTickets + s.failedTickets})</td>
      <td>\${s.longestPathLength}\${s.longestPathBonus ? " (+10)" : ""}</td>
      <td><strong>\${s.totalScore}</strong></td>
    </tr>
  \`).join("");

  const me = roomState.players.find(p => p.id === roomState.youId);
  $("playAgainBtn").classList.toggle("hidden", !(me && me.isHost));
  modal.classList.remove("hidden");
}

// ============================================================================
// Event Wiring
// ============================================================================
$("hostGameBtn").addEventListener("click", hostNewRoom);
$("joinSubmitBtn").addEventListener("click", () => {
  connectToRoom($("joinCodeInput").value, $("playerNameInput").value.trim() || "Conductor");
});
$("joinCodeInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("joinSubmitBtn").click();
});
$("leaveRoomBtn").addEventListener("click", leaveRoom);
$("addBotBtn").addEventListener("click", () => sendWs({ type: "add_bot" }));
$("removeBotBtn").addEventListener("click", () => sendWs({ type: "remove_bot" }));
$("startGameBtn").addEventListener("click", () => sendWs({ type: "start_game" }));
$("playAgainBtn").addEventListener("click", () => {
  dismissedEndModal = false;
  sendWs({ type: "play_again" });
});
$("closeEndModalBtn").addEventListener("click", () => {
  dismissedEndModal = true;
  $("endModal").classList.add("hidden");
});
$("copyInviteBtn").addEventListener("click", async () => {
  const url = \`\${location.origin}/?room=\${myRoomCode}\`;
  try { await navigator.clipboard.writeText(url); showToast("Invite link copied!"); }
  catch (_) { showToast("Share code: " + myRoomCode); }
});

$("howToPlayBtn").addEventListener("click", () => $("howToModal").classList.remove("hidden"));
$("closeHowToBtn").addEventListener("click", () => $("howToModal").classList.add("hidden"));
$("howToModal").addEventListener("click", (e) => { if (e.target === $("howToModal")) $("howToModal").classList.add("hidden"); });

$("marketGrid").addEventListener("click", (e) => {
  const deckBtn = e.target.closest("[data-draw-deck]");
  if (deckBtn && !deckBtn.disabled) {
    selectedRouteId = null;
    sendWs({ type: "action", action: { type: "draw_deck" } });
    return;
  }
  const fuBtn = e.target.closest("[data-faceup-idx]");
  if (fuBtn && !fuBtn.disabled) {
    selectedRouteId = null;
    sendWs({ type: "action", action: { type: "draw_face_up", index: Number(fuBtn.dataset.faceupIdx) } });
  }
});

$("drawTicketsBtn").addEventListener("click", () => {
  selectedRouteId = null;
  sendWs({ type: "action", action: { type: "draw_tickets" } });
});
$("endDrawBtn").addEventListener("click", () => {
  sendWs({ type: "action", action: { type: "end_draw" } });
});

$("railMap").addEventListener("click", (e) => {
  const grp = e.target.closest("[data-route-id]");
  if (!grp || !roomState || !roomState.game || !roomState.game.you) return;
  const rid = grp.getAttribute("data-route-id");
  const opts = roomState.game.you.claimableRoutes && roomState.game.you.claimableRoutes[rid];
  if (!opts || !opts.length) return;
  if (opts.length === 1) {
    selectedRouteId = null;
    const o = opts[0];
    sendWs({ type: "action", action: { type: "claim_route", routeId: rid, color: o.color, wilds: o.wilds } });
  } else {
    selectedRouteId = selectedRouteId === rid ? null : rid;
    renderAll();
  }
});

$("claimPopover").addEventListener("click", (e) => {
  if (e.target.id === "closeClaimPop") {
    selectedRouteId = null;
    renderAll();
    return;
  }
  const btn = e.target.closest("[data-claim-opt]");
  if (!btn || !selectedRouteId || !roomState?.game?.you?.claimableRoutes) return;
  const opts = roomState.game.you.claimableRoutes[selectedRouteId];
  const o = opts && opts[Number(btn.dataset.claimOpt)];
  if (!o) return;
  const rid = selectedRouteId;
  selectedRouteId = null;
  sendWs({ type: "action", action: { type: "claim_route", routeId: rid, color: o.color, wilds: o.wilds } });
});

$("myTicketsList").addEventListener("click", (e) => {
  const item = e.target.closest("[data-ticket-hl]");
  if (!item) return;
  const tid = item.getAttribute("data-ticket-hl");
  highlightedTicketId = highlightedTicketId === tid ? null : tid;
  renderAll();
});

$("ticketChoices").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-pick-ticket]");
  if (!btn) return;
  const tid = btn.getAttribute("data-pick-ticket");
  if (selectedPendingIds.has(tid)) selectedPendingIds.delete(tid);
  else selectedPendingIds.add(tid);
  renderTicketModal(roomState.game);
});

$("confirmTicketsBtn").addEventListener("click", () => {
  sendWs({ type: "action", action: { type: "keep_tickets", ticketIds: Array.from(selectedPendingIds) } });
});

// Auto-fill ?room=XXXX from QR scan or reconnect existing session
(function initFromUrl() {
  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get("room") || "").trim().toUpperCase();
  if (urlRoom) {
    $("joinCodeInput").value = urlRoom;
    const savedToken = sessionStorage.getItem("ttr_token_" + urlRoom);
    const savedName = sessionStorage.getItem("ttr_last_name");
    if (savedToken && savedName) {
      $("playerNameInput").value = savedName;
      connectToRoom(urlRoom, savedName);
    }
  }
})();
</script>
</body>
</html>`;
}
