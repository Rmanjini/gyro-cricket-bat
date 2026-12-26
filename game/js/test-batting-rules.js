// run: node js/test-batting-rules.js
const a = require("assert"), R = require("./batting-rules.js");
const straight = () => { let i = 0; const v = [0, 0.5]; return () => v[i++ % 2]; }, wide = () => 0.9;
for (const t in R.BALLS) for (const w in R.BOWLERS) for (const h of ["left", "right"]) {
  const b = R.makeBall(t, w, h, "normal", straight()), c = R.pathAt(b, 1);
  a(Math.abs(c.x) < 1e-9 && Math.abs(c.z - 1) < 1e-9, "straight ball reaches the bat");
  for (let p = 0; p <= 1.3; p += 0.01) a(R.pathAt(b, p).y > 0, "never underground");
  a(!R.hitsStumps(R.makeBall(t, w, h, "normal", wide)) || /spin|swing/.test(t), t + " wide ball misses");
}
const f = R.makeBall("fast", "thiru", "right", "normal", straight());
a(R.hitsStumps(f)); a(!R.hitsStumps(R.makeBall("bouncer", "thiru", "right", "normal", straight())));
a(R.hitsStumps(R.makeBall("yorker", "isac", "left", "normal", straight())));
const j = (err, peak, r = 0.9) => R.judge(f, { err, peak }, 1500, () => r);
a.equal(j(0, 1500).runs, 6); a.equal(j(-50, 700).runs, 4); a.equal(j(90, 1500).runs, 4); a.equal(j(0, 350).runs, 1);
a.equal(j(150, 1500, 0.1).out, "Caught"); a.equal(j(200, 1500, 0.1).out, "Caught behind"); a.equal(j(200, 1500, 0.9).runs, 1);
let out = 0; const ez = R.makeBall("fast", "thiru", "right", "easy", straight()); for (let i = 0; i < 1000; i++) if (R.judge(ez, { err: 280, peak: 1500 }, 1500).out) out++; a(out > 60 && out < 190, "easy edges out about 12%: " + out);
a.equal(R.learnTiming([90, 110, 100]), -70); a.equal(R.learnTiming([-150, 140, 10]), 0); a.equal(R.learnTiming([100, 100]), 0);
a.equal(j(-400, 1500).out, "Bowled"); a.equal(R.judge(f, null, 1500).out, "Bowled");
a.equal(R.judge(f, { err: 0, peak: 150, block: true }, 1500).out, null); a.equal(R.judge(f, { err: 0, peak: 150 }, 1500).out, "Bowled");
const inR = R.makeBall("inswing", "thiru", "right", "normal", straight()), inL = R.makeBall("inswing", "thiru", "left", "normal", straight());
a(inR.swing < 0 && inL.swing > 0, "in-swing mirrors for a left-hander");
const r = R.report([{ runs: 0, out: "Bowled", err: 300, peak: 900 }, { runs: 6, err: 0, peak: 1500 }, { runs: 0, out: "Caught", err: 100, peak: 1 }]);
a.equal(r.ducks, 1); a.equal(r.sixes, 1); a.equal(r.outs, 2); a.equal(R.report([]).rating, 0);
console.log("batting rules OK");
