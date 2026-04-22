// ElectriVe NZ — scraper
// Pulls the NZ EV lineup from Drive Electric NZ and writes cars.js.
//
// Usage:
//   node scrape.js            # full run (~2 min, ~260 HTTP requests)
//   node scrape.js --limit=5  # fetch only first 5 for quick smoke test
//   node scrape.js --dry-run  # don't write cars.js, just print summary
//
// Data source: https://driveelectric.org.nz/
// robots.txt for this site is fully permissive as of the last check.
// Rate-limited to 5 concurrent requests + 250ms jitter to be a good citizen.

const fs = require('fs/promises');
const path = require('path');
const cheerio = require('cheerio');

const SITEMAP = 'https://driveelectric.org.nz/vehicle-sitemap.xml';
const UA = 'ElectriVeNZ-scraper/1.0 (+https://driveelectric.org.nz)';
const CONCURRENCY = 5;
const JITTER_MS = 250;

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v = true] = a.replace(/^--/, '').split('=');
  return [k, v];
}));
const LIMIT = args.limit ? Number(args.limit) : Infinity;
const DRY_RUN = !!args['dry-run'];

// ---------- HTTP ----------
async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function pool(items, fn, concurrency) {
  const results = new Array(items.length);
  let idx = 0, done = 0;
  const workers = Array(Math.min(concurrency, items.length)).fill(0).map(async () => {
    while (idx < items.length) {
      const i = idx++;
      try {
        results[i] = await fn(items[i], i);
      } catch (e) {
        results[i] = { error: e.message };
      }
      done++;
      if (done % 10 === 0 || done === items.length) {
        process.stderr.write(`  ${done}/${items.length}\n`);
      }
      await new Promise(r => setTimeout(r, JITTER_MS));
    }
  });
  await Promise.all(workers);
  return results;
}

// ---------- Sitemap ----------
async function getVehicleUrls() {
  const xml = await fetchText(SITEMAP);
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  // Filter to /vehicle/<slug>/ — drop the bare /vehicle/ index
  return urls.filter(u => /\/vehicle\/[^/]+\/?$/.test(u) && !u.endsWith('/vehicle/'));
}

// ---------- Parse ----------
function extractFields(html) {
  const $ = cheerio.load(html);

  // Name + hero image
  const ogTitle = $('meta[property="og:title"]').attr('content') || '';
  const name = ogTitle.replace(/\s*-\s*Drive Electric\s*$/, '').trim();
  const heroImage = $('meta[property="og:image"]').attr('content') || '';

  // Walk H2 labels + inline-wrap values in DOM order via a single combined selector
  const events = [];
  $('h2.elementor-heading-title, .jet-listing-dynamic-field__inline-wrap').each((i, el) => {
    const tag = el.tagName && el.tagName.toLowerCase();
    if (tag === 'h2') {
      events.push({ type: 'H', value: $(el).text().trim() });
    } else {
      events.push({ type: 'V', value: $(el).text().replace(/\s+/g, ' ').trim() });
    }
  });
  // Drop the h2 that equals the vehicle name — it's a title, not a field label
  for (let i = 0; i < events.length; i++) {
    if (events[i].type === 'H' && events[i].value === name) {
      events.splice(i, 1);
      break;
    }
  }

  // Prelude: unlabelled V values that appear before the first H
  const firstH = events.findIndex(e => e.type === 'H');
  const prelude = firstH === -1 ? events : events.slice(0, firstH);
  const preludeValues = prelude.filter(e => e.type === 'V').map(e => e.value);
  // Expected: [powertrain, condition, sizeClass, "Price $X"]
  const powertrain = preludeValues[0] || '';
  const condition = preludeValues[1] || '';
  const priceLine = preludeValues.find(v => /Price/i.test(v)) || '';
  const priceMatch = priceLine.match(/\$?([0-9,]+)/);
  const priceNZD = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : null;

  // Pair H → next V, but only if that V is before the next H
  const labeled = {};
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.type !== 'H') continue;
    const label = e.value;
    // Next V before next H
    for (let j = i + 1; j < events.length; j++) {
      if (events[j].type === 'H') break;
      if (events[j].type === 'V') {
        labeled[label] = events[j].value;
        break;
      }
    }
  }

  return { name, heroImage, powertrain, condition, priceNZD, fields: labeled };
}

// ---------- Normalize ----------
function parseNum(s, unit) {
  if (!s) return null;
  // Strip commas, find first number
  const m = s.replace(/,/g, '').match(/[0-9]+(\.[0-9]+)?/);
  return m ? Number(m[0]) : null;
}

function normalizeDrivetrain(s) {
  if (!s) return null;
  const t = s.toLowerCase();
  if (t.includes('all wheel') || t.includes('4wd') || t.includes('awd')) return 'AWD';
  if (t.includes('front wheel') || t.includes('fwd')) return 'FWD';
  if (t.includes('rear wheel') || t.includes('rwd')) return 'RWD';
  return s;
}

function normalizeBody(s) {
  if (!s) return null;
  const t = s.toLowerCase();
  if (t.includes('suv') || t.includes('crossover')) return 'SUV';
  if (t.includes('hatch')) return 'Hatchback';
  if (t.includes('sedan') || t.includes('saloon')) return 'Sedan';
  if (t.includes('wagon') || t.includes('estate')) return 'Wagon';
  if (t.includes('coupe')) return 'Coupe';
  if (t.includes('convertible') || t.includes('roadster') || t.includes('cabrio')) return 'Convertible';
  if (t.includes('van') || t.includes('mpv') || t.includes('people mover')) return 'Van';
  if (t.includes('ute') || t.includes('pick')) return 'Ute';
  return s;
}

// Known multi-word brands for splitting name → brand / model
const MULTI_WORD_BRANDS = ['Mercedes-Benz', 'Alfa Romeo', 'Land Rover', 'Rolls-Royce', 'Aston Martin'];

function splitBrandModel(name) {
  for (const b of MULTI_WORD_BRANDS) {
    if (name.toLowerCase().startsWith(b.toLowerCase())) {
      return { brand: b, model: name.slice(b.length).trim() };
    }
  }
  const [brand, ...rest] = name.split(/\s+/);
  return { brand, model: rest.join(' ') };
}

function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

// Trim/variant words that follow a core model name. Stripped from the tail
// so "BYD Atto 3 Extended Range" → "BYD Atto 3" (which matches Wikipedia).
const VARIANT_WORDS = new Set([
  'Essential', 'Premium', 'Standard', 'Long', 'Extended', 'Short', 'Range',
  'Dynamic', 'Excite', 'Essence', 'Performance', 'Platinum', 'Design',
  'Luxury', 'Touring', 'Sport', 'F',
  'Dual', 'Single', 'Motor',
  'Air', 'Light', 'Pro', 'Plus',
  'XPower', 'GT', 'GT-Line', 'Line', 'S',
  'AWD', 'RWD', 'FWD', 'xDrive', 'quattro', '4MATIC',
  'M60', 'eDrive', 'eDrive35', 'eDrive40', 'eDrive50',
  'V2', 'VZ', 'GTX', 'GTI',
  'Cross', 'Country',
]);

function collapseModel(model) {
  const words = model.split(/\s+/);
  while (words.length > 1) {
    const last = words[words.length - 1];
    // Strip trailing variant words
    if (VARIANT_WORDS.has(last)) { words.pop(); continue; }
    // Strip 2- or 3-digit numeric suffixes (usually battery size or trim number)
    if (/^\d{2,3}$/.test(last)) { words.pop(); continue; }
    // Strip "+" suffixes like "Pro+"
    if (/\+$/.test(last) && VARIANT_WORDS.has(last.replace('+', ''))) { words.pop(); continue; }
    break;
  }
  return words.join(' ');
}

function wikiTitleFor(brand, model) {
  const core = collapseModel(model);
  return `${brand}_${core}`.replace(/\s+/g, '_');
}

// Estimate 10-80% charge time (minutes) from usable battery + DC rate.
// Real charge curves are non-linear; this is an optimistic-to-average estimate.
function estimateChargeMinutes(batteryKwh, dcFastKw) {
  if (!batteryKwh || !dcFastKw) return null;
  // 70% of battery at effective rate of ~70% of peak DC
  const effectiveKw = dcFastKw * 0.7;
  return Math.round((0.7 * batteryKwh) / effectiveKw * 60);
}

function toCarRecord(parsed, sourceUrl) {
  const { name, heroImage, powertrain, condition, priceNZD, fields } = parsed;
  if (powertrain !== 'BEV' && powertrain !== 'PHEV') return null; // skip anything unexpected
  if (condition && !/^new$/i.test(condition)) return null; // drop used listings
  if (!priceNZD) return null;
  let { brand, model } = splitBrandModel(name);
  // DriveElectric has one bad slug missing 'Audi' prefix; fix any orphaned Audi model
  if (brand === 'A6' || brand === 'Q4' || brand === 'Q6' || brand === 'Q8' || brand === 'e-tron') {
    model = `${brand} ${model}`.trim();
    brand = 'Audi';
  }

  const rangeKm = parseNum(fields['Range']);
  const batteryGross = parseNum(fields['Battery Capacity (Gross)']);
  const batteryUsable = parseNum(fields['Battery Capacity (Usable)']);
  const batteryKwh = batteryGross || batteryUsable;
  const dcFastChargeKw = parseNum(fields['DC Fast Charging']);
  const chargeMinutes = estimateChargeMinutes(batteryUsable || batteryGross, dcFastChargeKw);
  const acceleration = parseNum(fields['0–100 km/h']);
  const topSpeedKmh = parseNum(fields['Top Speed']);
  const powerKw = parseNum(fields['Total Power']);
  const seats = parseNum(fields['Seats']);

  // For BEV, range = total electric range. For PHEV, DriveElectric's "Range" = electric-only range.
  const electricRangeKm = rangeKm;

  return {
    id: slugify(brand + ' ' + model),
    brand,
    model,
    variant: '',
    powertrain,                      // 'BEV' | 'PHEV'
    priceNZD,
    rangeKm,                         // BEV: total range; PHEV: electric-only range
    electricRangeKm,                 // explicit mirror for PHEV/HEV comparison
    combinedRangeKm: null,           // petrol+electric; not published by DriveElectric
    fuelEconomyL100km: null,         // petrol consumption; not published by DriveElectric
    batteryKwh,
    acceleration,
    topSpeedKmh,
    powerKw,
    dcFastChargeKw,
    chargeMinutes,
    drivetrain: normalizeDrivetrain(fields['Drive']),
    bodyType: normalizeBody(fields['Body Type']),
    seats,
    wikiTitle: wikiTitleFor(brand, model),
    heroImage,
    tagline: '',
    sourceUrl,
  };
}

// ---------- Main ----------
async function main() {
  console.error(`Fetching sitemap ${SITEMAP}`);
  let urls = await getVehicleUrls();
  console.error(`Found ${urls.length} vehicle URLs`);
  if (LIMIT < urls.length) {
    urls = urls.slice(0, LIMIT);
    console.error(`Limited to first ${urls.length}`);
  }

  console.error(`Scraping ${urls.length} detail pages (concurrency=${CONCURRENCY})...`);
  const parsed = await pool(urls, async (url) => {
    const html = await fetchText(url);
    const p = extractFields(html);
    return { ...p, url };
  }, CONCURRENCY);

  // Convert to car records
  const cars = [];
  let skippedPowertrain = 0, skippedUsed = 0, skippedNoPrice = 0, skippedBadSpec = 0, errors = 0;
  for (const p of parsed) {
    if (p.error) { errors++; continue; }
    if (p.powertrain !== 'BEV' && p.powertrain !== 'PHEV') { skippedPowertrain++; continue; }
    if (p.condition && !/^new$/i.test(p.condition)) { skippedUsed++; continue; }
    if (!p.priceNZD) { skippedNoPrice++; continue; }
    const car = toCarRecord(p, p.url);
    if (!car) { skippedBadSpec++; continue; }
    // Essentials: BEV needs range + battery; PHEV needs range (electric) + battery
    if (!car.rangeKm || !car.batteryKwh) { skippedBadSpec++; continue; }
    cars.push(car);
  }

  // Merge hand-curated HEVs (not covered by DriveElectric)
  let hevCount = 0;
  try {
    const { HEV_CARS } = require('./hybrids_seed.js');
    for (const hev of HEV_CARS) cars.push(hev);
    hevCount = HEV_CARS.length;
  } catch (e) {
    console.error('  (hybrids_seed.js not found or empty — skipping HEV merge)');
  }

  // De-duplicate on id, keeping the cheapest price
  const byId = new Map();
  for (const c of cars) {
    if (!byId.has(c.id) || c.priceNZD < byId.get(c.id).priceNZD) byId.set(c.id, c);
  }
  const final = [...byId.values()].sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model));

  console.error('');
  const bevN = final.filter(c => c.powertrain === 'BEV').length;
  const phevN = final.filter(c => c.powertrain === 'PHEV').length;
  const hevN = final.filter(c => c.powertrain === 'HEV').length;
  console.error(`✓ kept ${final.length} electrified vehicles (BEV=${bevN} PHEV=${phevN} HEV=${hevN})`);
  console.error(`  DriveElectric: skipped used=${skippedUsed} no-price=${skippedNoPrice} bad-spec=${skippedBadSpec} other-powertrain=${skippedPowertrain} errors=${errors}`);
  console.error(`  HEV seed: ${hevCount} entries merged from hybrids_seed.js`);

  const lastVerified = new Date().toISOString().slice(0, 10);
  const header = `// ElectriVe NZ — Electrified Vehicle Database
// Auto-generated by scrape.js. BEV + PHEV data from Drive Electric NZ; HEV data
// from hand-curated hybrids_seed.js. Prices and specs are INDICATIVE NZD RRP —
// verify on manufacturer NZ sites before quoting.
// To regenerate: node scrape.js

const DATA_META = {
  lastVerified: "${lastVerified}",
  source: "Drive Electric NZ (BEV + PHEV) + hand-curated hybrids_seed.js (HEV)",
  currency: "NZD",
  note: "rangeKm is electric-only. Charging time is estimated. PHEV/HEV combined range and fuel economy may be null if unpublished."
};

const CARS = ${JSON.stringify(final, null, 2)};

if (typeof module !== 'undefined') {
  module.exports = { CARS, DATA_META };
}
`;

  if (DRY_RUN) {
    console.error('--dry-run: not writing cars.js. Sample:');
    console.error(JSON.stringify(final.slice(0, 2), null, 2));
  } else {
    const out = path.join(__dirname, 'cars.js');
    await fs.writeFile(out, header);
    console.error(`wrote ${out}`);
  }
}

main().catch(e => {
  console.error('FAILED:', e);
  process.exit(1);
});
