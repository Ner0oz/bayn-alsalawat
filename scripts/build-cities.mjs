// Turns the city-timezones dataset (MIT) into a small list the page can search offline.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const raw = require('city-timezones').cityMapping;

const RENAME = { 'SA|Ad Damman': 'Dammam', 'SA|Az Zahran': 'Dhahran', 'SA|At Taif': 'Taif', 'SA|Al Hufuf': 'Al Hofuf', 'SA|Medina': 'Madinah', 'SA|Yanbu al Bahr': 'Yanbu', 'SA|Al Jubayl': 'Jubail' };
// Places people will look for that the dataset leaves out.
const EXTRA = [
  ['Al Khobar', 'SA', '', 26.2794, 50.2083, 'Asia/Riyadh', 455000],
  ['Dearborn', 'US', 'Michigan', 42.3223, -83.1763, 'America/Detroit', 109000],
  ['Hebron', 'PS', '', 31.5326, 35.0998, 'Asia/Hebron', 215000],
  ['Sharjah', 'AE', '', 25.3463, 55.4209, 'Asia/Dubai', 1800000],
];
const ALIASES = {
  'makkah-sa': 'mecca', 'madinah-sa': 'medina', 'new-york-us': 'nyc', 'mumbai-in': 'bombay', 'kyiv-ua': 'kiev',
};
// Names from Natural Earth, made by import-names.mjs. The ones written here by hand win.
const NAMES = JSON.parse(readFileSync(new URL('../data/names.json', import.meta.url), 'utf8'));
const AR = {
  'dawmat-al-jandal-sa': 'دومة الجندل', 'hechi-cn': 'خهتشي', 'pec-rs': 'بيتش', 'arak-ir': 'أراك', 'jianmen-cn': 'جيانغمن', 'shiyan-cn': 'شييان', 'zhuozhou-cn': 'تشوتشو', 'bose-cn': 'بايسه', 'sakhon-nakhon-th': 'ساخون ناخون', 'el-mansura-eg': 'المنصورة', 'hatay-tr': 'أنطاكيا', 'pyongsan-kp': 'بيونغسان', 'oak-park-us': 'أوك بارك', 'college-station-us': 'كوليدج ستيشن', 'hungnam-kp': 'هونغنام',
  'jeddah-sa': 'جدة', 'riyadh-sa': 'الرياض', 'makkah-sa': 'مكة المكرمة', 'madinah-sa': 'المدينة المنورة', 'dammam-sa': 'الدمام', 'al-khobar-sa': 'الخبر', 'dhahran-sa': 'الظهران', 'taif-sa': 'الطائف', 'tabuk-sa': 'تبوك', 'abha-sa': 'أبها', 'hail-sa': 'حائل', 'najran-sa': 'نجران', 'jizan-sa': 'جازان', 'buraydah-sa': 'بريدة', 'yanbu-sa': 'ينبع', 'jubail-sa': 'الجبيل', 'al-hofuf-sa': 'الهفوف',
  'dubai-ae': 'دبي', 'abu-dhabi-ae': 'أبوظبي', 'sharjah-ae': 'الشارقة', 'doha-qa': 'الدوحة', 'manama-bh': 'المنامة', 'kuwait-kw': 'الكويت', 'muscat-om': 'مسقط', 'sanaa-ye': 'صنعاء', 'aden-ye': 'عدن',
  'cairo-eg': 'القاهرة', 'alexandria-eg': 'الإسكندرية', 'amman-jo': 'عمّان', 'beirut-lb': 'بيروت', 'damascus-sy': 'دمشق', 'aleppo-sy': 'حلب', 'baghdad-iq': 'بغداد', 'basra-iq': 'البصرة', 'jerusalem-il': 'القدس', 'gaza-ps': 'غزة', 'ramallah-ps': 'رام الله', 'nablus-ps': 'نابلس', 'hebron-ps': 'الخليل',
  'khartoum-sd': 'الخرطوم', 'tripoli-ly': 'طرابلس', 'tunis-tn': 'تونس', 'algiers-dz': 'الجزائر', 'casablanca-ma': 'الدار البيضاء', 'rabat-ma': 'الرباط', 'marrakesh-ma': 'مراكش', 'mogadishu-so': 'مقديشو', 'nouakchott-mr': 'نواكشوط',
  'istanbul-tr': 'إسطنبول', 'ankara-tr': 'أنقرة', 'tehran-ir': 'طهران', 'kabul-af': 'كابل', 'islamabad-pk': 'إسلام آباد', 'karachi-pk': 'كراتشي', 'lahore-pk': 'لاهور', 'dhaka-bd': 'دكا', 'new-delhi-in': 'نيودلهي', 'mumbai-in': 'مومباي', 'hyderabad-in': 'حيدر آباد',
  'kuala-lumpur-my': 'كوالالمبور', 'jakarta-id': 'جاكرتا', 'singapore-sg': 'سنغافورة', 'tokyo-jp': 'طوكيو', 'seoul-kr': 'سيول', 'beijing-cn': 'بكين', 'shanghai-cn': 'شنغهاي', 'sydney-au': 'سيدني', 'melbourne-au': 'ملبورن',
  'london-gb': 'لندن', 'birmingham-gb': 'برمنغهام', 'manchester-gb': 'مانشستر', 'paris-fr': 'باريس', 'berlin-de': 'برلين', 'munich-de': 'ميونخ', 'frankfurt-de': 'فرانكفورت', 'amsterdam-nl': 'أمستردام', 'brussels-be': 'بروكسل', 'madrid-es': 'مدريد', 'barcelona-es': 'برشلونة', 'rome-it': 'روما', 'vienna-at': 'فيينا', 'stockholm-se': 'ستوكهولم', 'oslo-no': 'أوسلو', 'copenhagen-dk': 'كوبنهاغن', 'moscow-ru': 'موسكو', 'sarajevo-ba': 'سراييفو', 'dublin-ie': 'دبلن', 'zurich-ch': 'زيورخ', 'geneva-ch': 'جنيف',
  'new-york-us': 'نيويورك', 'washington-d-c-us': 'واشنطن', 'chicago-us': 'شيكاغو', 'houston-us': 'هيوستن', 'dallas-us': 'دالاس', 'los-angeles-us': 'لوس أنجلوس', 'san-francisco-us': 'سان فرانسيسكو', 'seattle-us': 'سياتل', 'boston-us': 'بوسطن', 'detroit-us': 'ديترويت', 'dearborn-us': 'ديربورن', 'toronto-ca': 'تورنتو', 'montreal-ca': 'مونتريال', 'vancouver-ca': 'فانكوفر', 'ottawa-ca': 'أوتاوا',
  'sao-paulo-br': 'ساو باولو', 'mexico-city-mx': 'مكسيكو سيتي', 'lagos-ng': 'لاغوس', 'abuja-ng': 'أبوجا', 'kano-ng': 'كانو', 'nairobi-ke': 'نيروبي', 'cape-town-za': 'كيب تاون', 'johannesburg-za': 'جوهانسبرغ', 'dakar-sn': 'داكار', 'addis-ababa-et': 'أديس أبابا',
};
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

let rows = raw
  // North of 65.5 degrees the sun may not rise or set for weeks, so calculated times are not reliable.
  .filter(c => Math.abs(c.lat) < 65.5 && c.timezone && /^[A-Z]{2}$/.test(c.iso2) && (c.pop >= 50000 || c.iso2 === 'SA' || c.iso2 === 'PS'))
  .map(c => [RENAME[`${c.iso2}|${c.city_ascii}`] || c.city, c.iso2, c.province || '', c.lat, c.lng, c.timezone, Math.round(c.pop)]);
for (const e of EXTRA) if (!rows.some(r => r[1] === e[1] && slug(r[0]) === slug(e[0]))) rows.push(e);
rows.sort((a, b) => b[6] - a[6]);

const seen = {}, zones = [], out = [];
const count = {};
for (const r of rows) { const k = slug(r[0]) + '-' + r[1]; count[k] = (count[k] || 0) + 1; }
for (const [name, iso, prov, lat, lng, tz] of rows) {
  const base = `${slug(name)}-${iso.toLowerCase()}`;
  seen[base] = (seen[base] || 0) + 1;
  const id = seen[base] === 1 ? base : `${base}-${seen[base]}`;
  let z = zones.indexOf(tz); if (z < 0) z = zones.push(tz) - 1;
  const showProv = count[slug(name) + '-' + iso] > 1 || ['US', 'CA'].includes(iso);
  out.push([id, name, iso, showProv ? prov : '', +lat.toFixed(3), +lng.toFixed(3), z, AR[id] || NAMES[id]?.[0] || '', [ALIASES[id], NAMES[id]?.[1]].filter(Boolean).join(' | ')]);
}
const ids = new Set(out.map(o => o[0]));
const missing = Object.keys(AR).filter(k => !ids.has(k));
if (missing.length) console.log('Arabic names with no matching city:', missing.join(', '));
writeFileSync(new URL('../src/cities.json', import.meta.url), JSON.stringify({ zones, cities: out }));
console.log(out.length, 'cities');
