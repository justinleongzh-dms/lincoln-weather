// THE PICTURE: one place in Lincoln, photographed in eight kinds of light and weather. The forecast decides how they blend.
// The graphics chip then adds what moves: rain and its rings on the wet ground, snow, fog, the moon, the glow of the lamps, and the frost on the glass.
const Scene = (() => {
  const canvas = document.getElementById("canvas"), box = document.getElementById("sky"), $ = id => document.getElementById(id);
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, RAD = Math.PI / 180;

  // The photos, with the colour of their sky (high up, and low where the words end) and the light on the car, measured by photos\tools\build.html
  const PHOTOS = {
    day: { sky: [191, 208, 236], low: [192, 209, 235], light: [1, 1, 1] }, dusk: { sky: [119, 121, 154], low: [172, 145, 149], light: [.934, .913, .921] },
    night: { sky: [28, 43, 84], low: [43, 57, 97], light: [.917, .879, .79] }, grey: { sky: [112, 128, 151], low: [155, 171, 194], light: [.927, .929, .931] },
    rain: { sky: [118, 135, 161], low: [135, 151, 173], light: [.956, .958, .952] }, rainnight: { sky: [44, 56, 88], low: [48, 60, 93], light: [.921, .882, .792] },
    snow: { sky: [198, 208, 225], low: [199, 208, 225], light: [.934, .935, .941] }, snownight: { sky: [43, 55, 88], low: [53, 65, 99], light: [.915, .877, .786] },
  };
  const NAMES = Object.keys(PHOTOS), W0 = 1152, H0 = 864, CAR = { x: 244, y: 429, w: 708, h: 391 }, GLASS = [290, 428, 480, 180];

  let spot = PLACE;   // the place whose weather is on show, for its sun and moon
  // Height of the sun in degrees, by the usual short formula.
  const sunHeight = ms => {
    const d = ms / 86400000 - 10957.5, q = (280.459 + 0.98564736 * d) * RAD, a = (357.529 + 0.98560028 * d) * RAD, l = q + (1.915 * Math.sin(a) + 0.02 * Math.sin(2 * a)) * RAD, e = 23.439 * RAD;
    const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), st = (280.46062 + 360.98564737 * d + spot.lon) * RAD;
    return Math.asin(Math.sin(spot.lat * RAD) * Math.sin(dec) + Math.cos(spot.lat * RAD) * Math.cos(dec) * Math.cos(st - ra)) / RAD;
  };
  const moonAge = ms => (((ms / 86400000 - 10962.76) % 29.530589) + 29.530589) % 29.530589 / 29.530589;   // 0 new, 0.5 full

  const moonHour = ms => ((ms / 3600000 + spot.lon / 15 - 12 - moonAge(ms) * 24) % 24 + 36) % 24 - 12;   // hours before or after the moon is highest, about 6 on each side it is up

  // WHICH PHOTOS, and how much of each: for the sky, for the bare ground, and for the ground under snow
  const blend = s => {
    const h = sunHeight(s.ms), day = smooth(-1, 9, h), night = 1 - smooth(-9, -3, h), dusk = Math.max(0, 1 - day - night), c = smooth(35, 92, s.cloud), wet = clamp(s.wet), white = smooth(0.004, 0.03, s.ground), snowy = Math.max(s.snow > 0 ? 1 : 0, white * 0.75), rainy = s.rain > 0 ? 1 : 0;
    const sky = { day: day * (1 - c), dusk: dusk * (1 - 0.85 * c), night: night * (1 - c), snow: 0, snownight: 0, grey: 0, rain: 0, rainnight: 0 }, over = c * (day + dusk * 0.42), dark = c * (night + dusk * 0.43);
    sky.snow = over * snowy; sky.rain = over * (1 - snowy) * rainy; sky.grey = over * (1 - snowy) * (1 - rainy); sky.snownight = dark * snowy; sky.rainnight = dark * (1 - snowy);
    const ground = { day: day * (1 - c) * (1 - wet), grey: day * c * (1 - wet), dusk: dusk * (1 - wet), night: night * (1 - wet), rain: wet * (day + dusk * 0.5), rainnight: wet * (night + dusk * 0.5), snow: 0, snownight: 0 };
    return { h, day, night, dusk, c, white, sky, ground, cover: { snow: day + dusk * 0.5, snownight: night + dusk * 0.5 } };
  };

  // THE WORDS stay easy to read: white on a dark sky, navy on a bright one, with only as much shade behind them as they need.
  const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const NAVY = [9, 17, 46], WHITE = [255, 255, 255];
  const ink = (b, fog, shown) => {   // shown: how much of each photo is in the sky right now
    const spots = ["sky", "low"].map(k => { let c = [0, 0, 0]; NAMES.forEach((n, j) => (c = c.map((v, i) => v + shown[j] * PHOTOS[n][k][i]))); return mix(c, fogColor(b), fog * 0.6); });
    let light = 0; while (light < 0.7 && spots.some(c => 1.05 / (lum(mix(c, NAVY, light)) + 0.05) < (shown[4] > 0.3 ? 8 : 6.6))) light += 0.02;
    let pale = 0; while (pale < 0.6 && spots.some(c => (lum(mix(c, WHITE, pale)) + 0.05) / 0.0585 < 8.4)) pale += 0.02; return light <= pale + 0.1 + 0.45 * clamp(1 - shown[0] - shown[6] - fog) ? { white: true, shade: light } : { white: false, shade: pale };   // whichever needs less shade, and white under dark clouds
  };
  const fogColor = b => mix(mix([44, 54, 84], [150, 140, 158], b.dusk), [206, 213, 224], b.day);

  // THE GRAPHICS CHIP
  const HEAD = "#version 300 es\nprecision highp float;\n", QUAD = HEAD + "in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }";
  const NOISE = "uniform sampler2D grit; float n1(vec2 p) { return texture(grit, p).r; } float fbm(vec2 p) { return n1(p) * .5 + n1(p * 2.03 + .17) * .28 + n1(p * 4.1 + .51) * .14 + n1(p * 8.3 + .31) * .08; }\n";
  const BASE = HEAD + NOISE + NAMES.map((n, i) => `uniform sampler2D p${i};`).join("") + `
    uniform sampler2D mask, parts, frostPic, coverPic; uniform vec2 size; uniform float sky[8], bare[8], snowy[8], white, frost, lying, covers, night; uniform vec3 light; uniform vec4 glass; out vec4 o;
    void main() {
      vec2 uv = gl_FragCoord.xy / size; vec3 a = vec3(0.), b = a, c = a, t;
      ${NAMES.map((n, i) => `if (sky[${i}] + bare[${i}] + snowy[${i}] > .001) { t = texture(p${i}, uv).rgb; a += t * sky[${i}]; b += t * bare[${i}]; c += t * snowy[${i}]; }`).join("\n      ")}
      vec4 m = texture(mask, uv);
      if (white > 0.) b = mix(b, c, smoothstep(0., .4, white * 1.4 - fbm(uv * vec2(3.1, 5.3))));   // a first dusting lies in patches
      vec3 col = mix(b, a, m.r);
      vec2 g = (uv * vec2(${W0}., ${H0}.) - glass.xy) / glass.zw;
      if (g.x > 0. && g.x < 1. && g.y > 0. && g.y < 1.) {
        vec3 k = texture(parts, g).rgb; float crystal = fbm(g * vec2(5.5, 2.1)), fine = n1(g * vec2(23., 9.)), shield = smoothstep(-.01, .01, g.x - .43 - g.y * .0 - max(0., (g.y - .22) * .36));
        float ice = k.r * smoothstep(0., .8, frost * 2.7 - k.b - (crystal - .5) * .4 - .06);
        vec3 rime = texture(frostPic, g).rgb; rime = mix(rime, vec3(.9, .95, 1.), .2 + .38 * frost * (.55 + .9 * crystal)) * (.93 + .16 * fine); col = mix(col, rime * light * mix(1., .8, night), ice * .97);
        float pile = k.r * shield * smoothstep(0., .3, lying * 1.75 - k.b * .55 - (1. - g.y) * .3 - (crystal - .5) * .5); col = mix(col, vec3(.93, .95, .985) * (.86 + .2 * crystal) * light * mix(1., .84, night), pile);
        float drop = smoothstep(0., .1, covers * 1.12 - g.y); col = mix(col, texture(coverPic, g).rgb * light * mix(1., .9, night), k.g * drop);
      }
      o = vec4(col, 1.);
    }`;
  const GLOW = HEAD + `uniform sampler2D pic; uniform vec2 size, way; uniform float pick; out vec4 o;
    void main() { vec2 uv = gl_FragCoord.xy / size; vec3 c = vec3(0.); if (pick > 0.) { c = textureLod(pic, uv, 2.5).rgb; float l = dot(c, vec3(.3, .59, .11)); c *= smoothstep(.5, .9, l) * smoothstep(.71, .62, uv.y) * (1. - smoothstep(.2, .24, uv.x) * smoothstep(.72, .66, uv.x) * smoothstep(.48, .5, uv.y)); }
      else for (int i = -6; i <= 6; i++) { float w = exp(-float(i * i) / 14.); c += texture(pic, uv + way * float(i) / size).rgb * w / 6.6; } o = vec4(c, 1.); }`;
  const LAST = HEAD + NOISE + `uniform sampler2D pic, mask, glow; uniform vec2 view; uniform vec4 place; uniform float dpr, time, rain, snow, fog, wind, wet, night, day, cloud, stars, moonAge, moonUp, flash, shade, shadeEnd, paper; uniform vec2 moonAt; uniform vec3 mist; out vec4 o;
    float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec2 h2(vec2 p) { float n = h1(p); return vec2(n, h1(p + n + 7.7)); }
    float streaks(vec2 p, float w, float len, float speed, float slant, float wide) { p.x += p.y * slant; float c = floor(p.x / w), r = h1(vec2(c, w)); p.y -= time * speed * (.8 + .4 * r) + r * 971.; float k = floor(p.y / len); vec2 q = h2(vec2(c, k)); float x = p.x / w - c - .15 - .7 * q.x, y = p.y / len - k; return step(q.y, .62) * smoothstep(wide / w, 0., abs(x)) * smoothstep(.0, .5, y) * smoothstep(.66, .5, y) * (.45 + .55 * q.x); }
    vec3 rings(vec2 p) { vec3 s = vec3(0.); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 1. : 1.63) + float(k) * 13.7, c = floor(q), f = fract(q) - .5; vec2 r = h2(c + float(k) * 31.); float t = fract(time * (.75 + .5 * r.x) + r.y), n = floor(time * (.75 + .5 * r.x) + r.y); vec2 at = (h2(c + n * 3.1) - .5) * .5, d = f - at; float l = length(d), a = sin((l - t * .42) * 62.) * smoothstep(.09, 0., abs(l - t * .42)) * (1. - t); s += vec3(d / (l + .001) * a, max(a, 0.)); } return s; }
    float flakes(vec2 p, float cell, float r, float blur, float speed, float seed) { p.y -= time * speed; p.x += sin(time * .35 + p.y * .006 + seed) * cell * .35 - time * wind * speed * .75; vec2 c = floor(p / cell), f = p / cell - c, q = h2(c + seed), z = .22 + .56 * q; z.x += .12 * sin(time * (.6 + q.y) + q.x * 40.); float l = length((f - z) * cell); return step(h1(c + seed * 1.7), .72) * smoothstep(r + blur, r - blur, l); }
    void main() {
      vec2 px = vec2(gl_FragCoord.x, view.y - gl_FragCoord.y) / dpr, at = (px - place.xy) / place.zw, uv = vec2(at.x, at.y < 0. ? .125 * (1. - exp(at.y / .125)) : at.y); vec4 m = texture(mask, uv); float sky = at.y < 0. ? 1. : m.r, words = 1. - (1. - smoothstep(view.x / dpr * .5, view.x / dpr * .74, px.x)) * (1. - smoothstep(shadeEnd, shadeEnd + 50., px.y));
      vec2 bend = vec2(0.); float shine = 0.;
      if (rain > 0. && m.g > .02) { float z = 1. / (uv.y - .575); vec2 floorAt = vec2((uv.x - .52) * z * 5.4, z * 3.1); vec3 r = rings(floorAt); float near = m.g * smoothstep(.62, .74, uv.y) * min(1., .45 + rain); bend = r.xy * .0042 * near; shine = r.z * .2 * near; }
      vec3 c = texture(pic, uv + bend).rgb; c += shine * mix(vec3(.55, .6, .75), vec3(.9), day);
      float drift = fbm(vec2(at.x * .55 - time * (.0012 + wind * .006), at.y * .9 + time * .0006)) - .5; c *= 1. + sky * drift * (.1 + .42 * cloud * (1. - .45 * snow)) * mix(.3, 1., words);
      if (stars > .01 && sky > .9) { vec2 s = px / 34., k = floor(s), q = h2(k + 3.); float l = length(s - k - .15 - .7 * q) * 34., b = pow(h1(k + 9.), 5.); c += stars * (b * .9 + .08) * smoothstep(1.15, .2, l) * smoothstep(.56, .2, uv.y) * (.8 + .2 * sin(time * (1. + q.x * 2.) + q.y * 40.)) * mix(.5, 1., words); }
      if (moonUp > .01) { vec2 d = (at - moonAt) * vec2(${W0}., ${H0}.); float r = 15., l = length(d); if (l < r * 7.) { vec2 n = d / r; float z = sqrt(max(0., 1. - dot(n, n))), a = moonAge * 6.28318, lit = smoothstep(-.06, .14, sin(a) * n.x - cos(a) * z), sea = fbm(n * .16 + .31), disc = smoothstep(1.03, .97, l / r); vec3 face = vec3(1., .965, .88) * (.66 + .5 * smoothstep(.34, .6, sea)) * (.05 + .98 * lit); c = mix(c, max(c, face), disc * moonUp * sky); c += vec3(.5, .55, .7) * .26 * exp(-max(l - r, 0.) / (r * 1.5)) * (1. - disc * lit) * .5 * moonUp * sky * (.5 - .5 * cos(a)); } }
      c += texture(glow, uv).rgb * night * (.62 + 1.1 * fog + .35 * rain + .3 * snow);
      float veil = fbm(vec2(at.x * .8 - time * .008, at.y * 1.7 + time * .003)), thick = clamp(fog * (.12 + 1.02 * m.b) * (.78 + .5 * veil) + (rain * .16 + snow * .3) * m.b * (1. - .55 * sky), 0., .95); c = mix(c, mist * (.94 + .14 * veil), thick);
      if (rain > 0.) { float slant = .06 + wind * .5, a = streaks(px, 5., 62., 620., slant, .8) * .3 + streaks(px + 50., 9., 104., 900., slant, .9) * .42 + streaks(px + 90., 23., 190., 1350., slant, 1.5) * .4; if (rain > .5) a += streaks(px + 31., 6., 80., 740., slant, .8) * .34; c += a * mix(vec3(.34, .39, .5), vec3(.5, .54, .6), day) * (.45 + .75 * rain) * mix(.22, 1., words); }
      if (snow > 0.) { float a = flakes(px, 17., .75, .5, 26., 1.) * .5 + flakes(px, 27., 1.1, .6, 38., 5.) * .7 + flakes(px, 44., 1.7, .8, 55., 9.) * .9; if (snow > .3) a += flakes(px, 21., .9, .6, 31., 13.) * .6 + flakes(px, 36., 1.5, .8, 47., 17.) * .8; a += flakes(px, 130., 4.6, 3.4, 92., 21.) * .36; c = mix(c, mix(vec3(.78, .83, .95), vec3(1.), day), clamp(a * mix(.25, 1., words), 0., .95)); }
      c += flash * vec3(.3, .34, .46) * (.25 + .75 * sky);
      float top = 1. - smoothstep(20., 74., px.y), side = (1. - smoothstep(view.x / dpr * .5, view.x / dpr * .92, px.x)) * (1. - smoothstep(shadeEnd - 6., shadeEnd + mix(42., 34., paper), px.y)); c = mix(c, paper > .5 ? vec3(1.) : vec3(.035, .067, .18), clamp(shade * max(side, top * .8) + paper * .34 * side * smoothstep(shadeEnd - 62., shadeEnd - 24., px.y) * smoothstep(shadeEnd + 12., shadeEnd - 4., px.y), 0., .9));   // the trees behind the last line are dark
      c = mix(c, 1. - exp(-(c - .8) / .2) * .2 , step(.8, c)); c += (h1(px + fract(time)) - .5) * .018; o = vec4(c, 1.);
    }`;

  let gl = null, prog = {}, tex = {}, base = null, glowA = null, glowB = null, quad = null, S = null, B = null, seen = true, last = 0, frame = 0, dirty = true, first = false, view = { w: 0, h: 0, k: 1, x: 0, y: 0, s: 1 }, now = {}, coverAt = 0, coverTo = 0, coverFrom = 0, coverStart = 0, wordsEnd = 240, tone = { white: true, shade: 0.3 };
  const start = () => {
    gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" }); if (!gl) return false;
    const make = (name, frag) => { const p = gl.createProgram(); for (const [type, text] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(name + ": " + gl.getShaderInfoLog(s)); } gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); const u = {}; if (gl.getProgramParameter(p, gl.LINK_STATUS)) for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[name] = gl.getUniformLocation(p, name); } prog[name] = { p, u }; };
    make("base", BASE); make("glow", GLOW); make("last", LAST);
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const seed = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4081), grit = new Uint8Array(256 * 256 * 4); for (let i = 0; i < grit.length; i++) grit[i] = seed() * 255;
    // soft noise: a few sizes of blobs, so that enlarging it still looks natural
    const soft = new Uint8Array(256 * 256 * 4), at = (x, y, n) => grit[(((y % n) * 256 + (x % n)) * 4)] / 255; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let v = 0, a = 0.5; for (const n of [8, 16, 32, 64]) { const u = x / 256 * n, w = y / 256 * n, i = Math.floor(u), j = Math.floor(w), f = smooth(0, 1, u - i), g = smooth(0, 1, w - j); v += a * ((at(i, j, n) * (1 - f) + at(i + 1, j, n) * f) * (1 - g) + (at(i, j + 1, n) * (1 - f) + at(i + 1, j + 1, n) * f) * g); a /= 2; } const k = (y * 256 + x) * 4; soft[k] = soft[k + 1] = soft[k + 2] = clamp(0.5 + (v / 0.94 - 0.5) * 1.5) * 255; soft[k + 3] = 255; }
    tex.grit = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex.grit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, soft); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const room = (w, h) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    base = room(1728, 1296); glowA = room(216, 162); glowB = room(216, 162); return true;
  };

  // GETTING THE PHOTOS: first those for this moment, the others once the page is quiet
  const asked = {}, load = name => asked[name] ??= (async () => {
    try { const r = await fetch(`photo-${name}.webp`); if (!r.ok) throw new Error(r.status); const pic = await createImageBitmap(await r.blob(), { colorSpaceConversion: "none" }); if (!gl || gl.isContextLost()) { delete asked[name]; return; } const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pic); pic.close(); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); tex[name] = t; dirty = true; wake(); }
    catch { setTimeout(() => { delete asked[name]; dirty = true; wake(); }, 8000); }
  })();

  const run = (name, to, w, h, set) => { const { p, u } = prog[name]; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, w, h); let unit = 0; set({ f: (k, ...v) => u[k] && gl[`uniform${v.length}f`](u[k], ...v), list: (k, v) => u[k] && gl.uniform1fv(u[k], v), pic: (k, t) => { if (!u[k]) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[k], unit++); } }); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  // Only the photos that have arrived take part, and they share the whole between them.
  const share = w => { const v = NAMES.map(n => (tex[n] ? w[n] ?? 0 : 0)), sum = v.reduce((a, b) => a + b, 0); return sum > 0.02 ? v.map(x => x / sum) : null; };
  const want = b => { for (const n of NAMES) if (b.sky[n] > 0.01 || b.ground[n] * (1 - b.white) > 0.01 || (b.white > 0 && b.cover[n] > 0.01)) load(n); };
  const paint = () => {
    const any = NAMES.map(n => (tex[n] ? 1 : 0)), all = any.reduce((a, b) => a + b, 0); if (!all || !tex.mask) return false; const even = any.map(v => v / all);
    const sky = share(B.sky) ?? share(B.ground) ?? even; dye(sky); const bare = share(B.ground) ?? sky, snowy = share(B.cover), light = [0, 1, 2].map(i => NAMES.reduce((s, n, k) => s + (bare[k] * (1 - B.white) + (snowy ?? bare)[k] * B.white) * PHOTOS[n].light[i], 0)), none = tex.grit;
    run("base", base.f, base.w, base.h, q => { NAMES.forEach((n, i) => q.pic("p" + i, tex[n] ?? none)); q.pic("mask", tex.mask); q.pic("grit", tex.grit); q.pic("parts", tex.parts ?? none); q.pic("frostPic", tex.frost ?? none); q.pic("coverPic", tex.cover ?? none); q.list("sky", sky); q.list("bare", bare); q.list("snowy", snowy ?? bare); q.f("size", base.w, base.h); q.f("white", snowy ? B.white : 0); q.f("light", ...light); q.f("glass", ...(tex.parts && tex.frost && tex.cover ? GLASS : [-9999, -9999, 1, 1])); q.f("frost", S.frost > 0.02 ? 0.22 + 0.78 * S.frost : 0); q.f("lying", clamp(S.lying)); q.f("covers", coverAt); q.f("night", B.night); });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, base.t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (B.night + B.dusk > 0.02) { run("glow", glowA.f, glowA.w, glowA.h, q => { q.pic("pic", base.t); q.f("size", glowA.w, glowA.h); q.f("pick", 1); }); for (const step of [1, 1.8]) { run("glow", glowB.f, glowB.w, glowB.h, q => { q.pic("pic", glowA.t); q.f("size", glowA.w, glowA.h); q.f("pick", 0); q.f("way", step, 0); }); run("glow", glowA.f, glowA.w, glowA.h, q => { q.pic("pic", glowB.t); q.f("size", glowA.w, glowA.h); q.f("pick", 0); q.f("way", 0, step); }); } }
    return true;
  };
  const dye = shown => { const t = ink(B, S.fog ? 0.88 : 0, shown); if (t.white !== tone.white || !box.dataset.ink) box.dataset.ink = t.white ? "white" : "navy"; tone = t; };
  const draw = time => {
    if (!S || !B || !gl || gl.isContextLost() || !view.w) return;
    if (coverAt !== coverTo) { const p = calm.matches ? 1 : clamp((time - coverStart) / 420), e = 1 - (1 - p) ** 3; coverAt = p >= 1 ? coverTo : coverFrom + (coverTo - coverFrom) * e; dirty = true; }
    if (dirty) { if (!paint()) return; dirty = false; }
    const t = calm.matches ? 40 : time / 1000 % 3600, beat = t % 9, flash = S.storm && !calm.matches ? 0.55 * Math.exp(-Math.max(0, beat - 7) * 7) * (beat > 7 ? 1 : 0) : 0, moon = moonHour(S.ms), up = B.h < -2, fog = S.fog ? 0.88 : 0, clear = 1 - smooth(20, 80, S.cloud), p = clamp((moon + 6) / 12);
    run("last", null, canvas.width, canvas.height, q => { q.pic("pic", base.t); q.pic("mask", tex.mask); q.pic("glow", glowA.t); q.pic("grit", tex.grit); q.f("view", canvas.width, canvas.height); q.f("place", view.x, view.y, W0 * view.s, H0 * view.s); q.f("dpr", view.k); q.f("time", t); q.f("rain", S.rain > 0 ? clamp(0.25 + S.rain / 4) : 0); q.f("snow", S.snow > 0 ? clamp(0.2 + S.snow / 1.5) : 0); q.f("fog", fog); q.f("wind", clamp(S.wind / 60)); q.f("night", clamp(B.night + 0.4 * B.dusk)); q.f("day", B.day); q.f("cloud", B.c); q.f("stars", B.night * clear * (1 - fog)); q.f("moonAge", spot.lat < 0 ? 1 - moonAge(S.ms) : moonAge(S.ms)); q.f("moonUp", up ? B.night * (1 - smooth(5.2, 6.1, Math.abs(moon))) * (1 - smooth(55, 95, S.cloud)) * (1 - fog) : 0); q.f("moonAt", (880 + 56 * p) / W0, (300 - 120 * Math.sin(Math.PI * p)) / H0); q.f("mist", ...fogColor(B).map(v => v / 255)); q.f("flash", flash); q.f("shade", tone.shade); q.f("shadeEnd", wordsEnd); q.f("paper", tone.white ? 0 : 1); });
    if (!first) { first = true; box.classList.add("ready"); const later = () => { if (!navigator.connection?.saveData) NAMES.forEach(load); }; "requestIdleCallback" in window ? requestIdleCallback(() => setTimeout(later, 1200)) : setTimeout(later, 2500); }
  };

  const moving = () => S && !calm.matches && (S.rain > 0 || S.snow > 0 || S.fog || S.storm || S.cloud > 15 || B?.night > 0.1);
  const loop = time => { frame = 0; if (!seen || document.hidden) return; const busy = dirty || coverAt !== coverTo, pause = S && (S.rain > 0 || S.snow > 0) ? 30 : 60; if (busy || time - last > pause) { draw(time); last = time; } if (moving() || coverAt !== coverTo) frame = requestAnimationFrame(loop); };
  const wake = () => { if (!frame) frame = requestAnimationFrame(loop); };

  // Where the photo sits: the whole car is always in view, the ground at the bottom. Above the photo its own sky goes on.
  const fit = () => {
    const r = box.getBoundingClientRect(), k = Math.min(2.5, devicePixelRatio || 1); if (!r.width) return; const s = Math.max(r.width / W0, Math.min(r.width / (CAR.w + 34), r.height / H0)), x = clamp(r.width / 2 - (CAR.x + CAR.w / 2) * s, r.width - W0 * s, 0), y = r.height - H0 * s;
    view = { w: r.width, h: r.height, k, x, y, s }; const w = Math.round(r.width * k), h = Math.round(r.height * k); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    Object.assign($("car").style, { left: x + CAR.x * s + "px", top: y + CAR.y * s + "px", width: CAR.w * s + "px", height: CAR.h * s + "px" }); measure(); draw(performance.now());
  };
  const measure = () => { const r = document.querySelector(".read"); wordsEnd = r.offsetTop + r.offsetHeight; };

  // Without a graphics chip the page shows the photo that fits best, standing still.
  const plain = () => { const best = NAMES.reduce((a, n) => (B.sky[n] + B.ground[n] * (1 - B.white) + (B.cover[n] ?? 0) * B.white > B.sky[a] + B.ground[a] * (1 - B.white) + (B.cover[a] ?? 0) * B.white ? n : a)), src = `photo-${best}.webp`; let i = box.querySelector("img"); if (!i) { i = new Image(); i.alt = ""; i.className = "still"; canvas.replaceWith(i); } if (!i.src.endsWith(src)) i.src = src; const s = Math.max(view.s, view.h / H0); Object.assign(i.style, { left: clamp(view.w / 2 - (CAR.x + CAR.w / 2) * s, view.w - W0 * s, 0) + "px", width: W0 * s + "px" }); box.style.setProperty("--shade", `rgb(${(tone.white ? NAVY : WHITE).join(" ")} / ${tone.shade})`); box.classList.add("ready", "flat"); };

  let ok = false; const begin = () => { try { ok = start(); } catch (e) { console.warn(e); ok = false; gl = null; } if (ok) for (const n of ["mask", "parts", "frost", "cover"]) load(n); };
  begin();
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); for (const k in asked) delete asked[k]; tex = {}; });
  canvas.addEventListener("webglcontextrestored", () => { begin(); if (B) want(B); dirty = true; wake(); });
  new ResizeObserver(fit).observe(box);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) wake(); }).observe(box);
  document.addEventListener("visibilitychange", wake);

  const set = state => {
    S = { storm: false, wet: 0, ...state }; B = blend(S); measure();
    if (!ok) { dye(NAMES.map(n => B.sky[n])); if (view.w) plain(); return; } want(B); dirty = true; if (frame) { cancelAnimationFrame(frame); frame = 0; } wake();
  };
  set({ ms: Date.now(), cloud: 40, rain: 0, snow: 0, fog: false, wind: 10, ground: 0, dark: 0.5, frost: 0, lying: 0 });   // before the forecast is here: the light of this hour
  return { set, at(place) { spot = place; }, cover(on) { coverFrom = coverAt; coverTo = on ? 1 : 0; coverStart = performance.now(); wake(); }, sunHeight, moonAge };
})();
