# Lincoln weather

A weather page for Lincoln, Nebraska, with no ads: https://justinleongzh-dms.github.io/lincoln-weather/

It shows the weather now, hour by hour and for the week, and it answers one extra question: does a car parked outside need its windshield cover tonight?

## Files

| File | What it does |
|---|---|
| `index.html` | The page and its icons |
| `style.css` | Colours, sizes and layout. The colours are at the top |
| `app.js` | Gets the forecast and fills the page |
| `scene.js` | Draws the sky, the skyline and the ice on the car |
| `rule.js` | The frost rule: works out from the forecast when the glass gets icy |

Plain HTML, CSS and JavaScript. Nothing to install or build. To use it for another city, change `PLACE` in `rule.js`, the name in `index.html`, and the links at the bottom of the page.

## Where the weather comes from

- Forecast and air quality: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use)
- Alerts: [National Weather Service](https://www.weather.gov/)

The covers answer is an estimate from the forecast, not a measurement.