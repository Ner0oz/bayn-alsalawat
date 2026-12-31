# Between Prayers

Pick a meeting time across cities that stays clear of everyone's prayer times.

Add up to 8 cities, and it looks at every quarter hour of the day, skips each city's prayers and work hours, and suggests the best times. Drag the marker to try others, then share a link or copy a message with everyone's local time.

- English and Arabic, with a right-to-left layout
- Handles time zones, clock changes, Friday prayer (one hour) and Ramadan iftar (one hour)
- Uses the usual calculation method for each country, which you can change
- No account and no tracking. Everything is worked out on your device

## Versions

| Folder | What it is |
|---|---|
| `docs/` | The website |
| `docs/embed/` | Compact version that can run inside a post on X |
| `extension/` | Browser extension for Chrome, Edge and Firefox. It asks for no permissions |

To try the extension: open `chrome://extensions` (or `edge://extensions`), turn on Developer mode, choose **Load unpacked** and pick the `extension` folder.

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

[adhan-js](https://github.com/batoulapps/adhan-js) (MIT) for prayer times, [city-timezones](https://www.npmjs.com/package/city-timezones) (MIT) for cities, and the [Readex Pro](https://fonts.google.com/specimen/Readex+Pro) font (OFL).
