// THE SKY: the real height of the sun, the clouds, rain and snow at one moment, with Lincoln's Capitol on the horizon.
const Scene = (() => {
  const canvas = document.getElementById("canvas"), g = canvas.getContext("2d"), box = document.getElementById("sky"), $ = id => document.getElementById(id);
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), RAD = Math.PI / 180;
  let W = 0, H = 0, mid = 0, half = 0, S = null, seen = true, last = 0, frame = 0;

  const rnd = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(4081);
  const stars = Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd() * 0.72, r: 0.5 + rnd() * 0.9, a: 0.35 + rnd() * 0.65 }));
  const drops = Array.from({ length: 170 }, () => ({ x: rnd(), y: rnd(), z: 0.5 + rnd() * 0.5, p: rnd() * 7 }));
  const clouds = [{ x: 0.86, y: 0.17, s: 1.15 }, { x: 0.60, y: 0.33, s: 0.85 }, { x: 1.0, y: 0.40, s: 1.0 }, { x: 0.70, y: 0.13, s: 0.7 }, { x: 0.10, y: 0.67, s: 0.8 }, { x: 0.47, y: 0.66, s: 0.6 }];

  // Height of the sun in degrees, by the usual short formula.
  const sunHeight = ms => {
    const d = ms / 86400000 - 10957.5, q = (280.459 + 0.98564736 * d) * RAD, a = (357.529 + 0.98560028 * d) * RAD, l = q + (1.915 * Math.sin(a) + 0.02 * Math.sin(2 * a)) * RAD, e = 23.439 * RAD;
    const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), st = (280.46062 + 360.98564737 * d + PLACE.lon) * RAD;
    return Math.asin(Math.sin(PLACE.lat * RAD) * Math.sin(dec) + Math.cos(PLACE.lat * RAD) * Math.cos(dec) * Math.cos(st - ra)) / RAD;
  };
  const moonAge = ms => (((ms / 86400000 - 10962.76) % 29.530589) + 29.530589) % 29.530589 / 29.530589;   // 0 new, 0.5 full

  const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (c, a = 1) => `rgba(${c.map(Math.round).join()},${a})`;
  const SKIES = [[-16, "#060E2E", "#0F1D4E", "#253C80"], [-7, "#0C1745", "#26326F", "#5F5F9E"], [-1, "#1B2A66", "#574F8C", "#E59A7C"], [5, "#21438F", "#4668AE", "#EDC29B"], [14, "#174A97", "#2F6DB8", "#93C3EC"]].map(([h, ...c]) => [h, c.map(hex)]);
  const GREY = [["#0C1534", "#1A264D", "#33436E"], ["#33466A", "#445A80", "#94A5BF"]].map(c => c.map(hex));
  const skyColors = (h, cloud) => {
    let k = SKIES.findIndex(s => s[0] >= h); if (k < 0) k = SKIES.length - 1; if (k === 0) k = 1;
    const [a, A] = SKIES[k - 1], [b, B] = SKIES[k], t = clamp((h - a) / (b - a)), day = clamp((h + 6) / 14), grey = clamp((cloud - 45) / 50) * 0.9;
    return [0, 1, 2].map(i => mix(mix(A[i], B[i], t), mix(GREY[0][i], GREY[1][i], day), grey));
  };

  const cloudShape = (x, y, s) => { g.beginPath(); for (const [cx, cy, r] of [[-34, 4, 16], [-14, -8, 22], [12, -12, 26], [36, 2, 18]]) { g.moveTo(x + (cx + r) * s, y + cy * s); g.arc(x + cx * s, y + cy * s, r * s, 0, 7); } g.rect(x - 34 * s, y + 2 * s, 70 * s, 18 * s); g.fill(); };
  const poly = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };

  const town = (y, color, lit) => {   // the prairie edge of town: trees, a grain elevator, and the Capitol with its dome
    g.fillStyle = color; const u = H < 360 ? 0.32 : Math.min(1, W / 420), X = W * 0.2;
    g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 6) g.lineTo(x, y - 5 - 4 * Math.abs(Math.sin(x * 0.07)) - 3 * Math.abs(Math.sin(x * 0.19 + 1))); g.lineTo(W, y); g.fill();
    const r = (x, w, h) => g.fillRect(X + x * u, y - h * u, w * u, h * u);
    r(-46, 92, 17); r(-30, 60, 23); r(-14, 28, 34); r(-9, 18, 82); r(-11, 22, 60); r(-6.5, 13, 88);
    g.beginPath(); g.ellipse(X, y - 88 * u, 6.5 * u, 8 * u, 0, Math.PI, 0); g.fill(); r(-0.8, 1.6, 104); r(-2, 4, 100);
    r(-104, 9, 34); r(-95, 9, 34); r(-86, 9, 34); r(-98, 18, 42); r(66, 22, 24); r(92, 14, 33); r(108, 26, 19);
    if (lit > 0.05) { g.fillStyle = `rgba(255,214,120,${0.85 * lit})`; for (const [x, h] of [[-5, 72], [3, 72], [-5, 60], [3, 60], [-5, 48], [3, 48], [-24, 14], [-10, 14], [8, 14], [22, 14], [71, 16], [79, 16], [97, 24], [114, 11], [124, 11]]) g.fillRect(X + x * u, y - h * u, 2.2 * u, 3.4 * u); }
  };

  const moon = (x, y, r, age) => {
    g.fillStyle = "rgba(246,231,180,.14)"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    const right = age < 0.5, lit = (1 - Math.cos(age * 2 * Math.PI)) / 2, k = Math.abs(1 - 2 * lit) * r, bulge = lit > 0.5;
    g.fillStyle = "#F6E7B4"; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !right); g.ellipse(x, y, k, r, 0, Math.PI / 2, -Math.PI / 2, right ? !bulge : bulge); g.fill();
  };

  const words = (x, y) => x < 0.56 && y < 0.6;   // where the text stands: keep it calm there
  const draw = now => {
    if (!S || !W) return;
    const { ms, cloud, rain, snow, fog, wind, ground, rise, set } = S, h = sunHeight(ms), day = clamp((h + 6) / 14), dark = 1 - clamp((h + 12) / 12), t = calm.matches ? 0 : now / 1000, [a, b, c] = skyColors(h, cloud), hz = H * 0.8;
    const sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, css(a)); sky.addColorStop(0.72, css(b)); sky.addColorStop(1, css(c)); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const clear = 1 - clamp((cloud - 30) / 60);
    if (dark * clear > 0.03) { g.fillStyle = "#fff"; for (const s of stars) { g.globalAlpha = s.a * dark * clear * (words(s.x, s.y) ? 0.25 : 1); g.beginPath(); g.arc(s.x * W, s.y * H, s.r, 0, 7); g.fill(); } g.globalAlpha = 1; }

    // Sun by day, moon by night. They cross the right side only, so they never sit behind the words.
    const up = h > -1, p = clamp(up ? (ms - rise) / (set - rise) : S.dark), x = W * (0.56 + 0.36 * p), y = hz - 14 - Math.sin(Math.PI * p) * (hz - H * 0.21), size = Math.min(30, W * 0.07), veil = 1 - clamp((cloud - 60) / 36);
    g.globalAlpha = veil;
    if (up) { g.fillStyle = "rgba(255,210,94,.22)"; g.beginPath(); g.arc(x, y, size * 1.55, 0, 7); g.fill(); g.fillStyle = "#FFD25E"; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill(); }
    else moon(x, y, size, moonAge(ms));
    g.globalAlpha = 1;

    const n = Math.round(clamp((cloud - 12) / 78) * clouds.length), tone = mix(hex("#4A5C93"), hex(cloud > 85 ? "#C2CEE2" : "#F2F7FF"), day);
    for (let i = 0; i < n; i++) { const q = clouds[i], sway = Math.sin(t * 0.09 + i * 2) * 9; g.fillStyle = css(tone, i > 3 ? 0.4 : 0.8); cloudShape(q.x * W + sway, q.y * H, q.s * Math.min(1.25, W / 400)); }

    const shade = g.createLinearGradient(0, 0, W * 0.6, 0); shade.addColorStop(0, "rgba(8,16,48,.3)"); shade.addColorStop(1, "rgba(8,16,48,0)"); g.fillStyle = shade; g.fillRect(0, 0, W, hz);   // keeps the words easy to read
    town(hz + 2, css(mix(mix(hex("#0B1539"), hex("#3D5C8F"), day), c, 0.12)), clamp(1 - (h + 4) / 8) * 0.95);
    const lot = mix(hex("#111B3E"), hex("#5C6B87"), day), white = clamp(ground / 0.03), floor = mix(lot, mix(hex("#7286B5"), hex("#EEF4FC"), day), white * 0.92);
    const gg = g.createLinearGradient(0, hz, 0, H); gg.addColorStop(0, css(mix(floor, c, 0.18))); gg.addColorStop(1, css(mix(floor, [4, 8, 28], 0.25 * (1 - white)))); g.fillStyle = gg; g.fillRect(0, hz, W, H - hz);
    g.fillStyle = css(mix(hex("#7C8DBB"), hex("#F4F7FD"), day), 0.75 * (1 - white));
    for (const k of [-3, -1, 1]) { const x0 = mid + half * k; poly([x0 + (mid - x0) * 0.2 - 1.5, hz + 8], [x0 + (mid - x0) * 0.2 + 1.5, hz + 8], [x0 + 3, H], [x0 - 4, H]); }

    if (fog) { const f = g.createLinearGradient(0, H * 0.54, 0, hz + 20); f.addColorStop(0, css(c, 0)); f.addColorStop(1, css(mix(c, [255, 255, 255], 0.25 * day + 0.1), 0.85)); g.fillStyle = f; g.fillRect(0, H * 0.54, W, H * 0.46); }
    const slant = clamp(wind / 60) * 0.9;
    if (rain > 0) { g.lineWidth = 1.3; const m = Math.round(40 + 110 * clamp(rain / 4)); for (const quiet of [true, false]) { g.strokeStyle = `rgba(190,220,255,${(0.4 + 0.25 * day) * (quiet ? 0.3 : 1)})`; g.beginPath(); for (let i = 0; i < m; i++) { const d = drops[i], yy = (d.y + t * 1.5 * d.z) % 1 * H, xx = ((d.x + slant * yy / H * 0.3) % 1) * W, L = 13 * d.z; if (words(xx / W, yy / H) !== quiet) continue; g.moveTo(xx, yy); g.lineTo(xx + slant * L * 0.6, yy + L); } g.stroke(); } }
    if (snow > 0) { const m = Math.round(45 + 125 * clamp(snow / 1.5)); for (const quiet of [true, false]) { g.fillStyle = `rgba(255,255,255,${quiet ? 0.2 : 0.92})`; g.beginPath(); for (let i = 0; i < m; i++) { const d = drops[i], yy = (d.y + t * 0.13 * d.z) % 1 * H, xx = ((d.x + slant * t * 0.05 + slant * yy / H * 0.4 + Math.sin(t * 0.8 + d.p) * 0.012 + 1) % 1) * W, r = 1 + 1.7 * d.z; if (words(xx / W, yy / H) !== quiet) continue; g.moveTo(xx + r, yy); g.arc(xx, yy, r, 0, 7); } g.fill(); } }
  };

  // THE GLASS on the car: frost grows from the edges inwards, snow piles up.
  const ferns = () => { let d = ""; const twig = (x, y, a, len, n) => { const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; d += `M${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`; if (n) for (let k = 1; k < 4; k++) for (const s of [-1, 1]) twig(x + (x2 - x) * k / 4, y + (y2 - y) * k / 4, a + s * 0.95, len * 0.36, n - 1); };
    for (let i = 0; i < 15; i++) { const u = i / 14, top = i % 2; twig(top ? 74 + 92 * u : 52 + 136 * u, top ? 23 : 70, (top ? 1 : -1) * (Math.PI / 2 + (rnd() - 0.5) * 1.1), 16 + rnd() * 12, 1); } return `<path d="${d}"/>`; };
  $("ferns").innerHTML = ferns();
  const glass = ({ frost, snow, day }) => {
    const f = clamp(frost), s = clamp(snow);
    $("m1").setAttribute("offset", clamp(0.98 - f * 1.5)); $("m2").setAttribute("offset", clamp(1.02 - f * 1.1)); $("frost").style.opacity = f > 0.02 ? clamp(0.35 + f) : 0;
    $("rime").style.opacity = f * 0.45; $("snow").style.opacity = clamp(s * 3); $("snow").style.transform = `translateY(${(1 - s) * 2.5}px)`;
    $("carNight").style.opacity = 0.56 * (1 - day);
  };

  const loop = now => { frame = 0; if (!seen || document.hidden) return; if (now - last > 30) { draw(now); last = now; } if (S && !calm.matches && (S.rain > 0 || S.snow > 0 || S.cloud > 12)) frame = requestAnimationFrame(loop); };
  const wake = () => { if (!frame) frame = requestAnimationFrame(loop); };
  const fit = () => { const r = box.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; mid = $("car").offsetLeft + $("car").offsetWidth / 2; half = $("car").offsetWidth * 0.62; canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); g.setTransform(k, 0, 0, k, 0, 0); draw(performance.now()); };
  new ResizeObserver(fit).observe(box);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) wake(); }).observe(box);
  document.addEventListener("visibilitychange", wake);
  return { set(state) { S = state; glass({ frost: state.frost, snow: state.lying, day: clamp((sunHeight(state.ms) + 6) / 14) }); last = 0; wake(); }, sunHeight, moonAge };
})();
