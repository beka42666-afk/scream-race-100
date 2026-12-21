const socket = io();
const $ = id => document.getElementById(id);
const room = new URLSearchParams(location.search).get("room");
let joined = false, audioContext, analyser, stream, running = false, loopId;
$("joinBtn").onclick = () => {
  $("error").textContent = "";
  socket.emit("player:join", { code: room, name: $("name").value }, result => {
    if (!result?.ok) { $("error").textContent = result?.error || "Қосылу мүмкін болмады."; return; }
    joined = true;
    $("joinForm").classList.add("hidden");
    $("ready").classList.remove("hidden");
    $("hello").textContent = `СӘЛЕМ, ${$("name").value.trim().toUpperCase()}!`;
  });
};
$("micBtn").onclick = async () => {
  if (!joined || running) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    running = true;
    $("micBtn").textContent = "МИКРОФОН ҚОСЫЛДЫ ✓";
    $("micBtn").disabled = true;
    $("micStatus").textContent = "Микрофон дайын. Жүргізушінің START басуын күт!";
    measure();
  } catch (e) {
    $("micStatus").textContent = "Микрофонға рұқсат берілмеді. Браузер баптауынан рұқсат бер.";
  }
};
function measure() {
  if (!running) return;
  const data = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(data);
  let sum = 0;
  for (let i = 0; i < data.length; i++) { const x = (data[i] - 128) / 128; sum += x * x; }
  const rms = Math.sqrt(sum / data.length);
  const normalized = Math.max(0, Math.min(1, (rms - 0.012) / 0.17));
  $("meterFill").style.width = `${Math.round(normalized * 100)}%`;
  socket.emit("player:volume", { volume: normalized });
  loopId = setTimeout(measure, 100);
}
socket.on("room:update", state => {
  if (state.started) $("micStatus").textContent = "🔥 АЙҚАЙЛА! МӘРЕГЕ ЖЕТ!";
  else if (joined) $("micStatus").textContent = "Жүргізушінің START басуын күт.";
});
socket.on("race:winner", data => {
  $("micStatus").textContent = data.name === $("name").value.trim() ? "🏆 ҚҰТТЫҚТАЙМЫЗ! СЕН ЖЕҢДІҢ!" : `🏁 Жеңімпаз: ${data.name}`;
  running = false;
  clearTimeout(loopId);
});
