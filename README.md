![make.fun](https://make.fun/badge/token-radar-01.svg)
[![rank](https://make.fun/badge/token-radar-01/bigmaster959-new/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/bigmaster959-new/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar

The best token launch radar: a ranked board of pre-token protocols by implied value, with a farm plan for each one. Built for the [token-radar-01 bounty](https://make.fun/bounty/token-radar-01) on make.fun.

## What it does

`main.ts` (Node 22, standard library only) reads the sealed DefiLlama snapshot at `/input/snapshot.json`, scores every pre-token protocol with the radar-2 model, and writes:

- `/output/board.json` — 200 ranked rows (40 watchlist + 160 early), each with an implied value and an 8-step farm plan.
- `/output/data.js` — the dashboard's dataset, embedded beside the page.
- `/output/dashboard/` — a static dark dashboard: Top 10 spotlight, search, category / chain / TVL filters, a per-protocol detail view, and a live-token view. No network requests.
- `/output/screenshots/` — three screenshots of the dashboard (board, detail, filtered).
- `/output/dossier.json` — the summary the judge reads, built with the kit's `vendor/makefun-board.ts`.

## The radar-2 model

Implied value is one function of the snapshot's own figures; no protocol name is special-cased:

```
implied = round(tvl_usd x 0.25
  x growth x momentum x maturity x category x chains x fresh)
```

- **Growth**: `1 + clamp(change_7d, -60, 120) / 100 x 0.5`
- **Momentum**: growth over 20% adds up to x1.20 more — a protocol whose TVL is compounding week over week is attracting the users an airdrop rewards.
- **Maturity**: `0.6 + min(age, 1095) / 1095 x 0.4` — age is the time since first listing, the best record of how long a protocol has run with no token.
- **Category**: Lending x1.30, Dexs x1.25, Bridge x1.20, Perpetuals x1.20, Liquid staking x1.15, Yield x1.10, RWA x1.10, others x1.00–1.05. Categories whose users historically received the largest distributions get the highest weight.
- **Chains**: `1 + 0.04` per extra chain, up to 5 extra — a protocol live on more chains reaches more users.
- **Fresh**: x1.10 when the protocol is under 180 days old — a young protocol with real TVL is earlier in its lifecycle, so the upside of being early is larger.

The dashboard's model panel states the formula, and its detail view recomputes each row from the same figures and checks the number against `board.json`.

## Farm plans

Every row carries 8 steps derived from its own record (category, chains, TVL, age): a fresh wallet, the category's main action, a second qualifying action, the same position on a second chain (or a second wallet), a weekly action, a hold window, claiming only from the protocol's own page, and a farm log. Each step states its cost and time.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22.18 or later. No dependencies beyond the standard library.

## Layout

```
main.ts            the program: reads the snapshot, writes the board and the dossier
lib/model.ts       the radar-2 model, the board builder and the farm plans
vendor/            make.fun's dossier library, byte for byte the scorer's own copy
dashboard/         the static page (index.html, app.css, app.js)
screenshots/       the three dashboard screenshots
```

## License

MIT. See [LICENSE](LICENSE).
