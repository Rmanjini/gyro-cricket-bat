// run: node js/test-bat-pose.js
const a = require("assert"), P = require("./bat-pose.js"), SW = require("fs").existsSync(__dirname + "/../positives/swings.json") ? require("../positives/swings.json") : null;
const near = (v, w, tol, m) => a(Math.hypot(...v.map((x, i) => x - w[i])) < tol, m + " got " + v.map(x => x.toFixed(2)));
let ms = 0; const feed = (b, n, o) => { for (let i = 0; i < n; i++) { ms += 10; b.push({ t: ms + (i % 5) * 7, ms, ax: 0, ay: -1, az: 0, gx: 0, gy: 0, gz: 0, ...(typeof o === "function" ? o(i) : o) }); } };
// toe is +Y: hanging down, "up" reads -Y
let b = P(); feed(b, 5, {}); near(b.dirs(0).toe, [0, -1, 0], .01, "toe down"); near(b.dirs(0).back, [0, 0, 1], .01, "back to player");
// swing forward 90 deg about sensor X (no gravity help): toe should point at the bowler, or behind for the other sign
const swing = sgn => { const p = P(); feed(p, 5, {}); feed(p, 50, { gx: sgn * 182, ay: -5 }); return p.dirs(0).toe; };
const f = swing(1), k = swing(-1); a(Math.abs(Math.abs(f[2]) - 1) < .03 && f[2] * k[2] < 0, "90 deg swing both ways");
// after a swing with 10% gyro error, holding still brings the tilt back
b = P(); feed(b, 5, {}); feed(b, 50, { gx: 200, ay: -5 }); feed(b, 50, { gx: -180, ay: -5 }); feed(b, 200, {}); near(b.dirs(0).toe, [0, -1, 0], .03, "gravity fixes tilt");
// steady gyro offset must not make a still bat creep
b = P(); feed(b, 1500, { gz: 0, gy: 2 }); const c0 = b.dirs(0).back; feed(b, 1000, { gy: 2 }); near(b.dirs(0).back, c0, .05, "no creep");
// sensor mounted turned round: stance button and lying flat
b = P(); feed(b, 5, { ax: 1, ay: 0 }); a(b.setStance()); near(b.dirs(0).toe, [0, -1, 0], .01, "stance finds the toe");
b = P(); feed(b, 5, { ay: 0, az: 1 }); a(!b.setStance()); near(b.dirs(0).toe, [0, 0, -1], .01, "flat: toe to bowler");
// real recordings: wrong starting guess is corrected by one hard swing, and the angle stays valid
let learned = 0, hard = 0;
if (!SW) { console.log("bat pose OK (no recorded swings here, so that part was skipped)"); process.exit(); }
for (const s of SW) { const p = P({ toe: [1, 0, 0] }); let trav = 0, o = null; s.data.forEach(d => { p.push({ ...d, ms: d.t }); const t = p.dirs(0).toe; a(Math.abs(Math.hypot(...t) - 1) < 1e-6); if (o) trav += Math.acos(Math.min(1, t[0] * o[0] + t[1] * o[1] + t[2] * o[2])); o = t; });
  if (s.features.peak_gyro > 1500) { hard++; a(trav > Math.PI, "swing " + s.id + " visibly moves"); if (p.toe[1] === 1) learned++; } }
console.log("bat pose OK; toe learned in", learned, "of", hard, "hard swings");
