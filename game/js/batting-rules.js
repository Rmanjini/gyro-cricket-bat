// batting-rules.js - ball flight and scoring for batting-test.html (no drawing here, so it can be tested)
(function (root) {
  // Change the names here if the spelling is not right.
  const BOWLERS = {
    thiru:  { name: "Thiru",  about: "Quickest of the three",  pace: 1.10, move: 1.0, shirt: "#d62839" },
    sakeel: { name: "Sakeel", about: "Swings it the most",     pace: 1.00, move: 1.35, shirt: "#1d5fbf" },
    isac:   { name: "Isac",   about: "Slower, turns it more",  pace: 0.92, move: 1.35, shirt: "#e08a00" }
  };
  // ms: release to bat. zb: where it bounces (metres from your stumps). top/len: height and length of the bounce.
  const BALLS = {
    fast:     { name: "Fast",       ms: 900,  zb: 5.0, top: 0.68, len: 6 },
    yorker:   { name: "Yorker",     ms: 880,  zb: 1.4, top: 0.30, len: 3 },
    bouncer:  { name: "Bouncer",    ms: 920,  zb: 7.0, top: 1.60, len: 6 },
    inswing:  { name: "In-swing",   ms: 1020, zb: 4.0, top: 0.60, len: 6, swing: -0.55 },
    outswing: { name: "Out-swing",  ms: 1020, zb: 4.0, top: 0.60, len: 6, swing: 0.55 },
    offspin:  { name: "Off spin",   ms: 1350, zb: 3.6, top: 0.60, len: 5, spin: -0.45 },
    legspin:  { name: "Leg spin",   ms: 1350, zb: 3.6, top: 0.60, len: 5, spin: 0.45 },
    slow:     { name: "Slow ball",  ms: 1550, zb: 5.0, top: 0.60, len: 6 }
  };
  const LEVELS = {                     // win stretches the timing windows, pace the ball speed, risk = chance that a bad hit is caught
    easy:   { name: "Easy",   win: 1.4, pace: 0.8, risk: 0.12 },
    normal: { name: "Normal", win: 1.0, pace: 1.0, risk: 0.3 },
    hard:   { name: "Hard",   win: 0.7, pace: 1.2, risk: 0.5 }
  };
  const WIN = { perfect: 60, good: 110, ok: 165, edge: 220 };   // ms either side of the ball arriving
  const MIN_SWING = 300;                                         // deg/s, below this the bat did not swing
  const FAR = 12, BAT = 1;                                       // bowler and bat, metres from your stumps

  function makeBall(type, bowler, hand, level, rnd) {
    rnd = rnd || Math.random;
    const b = BALLS[type], w = BOWLERS[bowler], l = LEVELS[level], off = hand === "left" ? -1 : 1;  // off side: +x for a right-hander
    const straight = rnd() < 0.65;
    return {
      type, bowler, win: l.win, risk: l.risk, ms: b.ms / (w.pace * l.pace),
      zb: b.zb, top: b.top, len: b.len, x0: -0.35,
      xc: straight ? (rnd() - 0.5) * 0.2 : off * (0.4 + rnd() * 0.25),
      swing: (b.swing || 0) * off * w.move,     // in/out depends on the batter
      spin: (b.spin || 0) * w.move              // off/leg break turns the same way for everyone
    };
  }

  // p = 0 at release, 1 at the bat
  function pathAt(b, p) {
    const z = FAR - (FAR - BAT) * p, pb = (FAR - b.zb) / (FAR - BAT);
    const D = q => b.swing * q * q + (q > pb ? b.spin * (q - pb) / (1 - pb) : 0);
    const x = b.x0 + (b.xc - b.x0 - D(1)) * p + D(p);
    let y;
    if (p <= pb) y = 0.04 + 2.06 * (1 - Math.pow(p / pb, 1.7));
    else { const q = Math.min((b.zb - z) / b.len, 1); y = 0.04 + b.top * (2 * q - q * q); }
    return { x, y, z };
  }
  function hitsStumps(b) {
    const s = pathAt(b, FAR / (FAR - BAT));
    return Math.abs(s.x) < 0.17 && s.y < 0.76;
  }

  // swing = null, or { err: ms (minus = early), peak: deg/s }. full = the player's full swing in deg/s
  function judge(ball, swing, full, rnd) {
    rnd = rnd || Math.random;
    const miss = why => hitsStumps(ball) ? { runs: 0, out: "Bowled", q: "miss", why } : { runs: 0, out: null, q: "miss", why };
    if (swing && swing.block && swing.peak < MIN_SWING) return { runs: 0, out: null, q: "block", why: "Solid block" };
    if (!swing || swing.peak < MIN_SWING) return Object.assign(miss("No shot"), { q: "leave" });
    const e = Math.abs(swing.err), w = ball.win, pw = swing.peak / full, side = swing.err < 0 ? "early" : "late";
    const big = pw >= 0.75, mid = pw >= 0.4;
    const r = (runs, q, why, out) => ({ runs, out: out || null, q, why });
    if (e > WIN.edge * w) return miss("Too " + side);
    if (e <= WIN.perfect * w) return r(big ? 6 : mid ? 4 : 1, "perfect", big ? "Perfect timing, full power" : mid ? "Perfect timing" : "Soft push");
    if (e <= WIN.good * w) return r(big ? 4 : mid ? 2 : 1, "good", "A little " + side);
    if (e <= WIN.ok * w) {
      if (big) return rnd() < ball.risk ? r(0, "ok", "Skied it, " + side, "Caught") : r(2, "ok", "Mishit, " + side);
      return r(mid ? 1 : 0, "ok", "Mishit, " + side);
    }
    if (mid && rnd() < ball.risk) return r(0, "edge", "Edged, " + side, "Caught behind");
    return r(mid ? 1 : 0, "edge", "Edged but safe, " + side);
  }

  // A steady early or late habit is mostly delay (radio, screen), so work out how much to correct. errs = last swings, ms, already corrected.
  function learnTiming(errs) {
    if (errs.length < 3) return 0;
    const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1], m = mid(errs), spread = mid(errs.map(e => Math.abs(e - m)));
    return Math.abs(m) > 35 && spread < 80 ? -Math.round(m * 0.7 / 10) * 10 : 0;
  }

  // log = [{ runs, out, q, err, peak, type }]
  function report(log) {
    const n = log.length, runs = log.reduce((a, b) => a + b.runs, 0), outs = log.filter(b => b.out).length;
    const sw = log.filter(b => b.err != null), mean = sw.length ? sw.reduce((a, b) => a + b.err, 0) / sw.length : null;
    const absMean = sw.length ? sw.reduce((a, b) => a + Math.abs(b.err), 0) / sw.length : null;
    const timing = sw.length ? sw.reduce((a, b) => a + Math.max(0, 1 - Math.abs(b.err) / WIN.edge), 0) / sw.length * 100 : 0;
    const scoring = n ? Math.max(0, Math.min(100, (runs - outs * 4) / n / 4 * 100)) : 0;
    let ducks = 0, inn = 0; log.forEach(b => { if (b.out) { if (!inn) ducks++; inn = 0; } else inn += b.runs; });
    return { n, runs, outs, ducks, fours: log.filter(b => b.runs === 4).length, sixes: log.filter(b => b.runs === 6).length,
      sr: n ? Math.round(runs / n * 100) : 0, mean, absMean, timing: Math.round(timing), scoring: Math.round(scoring),
      rating: Math.round(timing * 0.6 + scoring * 0.4), top: Math.round(Math.max(0, ...log.map(b => b.peak || 0))) };
  }

  const R = { BOWLERS, BALLS, LEVELS, WIN, MIN_SWING, FAR, BAT, makeBall, pathAt, hitsStumps, judge, learnTiming, report };
  if (typeof module !== "undefined") module.exports = R; else root.Rules = R;
})(this);
