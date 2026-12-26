// bat-contact.js - finds the moment the blade sweeps through the ball, and where the hands must be for them to meet.
// Pitch axes: X right, Y up, Z towards the bowler. d = direction from the hands to the toe.
(function (root) {
  const BATLEN = 0.84, SWEET = 0.62;                     // metres from the top hand
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = v => Math.hypot(...v), deg = 180 / Math.PI;
  const norm = v => { const n = len(v) || 1; return v.map(x => x / n); };

  // Where the hands go for a given bat angle: arms and bat swing together from the shoulders. m = 1 left-hander, -1 right-hander.
  function handsFor(x, z, m, d) {
    const h = add([x - m * .27, 1.24, z + .1], [d[0], d[1] - .5, d[2] + .15], .3);
    h[1] = Math.max(h[1], .04 + BATLEN * Math.max(0, -d[1])); return h;      // the toe never goes underground
  }
  function angleTo(d, hands, ball) {                       // how far the bat points away from the ball, in degrees
    const v = norm(add(ball, hands, -1)); return Math.acos(Math.max(-1, Math.min(1, d[0] * v[0] + d[1] * v[1] + d[2] * v[2]))) * deg;
  }
  // How far to move the hands so the middle of the blade is on the ball (never further than a batter can reach)
  function reach(d, hands, ball, max) {
    const o = add(ball, add(hands, d, SWEET), -1), n = len(o); return n > max ? o.map(v => v * max / n) : o;
  }

  // Feed it every sample. It calls onSweep({ t, w, ang, dir }) once per pass of the blade through the ball's place.
  function Sweep(minSpeed, onSweep) {
    let best = null, peak = null, good = 0, prev = null, far = null;     // far = widest angle since the last pass; the bat must come back 10 degrees from it to count again
    // good = speed of the fastest pass reported in this swing
    const S = { reset() { best = peak = prev = far = null; good = 0; } };
    S.push = (t, w, d, ang) => {
      const vel = prev ? add(d, prev, -1) : [0, 0, 0]; prev = d;
      if (w < minSpeed) {
        const p = peak, b = best, g = good; best = peak = far = null; good = 0;
        if (p && g < p.w * .3) onSweep(b && b.ang < 75 && b.w >= p.w * .3 ? b : p);
        return;
      }
      const now = { t, w, ang, d, dir: norm(vel) };
      if (!peak || w > peak.w) peak = now;
      if (!best) { if (far === null || ang > far) far = ang; else if (ang < far - 10) best = now; }
      else if (ang < best.ang) best = now;
      else if (ang > best.ang + 10) { if (best.ang < 75) { good = Math.max(good, best.w); onSweep(best); } best = null; far = ang; }
      // Past its fastest moment and never pointed near the ball: count the fastest moment instead.
      if (peak !== now && w < peak.w * .7 && good < peak.w * .3) { good = peak.w; onSweep(peak); }
    };
    return S;
  }
  const C = { BATLEN, SWEET, handsFor, angleTo, reach, Sweep, add, norm };
  if (typeof module !== "undefined") module.exports = C; else root.Contact = C;
})(this);
