/*! Chess Arena — Online 1v1 lobby Worker (source). Build with scripts/build-lobby.mjs.
 *
 * One Durable Object (GAME_LOBBY -> GameLobby) pairs players and relays moves:
 *   - private invite: host gets a room code, guest joins with it
 *   - quick match: players asking for the same time control are paired
 *   - the server enforces whose turn it is; each browser checks its own legal moves
 *   - rematch swaps colours and starts a fresh game
 *
 * Protocol (JSON over /ws):
 *   client -> server: {type:"host"} | {type:"join", room} | {type:"matchmake", minutes}
 *                     {type:"cancel"} | {type:"relay", data}
 *   server -> client: {type:"hosted", playerId, room}
 *                     {type:"ready", playerId, opponentId, color}
 *                     {type:"data", data} | {type:"error", message}
 */
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_MESSAGE_BYTES = 24000;
const SQUARE = /^[a-h][1-8]$/;

function randomHex(bytes) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map(b => b.toString(16).padStart(2, "0")).join("");
}
function newPlayerId() { return randomHex(8); }
function newRoomCode() {
  const r = crypto.getRandomValues(new Uint8Array(6));
  let code = "";
  for (let i = 0; i < r.length; i++) code += ROOM_ALPHABET[r[i] % ROOM_ALPHABET.length];
  return code;
}
function cleanMinutes(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 5;
  return Math.min(120, Math.floor(n));
}
function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}
function send(ws, message) {
  try { ws.send(JSON.stringify(message)); return true; }
  catch (e) { return false; }
}

export class GameLobby {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sessions = new Map(); // WebSocket -> session
    this.rooms = new Map();    // invite code -> waiting room
    this.waiting = new Map();  // minutes -> session[]
  }

  async fetch(request) {
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return json(426, { error: "Expected a WebSocket upgrade." });
    }
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    const session = {
      ws: server, id: newPlayerId(), open: true,
      room: null, opponent: null, color: null, waitingKey: null
    };
    this.sessions.set(server, session);
    server.addEventListener("message", event => {
      try { this.onMessage(session, event.data); } catch (e) { /* ignore bad messages */ }
    });
    const drop = () => this.onClose(session);
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);
    return new Response(null, { status: 101, webSocket: client });
  }

  onMessage(session, raw) {
    if (!session.open) return;
    const text = typeof raw === "string" ? raw : "";
    if (!text || text.length > MAX_MESSAGE_BYTES) return;
    let message;
    try { message = JSON.parse(text); } catch (e) { return; }
    if (!message || typeof message !== "object" || Array.isArray(message)) return;
    switch (message.type) {
      case "host": this.host(session); break;
      case "join": this.join(session, message.room); break;
      case "matchmake": this.matchmake(session, message.minutes); break;
      case "cancel": this.cancel(session); break;
      case "relay": this.relay(session, message.data); break;
      default: break;
    }
  }

  host(session) {
    if (session.room || session.waitingKey !== null) return;
    let code = newRoomCode();
    while (this.rooms.has(code)) code = newRoomCode();
    const room = this.newRoom(code, [session]);
    room.host = session;
    this.rooms.set(code, room);
    session.room = room;
    send(session.ws, { type: "hosted", playerId: session.id, room: code });
  }

  join(session, rawCode) {
    if (session.room || session.waitingKey !== null) return;
    const code = String(rawCode || "").trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room || !room.host || !room.host.open) {
      send(session.ws, { type: "error", message: "That invite is not available. Ask the host for a new code." });
      return;
    }
    if (room.guest) {
      send(session.ws, { type: "error", message: "That invite is already full." });
      return;
    }
    this.rooms.delete(code);
    room.guest = session;
    room.players = [room.host, session];
    session.room = room;
    const host = room.host;
    host.opponent = session;
    session.opponent = host;
    this.startGame(room, true);
    send(host.ws, { type: "ready", playerId: host.id, opponentId: session.id, color: host.color });
    send(session.ws, { type: "ready", playerId: session.id, opponentId: host.id, color: session.color });
  }

  matchmake(session, rawMinutes) {
    if (session.room || session.waitingKey !== null) return;
    const minutes = cleanMinutes(rawMinutes);
    const queue = this.waiting.get(minutes) || [];
    for (let i = 0; i < queue.length; i++) {
      const other = queue[i];
      if (!other.open || other.room || other.waitingKey !== minutes) {
        queue.splice(i, 1); i--; continue;
      }
      queue.splice(i, 1);
      if (queue.length) this.waiting.set(minutes, queue); else this.waiting.delete(minutes);
      other.waitingKey = null;
      const room = this.newRoom(null, [other, session]);
      other.room = room; session.room = room;
      other.opponent = session; session.opponent = other;
      this.startGame(room);
      send(other.ws, { type: "ready", playerId: other.id, opponentId: session.id, color: other.color });
      send(session.ws, { type: "ready", playerId: session.id, opponentId: other.id, color: session.color });
      return;
    }
    session.waitingKey = minutes;
    if (!queue.includes(session)) queue.push(session);
    this.waiting.set(minutes, queue);
  }

  newRoom(code, players) {
    return { code: code || null, host: null, guest: null, players, rematch: new Set(), ended: false, turn: "w" };
  }

  startGame(room, hostWhite = false) {
    room.rematch = new Set();
    room.ended = false;
    const a = room.players[0], b = room.players[1];
    const aWhite = hostWhite || crypto.getRandomValues(new Uint8Array(1))[0] % 2 === 0;
    a.color = aWhite ? "w" : "b";
    b.color = aWhite ? "b" : "w";
    room.turn = "w";
  }

  cancel(session) {
    this.clearWaiting(session);
    const room = session.room;
    if (room && room.code && !session.opponent) {
      this.rooms.delete(room.code);
      session.room = null;
    }
  }

  relay(session, data) {
    const room = session.room, other = session.opponent;
    if (!room || !other || !other.open || !data || typeof data !== "object" || Array.isArray(data)) return;

    if (data.rematch) {
      if (!room.ended || room.rematch.has(session)) return;
      room.rematch.add(session);
      send(other.ws, { type: "data", data: { rematch: true } });
      if (room.rematch.has(other)) {
        const a = room.players[0], b = room.players[1];
        a.color = a.color === "w" ? "b" : "w";
        b.color = b.color === "w" ? "b" : "w";
        room.rematch = new Set();
        room.ended = false;
        room.turn = "w";
      }
      return;
    }

    if (data.ended) { room.ended = true; return; }
    if (data.resign) {
      room.ended = true;
      send(other.ws, { type: "data", data: { resign: true } });
      return;
    }
    if (data.flag) {
      room.ended = true;
      send(other.ws, { type: "data", data: { flag: true } });
      return;
    }
    if (data.hello !== undefined || data.proof !== undefined) {
      send(other.ws, { type: "data", data });
      return;
    }
    if (typeof data.from !== "string" || typeof data.to !== "string" || !SQUARE.test(data.from) || !SQUARE.test(data.to)) {
      return;
    }
    if (room.turn !== session.color) {
      send(session.ws, { type: "data", data: { moveRejected: true, reason: "It is not your turn." } });
      return;
    }
    const promotion = typeof data.promotion === "string" && /^[qrbn]$/i.test(data.promotion) ? data.promotion.toLowerCase() : undefined;
    room.turn = session.color === "w" ? "b" : "w";
    send(other.ws, { type: "data", data: { from: data.from, to: data.to, ...(promotion ? { promotion } : {}), clock: data.clock } });
  }

  clearWaiting(session) {
    const key = session.waitingKey;
    if (key === null || key === undefined) return;
    session.waitingKey = null;
    const queue = this.waiting.get(key);
    if (!queue) return;
    const i = queue.indexOf(session);
    if (i >= 0) queue.splice(i, 1);
    if (queue.length) this.waiting.set(key, queue); else this.waiting.delete(key);
  }

  onClose(session) {
    if (!session.open) return;
    session.open = false;
    this.sessions.delete(session.ws);
    this.clearWaiting(session);
    const room = session.room;
    if (!room) return;
    if (room.code && !session.opponent) this.rooms.delete(room.code);
    const other = session.opponent;
    session.room = null; session.opponent = null; session.color = null;
    if (!other) return;
    other.opponent = null; other.room = null; other.color = null;
    if (other.open) {
      try { other.ws.close(4001, "Opponent disconnected"); } catch (e) { /* already closed */ }
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return json(204, {});
    if (url.pathname === "/health") {
      return json(200, {
        ok: true,
        service: "chess-arena-lobby",
        gameLobbyBound: !!env.GAME_LOBBY,
        now: new Date().toISOString()
      });
    }
    if (url.pathname === "/ws") {
      if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
        return json(426, { error: "Expected a WebSocket upgrade." });
      }
      if (!env.GAME_LOBBY) return json(503, { error: "The GAME_LOBBY binding is missing." });
      const id = env.GAME_LOBBY.idFromName("global");
      return env.GAME_LOBBY.get(id).fetch(request);
    }
    return json(404, { error: "Not found." });
  }
};
