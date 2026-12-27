import { Decoder, sequence, codes } from "./decoder.js?v=3";
const $ = (id) => document.getElementById(id);
const icons = {
  play: "M6 4L20 12 6 20Z",
  settings: "M3 7H7M11 7H21M3 17H13M17 17H21M7 5H11V9H7ZM13 15H17V19H13Z",
  copy: "M9 9H20V21H9ZM15 6V3H4V15H6",
  trash: "M3 6H21M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17",
  expand: "M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15",
  mic: "M9 6A3 3 0 0 1 15 6V12A3 3 0 0 1 9 12ZM5 11A7 7 0 0 0 19 11M12 18V22M9 22H15",
  stop: "M5 5H19V19H5Z",
};
function icon(button, name) {
  button.querySelector("svg")?.remove();
  button.insertAdjacentHTML(
    "afterbegin",
    `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="${name === "stop" ? "currentColor" : "none"}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[name]}"/></svg>`,
  );
}
document
  .querySelectorAll("[data-icon]")
  .forEach((b) => icon(b, b.dataset.icon));
document.querySelector(".logo").innerHTML = [10, 23, 34, 19, 9]
  .map((h) => `<span style="height:${h}px"></span>`)
  .join("");
$("bars").innerHTML = [5, 9, 13, 17, 21]
  .map((h) => `<i style="height:${h}px"></i>`)
  .join("");
const defaults = {
  speed: 0,
  hz: 0,
  gain: 1,
  floor: -52,
  letter: 2,
  word: 5,
  adaptiveSpacing: false,
};
const paddle = { ...defaults, speed: 23, hz: 1530, word: 13, adaptiveSpacing: true };
const options = { ...defaults, ...JSON.parse(localStorage.ditlive || "null") };
const url = new URL(location.href);
if (url.searchParams.get("profile") === "paddle") {
  Object.assign(options, paddle);
  localStorage.ditlive = JSON.stringify(options);
  url.searchParams.delete("profile");
  window.history.replaceState(null, "", url);
}
function controls() {
  $("controls").replaceChildren();
  for (const [title, preset] of [
    ["Paddle · 23 WPM · 1530 Hz · adaptive gaps", paddle],
    ["Automatic · standard gaps", defaults],
  ]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = title;
    button.onclick = () => {
      Object.assign(options, preset);
      controls();
    };
    $("controls").append(button);
  }
  for (const [key, title, min, max, step, initial] of [
    ["speed", "Speed (WPM)", 5, 60, 1, 23],
    ["hz", "Frequency (Hz)", 300, 3000, 1, 700],
    ["gain", "Microphone sensitivity ×", 0.1, 5, 0.1],
    ["floor", "Noise threshold (dB)", -80, -15, 1],
    ["letter", "Letter gap (dots)", 1.4, 2.9, 0.1],
    ["word", "Word gap (dots)", 3.3, 20, 0.1],
  ]) {
    const label = document.createElement("label");
    label.innerHTML = `<output></output>${title}<input type="range" min="${min}" max="${max}" step="${step}" value="${options[key] || initial}">`;
    const slider = label.querySelector("input");
    function update() {
      label.firstChild.value = key === "word" && options.adaptiveSpacing ? "Adaptive" : options[key] || "Auto";
      slider.disabled = !options[key];
    }
    slider.oninput = () => {
      options[key] = +slider.value;
      if (key === "word") options.adaptiveSpacing = false;
      update();
    };
    $("controls").append(label);
    if (initial) {
      const auto = document.createElement("label");
      auto.innerHTML =
        '<input type="checkbox">Automatic ' + title.split(" ")[0].toLowerCase();
      auto.firstChild.checked = !options[key];
      auto.firstChild.onchange = (e) => {
        options[key] = e.target.checked ? 0 : +slider.value;
        update();
      };
      $("controls").append(auto);
    }
    update();
  }
}
let session,
  history = "",
  pending = "",
  timer;
const note = $("note").textContent;
function notify(message) {
  clearTimeout(timer);
  $("note").textContent = message;
  timer = setTimeout(() => ($("note").textContent = note), 6000);
}
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
let levels = [];
function draw() {
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (!width) return;
  const ratio = devicePixelRatio;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.scale(ratio, ratio);
  const n = Math.floor(width / 5);
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  for (const [x, color] of [
    [0, "#664921"],
    [0.18, "#edac24"],
    [0.5, "#ffda52"],
    [0.82, "#edac24"],
    [1, "#664921"],
  ])
    gradient.addColorStop(x, color);
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    const pulse = (center, w) => Math.exp(-(((x - center) / w) ** 2));
    const envelope =
      0.025 +
      0.32 * pulse(0.19, 0.052) +
      0.59 * pulse(0.355, 0.04) +
      0.93 * pulse(0.49, 0.058) +
      0.49 * pulse(0.61, 0.038) +
      0.34 * pulse(0.79, 0.046);
    const idle = envelope * (0.37 + 0.63 * Math.sin(i * 732.6) ** 2);
    const amplitude = session ? levels.at(i - n) || 0 : idle;
    const h = Math.max(1, amplitude * height * 0.47);
    ctx.moveTo(x * width, height / 2 - h);
    ctx.lineTo(x * width, height / 2 + h);
  }
  ctx.stroke();
}
new ResizeObserver(draw).observe(canvas);
function render() {
  $("morse").textContent = (history + pending)
    .replaceAll(".", "•")
    .replaceAll("-", "━");
  $("morse").scrollLeft = $("morse").scrollWidth;
  $("english").scrollTop = $("english").scrollHeight;
}
function receive(data) {
  if (data.level !== undefined) {
    levels.push(Math.min(1, Math.sqrt(data.level * 4)));
    if (levels.length > 300) levels.shift();
    draw();
    $("speed").textContent = data.hz ? data.wpm : "—";
    $("frequency").textContent = data.hz || "—";
    const db = Math.round(20 * Math.log10(Math.max(0.00001, data.level)));
    $("strength").textContent = db + " dB";
    Array.from($("bars").children).forEach(
      (bar, i) =>
        (bar.style.background = db > -60 + i * 12 ? "var(--gold)" : ""),
    );
    if (session?.mode === "Calibration" && data.tone)
      session.tones.push(data.hz);
    return;
  }
  if (data.pending) pending = data.pending;
  if (data.text) {
    history += data.code ? data.code + " " : " / ";
    pending = "";
    $("english").textContent += data.text;
  }
  render();
}
function resetDecoder() {
  pending = "";
  render();
  if (!session?.node || session.mode === "Calibration") return;
  const config = session.mode === "Simulator" ? defaults : options;
  if (session.node.port) session.node.port.postMessage(config);
  else
    session.decoder = new Decoder(session.audio.sampleRate, config, receive);
}
$("settings").onclick = () => {
  controls();
  $("panel").showModal();
};
$("panel").onclose = () => {
  localStorage.ditlive = JSON.stringify(options);
  if (session?.mode !== "Calibration") resetDecoder();
};
$("sim").onclick = () => $("demo").showModal();
$("cancel").onclick = () => $("demo").close();
$("clear").onclick = () => {
  history = $("english").textContent = "";
  resetDecoder();
};
$("copy").onclick = async () => {
  const text = $("english").textContent.trim();
  if (!text) return notify("Transcript is empty");
  try {
    await navigator.clipboard.writeText(text);
    notify("Transcript copied");
  } catch {
    notify("Select the transcript to copy it manually");
  }
};
$("full").onclick = () => {
  if (document.body.classList.toggle("focus"))
    document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
};
document.onfullscreenchange = () => {
  if (!document.fullscreenElement) document.body.classList.remove("focus");
};
async function wake(s) {
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (session === s) s.lock = lock;
    else lock.release();
  } catch {}
}
document.onvisibilitychange = () => {
  if (session && !document.hidden) {
    wake(session);
    session.audio.resume();
  }
};
function stop() {
  const s = session;
  if (!s) return;
  session = null;
  clearInterval(s.clock);
  clearTimeout(s.timeout);
  s.stream?.getTracks().forEach((t) => t.stop());
  s.audio.close();
  s.lock?.release();
  if (pending) {
    const code = pending;
    receive({ code, text: lookup[code] || "�" });
  }
  if (s.mode === "Calibration") {
    const median = s.tones.sort((a, b) => a - b)[
      Math.floor(s.tones.length / 2)
    ];
    if (s.tones.filter((f) => Math.abs(f - median) < 25).length >= 8) {
      options.hz = median;
      localStorage.ditlive = JSON.stringify(options);
      notify("Frequency set to " + options.hz + " Hz");
    } else notify("No stable tone detected. Try calibration again.");
  }
  document.body.classList.remove("active");
  $("status").textContent = "Standby";
  $("start").querySelector("span").textContent = "Start Listening";
  icon($("start"), "mic");
  $("strength").textContent = "— dB";
  for (const bar of $("bars").children) bar.style.background = "";
  draw();
}

const lookup = Object.fromEntries(
  Object.entries(codes).map(([c, p]) => [p, c]),
);
function play(s, events) {
  const audio = s.audio;
  const oscillator = audio.createOscillator();
  oscillator.frequency.value = +$("pitch").value;
  const volume = audio.createGain();
  volume.gain.value = 0;
  oscillator.connect(volume);
  volume.connect(s.node);
  volume.connect(audio.destination);
  let t = audio.currentTime + 0.1;
  for (const units of events) {
    const end = t + (Math.abs(units) * 1.2) / +$("rate").value;
    if (units > 0) {
      volume.gain.setValueAtTime(0, t);
      volume.gain.linearRampToValueAtTime(0.15, t + 0.002);
      volume.gain.setValueAtTime(0.15, end - 0.002);
      volume.gain.linearRampToValueAtTime(0, end);
    }
    t = end;
  }
  oscillator.start();
  oscillator.stop(t + 1);
  oscillator.onended = () => {
    if (session === s) stop();
  };
}
async function start(mode, events) {
  stop();
  if (!window.isSecureContext)
    return notify("Open DitLive over HTTPS or localhost for audio access.");
  const s = {
    mode,
    tones: [],
    audio: new AudioContext({ latencyHint: "interactive" }),
  };
  session = s;
  levels = [];
  $("speed").textContent = $("frequency").textContent = "—";
  document.body.classList.add("active");
  $("status").textContent = mode;
  $("start").querySelector("span").textContent = "Stop " + mode;
  icon($("start"), "stop");
  document.querySelector("time").textContent = "00:00";
  try {
    const audio = s.audio;
    await audio.resume();
    if (session !== s) return;
    if (!events) {
      s.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });
      if (session !== s) {
        s.stream.getTracks().forEach((t) => t.stop());
        return;
      }
      s.stream.getTracks()[0].onended = () => {
        if (session === s) stop();
      };
    }
    const config =
      mode === "Calibration" ? { ...options, hz: 0, calibrate: true }
      : events ? defaults : options;
    try {
      await audio.audioWorklet.addModule("./processor.js?v=3");
      if (session !== s) return;
      s.node = new AudioWorkletNode(audio, "receiver", {
        processorOptions: config,
      });
      s.node.port.onmessage = (e) => {
        if (session === s) receive(e.data);
      };
    } catch {
      if (session !== s) return;
      s.decoder = new Decoder(audio.sampleRate, config, receive);
      s.node = audio.createScriptProcessor(512, 1, 1);
      s.node.onaudioprocess = (e) => {
        if (session === s) s.decoder.push(e.inputBuffer.getChannelData(0));
      };
    }
    s.node.connect(audio.destination);
    if (
      $("english").textContent.trim() &&
      !$("english").textContent.endsWith(" ")
    )
      receive({ text: " " });
    if (events) play(s, events);
    else audio.createMediaStreamSource(s.stream).connect(s.node);
    if (mode === "Calibration") {
      notify("Hold a steady tone for 4 seconds");
      s.timeout = setTimeout(stop, 4000);
    }
    wake(s);
    s.clock = setInterval(() => {
      const seconds = Math.floor(audio.currentTime);
      document.querySelector("time").textContent = [
        Math.floor(seconds / 60),
        seconds % 60,
      ]
        .map((n) => String(n).padStart(2, "0"))
        .join(":");
    }, 500);
  } catch (error) {
    if (session !== s) return;
    stop();
    notify("Audio unavailable. Check microphone permissions. " + error.name);
  }
}
$("start").onclick = () => (session ? stop() : start("Listening"));
$("calibrate").onclick = () => {
  $("panel").close();
  start("Calibration");
};
$("simulate").onsubmit = (e) => {
  e.preventDefault();
  const events = sequence($("message").value);
  if (!events.length) {
    $("message").select();
    return;
  }
  $("demo").close();
  start("Simulator", events);
};
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
