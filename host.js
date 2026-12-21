const socket = io();
const $ = id => document.getElementById(id);
let roomCode = null;
const cars = ["🚗","🚙","🚕","🏎️","🚓","🚑","🚒","🚐","🚘","🚖","🚔","🚍","🚚","🚛","🛻","🚜","🚗","🚙","🏎️","🚕"];
function carFor(i){ return cars[i % cars.length]; }
function safe(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("createBtn").onclick = () => {
  socket.emit("host:create", {}, result => {
    if (!result?.ok) return;
    roomCode = result.code;
    $("roomCode").textContent = roomCode;
    const joinUrl = `${location.origin}/join?room=${roomCode}`;
    $("joinUrl").textContent = joinUrl;
    $("qrcode").innerHTML = "";
    new QRCode($("qrcode"), { text: joinUrl, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M });
    $("lobby").classList.remove("hidden");
    $("createBtn").classList.add("hidden");
  });
};
$("startBtn").onclick = () => socket.emit("host:start", { code: roomCode }, r => {
  if (!r?.ok) alert(r?.error || "Ойынды бастау мүмкін болмады.");
});
$("resetBtn").onclick = () => socket.emit("host:reset", { code: roomCode });
socket.on("room:update", state => {
  if (state.code !== roomCode) return;
  $("count").textContent = state.players.length;
  $("startBtn").disabled = state.players.length === 0 || state.started;
  $("players").innerHTML = state.players.length
    ? state.players.map((p, i) => `
      <div class="racer-card ${p.finished ? "is-finished" : ""}">
        <div class="racer-car">${carFor(i)}</div>
        <div class="racer-info"><b>${safe(p.name)}</b><span>${state.started ? `${p.progress}%` : "ДАЙЫН"}</span></div>
        <div class="racer-progress"><i style="width:${p.progress}%"></i></div>
        ${p.finished ? '<span class="card-flag">🏁</span>' : ''}
      </div>`).join("")
    : '<p class="muted empty-state">Қатысушылар қосылғанда, машиналары осында көрінеді...</p>';
  $("waitingLabel").textContent = state.started ? "ЖАРЫС ЖҮРІП ЖАТЫР" : "ҚАТЫСУШЫЛАР ҚОСЫЛУДА";
  $("startBtn").textContent = state.started ? "ЖАРЫС БАСТАЛДЫ" : "START — БАСТАУ";
});
socket.on("race:winner", data => {
  $("winner").textContent = `🏆 ЖЕҢІМПАЗ: ${data.name}!`;
  $("winner").classList.remove("hidden");
});
