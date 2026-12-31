import { build } from 'esbuild';
import { writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
const SITE = process.env.SITE || 'https://ner0oz.github.io/between-prayers/';
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, target: 'es2021', charset: 'utf8', outfile: 'docs/app.js', legalComments: 'none' });

const DESC = 'Pick a meeting time across cities that avoids everyone’s prayer times.';
const track = `
      <div id="track" role="slider" tabindex="0">
        <p class="label" id="sharedLabel"></p>
        <div class="band shared" id="shared"></div>
        <div id="axis" aria-hidden="true"></div>
      </div>
      <div id="rows"></div>`;
const head = (base, extra) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Between Prayers</title>
${extra}<link rel="icon" href="${base}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}style.css">
</head>`;

const social = `<meta name="description" content="${DESC}">
<link rel="canonical" href="${SITE}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}">
<meta property="og:title" content="Between Prayers">
<meta property="og:description" content="${DESC}">
<meta property="og:image" content="${SITE}card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="player">
<meta name="twitter:title" content="Between Prayers">
<meta name="twitter:description" content="${DESC}">
<meta name="twitter:image" content="${SITE}card-square.png">
<meta name="twitter:player" content="${SITE}embed/">
<meta name="twitter:player:width" content="480">
<meta name="twitter:player:height" content="480">
`;
writeFileSync('docs/index.html', `${head('', social)}
<body>
<header><span class="brand" data-t="name">Between Prayers</span><button id="lang" type="button" data-t="other">العربية</button></header>
<main>
  <h1 id="verdict" aria-live="polite">Find a meeting time between prayers</h1>
  <p id="sub">${DESC}</p>
  <section class="panel">${track}
    <p class="legend" data-t="legend"></p>
    <p id="notes" role="status"></p>
    <div class="search">
      <label><span data-t="add">Add a city</span>
        <input id="add" type="text" role="combobox" aria-expanded="false" aria-controls="hits" aria-autocomplete="list" autocomplete="off" autocapitalize="words" spellcheck="false"></label>
      <ul id="hits" role="listbox" hidden></ul>
    </div>
  </section>
  <div class="picks"><span class="label" data-t="suggest"></span><div id="picks"></div></div>
  <div class="actions">
    <button id="share" class="main" type="button" data-t="share"></button>
    <button id="copy" type="button" data-t="copy"></button>
    <a id="gcal" class="btn" target="_blank" rel="noopener" data-t="gcal"></a>
  </div>
  <textarea id="fallback" readonly hidden></textarea>
  <div class="fields">
    <label><span data-t="date"></span><input id="date" type="date" required></label>
    <label><span data-t="length"></span><select id="len">${[15, 30, 45, 60, 90, 120].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label>
    <label><span data-t="keep"></span><select id="keep">${[15, 20, 30, 45, 60].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label>
  </div>
  <details class="more"><summary data-t="settings"></summary>
    <div class="fields" style="margin-top:0">
      <label><span data-t="method"></span><select id="method"></select></label>
      <label><span data-t="asr"></span><select id="asr"></select></label>
    </div>
  </details>
</main>
<footer><p data-t="note"></p></footer>
<script src="app.js"></script>
</body>
</html>
`);

const compact = (base, attrs, extra) => `${head(base, extra)}
<body data-compact data-site="${SITE}"${attrs}>
<header><span class="brand" data-t="name">Between Prayers</span><button id="lang" type="button" data-t="other">العربية</button></header>
<main>
  <h1 id="verdict" aria-live="polite">Find a meeting time between prayers</h1>
  <p id="sub">${DESC}</p>
  <section class="panel">${track}
    <p id="notes"></p>
  </section>
  <div id="picks"></div>
  <div class="actions"><button id="next" type="button" data-t="next"></button><a id="open" class="btn main" target="_blank" rel="noopener" data-t="open"></a></div>
</main>
<script src="${base}app.js"></script>
</body>
</html>
`;
mkdirSync('docs/embed', { recursive: true });
writeFileSync('docs/embed/index.html', compact('../', '', `<meta name="robots" content="noindex">\n<link rel="canonical" href="${SITE}">\n`));

// Browser extension: the same full page in a popup. It asks for no permissions.
rmSync('extension', { recursive: true, force: true }); mkdirSync('extension');
for (const f of ['app.js', 'style.css', 'icon.svg', 'fonts', 'icon-16.png', 'icon-48.png', 'icon-128.png']) { try { cpSync('docs/' + f, 'extension/' + f, { recursive: true }); } catch { console.log('missing', f); } }
const { readFileSync } = await import('node:fs');
writeFileSync('extension/popup.html', readFileSync('docs/index.html', 'utf8').replace(social, '').replace('<body>', `<body class="popup" data-site="${SITE}">`));
writeFileSync('extension/manifest.json', JSON.stringify({
  manifest_version: 3, name: 'Between Prayers: meeting time finder', short_name: 'Between Prayers', version: '1.0.0', description: DESC,
  action: { default_popup: 'popup.html', default_title: 'Between Prayers' },
  icons: { 16: 'icon-16.png', 48: 'icon-48.png', 128: 'icon-128.png' },
  browser_specific_settings: { gecko: { id: 'between-prayers@ner0oz.github.io', data_collection_permissions: { required: ['none'] } } },
}, null, 2));
