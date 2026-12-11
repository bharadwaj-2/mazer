const $ = (id) => document.getElementById(id);
const token = (n) => "A-" + String(n).padStart(3, "0");
let audio,
  enabled = false,
  initialized = false,
  lastCalled = null;
function chime() {
  if (!enabled || audio?.state !== "running") return;
  for (const [delay, hz] of [
    [0, 660],
    [0.18, 880],
  ]) {
    const tone = audio.createOscillator(),
      gain = audio.createGain(),
      t = audio.currentTime + delay;
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    tone.connect(gain);
    gain.connect(audio.destination);
    tone.start(t);
    tone.stop(t + 0.29);
  }
}
$("sound").onclick = async () => {
  try {
    if (!enabled) {
      audio ??= new AudioContext();
      await audio.resume();
    }
    enabled = !enabled;
    $("sound").setAttribute("aria-pressed", String(enabled));
    $("sound").textContent = enabled ? "Mute chime" : "Enable chime";
    $("audio-info").textContent = enabled
      ? "Chime enabled for new calls."
      : "Chime muted on this screen.";
  } catch {
    $("audio-info").textContent = "Audio is unavailable in this browser.";
  }
};
const source = new EventSource("/api/events");
source.onmessage = (e) => {
  const { latest, waiting, next } = JSON.parse(e.data),
    called = latest?.status === "Called";
  $("connection").textContent = "Live display";
  $("connection").classList.add("live");
  $("label").textContent = called
    ? "Now calling"
    : latest
      ? "Last appointment · Completed"
      : "Appointment status";
  $("number").textContent = latest ? token(latest.number) : "—";
  $("patient-name").textContent = latest?.name || "Waiting for the first call";
  $("instruction").textContent = called
    ? "Please proceed to the consultation room."
    : latest
      ? "Consultation completed. Please wait for the next call."
      : "Your appointment number will appear here.";
  $("waiting-count").textContent =
    waiting +
    " " +
    (waiting === 1 ? "appointment" : "appointments") +
    " waiting";
  $("next").replaceChildren(
    ...next.map((n) => {
      const li = document.createElement("li");
      li.textContent = token(n);
      return li;
    }),
  );
  if (called && initialized && lastCalled !== latest.number) chime();
  lastCalled = called ? latest.number : null;
  initialized = true;
};
source.onerror = () => {
  $("connection").textContent = "Reconnecting · last known status";
  $("connection").classList.remove("live");
  initialized = false;
};
