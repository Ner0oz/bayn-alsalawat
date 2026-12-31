# Bayn Alsalawat · بين الصلوات

**[Try it](https://baynalsalawat.vercel.app/)** · [بالعربية](https://baynalsalawat.vercel.app/ar/)

<img src="docs/icon.svg" width="80" alt="">

Pick a meeting time across cities that stays clear of everyone's prayer times.

Add up to 8 cities, and it looks at every quarter hour of the day, skips each city's prayers and work hours, and suggests the best times. Pick a day on the calendar and a time from the list, then share an invitation with everyone's local time and your meeting link.

- English and Arabic, with a right-to-left layout
- Handles time zones, clock changes, Friday prayer (one hour) and Ramadan iftar (one hour)
- Uses the usual calculation method for each country, which you can change
- No account. The website counts visits without cookies, never your cities or times. Everything is worked out on your device

## Versions

| Folder | What it is |
|---|---|
| `docs/` | The website |
| `docs/ar/` | The same website with an Arabic link preview |
| `docs/widget.js` | A box other websites can add with one line |
| `docs/embed/` | Small version for an iframe |
| `extension/` | Browser extension for Chrome, Edge and Firefox. It asks for no permissions |

To try the extension: open `chrome://extensions` (or `edge://extensions`), turn on Developer mode, choose **Load unpacked** and pick the `extension` folder.

## Add it to a website

```html
<script src="https://baynalsalawat.vercel.app/widget.js" data-cities="jeddah-sa"></script>
```

Optional: `data-lang="ar"`, `data-length="60"`, `data-visitor="no"` (do not add the visitor's own city) and `data-email="you@company.com"` (opens a ready email with the chosen time). The page also gets a `meeting:pick` event with the time.

## Build and test

```
npm install
npm run build
npm test
```

Set `SITE` when building if the website address changes.

## Limits

- Calculated prayer times can differ from a local mosque by a few minutes.
- Cities north of 65.5° are left out, because the sun may not rise or set there for weeks.
- Weekend days are set per country and may not match every workplace.

## Credits

[adhan-js](https://github.com/batoulapps/adhan-js) (MIT) for prayer times, [city-timezones](https://www.npmjs.com/package/city-timezones) (MIT) for cities, [Natural Earth](https://www.naturalearthdata.com/) (public domain) for Arabic city names, [country-flag-icons](https://gitlab.com/catamphetamine/country-flag-icons) (MIT) for flags, and the [Readex Pro](https://fonts.google.com/specimen/Readex+Pro) font (OFL).
