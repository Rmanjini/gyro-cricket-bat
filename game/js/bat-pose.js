// bat-pose.js - turns the bat's gyro + accelerometer into the bat's real 3D angle.
// World axes here: X right, Y up, Z towards the player. The sensor is flat on the back of the bat, so its Z axis is the blade's back.
// It tracks ANGLE only. A single motion sensor cannot measure where the hands are, so the game places them with an arm model.
(function (root) {
  const D2R = Math.PI / 180, len = v => Math.hypot(...v), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const unit = q => { const n = len(q); return q.map(v => v / n); };
  const turn = (axis, ang) => { const n = len(axis); if (n < 1e-9) return [1, 0, 0, 0]; const s = Math.sin(ang / 2) / n; return [Math.cos(ang / 2), axis[0] * s, axis[1] * s, axis[2] * s]; };
  const rot = (q, v) => { const u = [q[1], q[2], q[3]], t = cross(u, v).map(x => 2 * x), c = cross(u, t); return v.map((x, i) => x + q[0] * t[i] + c[i]); };
  // nearest of +-X / +-Y, or null when it is not clear which one
  const snap = (v, min) => { const n = len(v) || 1, i = Math.abs(v[0]) > Math.abs(v[1]) ? 0 : 1; if (Math.abs(v[i]) / n < min) return null; const o = [0, 0, 0]; o[i] = Math.sign(v[i]); return o; };

  function BatPose(saved) {
    const B = { toe: saved && saved.toe || [0, 1, 0], fixed: !!(saved && saved.fixed), q: null, w: [0, 0, 0], ready: false, onLearn: null };
    let last = null, bias = [0, 0, 0], still = 0, yawLeft = 0, sum = [0, 0, 0], n = 0;

    function level(k) {                     // pull "up" back to where gravity says it is
      const a = [last.ax, last.ay, last.az], up = rot(B.q, a.map(v => v / len(a))), ax = cross(up, [0, 1, 0]);
      const ang = Math.atan2(len(ax), up[1]);
      B.q = unit(mul(turn(len(ax) < 1e-6 ? [1, 0, 0] : ax, ang * k), B.q));
    }
    function yawError() {                   // stance: back of the bat faces the player. Lying flat: toe points at the bowler.
      const b = rot(B.q, [0, 0, 1]), t = rot(B.q, B.toe), v = Math.abs(b[1]) < 0.7 ? b : t.map(x => -x);
      return -Math.atan2(v[0], v[2]);
    }
    B.align = smooth => { if (!B.q) return; if (smooth) yawLeft = yawError(); else { B.q = unit(mul(turn([0, 1, 0], yawError()), B.q)); yawLeft = 0; } };
    B.toeDown = () => !!B.q && rot(B.q, B.toe)[1] < -0.5;

    // Hold the bat pointing at the floor. Returns false if it is lying flat, when gravity cannot say which end is the toe.
    B.setStance = () => {
      if (!last) return false;
      const t = snap([-last.ax, -last.ay, -last.az], 0.7);
      if (t) { B.toe = t; B.fixed = true; }
      B.q = [1, 0, 0, 0]; level(1); B.align(); return !!t;
    };

    B.push = s => {
      const g = [s.gx - bias[0], s.gy - bias[1], s.gz - bias[2]], a = [s.ax, s.ay, s.az], am = len(a), wd = len(g);
      const prev = last; last = s;
      if (!B.q || !prev) { if (am < 0.5) return; B.q = [1, 0, 0, 0]; level(1); B.align(); B.w = g.map(v => v * D2R); B.ready = true; return; }
      // The board's own clock: Wi-Fi delivers samples in clumps, so arrival time would bend the angle.
      let dt = (Number.isFinite(s.ms) && Number.isFinite(prev.ms) ? s.ms - prev.ms : s.t - prev.t) / 1000;
      if (!(dt > 0)) dt = 0;
      if (dt > 0.3 || s.ms < prev.ms) { B.q = [1, 0, 0, 0]; level(1); B.align(); B.w = g.map(v => v * D2R); return; }   // long gap or restart
      const w = g.map(v => v * D2R), mid = w.map((v, i) => (v + B.w[i]) / 2); B.w = w;
      B.q = unit(mul(B.q, turn(mid, len(mid) * dt)));
      const off = Math.abs(am - 1);
      if (off < 0.1 && wd < 60) level(1 - Math.exp(-5 * dt)); else if (off < 0.2 && wd < 200) level(1 - Math.exp(-dt));
      if (yawLeft) { const k = yawLeft * Math.min(1, 6 * dt); B.q = unit(mul(turn([0, 1, 0], k), B.q)); yawLeft -= k; if (Math.abs(yawLeft) < 0.002) yawLeft = 0; }
      still = wd < 6 && off < 0.05 ? still + dt : 0;
      if (still > 0.5) bias = bias.map((b, i) => b + ([s.gx, s.gy, s.gz][i] - b) * Math.min(1, dt));
      // In a hard swing the pull is always towards the hands, so the toe is the other way.
      if (!B.fixed && wd > 600 && am > 3) { sum = sum.map((v, i) => v - a[i] / am); n++; }
      else if (wd < 150 && n) {
        const t = n >= 6 && snap(sum, 0.7); sum = [0, 0, 0]; n = 0;
        if (t && dot(t, B.toe) < 0.5) { B.toe = t; B.align(); if (B.onLearn) B.onLearn(); }
      }
    };
    // Directions of the toe and the blade's back, "ahead" seconds from the last sample (hides Wi-Fi gaps)
    B.dirs = ahead => { const q = ahead ? mul(B.q, turn(B.w, len(B.w) * ahead)) : B.q; return { toe: rot(q, B.toe), back: rot(q, [0, 0, 1]) }; };
    B.saved = () => ({ toe: B.toe, fixed: B.fixed });
    return B;
  }
  if (typeof module !== "undefined") module.exports = BatPose; else root.BatPose = BatPose;
})(this);
