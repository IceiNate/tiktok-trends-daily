# TikTok Creative Center Trends

> Automatically scrape trending hashtags from **TikTok Creative Center** across multiple regions every day via GitHub Actions.
>
> **This repository contains code only — no scraped data is ever committed.** Results are published as short-lived workflow artifacts instead (see [Output](#output)).

No API key · No login · No server. Scraping runs on GitHub Actions runners, so you do not need a browser installed locally.

---

## Why this exists

TikTok does not publish a public "trends API". Creative Center (`ads.tiktok.com`) is the most authoritative free source, but:

1. **The data is injected via server-side rendering (SSR)**, not exposed through a public API — a plain HTTP request will not retrieve it, and `/creative_radar_api/*` returns `40101 no permission`
2. **Anonymous free access returns only the Top 3 per region** — clicking "View more" prompts a TikTok for Business login

So the only viable approach is to **render the page with a real browser and extract from the DOM**. Running it on GitHub Actions means you do not have to keep a local Chrome instance around.

---

## Output

The workflow writes JSON locally on the runner and uploads it as a build
artifact named `trends-<run_number>`, retained for 30 days:

**Actions → TikTok Creative Center Trends → (pick a run) → Artifacts → `trends-<N>`**

```jsonc
// trends-p7.json  (period = 7 days)
{ "generatedAt": "...", "period": 7, "regions": [...], "data": { ... } }
```

**Nothing is committed back to git.** This is deliberate: scraping the platform
for your own analysis is one thing, republishing a mirror of its data from a
public repository is another. Keeping the repo code-only keeps the distribution
surface at zero. Download the artifact when you need the numbers, or run
`node scripts/scrape.mjs` locally.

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

### Automatic (daily at 12:00 Asia/Shanghai)

The cron is already configured in `.github/workflows/scrape.yml`: `0 4 * * *` = **12:00 Asia/Shanghai**. Each run uploads an artifact; it does not commit.

On first use, go to the **Actions** page, select `TikTok Creative Center Trends`, and click **Run workflow** once to confirm it works.

### Manual

Actions → `TikTok Creative Center Trends` → **Run workflow**, with optional overrides:

| Input | Default | Description |
|---|---|---|
| `period` | `7` | Period in days; only `7` / `30` / `120` are supported |
| `regions` | `US,GB,BR,JP,DE,MX` | Region codes, comma-separated |

### Running locally

```bash
npm install
npx playwright install chromium
node scripts/scrape.mjs
```

Environment variables:

```bash
PERIOD=30 REGIONS=US,JP,KR node scripts/scrape.mjs
```

---

## Supported regions

Any region available in Creative Center works. Verified:

`US` `GB` `BR` `JP` `DE` `MX` `ID` `PH` `FR` `ES` `IT` `KR` `VN` `TH` `CA` `AU` `TR` `SA` `AE`

> ⚠️ **`IN` (India) is not supported**: TikTok was banned in India in 2020, so Creative Center has no data for it. Passing `IN` **silently falls back to the United States**. The script validates the returned country name and marks such results `valid: false` before skipping them.

---

## Known limitations

| Limitation | Description |
|---|---|
| Top 3 per region only | Hard limit for anonymous free access; more requires a TikTok for Business login |
| Hashtags only | Currently scrapes only the Hashtag chart; the `trends/video` and `trends/song` pages have a similar structure and could be added |
| Depends on page DOM | A Creative Center redesign will break parsing; `parseTrends()` will need updating |
| Actions minutes | Actions are free and unmetered for public repositories |

---

## Directory structure

```
.
├── .github/workflows/scrape.yml   # Scheduled job definition
├── scripts/scrape.mjs             # Scraping and parsing logic
├── data/                          # Output (committed automatically by the Action)
├── package.json
└── README.md
```

---

## License

The scripts in this repository are released under the **MIT License**.

## Legal notice and attribution

**What this repository contains.** Only publicly displayed ranking numbers from
TikTok Creative Center's anonymous, no-login pages: hashtag names, post counts,
view counts and category labels. No videos, audio, images or user profiles are
stored.

**What it does not do.** It does not bypass authentication, paywalls,
rate limits or technical protection measures. It does not use private APIs or
scrape logged-in accounts. It performs one request per region per day, which is
well below any plausible abuse threshold.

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
