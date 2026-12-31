// THE FROST RULE. This is the same code as in the phone widget, so the page and the widget always agree.
// If the rule changes in one, copy it to the other.
const PLACE = { name: "Lincoln", lat: 40.81, lon: -96.7, zone: "America/Chicago" };
const HOME = 18, LEAVE = 5;   // parked from 6 pm, nobody leaves before 5 am

// Hour by hour: how cold the glass gets under the open sky, what settles on it (g per m2), and when that has melted.
const vapor = (t, ice) => 216.7 * 6.112 * Math.exp(ice ? 22.46 * t / (272.62 + t) : 17.62 * t / (243.12 + t)) / (273.15 + t);   // g of water per m3 of full air
const CAREFUL = { glass: 0.5, dew: 0.3 };   // a little colder and damper than forecast: scraping is worse than 1 cover too many
const glassNight = (h, from, hours, care = CAREFUL) => {
  let wet = 0, frost = 0, ice = 0, snow = 0; const out = [];
  for (let i = from; i < from + hours; i++) {
    const t = h.temperature_2m[i], v = h.wind_speed_10m[i], mm = h.precipitation[i] ?? 0, cm = h.snowfall[i] ?? 0; if (t == null || v == null) break;
    const loss = 6 + 0.55 * v, glass = t + (0.2 * (h.shortwave_radiation[i] ?? 0) - 32 * (1 - 0.8 * (h.cloud_cover[i] ?? 50) / 100)) / loss - care.glass;
    const rain = Math.max(0, mm - cm / 0.7) * 1000, icy = [56, 57, 66, 67].includes(h.weather_code[i]) || (t <= 0.5 && glass < 0);
    snow += cm * 1430; if (!mm && t <= 1 && (h.precipitation_probability?.[i] ?? 0) >= 40) snow += 100;
    if (rain && icy) ice += rain; else wet = Math.min(150, wet + rain);
    let dv = 3 * (3 + 0.55 * v) * (vapor(h.dew_point_2m[i] + care.dew) - vapor(glass, glass < 0));
    if (dv > 0) dv *= 0.6;   // frost and dew warm the glass as they form
    if (dv > 0) { if (glass < 0) frost += dv; else wet = Math.min(150, wet + dv); }
    else { const dry = x => { const y = Math.min(x, -dv); dv += y; return x - y; }; wet = dry(wet); frost = dry(frost); ice = dry(ice); snow = dry(snow); }
    if (glass < -0.2) { ice += wet; wet = 0; }
    if (glass > 0.2) { let melt = loss * glass * 10.8; const off = x => { const y = Math.min(x, melt); melt -= y; return x - y; }; frost = off(frost); ice = off(ice); snow = off(snow); }
    out.push({ on: snow >= 150 || ice >= 15 || frost + ice >= 8, snow, ice, frost });
  }
  return out;
};
const nightOf = (h, day, from) => {   // from: the index of 6 pm. gone: the hour (24 h) from which the glass is clear, 0 if it is clear all morning, 99 if the ice stays
  const g = glassNight(h, from, 21), first = 24 - HOME + LEAVE; if (g.length < 18) return null;
  let last = -1; for (let k = first; k < g.length; k++) if (g[k].on) last = k;
  const top = key => Math.max(...g.slice(first - 5).map(x => x[key])), why = top("snow") >= 150 ? "Snow" : top("ice") >= 15 ? "Ice" : "Frost";
  return { day, yes: last >= 0, why, low: Math.min(...h.temperature_2m.slice(from, from + 18).filter(t => t != null)), gone: last < 0 ? 0 : last >= 18 ? 99 : last + 1 - (24 - HOME), on: g.slice(0, 18).map(x => (x.on ? 1 : 0)), t: Array.from({ length: 7 }, (_, k) => h.temperature_2m[from + k * 3] ?? null) };
};

// Why a cold night still needs no covers: change one thing at a time and see which one keeps the frost away.
const whyNot = (h, day, from, night) => {
  if (!night || night.yes || night.low > 2) return "";
  const slice = key => h[key].slice(from, from + 21), base = {};
  for (const key of ["temperature_2m", "wind_speed_10m", "precipitation", "snowfall", "shortwave_radiation", "cloud_cover", "weather_code", "precipitation_probability", "dew_point_2m"]) base[key] = slice(key);
  const flips = change => !!nightOf({ ...base, ...change }, day, 0)?.yes;
  if (flips({ dew_point_2m: base.temperature_2m.map((t, i) => Math.max(base.dew_point_2m[i], t - 0.5)) })) return "Cold, but too dry for frost.";
  if (flips({ wind_speed_10m: base.wind_speed_10m.map(v => Math.min(v, 4)) })) return "Cold, but too windy for frost.";
  if (flips({ cloud_cover: base.cloud_cover.map(() => 0) })) return "Cold, but too cloudy for frost.";
  return "Too little frost to scrape.";
};
