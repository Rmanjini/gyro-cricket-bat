// sensor.js - connects to the bat over Bluetooth (or its USB cable) and passes every sample on.
// The bat must be running BatSensorBLE. Browsers need one click before they may connect, so this adds the buttons.
(function () {
  const SERVICE = "7a1c0001-5b0e-4c1e-9d3a-0ba75e450001", DATA = "7a1c0002-5b0e-4c1e-9d3a-0ba75e450001";
  const Sensor = {
    connected: false,
    hz: 0,
    last: null,          // latest sample
    onSample: null,      // function(sample) set by the game
    onStatus: null       // function(connected) set by the game
  };
  let count = 0, lastHzTime = performance.now(), base = Infinity, lastMs = -1, box = null, msg = null, busy = false, device = null, char = null, port = null;

  function setStatus(c) {
    if (Sensor.connected === c) return;
    Sensor.connected = c; if (c) tell(""); show();
    if (Sensor.onStatus) Sensor.onStatus(c);
  }
  const tell = t => { if (msg) msg.textContent = t; };
  const show = () => { if (box) box.querySelectorAll("button").forEach(b => { b.hidden = Sensor.connected; b.disabled = busy; }); };

  // v = ax ay az (g), gx gy gz (deg/s), ms = the board's own clock
  function sample(v, ms) {
    if (v.some(isNaN) || isNaN(ms)) return;
    const now = performance.now();
    if (ms < lastMs) base = Infinity;                       // board restarted
    lastMs = ms; base = Math.min(base + 0.02, now - ms);    // radio delivers in clumps: use the board's clock for exact timing
    const s = { t: base + ms, ax: v[0], ay: v[1], az: v[2], gx: v[3], gy: v[4], gz: v[5], ms };
    Sensor.last = s; count++;
    if (!Sensor.connected) setStatus(true);
    if (Sensor.onSample) Sensor.onSample(s);
  }

  // ---------- Bluetooth ----------
  function onData(e) {
    const d = e.target.value; if (d.byteLength < 16) return;
    const v = []; for (let i = 0; i < 6; i++) v.push(d.getInt16(4 + i * 2, true) / (i < 3 ? 2048 : 16.4));
    sample(v, d.getUint32(0, true));
  }
  async function link(dev) {
    const gatt = await dev.gatt.connect(), c = await (await gatt.getPrimaryService(SERVICE)).getCharacteristic(DATA);
    if (char) char.removeEventListener("characteristicvaluechanged", onData);
    char = c; char.addEventListener("characteristicvaluechanged", onData); await char.startNotifications();
  }
  async function relink() {                                  // out of range or restarted: keep trying by itself
    setStatus(false);
    while (device && !device.gatt.connected && !port) {
      tell("Bat lost. Reconnecting...");
      try { await link(device); return; } catch (e) { await new Promise(r => setTimeout(r, 1500)); }
    }
  }
  function use(dev) { if (device !== dev) { device = dev; dev.addEventListener("gattserverdisconnected", relink); } return link(dev); }
  Sensor.bluetooth = () => attempt(async () => {
    if (!navigator.bluetooth) throw Error("Please open this page in Chrome.");
    await use(await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] }));
  });

  // ---------- USB cable ----------
  Sensor.usb = () => attempt(async () => {
    if (!navigator.serial) throw Error("Please open this page in Chrome.");
    const p = await navigator.serial.requestPort(); await p.open({ baudRate: 115200 }); port = p; readUsb(p);
  });
  async function readUsb(p) {
    let text = ""; const dec = new TextDecoder();
    try {
      const r = p.readable.getReader();
      for (;;) {
        const { value, done } = await r.read(); if (done) break;
        const lines = (text + dec.decode(value, { stream: true })).split("\n"); text = lines.pop().slice(-200);
        for (const l of lines) { const n = l.split(",").map(Number); if (n.length === 7) sample(n.slice(0, 6), n[6]); }
      }
    } catch (e) { /* cable pulled out */ }
    port = null; setStatus(false); tell("USB cable unplugged. Connect again."); p.close().catch(() => {});
  }

  async function attempt(fn) {
    if (busy) return; busy = true; show(); tell("Connecting...");
    try { await fn(); tell("Connected. Waiting for data..."); }
    catch (e) { tell(e.name === "NotFoundError" ? "No bat chosen. Check it has power, then try again." : e.name === "InvalidStateError" || e.name === "NetworkError" ? "Could not connect. Close other game tabs, then try again." : e.message); }
    busy = false; show();
  }

  function buttons() {
    box = document.getElementById("batButtons");
    if (!box) { box = document.createElement("div"); box.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:99;font:600 15px sans-serif;color:#fff;text-shadow:0 1px 3px #000"; document.body.append(box); }
    const mk = (t, f) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.style.marginRight = "8px"; b.onclick = f; box.append(b); };
    mk("Connect bat (Bluetooth)", Sensor.bluetooth); mk("Use USB cable", Sensor.usb);
    msg = document.createElement("span"); msg.setAttribute("role", "status"); box.append(msg);
  }

  setInterval(() => {
    const now = performance.now();
    Sensor.hz = Math.round(count * 1000 / (now - lastHzTime));
    count = 0; lastHzTime = now;
    if (Sensor.connected && Sensor.hz === 0) { setStatus(false); tell("The bat stopped sending. Check its power and wires."); }
  }, 1000);

  Sensor.start = async () => {
    buttons();
    try {                                                    // a bat allowed before can come back without a click, where Chrome supports it
      const known = navigator.bluetooth && navigator.bluetooth.getDevices ? await navigator.bluetooth.getDevices() : [];
      const d = known.find(x => x.name === "CricketBat"); if (d && !busy && !port && !Sensor.connected) await use(d);
    } catch (e) { /* the button still works */ }
  };
  window.Sensor = Sensor;
})();
