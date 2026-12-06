/**
 * TikTok Creative Center — multi-region trend scraper
 *
 * Source: https://ads.tiktok.com/creative/creativeCenter/trends/hashtag
 * Approach: load the public Creative Center page in a real browser (Playwright)
 *           and read the rendered DOM, exactly as a human visitor would. The
 *           hashtag chart is rendered client-side, so a headless browser is the
 *           only way to observe the table.
 *
 * Output: data/trends-<period>.json
 */
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const PERIOD = Number(process.env.PERIOD || 7);
// Note: IN (India) is invalid — TikTok was banned in India in 2020, so there is
// no data and the request silently falls back to US.
const REGIONS = (process.env.REGIONS || 'US,GB,BR,JP,DE,MX')
  .split(',')
  .map((s) => s.trim().toUpperCase())
  .filter(Boolean);

const REGION_NAMES = {
  US: 'United States', GB: 'United Kingdom', BR: 'Brazil', JP: 'Japan',
  DE: 'Germany', MX: 'Mexico', ID: 'Indonesia', PH: 'Philippines',
  FR: 'France', ES: 'Spain', IT: 'Italy', KR: 'South Korea',
  VN: 'Vietnam', TH: 'Thailand', CA: 'Canada', AU: 'Australia',
  TR: 'Turkey', SA: 'Saudi Arabia', AE: 'United Arab Emirates',
};

const BASE = 'https://ads.tiktok.com/creative/creativeCenter/trends/hashtag';

/** Parse hashtags from page text. Format: rank / #tag / category / number / Posts / number / Views */
function parseTrends(text) {
  const lines = String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const out = [];
  const seen = new Set();

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^#(\S+)$/);
    if (!m) continue;
    const hashtag = '#' + m[1];
    if (seen.has(hashtag)) continue;
    seen.add(hashtag);

    let category = '';
    let posts = '';
    let views = '';

    for (let j = i + 1; j < Math.min(i + 10, lines.length); j++) {
      const l = lines[j];
      if (/^#/.test(l)) break;
      if (/^(Posts|Views|Videos?|Trends?)$/i.test(l)) continue;

      if (/^[\d.,]+[KMB]?$/.test(l)) {
        const next = lines[j + 1] || '';
        if (/^Posts$/i.test(next) && !posts) posts = l;
        else if (/^Views$/i.test(next) && !views) views = l;
      } else if (
        !category &&
        /^[A-Za-z&\s/,-]{3,40}$/.test(l) &&
        !/^(See|View|Log|Sign|Action|Rank|Hashtag|Creator|analytics)/i.test(l)
      ) {
        category = l;
      }
    }

    out.push({ rank: out.length + 1, hashtag, category, posts, views });
  }

  return out;
}

function readCountry(page) {
  return page.evaluate(() => {
    const t = document.body ? document.body.innerText : '';
    const m = t.match(/trending now in\s*\n?\s*([^\n]{2,40})/i);
    return m ? m[1].trim() : '';
  });
}

function norm(s) {
  return String(s || '').toLowerCase().replace(/\bthe\b/g, '').trim();
}

/**
 * Prefer the system-installed Chrome (usually present on GitHub runners and locally)
 * to avoid `playwright install --with-deps`, which installs apt packages and can
 * take 10+ minutes or hang.
 *
 * The Chromium flags below are dictated by the CI container, not by a desire to
 * hide: GitHub's Ubuntu runners run as a non-root user without a usable user
 * namespace, so the browser's own sandbox cannot start (`--no-sandbox`), the
 * default /dev/shm is 64 MB (`--disable-dev-shm-usage`), and there is no GPU
 * (`--disable-gpu`). They have no effect on how requests reach TikTok.
 */
async function launchBrowser() {
  const args = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'];
  // Headless is NOT the default, and that is a functional requirement rather
  // than a preference. Playwright's headless builds report
  // "...Chrome/158.0.0.0 Safari/537.36" with a "HeadlessChrome" product token,
  // and Creative Center answers that navigation with an HTTP error status
  // (net::ERR_HTTP_RESPONSE_CODE_FAILURE). Measured on one machine, minutes
  // apart, the only variable being the browser binary and this flag: headless
  // failed, a real window returned the table. Running with a window is also the
  // honest option: the user agent is then the browser's genuine one, with no
  // override anywhere in this file.
  //
  // On a machine without a display (Linux CI), wrap the command in xvfb-run.
  const headless = process.env.HEADLESS === '1';
  const attempts = [
    ['system-chrome', { channel: 'chrome', args, headless }],
    ['system-msedge', { channel: 'msedge', args, headless }],
    ['bundled-chromium', { args, headless }],
  ];
  const errors = [];
  for (const [name, opts] of attempts) {
    try {
      const b = await chromium.launch(opts);
      console.log('Browser: ' + name + (headless ? ' (headless)' : ''));
      if (headless) {
        console.log(
          'WARNING: headless mode reports a "HeadlessChrome" user agent, which' +
            ' this page has been observed to reject. If every region fails, run' +
            ' with a window or under xvfb-run instead.'
        );
      }
      return b;
    } catch (e) {
      errors.push(name + ': ' + String(e.message).split('\n')[0].slice(0, 100));
    }
  }
  throw new Error(
    'No usable browser\n  ' +
      errors.join('\n  ') +
      '\n  On Linux without a display, run under xvfb-run (see README).'
  );
}

async function main() {
  const browser = await launchBrowser();
  // The user agent is deliberately left at the browser's own value. Creative
  // Center serves the same public table to every visitor, so there is nothing to
  // gain from presenting ourselves as a different browser, and pretending to be
  // one is exactly the kind of thing that makes a scraper look evasive.
  const ctx = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
  });
  const page = await ctx.newPage();

  const result = {};
  let okCount = 0;

  for (const region of REGIONS) {
    const url = `${BASE}?region=${region}&period=${PERIOD}`;
    process.stdout.write(`[${region}] `);

    let items = [];
    let country = '';

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });

      for (let attempt = 0; attempt < 10; attempt++) {
        await page.waitForTimeout(2500);
        country = await readCountry(page);
        const text = await page.evaluate(() => (document.body ? document.body.innerText : ''));
        items = parseTrends(text);
        if (items.length >= 3) break;
      }
    } catch (e) {
      console.log(`✗ Error: ${e.message.slice(0, 80)}`);
      result[region] = { region, period: PERIOD, valid: false, error: e.message, items: [] };
      continue;
    }

    // Verify the region code actually took effect. An unknown code is never
    // trusted: the page answers it by falling back to some other market, so the
    // rows belong to a region the caller did not ask for. This previously
    // accepted anything, because the check degraded to "did we see a country
    // name"; a request for ZZ returned US rows and they were filed under ZZ.
    const expect = REGION_NAMES[region];
    const valid = expect ? norm(country).includes(norm(expect)) : false;

    if (!valid) {
      const why = expect
        ? `Region invalid or fell back (${country || '?'}), skipping`
        : `Unknown region code, skipping (page reported ${country || '?'}; add it to REGION_NAMES if it is real)`;
      console.log(`⚠ ${why}`);
      result[region] = { region, period: PERIOD, country, valid: false, items: [] };
      continue;
    }

    console.log(`${items.length} items  [${country}]`);
    result[region] = {
      region,
      country,
      period: PERIOD,
      valid: true,
      items,
    };
    okCount += items.length;
  }

  await browser.close();

  const dataDir = join(ROOT, 'data');
  mkdirSync(dataDir, { recursive: true });
  const outFile = join(dataDir, `trends-p${PERIOD}.json`);

  // Keep a dated copy so changes can be compared over time
  const histDir = join(dataDir, 'history');
  mkdirSync(histDir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);

  const payload = {
    generatedAt: new Date().toISOString(),
    source: 'TikTok Creative Center (ads.tiktok.com)',
    note: 'Anonymous free access returns only the Top 3 per region; the table is read from the rendered page.',
    period: PERIOD,
    regions: REGIONS,
    totalItems: okCount,
    data: result,
  };

  const json = JSON.stringify(payload, null, 2);

  // Check the result BEFORE touching the snapshot. Writing first and testing
  // afterwards looks harmless and is not: a run where every region was blocked
  // would replace yesterday's good table with an empty one, so the failure
  // would destroy the only evidence of what had been collected. Observed while
  // testing this script — a rejected navigation silently emptied a good
  // six-region file.
  if (okCount === 0) {
    const failedFile = join(dataDir, `FAILED-${stamp}-p${PERIOD}.json`);
    writeFileSync(failedFile, json + '\n', 'utf8');
    console.error(
      `No data was retrieved for any region. Existing trends-p${PERIOD}.json ` +
        `left untouched; diagnostics written to ${failedFile}`
    );
    process.exit(1);
  }

  writeFileSync(outFile, json + '\n', 'utf8');
  writeFileSync(join(histDir, `${stamp}-p${PERIOD}.json`), json + '\n', 'utf8');

  console.log(`\nTotal ${okCount} items across ${Object.values(result).filter((r) => r.valid).length} valid regions`);
  console.log(`Written to ${outFile}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
