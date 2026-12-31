// LINCOLN WEATHER. Gets the forecast, runs the frost rule, and fills the page. One slide along the hours moves everything.
(() => {
  const $ = id => document.getElementById(id), HOUR = 3600000, DAY = 86400000, PX = 16, TOP = 42, LOW = 98, BASE = 150, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const weatherOf = p => `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation,snowfall,snow_depth,precipitation_probability,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,shortwave_radiation,weather_code,is_day,uv_index,visibility,pressure_msl&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,snowfall_sum,precipitation_probability_max,wind_gusts_10m_max&past_days=1&forecast_days=8&timezone=${p.zone ? encodeURIComponent(p.zone) : "auto"}&timeformat=unixtime`;
  const airOf = p => `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${p.lat}&longitude=${p.lon}&hourly=us_aqi&timezone=${encodeURIComponent(p.zone)}&timeformat=unixtime&forecast_days=2`;
  const alertsOf = p => `https://api.weather.gov/alerts/active?point=${p.lat},${p.lon}`;

  // WHERE: spot is the place on show. PLACE is home, in Lincoln, where the car is. The covers answer is always for home.
  let spot = PLACE, zone = PLACE.zone; const away = () => spot !== PLACE;
  const atHome = fn => { const z = zone; zone = PLACE.zone; try { return fn(); } finally { zone = z; } };

  // WORDS AND TIMES, on the clock of the place on show
  const fmt = {}, f = (key, o) => fmt[zone + key] ??= new Intl.DateTimeFormat("en-US", { timeZone: zone, ...o });
  const parts = ms => { const p = {}; for (const { type, value } of f("p", { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(ms)) p[type] = +value; return { day: Date.UTC(p.year, p.month - 1, p.day) / DAY, hour: p.hour, min: p.minute }; };
  const hourText = h => (h %= 24) === 12 ? "noon" : h === 0 ? "midnight" : (h % 12 || 12) + (h < 12 ? " am" : " pm");
  const clock = ms => f("c", { hour: "numeric", minute: "2-digit" }).format(ms).toLowerCase(), dayName = (ms, style = "short") => f("d" + style, { weekday: style }).format(ms);
  const deg = c => { const n = Math.round(c); return (n < 0 ? "−" + -n : Math.abs(n)) + "°"; };
  const mph = kmh => Math.round(kmh / 1.609344);   // the forecast and the frost rule stay in km/h, only the words are in miles
  const skyOf = (c, day) => c <= 1 ? [day ? "sun" : "moon", day ? "Sunny" : "Clear"] : c === 2 ? [day ? "partly" : "partly-night", "Partly cloudy"] : c === 3 ? ["cloud", "Cloudy"] : c < 50 ? ["fog", "Foggy"] : c < 56 ? ["rain", "Drizzle"] : c < 58 ? ["rain", "Freezing drizzle"] : c < 66 ? ["rain", c === 61 ? "Light rain" : c === 65 ? "Heavy rain" : "Rain"] : c < 68 ? ["rain", "Freezing rain"] : c < 80 ? ["snow", c === 71 ? "Light snow" : c === 75 ? "Heavy snow" : "Snow"] : c < 83 ? ["rain", "Showers"] : c < 90 ? ["snow", "Snow showers"] : ["storm", "Thunderstorm"];
  const icon = (name, cls = "") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const kindOf = c => c >= 95 || (c >= 51 && c < 70) || (c >= 80 && c < 83) ? "Rain" : (c >= 70 && c < 80) || c === 85 || c === 86 ? "Snow" : "";

  let W = null, H = null, at = 0, live = true, play = 0, pinned = null;   // W: the forecast worked out, H: the one for home, at: the hour on show (an index, with parts of hours)

  // THE FORECAST, worked out once
  const work = (data, car = true) => {
    const h = data.hourly, d = data.daily, t0 = h.time[0] * 1000, n = h.time.length, nights = new Map(), frost = new Float32Array(n), lying = new Float32Array(n), icy = new Uint8Array(n);
    h.time.forEach((t, i) => {
      const c = parts(t * 1000); if (!car || c.hour !== HOME) return;
      glassNight(h, i, 21).forEach((g, k) => { frost[i + k] = clamp((g.frost + g.ice) / 45); lying[i + k] = clamp(g.snow / 4000); icy[i + k] = g.on ? 1 : 0; });
      const night = nightOf(h, c.day, i); if (night) nights.set(c.day, { ...night, from: i, first: night.on.indexOf(1), reason: whyNot(h, c.day, i, night) });
    });
    const days = d.time.map((t, i) => ({ day: parts(t * 1000 + 12 * HOUR).day, ms: t * 1000 + 12 * HOUR, hi: d.temperature_2m_max[i], lo: d.temperature_2m_min[i], rise: d.sunrise[i] * 1000, set: d.sunset[i] * 1000, uv: d.uv_index_max[i], mm: d.precipitation_sum[i], cm: d.snowfall_sum[i], pop: d.precipitation_probability_max[i], gust: d.wind_gusts_10m_max[i] }));
    return { h, t0, n, nights, frost, lying, icy, days };
  };
  const indexOf = ms => clamp((ms - W.t0) / HOUR, 0, W.n - 1.001), msOf = i => W.t0 + i * HOUR;
  const val = (key, i) => { const a = W.h[key] ?? W[key], k = Math.floor(i), v = a[k], w = a[k + 1] ?? v; return v + (w - v) * (i - k); }, raw = (key, i) => W.h[key][Math.min(W.n - 1, Math.floor(i))];

  // THE ANSWER for a moment: this morning until its ice is gone (9 am at least), then the night to come. The same as in the widget.
  const answerAt = ms => {
    const c = parts(ms), before = H.nights.get(c.day - 1), today = parts(Date.now()).day, morning = c.hour < 12 && before && c.hour < Math.max(9, Math.min(12, before.gone));
    return { night: morning ? before : H.nights.get(c.day), morning: morning && c.hour >= LEAVE && c.day === today, today };
  };
  const nightName = (n, today) => parts(Date.now()).hour < LEAVE && (n.day === today - 1 || n.day === today) ? (n.day === today ? dayName(n.day * DAY + 18 * HOUR, "long") + " night" : "tonight")   // after midnight, tonight is still the night going on
    : n.day === today ? "tonight" : n.day === today - 1 ? "last night" : n.day === today + 1 ? "tomorrow night" : dayName(n.day * DAY + 18 * HOUR, "long") + " night";
  const iceText = n => { const from = hourText(HOME + n.first); return n.gone === 99 ? `${n.why} from ${from}, all morning.` : `${n.why} from ${from} until ${hourText(n.gone)}.`; };
  const showAnswer = ms => {
    const found = answerAt(ms), n = pinned ?? found.night, morning = !pinned && found.morning, today = found.today, box = $("answer"); if (!n) { box.dataset.yes = ""; $("answerTitle").textContent = "No answer for this night"; $("answerText").textContent = "It is too far ahead."; return; }
    const past = n.day < today && !morning;
    box.dataset.yes = n.yes ? 1 : 0; $("answerIcon").setAttribute("href", n.yes ? "#i-flake" : "#i-check");
    $("answerTitle").textContent = morning ? (n.yes ? "Icy glass" : "Clear glass") + " this morning" : (n.yes ? "Covers on " : "No covers ") + nightName(n, today);
    $("answerText").textContent = morning ? (n.yes ? (n.gone === 99 ? "It stays icy all morning." : `Clear by ${hourText(n.gone)}.`) : "Nothing to scrape.") : n.yes ? `${n.why} ${n.gone === 99 ? "all morning" : "until " + hourText(n.gone)}.` + (past && parts(Date.now()).hour >= LEAVE ? "" : n.gone === 99 ? " Leaving later won't help." : " Leaving later? Skip it.") : `Low ${deg(n.low)}. ` + (n.reason || "Too warm for ice.");
  };

  // Away from home the card says what the car in Lincoln needs now, whatever hour is on show.
  const showHome = () => {
    const { night: n, morning } = answerAt(Date.now()), box = $("answer"); if (!n) { box.dataset.yes = ""; $("answerTitle").textContent = "No answer for Lincoln"; $("answerText").textContent = "It is too far ahead."; return; }
    box.dataset.yes = n.yes ? 1 : 0; $("answerIcon").setAttribute("href", n.yes ? "#i-flake" : "#i-check");
    $("answerTitle").textContent = (morning ? (n.yes ? "Icy glass" : "Clear glass") : n.yes ? "Covers on" : "No covers") + " in Lincoln";
    $("answerText").textContent = (morning ? "This morning. " : "Tonight. ") + (n.yes ? `${n.why} ${n.gone === 99 ? "all morning" : "until " + hourText(n.gone)}.` : morning ? "Nothing to scrape." : `Low ${deg(n.low)}.`);
  };

  // What comes next, in one line
  const outlook = i => {
    const k0 = Math.floor(i), wet = k => { const c = raw("weather_code", k), kind = kindOf(c); return kind && (raw("precipitation", k) >= 0.1 || raw("precipitation_probability", k) >= 50) ? kind : ""; }, tag = k => { const c = parts(msOf(k)), same = c.day === parts(msOf(i)).day; return "about " + hourText(c.hour) + (same || c.hour < 6 && c.day === parts(msOf(i)).day + 1 ? "" : " tomorrow"); };
    const now = wet(k0); if (now) { for (let k = k0 + 1; k < k0 + 30 && k < W.n - 1; k++) if (!wet(k) && !wet(k + 1)) return `${now} until ${tag(k)}.`; return `${now} for the next day.`; }
    for (let k = k0 + 1; k < k0 + 24 && k < W.n; k++) if (wet(k)) return `${wet(k)} from ${tag(k)}.`;
    return "Dry for the next 24 hours.";
  };
  const wetAt = i => { const k = Math.floor(i); let mm = 0; for (let j = Math.max(0, k - 3); j <= k; j++) if (kindOf(W.h.weather_code[j]) === "Rain") mm += W.h.precipitation[j]; return clamp(mm / 0.6) * 0.85; };   // the ground stays wet for a while
  const glassText = i => { const k = Math.floor(i), a = W.frost[k], b = W.lying[k]; return W.icy[k] ? (b > 0.03 ? "Snow on the windshield." : "Ice on the windshield.") : a > 0.02 || b > 0.01 ? "A little frost on the glass." : "The windshield is clear."; };

  const setText = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
  const show = () => {
    if (!W) return;
    const ms = live ? Date.now() : msOf(at), i = live ? indexOf(ms) : at, c = parts(ms), today = parts(Date.now()).day, code = raw("weather_code", i), light = Scene.sunHeight(ms) > -0.8, d = W.days.find(x => x.day === c.day) ?? W.days[W.days.length - 1];
    setText("when", live ? "Now" : (c.day === today ? "Today" : c.day === today + 1 ? "Tomorrow" : c.day === today - 1 ? "Yesterday" : dayName(ms, "long")) + ", " + hourText(c.hour));
    const temp = deg(val("temperature_2m", i)); if ($("temp").dataset.v !== temp) { $("temp").dataset.v = temp; $("temp").innerHTML = temp.replace("°", "<sup>°C</sup>"); }
    setText("cond", skyOf(code, light)[1]); setText("feel", `Feels ${deg(val("apparent_temperature", i))}, wind ${mph(val("wind_speed_10m", i))} mph`); setText("look", live || away() ? outlook(i) : glassText(i));
    if (H) atHome(() => away() ? showHome() : showAnswer(ms)); else { $("answer").dataset.yes = ""; setText("answerTitle", "Can't check the car"); setText("answerText", "No forecast for Lincoln yet."); }
    const kind = kindOf(code), mm = raw("precipitation", i), next = W.days.find(x => x.rise > ms), prev = [...W.days].reverse().find(x => x.set <= ms);
    Scene.set({ ms, cloud: kind ? Math.max(96, val("cloud_cover", i)) : val("cloud_cover", i), rain: kind === "Rain" ? Math.max(0.3, mm) : 0, wet: kind === "Rain" ? 1 : wetAt(i), storm: code >= 95, snow: kind === "Snow" ? Math.max(0.15, raw("snowfall", i)) : 0, fog: code === 45 || code === 48, wind: val("wind_speed_10m", i), ground: val("snow_depth", i), dark: next && prev ? (ms - prev.set) / (next.rise - prev.set) : 0.5, frost: val("frost", i), lying: val("lying", i) });
    $("dot").style.top = yOf(val("temperature_2m", i)) - 26 + "px";
    $("back").hidden = live; $("hint").hidden = !live;
  };

  // THE HOURS: one long drawing you slide under a fixed line
  let yOf = () => 60, i0 = 0, lead = 90;
  const track = () => {
    const strip = $("strip"), view = strip.clientWidth, h = W.h, temps = h.temperature_2m; lead = Math.round(view * 0.24); i0 = 12;
    const min = Math.min(...temps.slice(i0)), max = Math.max(...temps.slice(i0)); yOf = t => LOW - (t - min) / Math.max(6, max - min) * (LOW - TOP);
    const x = i => lead + (i - i0) * PX, end = W.n - 1, width = x(end) + view - lead; let out = "", line = "", nightFrom = null;
    for (let i = i0; i <= end; i++) {
      const c = parts(msOf(i)), dark = !h.is_day[i];
      if (dark && nightFrom === null) nightFrom = i; if ((!dark || i === end) && nightFrom !== null) { out += `<rect x="${x(nightFrom)}" y="26" width="${(i - nightFrom) * PX}" height="138" rx="10" fill="var(--night)"/>`; nightFrom = null; }
      line += (i === i0 ? "M" : "L") + x(i) + " " + yOf(temps[i]).toFixed(1);
    }
    out += `<path d="${line}L${x(end)} ${BASE}L${x(i0)} ${BASE}Z" fill="var(--under)"/><path d="${line}" fill="none" stroke="var(--sun)" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round"/>`;
    for (let i = i0; i < end; i++) { const mm = h.precipitation[i]; if (mm >= 0.05) { const b = 5 + 22 * clamp(Math.sqrt(mm / 5)); out += `<rect x="${x(i) + 3}" y="${BASE - b}" width="${PX - 6}" height="${b}" rx="3" fill="var(--rain)"/>`; } }
    for (let i = i0; i < end; i++) if (W.icy[i]) { let j = i; while (j < end && W.icy[j]) j++; out += `<rect x="${x(i)}" y="${BASE + 5}" width="${(j - i) * PX}" height="7" rx="3.500" fill="var(--icy)"/>`; i = j; }
    for (let i = i0; i <= end; i++) {
      const c = parts(msOf(i)); if (c.hour % 3 === 0 && c.hour) out += `<text x="${x(i)}" y="183" text-anchor="middle">${c.hour === 12 ? "noon" : c.hour % 12 + (c.hour < 12 ? " am" : " pm")}</text>`;
      if (c.hour === 0) out += `<text x="${x(i) + 2}" y="18" class="dayname">${dayName(msOf(i) + HOUR, "long")}</text><path d="M${x(i)} 26V164" stroke="var(--line)"/>`;
    }
    for (const d of W.days) { const from = Math.max(i0, Math.round((d.ms - 12 * HOUR - W.t0) / HOUR)), day = temps.slice(from, from + 24); if (day.length < 20) continue; for (const [v, up] of [[Math.max(...day), 1], [Math.min(...day), 0]]) { const i = from + day.indexOf(v), edge = up ? -9 : 18; if (i > i0 + 1 && i < end) out += `<text x="${x(i)}" y="${yOf(v) + edge}" text-anchor="middle" class="num">${deg(v)}</text>`; } }
    $("track").style.width = width + "px"; $("track").innerHTML = `<svg width="${width}" height="190" aria-hidden="true">${out}</svg>`;
    $("head").style.left = lead + "px"; $("head").classList.add("on");
  };
  const toLeft = i => (i - i0) * PX, goto = i => { quiet = true; $("strip").scrollLeft = toLeft(i); requestAnimationFrame(() => requestAnimationFrame(() => (quiet = false))); };
  let quiet = false, queued = false;
  $("strip").addEventListener("scroll", () => { if (quiet || !W || queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (quiet) return; pinned = null; at = clamp(i0 + $("strip").scrollLeft / PX, i0, W.n - 1.001); live = !play && Math.abs(at - indexOf(Date.now())) < 0.55; show(); }); }, { passive: true });
  const stop = () => { if (play) { cancelAnimationFrame(play); play = 0; } };
  const slide = (from, to, time, done, ease = p => p) => { stop(); if (calm.matches) { at = to; live = false; goto(to); done?.(); return; } const t0 = performance.now(), step = now => { const p = clamp((now - t0) / time); at = from + (to - from) * ease(p); live = false; quiet = true; $("strip").scrollLeft = toLeft(at); show(); if (p < 1) play = requestAnimationFrame(step); else { play = 0; setTimeout(() => (quiet = false), 60); done?.(); } }; play = requestAnimationFrame(step); };
  const toNow = () => { pinned = null; live = true; at = indexOf(Date.now()); goto(at); show(); }, soft = p => 1 - (1 - p) ** 3;
  $("back").addEventListener("click", () => { pinned = null; const now = indexOf(Date.now()); slide(at, now, 450, toNow, soft); $("strip").focus({ preventScroll: true }); });
  for (const e of ["pointerdown", "wheel", "touchstart"]) $("strip").addEventListener(e, () => { if (play) { stop(); quiet = false; } }, { passive: true });
  $("strip").addEventListener("keydown", e => { const by = { ArrowRight: 1, ArrowLeft: -1, PageDown: 24, PageUp: -24 }[e.key]; if (!by && e.key !== "Home") return; e.preventDefault(); stop(); if (!by) return toNow(); pinned = null; at = clamp(Math.round(at + by), i0, W.n - 1.001); live = false; goto(at); show(); });
  { let x = null, left = 0; const s = $("strip"); s.addEventListener("pointerdown", e => { if (e.pointerType === "mouse") { x = e.clientX; left = s.scrollLeft; s.setPointerCapture(e.pointerId); s.classList.add("drag"); } }); s.addEventListener("pointermove", e => { if (x !== null) s.scrollLeft = left - (e.clientX - x); }); for (const e of ["pointerup", "pointercancel"]) s.addEventListener(e, () => { x = null; s.classList.remove("drag"); }); }

  // THE WEEK
  const daySky = (from, len) => {   // the sky of the daylight hours: rain or snow if there is any, else by the clouds
    const codes = W.h.weather_code.slice(from, from + len), wet = codes.filter((c, k) => kindOf(c) && W.h.precipitation[from + k] >= 0.1); if (wet.length) return Math.max(...wet);
    if (codes.filter(c => c === 45 || c === 48).length > len / 2) return 45; const cloud = W.h.cloud_cover.slice(from, from + len).reduce((a, b) => a + b, 0) / len; return cloud < 25 ? 0 : cloud < 65 ? 2 : 3;
  };
  const week = () => {
    const today = parts(Date.now()).day, days = W.days.filter(d => d.day >= today).slice(0, 7), min = Math.min(...days.map(d => d.lo)), max = Math.max(...days.map(d => d.hi)), span = Math.max(1, max - min), open = new Set([...document.querySelectorAll(".row[aria-expanded=true]")].map(r => r.dataset.day)); let far = false;
    $("week").innerHTML = days.map((d, k) => {
      const start = Math.round((d.ms - 12 * HOUR - W.t0) / HOUR), code = daySky(start + 8, 10), [ic, word] = skyOf(code, true), n = W.nights.get(d.day), late = k >= 4; if (late) far = true;
      const amount = d.cm >= 0.5 ? Math.round(d.cm) + " cm" : d.pop >= 20 ? d.pop + "%" : "", name = k ? dayName(d.ms) : "Today", first = k ? start + 6 : Math.floor(indexOf(Date.now())) + 1;
      const steps = Array.from({ length: 8 }, (_, s) => first + s * 3).filter(i => i < W.n).map(i => { const hr = parts(msOf(i)).hour, pop = W.h.precipitation_probability[i]; return `<div><span>${hr === 12 ? "noon" : (hr % 12 || 12) + (hr < 12 ? "am" : "pm")}</span>${icon(skyOf(W.h.weather_code[i], W.h.is_day[i])[0])}<b>${deg(W.h.temperature_2m[i])}</b><em>${pop >= 20 ? pop + "%" : ""}</em></div>`; }).join("");
      const rainText = d.cm >= 0.5 ? ` About ${Math.round(d.cm)} cm of snow.` : d.mm >= 0.3 ? ` About ${d.mm < 1 ? d.mm.toFixed(1) : Math.round(d.mm)} mm of rain.` : "", maybe = late ? "Probably " : "";
      const nightText = away() ? `Low ${deg(d.lo)}.` : !n ? "Too far ahead to say." : n.yes ? `<strong>${maybe ? "Probably covers on." : "Covers on."}</strong> ${iceText(n)}` : `<strong>${maybe ? "Probably no covers." : "No covers."}</strong> Low ${deg(n.low)}. ${n.reason}`;
      return `<li><button type="button" class="row" data-day="${d.day}" aria-expanded="${open.has(String(d.day))}" aria-controls="m${k}"><span class="d">${name}</span>${icon(ic, "ic")}<span class="p">${amount}</span><span class="range" style="--l:${((d.lo - min) / span * 100).toFixed(1)}%;--r:${((max - d.hi) / span * 100).toFixed(1)}%"><span>${deg(d.lo)}</span><i></i><b>${deg(d.hi)}</b></span>${n ? `<span class="badge${n.yes ? " yes" : ""}${late ? " far" : ""}" role="img" aria-label="${late ? "Probably " : ""}${n.yes ? "covers on" : "no covers"}">${icon(n.yes ? "flake" : "check")}</span>` : "<span></span>"}${icon("down")}</button>
        <div class="more" id="m${k}"><div><div class="steps">${steps}</div><p><strong>${word}.</strong> High ${deg(d.hi)}, gusts up to ${mph(d.gust)} mph, UV ${Math.round(d.uv)}.${rainText}</p><p>${nightText}</p>${n ? `<button type="button" class="watch" data-from="${n.from}">${icon("play")}Watch this night</button>` : ""}</div></div></li>`;
    }).join("");
    $("weekNote").hidden = !far || away();
  };
  $("week").addEventListener("click", e => {
    const row = e.target.closest(".row"), watch = e.target.closest(".watch");
    if (row) row.setAttribute("aria-expanded", row.getAttribute("aria-expanded") !== "true");
    if (watch) { const from = +watch.dataset.from; cover(false); $("sky").scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "start" }); setTimeout(() => { pinned = [...W.nights.values()].find(n => n.from === from) ?? null; slide(from, Math.min(from + 18, W.n - 2), 7000); }, calm.matches ? 0 : 500); }
  });

  // RIGHT NOW
  const DIRS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"], MOONS = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  let air = null;
  const details = () => {
    const now = Date.now(), i = indexOf(now), c = parts(now), d = W.days.find(x => x.day === c.day), v = key => val(key, i), p = clamp((now - d.rise) / (d.set - d.rise)), up = now > d.rise && now < d.set, x = 20 + 320 * p, y = 96 - Math.sin(Math.PI * p) * 78, len = Math.round((d.set - d.rise) / 60000);
    $("sun").innerHTML = `<svg viewBox="0 0 360 142" role="img" aria-label="Sunrise ${clock(d.rise)}, sunset ${clock(d.set)}"><path d="M20 96C80 -8 280 -8 340 96" fill="none" stroke="var(--line)" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round" opacity="0"/><path d="${Array.from({ length: 41 }, (_, k) => (k ? "L" : "M") + (20 + 8 * k) + " " + (96 - Math.sin(Math.PI * k / 40) * 78).toFixed(1)).join("")}" fill="none" stroke="var(--line)" stroke-width="2.500"/><path d="M0 96H360" stroke="var(--line)"/>${up ? `<circle cx="${x}" cy="${y}" r="17" fill="var(--sun)" opacity=".22"/><circle cx="${x}" cy="${y}" r="10" fill="var(--sun)"/>` : ""}<text x="20" y="119">${clock(d.rise)}</text><text x="20" y="137" class="s">Sunrise</text><text x="180" y="66" text-anchor="middle">${Math.floor(len / 60)} h ${len % 60} min</text><text x="180" y="84" text-anchor="middle" class="s">of daylight</text><text x="340" y="119" text-anchor="end">${clock(d.set)}</text><text x="340" y="137" text-anchor="end" class="s">Sunset</text></svg>`;
    const dir = raw("wind_direction_10m", i), uv = v("uv_index"), hum = v("relative_humidity_2m"), vis = v("visibility") / 1000, dp = v("pressure_msl") - val("pressure_msl", Math.max(0, i - 3)), snow = v("snow_depth") * 100, aqi = air?.us_aqi[Math.max(0, air.time.findIndex(t => t * 1000 > now) - 1)];
    const rows = [["Wind", `<svg style="transform:rotate(${dir + 180}deg)" aria-hidden="true"><use href="#i-arrow"/></svg>${mph(v("wind_speed_10m"))} mph`, `From the ${DIRS[Math.round(dir / 45) % 8]}, gusts ${mph(v("wind_gusts_10m"))}`], ["Humidity", Math.round(hum) + "%", `Dew point ${deg(v("dew_point_2m"))}`],
      ["UV", Math.round(uv), uv < 0.5 && !up ? `Peak today ${Math.round(d.uv)}` : uv < 3 ? "Low" : uv < 6 ? "Wear sunscreen" : "Strong, cover up"], ["Air quality", aqi == null ? "–" : Math.round(aqi), aqi == null ? "Not available" : aqi <= 50 ? "Good" : aqi <= 100 ? "Okay" : aqi <= 150 ? "Bad if you are sensitive" : "Unhealthy"],
      ["Visibility", (vis >= 10 ? Math.round(vis) : vis.toFixed(1)) + " km", vis >= 10 ? "Clear view" : vis >= 4 ? "A bit hazy" : "Drive carefully"], ["Pressure", Math.round(v("pressure_msl")) + " hPa", dp > 1 ? "Rising" : dp < -1 ? "Falling" : "Steady"],
      ["Moon", MOONS[Math.round(Scene.moonAge(now) * 8) % 8], Math.round((1 - Math.cos(Scene.moonAge(now) * 2 * Math.PI)) * 50) + "% lit"], ["Snow on the ground", snow < 0.5 ? "None" : Math.round(snow) + " cm", snow < 0.5 ? "" : "Estimate"]];
    $("facts").innerHTML = rows.map(([a, b, s]) => `<div><dt>${a}</dt><dd>${b}</dd><dd>${s}</dd></div>`).join("");
  };

  const alerts = list => {
    const box = $("alerts"); box.replaceChildren(); box.hidden = !list.length;
    for (const { properties: p } of list) { const e = document.createElement("details"), s = document.createElement("summary"), t = document.createElement("p"), until = p.ends ?? p.expires; s.textContent = p.event + (until ? ` until ${dayName(Date.parse(until))} ${clock(Date.parse(until))}` : ""); t.textContent = [p.description, p.instruction].filter(Boolean).join("\n\n").replace(/([^\n])\n(?!\n|\*)/g, "$1 "); e.append(s, t); box.append(e); }
  };

  // GETTING IT, and what shows when that fails
  const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  let got = 0, homeGot = 0, busy = false, again = false, later = 0;
  const fault = why => Object.assign(new Error(why), { why });
  const get = async (url, limit = 15000) => {
    let r; try { r = await fetch(url, { signal: AbortSignal.timeout(limit) }); } catch (e) { throw fault(e?.name === "TimeoutError" ? "too slow" : "no answer"); }
    if (!r.ok) throw fault(String(r.status)); try { return await r.json(); } catch { throw fault("cut off"); }
  };
  // The forecast gets three tries, a little apart: on a phone the first one often fails while it changes networks.
  const forecast = async p => { for (let i = 0; ; i++) try { return await get(weatherOf(p), i < 2 ? 8000 : 15000); } catch (e) { if (i === 2) throw e; if (!W) setText("feel", "Trying again"); await new Promise(r => setTimeout(r, i ? 3500 : 1200)); } };
  const sorry = e => {
    const why = e.why ?? "page: " + e.message, off = navigator.onLine === false;
    setText("cond", off ? "No internet" : "No forecast yet"); setText("feel", off ? "Your phone or computer is offline." : why === "429" ? "The weather service is too busy." : e.why ? "The weather service didn't answer." : "Something on this page broke.");
    setText("answerTitle", "Can't check the windshield"); setText("answerText", off ? "It loads by itself once you're online." : `It keeps trying by itself. Reason: ${why}.`);
  };
  const keep = (data, when) => { H = atHome(() => work(data)); homeGot = when; };
  const use = (w, when) => { got = when; W = w; document.body.classList.remove("empty"); track(); week(); details(); if (live) toNow(); else { goto(at); show(); } stamp(); };
  const stamp = (failed = false) => { const old = Date.now() - got > 90 * 60000; setText("updated", !got ? "" : (failed || old ? "Saved " : "Updated ") + (Date.now() - got > 20 * HOUR ? dayName(got) + " " : "") + clock(got)); };
  const extras = p => { get(airOf(p)).then(r => { if (p === spot) { air = r.hourly; if (W) details(); } }).catch(() => {}); get(alertsOf(p)).then(r => { if (p === spot) alerts(r.features ?? []); }).catch(() => {}); };
  const load = async () => {
    if (busy) { again = true; return; } busy = true; clearTimeout(later); $("again").classList.add("busy"); const p = spot, far = away();   // p: if the place changes meanwhile, its answers are dropped
    extras(p);
    const home = forecast(PLACE).then(data => { keep(data, Date.now()); store.set("forecast", { data, at: homeGot }); if (away() && W) show(); });
    try { if (far) { home.catch(() => {}); const data = await forecast(p); if (p === spot) use(work(data, false), Date.now()); } else { await home; if (p === spot) use(H, homeGot); } }
    catch (e) { if (p === spot) { if (W) stamp(true); else sorry(e); later = setTimeout(() => { if (!document.hidden) load(); }, W ? 60000 : 15000); } }   // hidden: it loads when the page is opened again
    busy = false; $("again").classList.remove("busy"); if (again) { again = false; load(); }
  };

  // WHERE I AM: one tap on the pin, and from then on the page opens with the weather of the place you are in. Only that choice is saved, never the place.
  let asking = 0, note = 0; const homeLinks = [$("official").href, $("radar").href], say = text => { setText("updated", text); clearTimeout(note); note = setTimeout(stamp, 5000); };
  const go = p => {
    stop(); pinned = null; live = true; air = null; alerts([]); spot = p; zone = p.zone; Scene.at(p); const far = away(); document.body.classList.toggle("away", far);
    setText("place", p.name); $("hereIcon").setAttribute("href", far ? "#i-home" : "#i-pin"); $("here").setAttribute("aria-label", far ? "Back to Lincoln" : "Weather where I am");
    $("official").href = far ? `https://forecast.weather.gov/MapClick.php?lat=${p.lat}&lon=${p.lon}` : homeLinks[0]; $("radar").href = far ? "https://radar.weather.gov/" : homeLinks[1]; $("official").hidden = $("radar").hidden = far && !p.us;
  };
  const goHome = () => { go(PLACE); if (H) use(H, homeGot); else { W = null; got = 0; document.body.classList.add("empty"); stamp(); } load(); };
  const where = () => new Promise((yes, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(yes, no, { timeout: 12000, maximumAge: 10 * 60000 }) : no({ code: 2 }));
  const kmHome = (lat, lon) => 111.2 * Math.hypot(lat - PLACE.lat, (lon - PLACE.lon) * Math.cos(PLACE.lat * Math.PI / 180));
  const find = async quiet => {
    const turn = ++asking; $("here").classList.add("busy"); if (!quiet) { clearTimeout(note); setText("updated", "Finding you"); }
    try {
      const { coords } = await where(), lat = +coords.latitude.toFixed(2), lon = +coords.longitude.toFixed(2); if (turn !== asking) return; store.set("follow", 1);
      if (kmHome(lat, lon) < 20) { if (away()) goHome(); if (!quiet) say("You're in Lincoln"); return; }
      if (away() && spot.lat === lat && spot.lon === lon) return;
      const [data, info] = await Promise.all([forecast({ lat, lon }), get(`https://api.weather.gov/points/${lat},${lon}`).catch(() => null)]); if (turn !== asking) return;
      const near = info?.properties?.relativeLocation?.properties; clearTimeout(note); go({ name: near?.city ?? "Where I am", lat, lon, zone: data.timezone, us: !!near }); use(work(data, false), Date.now()); extras(spot);
    } catch (e) { if (turn === asking && !quiet) say(e.code === 1 ? "Location is blocked" : "Can't find you now"); }
    finally { if (turn === asking) $("here").classList.remove("busy"); }
  };
  $("here").addEventListener("click", () => { if (!away()) return find(false); asking++; $("here").classList.remove("busy"); store.set("follow", 0); goHome(); });
  const follow = async () => { try { if (store.get("follow") && (await navigator.permissions.query({ name: "geolocation" })).state === "granted") find(true); } catch {} };
  const cover = on => { Scene.cover(on); $("car").setAttribute("aria-pressed", on); $("car").setAttribute("aria-label", on ? "Take the covers off the car" : "Put the covers on the car"); };
  $("car").addEventListener("click", () => cover($("car").getAttribute("aria-pressed") !== "true"));
  $("again").addEventListener("click", load); addEventListener("online", () => { if (Date.now() - got > 10 * 60000) load(); });
  const paint = () => document.querySelector("meta[name=theme-color]").setAttribute("content", document.documentElement.dataset.theme === "light" ? "#EDF3FD" : "#0B1740");
  $("theme").addEventListener("click", () => { const t = document.documentElement.dataset.theme === "light" ? "navy" : "light"; document.documentElement.dataset.theme = t; try { localStorage.setItem("theme", t); } catch {} paint(); }); paint();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (Date.now() - got > 10 * 60000) { load(); follow(); } else if (W && live) { toNow(); details(); } } });
  setInterval(() => { if (document.hidden || !W) return; if (Date.now() - got > 30 * 60000) load(); if (live && !play) { goto(indexOf(Date.now())); show(); } stamp(); }, 60000);
  let wide = innerWidth; addEventListener("resize", () => { if (W && innerWidth !== wide) { wide = innerWidth; track(); goto(live ? indexOf(Date.now()) : at); show(); } });

  const saved = store.get("forecast"); if (saved && Date.now() - saved.at < 3 * DAY) { try { keep(saved.data, saved.at); use(H, homeGot); } catch { W = H = null; } }
  follow(); load().then(() => { if (!W || calm.matches || store.get("nudged")) return; store.set("nudged", 1); const now = indexOf(Date.now()); setTimeout(() => { if (live && !play) slide(now, now + 5, 700, () => slide(now + 5, now, 600, toNow, soft), soft); }, 900); });   // once: shows that the hours slide
})();
