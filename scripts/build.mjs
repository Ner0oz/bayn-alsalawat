import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
const SITE = process.env.SITE || 'https://baynalsalawat.vercel.app/';
// Flags go inside app.js, so the page never asks a server for one country's flag.
const used = [...new Set(JSON.parse(readFileSync('src/cities.json', 'utf8')).cities.map(c => c[2]))].sort();
writeFileSync('src/flags.json', JSON.stringify(Object.fromEntries(used.map(c => [c, readFileSync(`node_modules/country-flag-icons/3x2/${c}.svg`, 'utf8')]))));
const bundle = (outfile, visits) => build({ entryPoints: ['src/app.js'], bundle: true, minify: true, target: 'es2021', charset: 'utf8', outfile, legalComments: 'none', define: { COUNT_VISITS: String(visits) } });
await bundle('docs/app.js', true);

const DESC = 'Pick a meeting time across cities that avoids everyone’s prayer times.';
const chev = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const len = `<section>
    <div class="bar"><h2 id="lenName" data-t="length">Meeting length in minutes</h2></div>
    <div id="len" role="group" aria-labelledby="lenName">${[15, 30, 45, 60, 90, 120].map(n => `<button class="slot" type="button" value="${n}">${n}</button>`).join('')}</div>
  </section>`;
const calendar = extra => `<section>
    <div class="bar"><h2 id="month"></h2><button id="prev" class="nav" type="button">${chev('M15 5l-7 7 7 7')}</button><button id="nextp" class="nav" type="button">${chev('M9 5l7 7-7 7')}</button></div>
    <div id="days"></div>
  </section>
  ${extra}
  <section>
    <div class="bar"><h2 id="slotsZone"></h2></div>
    <div id="slots"></div>
    <p id="notes" role="status"></p>
  </section>`;
const head = (base, extra) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#e3f3ec">
<title>Bayn Alsalawat</title>
${extra}<link rel="icon" href="${base}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}style.css">
</head>`;

const social = `<meta name="description" content="${DESC}">
<link rel="canonical" href="${SITE}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}">
<meta property="og:title" content="Bayn Alsalawat | Meetings around prayer times">
<meta property="og:description" content="${DESC}">
<meta property="og:image" content="${SITE}banner.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Bayn Alsalawat | Meetings around prayer times">
<meta name="twitter:description" content="${DESC}">
<meta name="twitter:image" content="${SITE}banner.png">
`;
writeFileSync('docs/index.html', `${head('', social)}
<body class="hills">
<header><span class="brand"><img src="icon.svg" alt="" width="28" height="28"><span data-t="name">Bayn Alsalawat</span></span><button id="lang" type="button" data-t="other">العربية</button></header>
<main>
  <h1 data-t="title">Plan your meeting around prayer times</h1>
  <section>
    <div id="cities"></div>
    <div class="search">
      <input id="add" type="text" role="combobox" aria-label="Add a city" aria-expanded="false" aria-controls="hits" aria-autocomplete="list" autocomplete="off" autocapitalize="words" spellcheck="false">
      <ul id="hits" role="listbox" hidden></ul>
    </div>
  </section>
  ${calendar(len)}
  <p id="verdict" class="sr" aria-live="polite"></p>
  <div class="meet">
    <input id="link" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="linkMsg">
    <p id="linkMsg" class="hint" role="status"></p>
    <p id="linkNew" class="hint"><span data-t="linkNew"></span> <a id="meet" target="_blank" rel="noopener">Google Meet</a><a href="https://zoom.us/meeting/schedule" target="_blank" rel="noopener">Zoom</a><a id="teams" target="_blank" rel="noopener">Teams</a></p>
  </div>
  <button id="send" class="btn main" type="button" data-t="invite"></button>
  <textarea id="fallback" readonly hidden></textarea>
  <div class="links"><button id="copy" class="text" type="button" data-t="copy"></button><a id="wa" class="text" target="_blank" rel="noopener" hidden>WhatsApp</a><button id="cal" class="text" type="button" aria-expanded="false" aria-controls="calMenu" data-t="cal"></button></div>
  <p id="picked" class="hint" role="status" data-t="picked" hidden></p>
  <div id="calMenu" hidden><a id="gcal" class="chip" target="_blank" rel="noopener">Google</a><a id="office" class="chip" target="_blank" rel="noopener">Outlook</a><a id="outlook" class="chip" target="_blank" rel="noopener">Outlook.com</a><button id="ics" class="chip" type="button" data-t="ics"></button></div>
  <details><summary data-t="settings"></summary>
    <div class="fields">
      <label><span data-t="date"></span><input id="date" type="date"></label>
      <label><span data-t="keep"></span><select id="keep">${[15, 20, 30, 45, 60].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label>
      <label><span data-t="method"></span><select id="method"></select></label>
      <label><span data-t="asr"></span><select id="asr"></select></label>
    </div>
    <button id="share" class="chip wide" type="button" data-t="share"></button>
    <button id="site" class="chip wide" type="button" data-t="site"></button>
    <p class="hint" data-t="note"></p>
  </details>
</main>
<script src="app.js"></script>
</body>
</html>
`);

const compact = (base, attrs, extra) => `${head(base, extra)}
<body data-compact data-site="${SITE}"${attrs}>
<header><span class="brand"><img src="${base}icon.svg" alt="" width="28" height="28"><span data-t="title">Plan your meeting around prayer times</span></span><button id="lang" type="button" data-t="other">العربية</button></header>
<main>
  <section><div id="cities"></div></section>
  ${calendar('')}
  <a id="open" class="btn main" target="_blank" rel="noopener" data-t="open"></a>
</main>
<script src="${base}app.js"></script>
</body>
</html>
`;
mkdirSync('docs/embed', { recursive: true });
writeFileSync('docs/embed/index.html', compact('../', '', `<meta name="robots" content="noindex">\n<link rel="canonical" href="${SITE}">\n`));

// The box other websites add with one line: widget.js puts widget/ in a frame.
mkdirSync('docs/widget', { recursive: true });
const deeper = html => html.replace(/(href|src)="(icon\.svg|style\.css|app\.js)"/g, '$1="../$2"');
writeFileSync('docs/widget/index.html', deeper(readFileSync('docs/index.html', 'utf8')).replace(social, '<meta name="robots" content="noindex">\n').replace('<body class="hills">', `<body class="widget" data-widget data-site="${SITE}">`));

// The Arabic page: the same page, but its link preview is in Arabic.
mkdirSync('docs/ar/embed', { recursive: true });
const socialAr = social.replaceAll('Bayn Alsalawat | Meetings around prayer times', 'بين الصلوات | اجتماعات بعيدة عن أوقات الصلاة').replaceAll(DESC, 'اختر موعدًا يناسب كل المدن بعيدًا عن أوقات صلاة الجميع.')
  .replaceAll('banner.png', 'banner-ar.png').replaceAll(`"${SITE}"`, `"${SITE}ar/"`);
writeFileSync('docs/ar/index.html', deeper(readFileSync('docs/index.html', 'utf8')).replace(social, socialAr).replace('<html lang="en">', '<html lang="ar" dir="rtl">').replace('<title>Bayn Alsalawat', '<title>بين الصلوات').replace('<body class="hills">', '<body class="hills" data-lang="ar">'));
writeFileSync('docs/ar/embed/index.html', compact('../../', ' data-lang="ar"', '<meta name="robots" content="noindex">\n'));
await build({ entryPoints: ['src/widget.js'], minify: true, target: 'es2019', outfile: 'docs/widget.js' });

// Browser extension: the same full page in a popup. It asks for no permissions.
rmSync('extension', { recursive: true, force: true }); mkdirSync('extension');
await bundle('extension/app.js', false);
for (const f of ['style.css', 'icon.svg', 'hills.svg', 'fonts', 'icon-16.png', 'icon-48.png', 'icon-128.png', 'licenses.txt']) { try { cpSync('docs/' + f, 'extension/' + f, { recursive: true }); } catch { console.log('missing', f); } }
writeFileSync('extension/popup.html', readFileSync('docs/index.html', 'utf8').replace(social, '').replace('<body class="hills">', `<body class="popup hills" data-site="${SITE}">`));
// The stores show the name and description in the reader's language.
const words = { en: ['Bayn Alsalawat: plan meetings around prayer times', 'Bayn Alsalawat', DESC], ar: ['بين الصلوات: حدّد موعد اجتماعك وتجنّب أوقات الصلاة', 'بين الصلوات', 'اختر موعد اجتماع يناسب كل المدن بعيدًا عن أوقات صلاة الجميع.'] };
for (const [l, [name, short, about]] of Object.entries(words)) {
  mkdirSync('extension/_locales/' + l, { recursive: true });
  writeFileSync(`extension/_locales/${l}/messages.json`, JSON.stringify({ name: { message: name }, short: { message: short }, about: { message: about } }, null, 2));
}
writeFileSync('extension/manifest.json', JSON.stringify({
  manifest_version: 3, name: '__MSG_name__', version: '1.0.0', description: '__MSG_about__', default_locale: 'en',
  action: { default_popup: 'popup.html', default_title: '__MSG_short__' },
  icons: { 16: 'icon-16.png', 48: 'icon-48.png', 128: 'icon-128.png' },
  browser_specific_settings: { gecko: { id: 'bayn-alsalawat@ner0oz.github.io', data_collection_permissions: { required: ['none'] } } },
}, null, 2));

// A new address for each new version, so browsers never mix a new page with old saved files.
const stamp = f => createHash('sha256').update(readFileSync('docs/' + f)).digest('hex').slice(0, 8);
const [js, css] = [stamp('app.js'), stamp('style.css')];
for (const p of ['', 'ar/', 'embed/', 'ar/embed/', 'widget/']) {
  const f = `docs/${p}index.html`;
  writeFileSync(f, readFileSync(f, 'utf8').replace('app.js"', `app.js?v=${js}"`).replace('style.css"', `style.css?v=${css}"`));
}
