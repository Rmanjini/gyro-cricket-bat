// human3d.js - real human players for the batting game (three.js). Build: see README.txt
// Body: Microsoft Rocketbox "Male_Adult_11" (MIT licence, LICENSE.txt). Kit, helmet, pads and bat are made here.
import * as T from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import FBX from "./Male_Adult_11.fbx"; import bodyC from "./body_color.jpg"; import bodyN from "./body_normal.jpg"; import bodyS from "./body_spec.jpg"; import headC from "./head_color.jpg"; import headN from "./head_normal.jpg";
const V = (x, y, z) => new T.Vector3(x, y, z), W = p => V(p[0], p[1], -p[2]);          // game points have z towards the bowler
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const basis = (dir, pole) => { const y = dir.clone().normalize(), x = pole.clone().addScaledVector(y, -pole.dot(y)).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, V().crossVectors(x, y))); };
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const tex = (c, srgb = true) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
const std = (color, roughness = .6, more = {}) => new T.MeshStandardMaterial({ color, roughness, ...more });

// ---- turn the everyday clothes into cricket kit: every pixel is recoloured by the body part it sits on ----
function regionMap(mesh, matIndex, size) {
  const c = canvas(size, size), g = c.getContext("2d", { willReadFrequently: true }), a = mesh.geometry.attributes, bones = mesh.skeleton.bones;
  const kind = i => { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const x = a.skinWeight.getComponent(i, k); if (x > w) { w = x; b = a.skinIndex.getComponent(i, k); } } const n = bones[b].name; return /Hand|Finger/.test(n) ? "#00f" : /Foot|Toe/.test(n) ? "#f00" : /Thigh|Calf/.test(n) ? "#0f0" : "#000"; };
  for (const gr of mesh.geometry.groups) if (gr.materialIndex === matIndex) for (let i = gr.start; i < gr.start + gr.count; i += 3) {
    const k = [0, 1, 2].map(j => kind(i + j)).sort()[1]; g.fillStyle = g.strokeStyle = k; g.lineWidth = 3; g.lineJoin = "round"; g.beginPath();
    for (let j = 0; j < 3; j++) { const x = a.uv.getX(i + j) * size, y = (1 - a.uv.getY(i + j)) * size; j ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill(); g.stroke();
  }
  return g.getImageData(0, 0, size, size).data;
}
const SKIN = [.6, .5, .43];
function kit(image, region, shirt, gloves) {
  const n = image.width, c = canvas(n, n), g = c.getContext("2d"); g.drawImage(image, 0, 0); const d = g.getImageData(0, 0, n, n), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const foot = region[i] > 127, leg = region[i + 1] > 127, hand = region[i + 2] > 127, r = p[i], gr = p[i + 1], b = p[i + 2], L = (r + gr + b) / 765, skin = r > 105 && r > b * 1.18 && r > gr * 1.05; let o;
    if (foot) { const s = .74 + L * .5; o = [238 * s, 238 * s, 232 * s]; }
    else if (hand && gloves) { const s = .72 + L * .4; o = [240 * s, 240 * s, 234 * s]; }
    else if (hand || skin) o = [r * SKIN[0], gr * SKIN[1] * 1.06, b * SKIN[2] * 1.1];
    else if ((leg && L > .3) || b > r * 1.04)       /* blue denim */ { const s = .84 + (L - .5) * .28; o = [240 * s, 239 * s, 230 * s]; }
    else { const s = .72 + L * 1.7; o = shirt.map(v => v * Math.min(1.25, s)); }
    p[i] = o[0]; p[i + 1] = o[1]; p[i + 2] = o[2];
  }
  g.putImageData(d, 0, 0); return tex(c);
}
function tinted(image) { const c = canvas(image.width, image.height), g = c.getContext("2d"); g.drawImage(image, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { p[i] *= SKIN[0]; p[i + 1] *= SKIN[1] * 1.06; p[i + 2] *= SKIN[2] * 1.1; } g.putImageData(d, 0, 0); return tex(c); }
// Light bleeding softly through skin at the shadow edge (a cheap form of subsurface scattering)
const soft = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
  { float nl = dot(normal, directionalLights[0].direction); float wrap = smoothstep(-.45, .15, nl) * (1. - smoothstep(.1, .55, nl)); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.4, .13, .07) * wrap * directionalLights[0].color * .22; }
  #endif`); }; return m; };

// ---- equipment, built around the standing body so it can be fixed to the bones ----
function shell(ys, radius, cx, cz, a0, a1, n, mat) {        // a curved panel around a limb; angle 0 is the front
  const pos = [], idx = [], uv = []; ys.forEach((y, j) => { for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n, r = radius(t, j / (ys.length - 1), i / n); pos.push(cx(y) + Math.sin(t) * r, y, cz(y) + Math.cos(t) * r); uv.push(i / n, j / (ys.length - 1)); } });
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return new T.Mesh(g, mat);
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const tube = (pts, r, mat) => new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, r, 8), mat);
function cloth() { const c = canvas(64, 64), g = c.getContext("2d"); g.fillStyle = "#808080"; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 900; i++) { const v = 100 + Math.random() * 60 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 1); } const t = tex(c, false); t.repeat.set(4, 10); return t; }
function pad(s, bump) {                                    // s = +1 for the left leg
  const o = new T.Group(), white = std("#f1f1ec", .62, { side: T.DoubleSide, bumpMap: bump, bumpScale: 1.2 }), navy = std("#17304f", .7), cx = y => s * (.1175 - (y - .1) * .02), cz = y => -.004 + (y - .1) * .05;
  const body = shell(range(.075, .47, 26), (t, v, u) => .079 + .012 * v + .013 * Math.sqrt(Math.abs(Math.sin(u * Math.PI * 7))) + .006 * Math.sin(v * Math.PI), cx, cz, -1.75, 1.75, 84, white);
  for (const [y, h] of [[.485, .034], [.535, .03]]) { const k = shell(range(y - h, y + h, 8), (t, v) => .094 + .03 * Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 2)) * Math.cos(t * .75), cx, cz, -1.45, 1.45, 30, white); o.add(k); }
  const top = shell(range(.555, .68, 10), (t, v, u) => .104 + .01 * v + .009 * Math.sqrt(Math.abs(Math.sin(u * Math.PI * 5))), cx, y => cz(y) + (y - .555) * .12, -1.05, 1.05, 50, white);
  o.add(body, top); for (const y of [.15, .29, .42]) { const st = shell([y - .017, y + .017], () => .083 + (y - .1) * .035, cx, cz, 1.6, Math.PI * 2 - 1.6, 24, std("#17304f", .75, { side: T.DoubleSide })); o.add(st); }
  return o;
}
function helmet(color) {
  const o = new T.Group(), c = V(0, 1.695, .022), mat = new T.MeshPhysicalMaterial({ color, roughness: .32, clearcoat: .7, clearcoatRoughness: .25, side: T.DoubleSide }), steel = std("#c9ced4", .28, { metalness: .9 });
  const g = new T.SphereGeometry(1, 56, 40), p = g.attributes.position, idx = g.index.array, keep = [];
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i), ridge = y > .1 ? .018 * Math.exp(-((p.getX(i) / .16) ** 2)) : 0; p.setXYZ(i, p.getX(i) * .113, y * .128 * (1 + ridge), z * .137); }
  const ok = i => { const y = p.getY(i), z = p.getZ(i); return y > (z > .055 ? .018 : z > .0 ? -.075 : -.092); };
  for (let i = 0; i < idx.length; i += 3) if (ok(idx[i]) && ok(idx[i + 1]) && ok(idx[i + 2])) keep.push(idx[i], idx[i + 1], idx[i + 2]); g.setIndex(keep); g.computeVertexNormals();
  const dome = new T.Mesh(g, mat); dome.position.copy(c); o.add(dome);
  const peak = new T.BufferGeometry(), pp = [], pi = []; for (let i = 0; i <= 24; i++) { const a = -1.15 + 2.3 * i / 24, e = Math.cos(a * 1.3); for (const k of [0, 1]) pp.push(Math.sin(a) * (.112 + k * .004), .02 - k * .02 * e - .004, Math.cos(a) * .134 + k * .062 * Math.max(0, e)); if (i < 24) pi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  peak.setAttribute("position", new T.Float32BufferAttribute(pp, 3)); peak.setIndex(pi); peak.computeVertexNormals(); const pk = new T.Mesh(peak, mat); pk.position.copy(c); o.add(pk);
  for (const [y, r] of [[-.012, .15], [-.042, .153], [-.07, .152], [-.096, .145]]) o.add(tube(range(-1.35, 1.35, 12).map(a => V(Math.sin(a) * r * .8, y, Math.cos(a) * r + .006).add(c)), .0027, steel));
  for (const a of [-1.1, -.42, .42, 1.1]) o.add(tube([.0, -.05, -.096].map(y => V(Math.sin(a) * .121, y, Math.cos(a) * .156).add(c)), .0027, steel));
  for (const s of [-1, 1]) { const b = new T.Mesh(new T.CircleGeometry(.008, 14), std("#0b1626", .9)); for (const [x, y] of [[.045, .108], [.03, .117]]) for (const z of [-.05, -.075, .02]) { const q = b.clone(); q.position.set(s * x, 0, z); const n = V(s * x / .113 / .113, 0, z / .137 / .137); const yy = .128 * Math.sqrt(Math.max(0, 1 - (x / .113) ** 2 - (z / .137) ** 2)) + .0012; q.position.y = yy; n.y = yy / .128 / .128; q.quaternion.setFromUnitVectors(V(0, 0, 1), n.normalize()); q.position.add(c); o.add(q); } }
  return o;
}
function cap(color) { const o = new T.Group(), m = std(color, .8, { side: T.DoubleSide }), d = new T.Mesh(new T.SphereGeometry(1, 36, 18, 0, 7, 0, 1.45), m); d.scale.set(.1, .105, .122); d.position.set(0, 1.705, .018); o.add(d); const b = new T.Mesh(new T.SphereGeometry(1, 30, 10, 0, 7, 0, 1.2), m); b.scale.set(.078, .018, .085); b.position.set(0, 1.715, .125); b.rotation.x = .18; o.add(b); return o; }
function makeBat() {                                       // origin = top hand, +y towards the toe, +z = back of the bat
  const o = new T.Group(), c = canvas(256, 1024), g = c.getContext("2d"); g.fillStyle = "#e9cd98"; g.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 26; i++) { const x = i * 10 + Math.random() * 5; g.strokeStyle = `rgba(150,100,45,${.12 + Math.random() * .22})`; g.lineWidth = 1 + Math.random() * 1.6; g.beginPath(); for (let y = 0; y <= 1024; y += 32) g.lineTo(x + Math.sin(y / 170 + i) * 2.5, y); g.stroke(); }
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(120,80,40,${Math.random() * .1})`; g.fillRect(Math.random() * 256, Math.random() * 1024, 1, 6 + Math.random() * 16); }
  const wood = new T.MeshPhysicalMaterial({ map: tex(c), roughness: .48, clearcoat: .15 }), N = 26, M = 24, pos = [], uv = [], idx = [];
  for (let j = 0; j <= N; j++) { const v = j / N, y = .27 + (.86 - .27) * v, sh = Math.min(1, .3 + Math.sqrt(Math.min(1, v / .1)) * .7), toe = v > .96 ? 1 - ((v - .96) / .04) ** 2 * .12 : 1, hw = .054 * sh * toe, swell = .018 + .026 * Math.sin(Math.min(1, v * 1.12) * Math.PI * .72) * (v > .93 ? 1 - (v - .93) * 5 : 1);
    for (let i = 0; i <= M; i++) { const u = i / M, back = u < .5; let x, z; if (back) { const t = u * 2; x = -hw + 2 * hw * t; z = .006 + swell * (.3 * Math.pow(Math.sin(t * Math.PI), .35) + .7 * Math.pow(Math.sin(t * Math.PI), 2.2)); } else { const t = (u - .5) * 2; x = hw - 2 * hw * t; z = -.014 - .003 * Math.sin(t * Math.PI); } pos.push(x, y, z); uv.push(x / .11 + .5, v); } }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + M + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const cen = pos.length / 3; pos.push(0, .862, .01); uv.push(.5, 1); for (let i = 0; i < M; i++) idx.push(N * (M + 1) + i, N * (M + 1) + i + 1, cen);
  const bg = new T.BufferGeometry(); bg.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); bg.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals(); wood.side = T.DoubleSide; o.add(new T.Mesh(bg, wood));
  const k = canvas(32, 256), q = k.getContext("2d"); q.fillStyle = "#1b3f66"; q.fillRect(0, 0, 32, 256); q.strokeStyle = "#0e2740"; q.lineWidth = 3; for (let y = -32; y < 256; y += 10) { q.beginPath(); q.moveTo(0, y); q.lineTo(32, y + 14); q.stroke(); } const h = new T.Mesh(new T.CylinderGeometry(.0165, .018, .38, 18), std("#fff", .8, { map: tex(k) })); h.position.y = .1; o.add(h);
  const s = canvas(256, 256), e = s.getContext("2d"); e.fillStyle = "#1f55b0"; e.fillRect(0, 0, 256, 256); e.fillStyle = "#ffd25e"; e.font = "900 92px Avenir Next, Arial"; e.textAlign = "center"; e.fillText("GYRO", 128, 160, 230);
  const st = new T.Mesh(new T.PlaneGeometry(.066, .075), std("#fff", .5, { map: tex(s), polygonOffset: true, polygonOffsetFactor: -2 })); st.position.set(0, .4, -.0178); st.rotation.set(0, Math.PI, Math.PI); o.add(st);
  const box = new T.Mesh(new T.BoxGeometry(.03, .045, .016), std("#1f55b0", .5)); box.position.set(0, .41, .047); o.add(box);   // your sensor
  return o;
}

// ---- a person whose skeleton is posed from the game's joints ----
function Person(src, maps, look) {
  const root = src(), mesh = root.getObjectByProperty("isSkinnedMesh", true), B = {}, R = {}; root.scale.setScalar(.01); root.updateMatrixWorld(true);
  root.traverse(n => { if (n.isBone) { B[n.name.replace("Bip01_", "")] = n; } }); for (const k in B) R[k] = { q: B[k].getWorldQuaternion(new T.Quaternion()), p: B[k].getWorldPosition(V()), l: B[k].quaternion.clone(), o: B[k].position.clone() };
  mesh.frustumCulled = false;
  mesh.material = [soft(new T.MeshStandardMaterial({ map: look.body, normalMap: maps.bodyN, roughnessMap: maps.rough, roughness: 1 })), soft(new T.MeshStandardMaterial({ map: maps.head, normalMap: maps.headN, roughness: .62 }))];
  for (const [bone, thing] of look.gear || []) { root.updateMatrixWorld(true); B[bone].attach(thing); }
  root.traverse(n => { if (n.isMesh) n.castShadow = n.receiveShadow = true; });
  const rdir = (a, b) => R[b].p.clone().sub(R[a].p), UP = V(0, 1, 0), FW = V(0, 0, 1), pq = new T.Quaternion();
  const turn = (rest, want) => want.clone().multiply(rest.clone().invert());                     // the rotation that takes the rest direction to the wanted one
  const put = (k, rot, pos) => { const b = B[k], par = b.parent; par.updateWorldMatrix(false, false); b.quaternion.copy(par.getWorldQuaternion(pq).invert().multiply(rot).multiply(R[k].q)); b.position.copy(pos ? par.worldToLocal(pos.clone()) : R[k].o); b.updateWorldMatrix(false, false); };
  const at = k => B[k].getWorldPosition(V());
  const two = (a, target, la, lb, hint) => { const v = target.clone().sub(a), n = Math.min(v.length(), (la + lb) * .992), u = v.normalize(), t = (la * la - lb * lb + n * n) / (2 * n), h = hint.clone().addScaledVector(u, -hint.dot(u)).normalize(), e = a.clone().addScaledVector(u, t).addScaledVector(h, Math.sqrt(Math.max(0, la * la - t * t))); return { mid: e, end: a.clone().addScaledVector(u, n), pole: h }; };
  const curl = (s, amount) => { const dir = rdir(s + "_Hand", s + "_Finger2").normalize(), th = rdir(s + "_Finger4", s + "_Finger1").normalize(); for (const f of [1, 2, 3, 4]) for (const j of ["", "1", "2"]) { const k = `${s}_Finger${f}${j}`, ax = th.clone().multiplyScalar(s === "L" ? -1 : 1).applyQuaternion(R[k].q.clone().invert()); B[k].quaternion.copy(R[k].l).multiply(new T.Quaternion().setFromAxisAngle(ax, amount * (j ? 1.25 : 1))); if (look.gloves && !j) B[k].scale.setScalar(1.22); }
    for (const j of ["", "1", "2"]) { const k = `${s}_Finger0${j}`, ax = dir.clone().applyQuaternion(R[k].q.clone().invert()); B[k].quaternion.copy(R[k].l).multiply(new T.Quaternion().setFromAxisAngle(ax, amount * .35 * (s === "L" ? 1 : -1))); if (look.gloves && !j) B[k].scale.setScalar(1.25); } };
  curl("L", look.curl); curl("R", look.curl);
  const palm = s => { const d = rdir(s + "_Hand", s + "_Finger2").normalize(), t = rdir(s + "_Finger4", s + "_Finger1").normalize(); return { d, t }; }, PALM = { L: palm("L"), R: palm("R") };
  // j: hip, neck, head forward, facing of hips and chest, hands, feet, bend directions - all already in three.js space
  function pose(j) {
    const up = j.neck.clone().sub(j.hip).normalize(), rest = basis(UP, FW), spine = t => turn(rest, basis(up.clone().lerp(UP, (1 - t) * .3), j.hipFace.clone().lerp(j.chestFace, t).normalize()));
    let root0 = j.neck.clone().addScaledVector(up, -.6);
    for (let i = 0; i < 2; i++) { put("Pelvis", spine(0), root0); put("Spine", spine(.25)); put("Spine1", spine(.6)); put("Spine2", spine(1)); const n = R.Neck.p.clone().sub(R.Spine2.p).applyQuaternion(spine(1)).add(at("Spine2")); root0.add(j.neck.clone().sub(n)); }
    const chest = spine(1), headUp = up.clone().lerp(UP, .75).normalize(), headQ = turn(rest, basis(headUp, j.look));
    put("Neck", chest.clone().slerp(headQ, .45)); put("Head", headQ);
    const neckAt = at("Neck"), hipsAt = at("Spine");
    for (const s of ["L", "R"]) {
      const a = j.arm[s], cl = R[s + "_Clavicle"].p.clone().sub(R.Neck.p).applyQuaternion(chest).add(neckAt), cdir = rdir(s + "_Clavicle", s + "_UpperArm"), want = a.grip.clone().sub(cl);
      const lift = new T.Quaternion().setFromUnitVectors(cdir.clone().applyQuaternion(chest).normalize(), want.normalize()); put(s + "_Clavicle", new T.Quaternion().slerp(lift, .16).multiply(chest), cl);
      const sh = at(s + "_UpperArm"), { d: hd, t: th } = PALM[s], sg = s === "L" ? 1 : -1; let wrist = a.grip.clone(), handDir = null;
      if (a.axis) { handDir = a.grip.clone().sub(sh); handDir.addScaledVector(a.axis, -handDir.dot(a.axis)).normalize(); const n = V().crossVectors(handDir, a.axis).multiplyScalar(sg); wrist.addScaledVector(handDir, -.078).addScaledVector(n, -.034); }
      const la = rdir(s + "_UpperArm", s + "_Forearm").length(), lb = rdir(s + "_Forearm", s + "_Hand").length(), k = two(sh, wrist, la, lb, a.bend), ud = k.mid.clone().sub(sh), fd = k.end.clone().sub(k.mid);
      put(s + "_UpperArm", turn(basis(rdir(s + "_UpperArm", s + "_Forearm"), rdir(s + "_Forearm", s + "_Hand")), basis(ud, fd)));
      const rf = rdir(s + "_Forearm", s + "_Hand"), hinge = turn(basis(rf, rdir(s + "_UpperArm", s + "_Forearm")), basis(fd, ud));      // the elbow only bends; a third of the wrist's twist shows in the forearm
      put(s + "_Forearm", a.axis ? hinge.slerp(turn(basis(rf, th), basis(fd, a.axis)), .3) : hinge);
      put(s + "_Hand", a.axis ? turn(basis(hd, th), basis(handDir, a.axis)) : hinge);
      const l = j.leg[s], hp = R[s + "_Thigh"].p.clone().sub(R.Spine.p).applyQuaternion(spine(0)).add(hipsAt), tl = rdir(s + "_Thigh", s + "_Calf").length(), cl2 = rdir(s + "_Calf", s + "_Foot").length(), q = two(hp, l.foot, tl, cl2, l.bend);
      put(s + "_Thigh", turn(basis(rdir(s + "_Thigh", s + "_Calf"), FW), basis(q.mid.clone().sub(hp), q.pole)), hp); put(s + "_Calf", turn(basis(rdir(s + "_Calf", s + "_Foot"), FW), basis(q.end.clone().sub(q.mid), q.pole)));
      const side = V().crossVectors(UP, l.toe).normalize(), fq = turn(basis(UP, FW), basis(UP, l.toe)); fq.premultiply(new T.Quaternion().setFromAxisAngle(side, l.lift)); put(s + "_Foot", fq); put(s + "_Toe0", turn(basis(UP, FW), basis(UP, l.toe)));
    }
    root.updateMatrixWorld(true);
  }
  return { root, pose, B, at, R };
}

export async function start() {
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" }); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.02;
  const [bc, bn, bs, hc, hn] = await Promise.all([bodyC, bodyN, bodyS, headC, headN].map(img)), load = new FBXLoader(), mute = console.warn; console.warn = () => { };
  const file = FBX.buffer.slice(FBX.byteOffset, FBX.byteOffset + FBX.byteLength), src = () => load.parse(file, ""); let first; try { first = src(); } finally { console.warn = mute; }
  first.updateMatrixWorld(true); const region = regionMap(first.getObjectByProperty("isSkinnedMesh", true), 0, bc.width);
  const rc = canvas(bs.width, bs.height), rg = rc.getContext("2d"); rg.filter = "invert(1) brightness(1.05)"; rg.drawImage(bs, 0, 0); const plain = i => { const t = new T.Texture(i); t.needsUpdate = true; t.anisotropy = 8; return t; };
  const maps = { bodyN: plain(bn), headN: plain(hn), head: tinted(hc), rough: tex(rc, false) }, bump = cloth(), quiet = () => { const m = console.warn; console.warn = () => { }; try { return src(); } finally { console.warn = m; } };
  const batter = Person(quiet, maps, { body: kit(bc, region, [24, 118, 100], true), gloves: true, curl: 1.0, gear: [["L_Calf", pad(1, bump)], ["R_Calf", pad(-1, bump)], ["Head", helmet("#16305a")]] }), bat = makeBat();
  const shirts = {}, caps = {}, bowler = Person(quiet, maps, { body: kit(bc, region, [200, 40, 50], false), curl: .45 });
  const ball = new T.Mesh(new T.SphereGeometry(.037, 20, 14), std("#a81226", .35));
  const world = new T.Scene(), pm = new T.PMREMGenerator(gl); world.environment = pm.fromScene(new RoomEnvironment(), .04).texture; world.environmentIntensity = .42; world.add(new T.HemisphereLight("#cfe6ff", "#8a7a4c", .9));
  const sun = new T.DirectionalLight("#fff1d8", 2.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.shadow.radius = 5; world.add(sun, sun.target);
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: .42 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; world.add(floor, batter.root, bat, bowler.root, ball); bat.traverse(n => { if (n.isMesh) n.castShadow = n.receiveShadow = true; });
  const cam = new T.PerspectiveCamera(); cam.matrixAutoUpdate = false; let w = 0, h = 0, ratio = 0, lit = "";
  function paint(ctx, view, who, x, z, r) {
    if (view.W !== w || view.H !== h || view.ratio !== ratio) { ({ W: w, H: h, ratio } = view); gl.setPixelRatio(ratio); gl.setSize(w, h, false); }
    const n = .1, f = view.F; cam.projectionMatrix.makePerspective(-view.CX / f * n, (w - view.CX) / f * n, view.HZ / f * n, -(h - view.HZ) / f * n, n, 60); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.matrixWorld.makeTranslation(0, view.EYE, view.CAM); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorldAutoUpdate = false;
    batter.root.visible = bat.visible = who === "batter"; bowler.root.visible = who === "bowler"; ball.visible = ball.visible && who === "bowler";
    sun.target.position.set(x, .8, -z); sun.position.set(x - 3.2, 6.2, -z + 3.4); const c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = .5; c.far = 16; c.updateProjectionMatrix(); sun.target.updateMatrixWorld();
    gl.render(world, cam); ctx.drawImage(gl.domElement, 0, 0, w, h);
  }
  const face = (a, o) => V(o * Math.cos(a), 0, -Math.sin(a));
  return {
    batter(ctx, view, j) {                                 // j: joints from the game, m = 1 for a left-hander
      const o = -j.m, F = j.m < 0 ? "L" : "R", K = F === "L" ? "R" : "L", d = W(j.d).normalize(), b = W(j.b), hint = (mid, a, z) => W(mid).sub(W(a).add(W(z)).multiplyScalar(.5));
      const arm = { [F]: { grip: W(j.gripF), axis: d, bend: hint(j.elF, j.shF, j.gripF) }, [K]: { grip: W(j.gripB), axis: d, bend: hint(j.elB, j.shB, j.gripB) } };
      const leg = { [F]: { foot: W(j.footF).setY(j.footF[1] + .032), toe: W([j.toeF[0], 0, j.toeF[2]]).normalize(), lift: 0, bend: hint(j.kneeF, j.hipF, j.footF) }, [K]: { foot: W(j.footB).setY(j.footB[1] + .032 + j.heel * .03), toe: W([j.toeB[0], 0, j.toeB[2]]).normalize(), lift: j.heel * .75, bend: hint(j.kneeB, j.hipB, j.footB) } };
      batter.pose({ hip: W(j.hip), neck: W(j.neck), hipFace: face(j.yaw * .55, o), chestFace: face(j.yaw, o), look: V(o * .12, -.1, -1).normalize(), arm, leg });
      bat.position.copy(W(j.h)); const z = b.clone().addScaledVector(d, -b.dot(d)).normalize(); bat.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(V().crossVectors(d, z), d, z)); paint(ctx, view, "batter", j.neck[0], j.neck[2], 1.9);
    },
    bowler(ctx, view, j) {
      const c = j.shirt; if (!shirts[c]) { shirts[c] = kit(bc, region, c.match(/\w\w/g).map(v => parseInt(v, 16)), false); caps[c] = cap(c); }
      if (lit !== c) { lit = c; bowler.root.getObjectByProperty("isSkinnedMesh", true).material[0].map = shirts[c]; for (const k in caps) caps[k].visible = false; if (!caps[c].parent) { const hb = bowler.B.Head, m = new T.Matrix4().compose(bowler.R.Head.p, bowler.R.Head.q, V(.01, .01, .01)).invert(); caps[c].applyMatrix4(m); hb.add(caps[c]); caps[c].traverse(n => { n.castShadow = true; }); } caps[c].visible = true; }
      const leg = {}, arm = {}; for (const [s, k] of [["L", 1], ["R", 0]]) { leg[s] = { foot: W(j.feet[k]).setY(j.feet[k][1] + .035), toe: V(0, 0, 1), lift: j.lift[k], bend: V(0, .1, 1) }; arm[s] = { grip: W(j.hands[k]), bend: V(s === "L" ? .5 : -.5, -.5, -.8) }; }
      bowler.pose({ hip: W(j.hip), neck: W(j.neck), hipFace: V(0, 0, 1), chestFace: V(Math.sin(j.twist), 0, Math.cos(j.twist)), look: V(0, -.05, 1).normalize(), arm, leg });
      ball.visible = j.ball; if (j.ball) ball.position.copy(bowler.at("R_Finger2")).add(V(0, -.03, .02)); paint(ctx, view, "bowler", j.neck[0], j.neck[2], 2);
    },
    info: () => ({ calls: gl.info.render.calls, tris: gl.info.render.triangles }), parts: { batter, bowler, bat, T }
  };
}
