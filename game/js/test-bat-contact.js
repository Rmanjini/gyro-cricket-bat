// run: node js/test-bat-contact.js
const a = require("assert"), C = require("./bat-contact.js"), P = require("./bat-pose.js"), SW = require("fs").existsSync(__dirname + "/../positives/swings.json") ? require("../positives/swings.json") : null;
// a simple swing past the ball: one pass, at the right moment, wherever the fastest moment is
const run = (f, w) => { const o = [], s = C.Sweep(300, e => o.push(e)); for (let t = 0; t <= 400; t += 10) { const r = f(t); s.push(t, w(t), [0, -Math.cos(r), Math.sin(r)], Math.abs(r) * 57.3); } s.push(410, 0, [0, -1, 0], 0); return o; };
let o = run(t => (t - 200) / 100, t => 600 + t * 3); a.equal(o.length, 1); a.equal(o[0].t, 200);
o = run(t => .2 + t / 200, () => 600); a.equal(o.length, 1, "moving away only: fall back once");       // lifting the bat is not a pass
o = run(t => 2 + t / 900, t => t < 150 ? 500 : 1500 - t); a.equal(o.length, 1, "never near the ball: fastest moment");
// the hands always bring the middle of the bat onto a ball within reach
const d = C.norm([.4, -.8, .3]), h = C.handsFor(-.62, .8, -1, d), b = [0, .6, 1], m = C.add(C.add(h, C.reach(d, h, b, 2)), d, C.SWEET); a(Math.hypot(...m.map((v, i) => v - b[i])) < 1e-9);
// real right-hand swings: the bat passes the ball shortly before its fastest moment
let ok = 0;
if (!SW) { console.log("bat contact OK (no recorded swings here, so that part was skipped)"); process.exit(); }
for (const s of SW.filter(s => s.features.peak_gyro > 1500)) { const p = P(), e = []; let pk = 0, pt = 0; for (let i = 60; i; i--) p.push({ ax: .1, ay: -.94, az: .33, gx: 0, gy: 0, gz: 0, ms: 1e4 - i * 10 });
  const sw = C.Sweep(300, x => e.push(x)); s.data.forEach(q => { const w = Math.hypot(q.gx, q.gy, q.gz); if (w > pk) { pk = w; pt = q.t; } p.push({ ...q, ms: 1e4 + q.t }); const t = p.dirs(0).toe, v = [t[0], t[1], -t[2]]; sw.push(q.t, w, v, C.angleTo(v, C.handsFor(-.62, .8, -1, v), b)); });
  if (e.filter(x => Math.abs(x.t - pt) < 130).length === 1) ok++; }
a(ok >= 8, "one clear hit per real swing, got " + ok); console.log("bat contact OK;", ok, "of 9 real swings give exactly one hit moment");
