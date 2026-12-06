# Notice

## Code licence vs. data

The source code in this repository is licensed under the MIT License — see
[LICENSE](LICENSE).

The MIT licence covers **the code only**. It does not grant any rights to data
collected from TikTok Creative Center. That data remains the property of TikTok
and its respective rights holders; what you may do with it is governed by
TikTok's terms and by applicable law, not by this licence.

This file exists because a licence file has to stay byte-identical to a
recognised template to be machine-detectable. Appending extra clauses to
`LICENSE` would make the repository show up as "unlicensed" even though the code
is MIT. Keeping the clarification here preserves both.

## What this repository contains

Only the publicly displayed ranking figures from TikTok Creative Center's
anonymous, no-login pages: hashtag names, post counts, view counts and category
labels. No videos, audio, images or user profiles are stored.

Scraped output is never published. It is **not committed** and **not uploaded as
a workflow artifact**; a CI run writes the JSON into the runner's workspace only,
and the data is discarded with the runner. Neither the repository nor GitHub
artifact storage holds scraped data — run the scraper locally to obtain it.

## How it behaves

It loads Creative Center in an ordinary browser, in a real window, with that
browser's own user agent — the code sets no override — and reads the ranking
table that any visitor without an account can already see. It does not sign in,
does not use private or undocumented APIs, does not defeat authentication,
paywalls, rate limits or technical protection measures, and does not present
itself as a different client.

The window is a functional requirement, not a disguise. Playwright's headless
builds append a `HeadlessChrome` token to the user agent and the page rejects
that navigation outright, so a headless run collects nothing. The two options
were therefore "run a real browser as itself" and "run a headless browser while
lying about what it is"; this project takes the first.

See the "Legal notice and attribution" section of [README.md](README.md) for the
full statement, including the terms-of-service caveat and the request-volume
argument.
