# Lincoln weather

A weather page for Lincoln, Nebraska, with no ads: https://justinleongzh-dms.github.io/lincoln-weather/

The pin at the top shows the weather where you are instead, and the house goes back to Lincoln. The page then opens with the place you are in. Your place is rounded to about 1 km, sent only to the two weather services, and never saved. The covers answer is always for the car in Lincoln.

It shows the weather now, hour by hour and for the week, and it answers one extra question: does a car parked outside need its windshield cover tonight?

## Files

| File | What it does |
|---|---|
| `index.html` | The page and its icons |
| `style.css` | Colours, sizes and layout. The colours are at the top |
| `app.js` | Gets the forecast and fills the page |
| `scene.js` | The picture: blends the photos by the forecast and adds rain, snow, fog, frost, the moon and the lights (WebGL) |
| `photo-*.webp` | One place in eight kinds of light and weather, the frosted glass, the covers, and two masks |
| `rule.js` | The frost rule: works out from the forecast when the glass gets icy |

Plain HTML, CSS and JavaScript. Nothing to install or build. To use it for another city, change `PLACE` in `rule.js`, the name in `index.html`, and the links at the bottom of the page.

## Where the weather comes from

- Forecast and air quality: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use)
- Alerts: [National Weather Service](https://www.weather.gov/)

The covers answer is an estimate from the forecast, not a measurement.

## The pictures

They are made with Google Gemini from real photos of a car and of the Nebraska State Capitol, so they are not photographs of one real moment. Capitol photo: [Nebraska State Capitol, July 2026](https://commons.wikimedia.org/wiki/File:Nebraska_State_Capitol,_July_2026.jpg) by Hurstbergn, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed (new light, weather and foreground).