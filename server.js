const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 100;
const rooms = new Map();

app.use(express.static("public"));
app.get("/health", (_req, res) => res.json({ ok: true }));

function code() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}
function snapshot(room) {
  return {
    code: room.code,
    started: room.started,
    finished: room.finished,
    players: [...room.players.values()]
      .sort((a, b) => b.progress - a.progress)
      .map(p => ({ id: p.id, name: p.name, progress: Math.min(100, Math.round(p.progress)), finished: p.finished }))
  };
}
function broadcast(room) {
  io.to(room.code).emit("room:update", snapshot(room));
}

io.on("connection", socket => {
  socket.on("host:create", (_data, ack) => {
    let id = code();
    while (rooms.has(id)) id = code();
    const room = { code: id, host: socket.id, players: new Map(), started: false, finished: false };
    rooms.set(id, room);
    socket.join(id);
    ack?.({ ok: true, code: id });
    broadcast(room);
  });

  socket.on("player:join", ({ code: rawCode, name }, ack) => {
    const id = String(rawCode || "").toUpperCase();
    const room = rooms.get(id);
    const cleanName = String(name || "").trim().slice(0, 22);
    if (!room) return ack?.({ ok: false, error: "Ойын бөлмесі табылмады." });
    if (!cleanName) return ack?.({ ok: false, error: "Атыңызды жазыңыз." });
    if (room.started) return ack?.({ ok: false, error: "Ойын басталып кетті." });
    if (room.players.size >= MAX_PLAYERS) return ack?.({ ok: false, error: "Қатысушылар саны 100-ге жетті." });

    room.players.set(socket.id, { id: socket.id, name: cleanName, progress: 0, finished: false });
    socket.join(id);
    socket.data.room = id;
    ack?.({ ok: true, code: id });
    broadcast(room);
  });

  socket.on("host:start", ({ code: id }, ack) => {
    const room = rooms.get(String(id || "").toUpperCase());
    if (!room || room.host !== socket.id) return ack?.({ ok: false });
    if (room.players.size < 1) return ack?.({ ok: false, error: "Алдымен қатысушылар қосылсын." });
    room.started = true;
    room.finished = false;
    broadcast(room);
    ack?.({ ok: true });
  });

  socket.on("host:reset", ({ code: id }, ack) => {
    const room = rooms.get(String(id || "").toUpperCase());
    if (!room || room.host !== socket.id) return ack?.({ ok: false });
    room.started = false;
    room.finished = false;
    room.players.forEach(p => { p.progress = 0; p.finished = false; });
    broadcast(room);
    ack?.({ ok: true });
  });

  socket.on("player:volume", ({ volume }) => {
    const id = socket.data.room;
    const room = id && rooms.get(id);
    const player = room && room.players.get(socket.id);
    if (!room || !player || !room.started || player.finished) return;
    const v = Math.max(0, Math.min(1, Number(volume) || 0));
    // Each phone sends normalized microphone loudness. Progress is accumulated server-side.
    player.progress = Math.min(100, player.progress + v * 0.19);
    if (player.progress >= 100) {
      player.finished = true;
      if (!room.finished) {
        room.finished = true;
        io.to(room.code).emit("race:winner", { name: player.name });
      }
    }
    broadcast(room);
  });

  socket.on("disconnect", () => {
    for (const room of rooms.values()) {
      if (room.players.delete(socket.id)) broadcast(room);
      if (room.host === socket.id) {
        // Keep the room alive briefly for reconnects; a new host is not assigned automatically.
        room.host = null;
      }
    }
  });
});

server.listen(PORT, () => console.log(`Scream Race running on ${PORT}`));
