# TikTok Creative Center Trends

> Automatically scrape trending hashtags from **TikTok Creative Center** across multiple regions every day via GitHub Actions.
>
> **This repository contains code only — no scraped data is ever committed, and CI publishes no artifacts either.** Results stay on the machine that runs the scraper (see [Output](#output)).

No API key · No login · No server. Scraping runs on GitHub Actions runners, so you do not need a browser installed locally.

---

## Why this exists

TikTok does not publish a public "trends API". Creative Center (`ads.tiktok.com`) is the most authoritative free source, but:

1. **The hashtag chart is rendered client-side**, not served as a JSON endpoint — the undocumented `/creative_radar_api/*` routes answer `40101 no permission`
2. **Anonymous free access returns only the Top 3 per region** — clicking "View more" prompts a TikTok for Business login

So the approach is to **open the page in a real browser and read the table it renders**, which is what a human visitor sees. Running it on GitHub Actions means you do not have to keep a local Chrome instance around.

---

## Output

There is no artifact step. The workflow writes JSON into the runner's workspace
only, and the data is discarded together with the runner. Nothing is published:
no commit, no artifact, nothing downloadable from Actions.

To get the numbers, run the scraper locally (see [Usage](#usage)) and read
`data/trends-p7.json`.

```jsonc
// trends-p7.json  (period = 7 days)
{ "generatedAt": "...", "period": 7, "regions": [...], "data": { ... } }
```

**Nothing is published from CI.** This is deliberate: scraping the platform for
your own analysis is one thing, republishing a mirror of its data from a public
repository is another. Keeping the repo code-only — and keeping CI output off
artifact storage — keeps the distribution surface at zero. Run
`node scripts/scrape.mjs` locally when you need the numbers.

JSON structure:

```json
{
  "generatedAt": "2026-12-04T04:02:11.000Z",
  "source": "TikTok Creative Center (ads.tiktok.com)",
  "period": 7,
  "regions": ["US", "GB", "BR", "JP", "DE", "MX"],
  "totalItems": 18,
  "data": {
    "US": {
      "region": "US",
      "country": "United States",
      "period": 7,
      "valid": true,
      "items": [
        {
          "rank": 1,
          "hashtag": "#happythanksgiving",
          "category": "News & Entertainment",
          "posts": "256.3K",
          "views": "362.5M"
        }
      ]
    }
  }
}
```

Field reference:

| Field | Meaning |
|---|---|
| `valid` | Whether the region code actually took effect. `false` means the code is invalid and the page silently fell back to the United States |
| `category` | Platform category (News & Entertainment / Games / Sports & Outdoor …); empty for some entries |
| `posts` / `views` | Raw strings (e.g. `256.3K`), not converted to numbers |

---

## Usage

### Local (recommended)

The scheduled workflow is **disabled by default** (`disabled_manually`). Run the
scraper yourself; all six regions take about a minute.

```bash
npm install            # playwright only; no browser download needed if Chrome is installed
PERIOD=7 REGIONS=US,GB,BR,JP,DE,MX node scripts/scrape.mjs
```

On a Linux machine without a display, prefix the command with `xvfb-run -a`. A
window is needed for a reason, not for show; see the first bullet below.

Requirements:

- Node 20+
- A local **Chrome or Edge**. `launchBrowser()` tries `channel: chrome`, then
  `msedge`, then a bundled Chromium. Using the system browser avoids the
  ~150 MB `playwright install` download entirely.
- **A display, so the browser runs with a window** (or `xvfb-run` on a headless
  Linux box). Playwright's headless builds advertise a `HeadlessChrome` product
  token in the user agent, and Creative Center answers that navigation with an
  HTTP error status — `net::ERR_HTTP_RESPONSE_CODE_FAILURE`, with the table
  never rendering. Measured on one machine minutes apart, the only variable
  being the window, headless failed and a visible window returned the rows.
  Setting `HEADLESS=1` opts back into headless mode and prints a warning; expect
  every region to fail.

Output lands in `data/trends-p7.json`, which is git-ignored.

If every region fails, the existing snapshot is left alone: the run writes
`data/FAILED-<date>-p7.json` with the diagnostics and exits non-zero, rather
than emptying a good file. Losing yesterday's table to a blocked run would
destroy the only record of what had been collected.

Then point the consumer at it:

```bash
export TIKTOK_CC_FILE=/path/to/data/trends-p7.json
```

### On GitHub Actions

The workflow still exists and can be re-enabled from the Actions tab
("Enable workflow"). If you do, each run scrapes and **discards its output** —
the job is a smoke test only. Nothing is uploaded or committed; run the scraper
locally to obtain the data.

---

## Supported regions

Any region available in Creative Center works. Verified:

`US` `GB` `BR` `JP` `DE` `MX` `ID` `PH` `FR` `ES` `IT` `KR` `VN` `TH` `CA` `AU` `TR` `SA` `AE`

> ⚠️ **`IN` (India) is not supported**: TikTok was banned in India in 2020, so Creative Center has no data for it. Passing `IN` **silently falls back to the United States**. The script validates the returned country name and marks such results `valid: false` before skipping them. Any code that is not in the known list is treated the same way — previously the check degraded to "a country name was present", so an unknown code was accepted and its rows filed under a market that never produced them.

---

## Known limitations

| Limitation | Description |
|---|---|
| Top 3 per region only | Hard limit for anonymous free access; more requires a TikTok for Business login |
| Hashtags only | Currently scrapes only the Hashtag chart; the `trends/video` and `trends/song` pages have a similar structure and could be added |
| Depends on page DOM | A Creative Center redesign will break parsing; `parseTrends()` will need updating |
| Needs a visible window | Headless builds are rejected by the page (see Usage); on servers this means `xvfb-run` |
| Actions minutes | Actions are free and unmetered for public repositories |

---

## Directory structure

```
.
├── .github/workflows/scrape.yml   # Scheduled job definition
├── scripts/scrape.mjs             # Scraping and parsing logic
├── data/                          # Output (git-ignored, never committed)
├── package.json
├── LICENSE
├── NOTICE.md
└── README.md
```

---

## License

The scripts in this repository are released under the **MIT License** (see
[LICENSE](LICENSE)). That license covers the code only — it does not grant any
rights to data collected from TikTok. See [NOTICE.md](NOTICE.md) for the split
between the code licence and the data.

## Legal notice and attribution

**What this repository contains.** Only the publicly displayed ranking figures
from TikTok Creative Center's anonymous, no-login pages: hashtag names, post
counts, view counts and category labels. No videos, audio, images or user
profiles are stored.

**How it behaves.** It opens Creative Center in an ordinary browser, in a real
window, with that browser's own user agent — no override is set anywhere in the
code — and reads the ranking table that any visitor without an account can
already see. It does not sign in, does not use private or undocumented APIs,
does not defeat authentication, paywalls, rate limits or technical protection
measures, and does not present itself as a different client. It performs one
page load per region per day, well below any plausible abuse threshold. Where a
browser sandbox flag appears in the code (`--no-sandbox`), it exists because
GitHub's own CI containers cannot start the sandbox — it changes nothing about
what leaves the machine.

**Terms of service.** TikTok's Terms of Service restrict automated collection
of their content. This project is provided **for personal research and
educational use**. If you deploy it, you are responsible for assessing whether
your use complies with the applicable terms in your jurisdiction. Do not use it
for commercial redistribution of the data, and do not use the data to train
machine-learning models.

**Data ownership.** All scraped data remains the property of TikTok and its
respective rights holders. Nothing here is claimed as original work. Numbers on
these charts are facts, but the charts themselves and the platform are not ours.

**No warranty, no affiliation.** This project is not affiliated with, endorsed
by, or sponsored by TikTok, ByteDance or any of their subsidiaries. It is
provided "as is", with no guarantee of accuracy or continued availability, and
may stop working whenever Creative Center changes its page structure.

**Takedown.** If you are a rights holder and believe this repository exceeds
fair use, open an issue and it will be addressed promptly.

See also: [TikTok Terms of Service](https://www.tiktok.com/legal/terms-of-service)
and [TikTok Privacy Policy](https://www.tiktok.com/legal/privacy-policy).
