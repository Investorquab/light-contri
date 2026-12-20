# Light Contri

**The shared meter's money pot.** Everyone in a building pays their share, and the moment the pot is full it buys the prepaid token itself and shows the token and units on every flat's phone. No caretaker holding cash, no "who never pay" fights.

**Live app:** https://light-contri.vercel.app · tap **Open a sample building**
**Track:** Fintech and payments · Built for **Zura Hack: Beta Edition** (7–20 Dec 2026) · #zurahack

| Home | Tonight's pot | Token on every phone | The record |
| --- | --- | --- | --- |
| ![Home](docs/screens/1-home.png) | ![Pot](docs/screens/2-pot.png) | ![Token](docs/screens/4-token.png) | ![Record](docs/screens/5-record.png) |

---

## Contents
- [The problem](#the-problem)
- [What Light Contri does](#what-light-contri-does)
- [Try it in 60 seconds](#try-it-in-60-seconds-judge-path)
- [How the money is split](#how-the-money-is-split)
- [How it works](#how-it-works)
- [What is real and what is simulated](#what-is-real-and-what-is-simulated)
- [Run it yourself](#run-it-yourself)
- [Tested](#tested)
- [Security and safety](#security-and-safety)
- [Honest limits](#honest-limits)
- [What's next](#whats-next)
- [Credits](#credits)

## The problem
In "face me, I face you" buildings, several flats share one prepaid meter. Someone has to collect cash, chase the flats that haven't paid, buy the token and pass it round. Since the Band A tariff rise, that has become a nightly fight:
- A 20-unit building pools about ₦2,000 a night; *"If the building wants to buy light, I have to pay my share, even if I didn't use electricity."* One building went months without light after a quarrel when units ran out. ([TechCabal](https://techcabal.com/2025/01/03/band-a-tarriffs/))
- Four flats tapped onto one tenant's meter: police, eviction threats. ([The Sun](https://thesun.ng/war-over-prepaid-meter/))
- In Delta, a landlord was stabbed to death in an argument over a ₦1,500 electricity bill. ([AllAfrica, Dec 2025](https://allafrica.com/stories/202512230598.html))

The fights are rarely about the money itself. They are about **who uses more, who hasn't paid, and who is holding the cash**. Light Contri answers all three on one screen that every flat can see.

## What Light Contri does
| Feature | Why it matters |
| --- | --- |
| **One building, one meter.** Pick the DisCo (all 10 supported) and type the prepaid meter number. It is checked with the DisCo through VTpass before the building is created. | No tokens bought for the wrong meter. |
| **A split the building agrees on:** equal, by rooms, or by heavy appliances (AC, freezer, fridge, water heater, pressing iron, electric cooker). | The flat with the AC pays more, by a rule everyone saw. |
| **Away? Excused.** Flats that travelled are left out of that night's pot. | Nobody pays for light they didn't use. |
| **Tonight's pot** fills like a battery, flat by flat, with each flat's share and who has paid. | No chasing; everyone can see. |
| **Cover a neighbour.** Pay for a flat that's short; it becomes an IOU, settled first in the next pot (they pay more, you pay less, the total still adds up). | The light doesn't wait for the last person. |
| **The pot buys the token.** When the last share lands, exactly one purchase is made, even if two people pay in the same second. The 20-digit token appears on every phone with Copy and Send on WhatsApp. | Nobody holds the cash; nobody hides the token. |
| **The record:** every token bought, what each flat paid in 30 days, open IOUs, and a **"Light don finish"** tap that becomes *days a token lasts* and *light per day*. | Evidence for the next argument. |
| **Rule changes are logged** with who changed it, when and why. Only the person who set up the building can change it. | No secret changes. |
| **One link for the building's WhatsApp group.** Each person opens it and taps their flat. No sign-up. | Works for the people who actually live there. |

## Try it in 60 seconds (judge path)
1. Open **https://light-contri.vercel.app** on your phone and tap **Open a sample building**. You get your own private copy of a six-flat building with three weeks of history.
2. Tap **Flat 5 · Aisha**. Tonight's pot is ₦4,546 of ₦6,000, split by heavy appliances: Chinedu (AC) pays ₦1,455, Aisha pays ₦727.
3. Tap **Pay my share · ₦727**. Aisha's cell in the battery fills.
4. Under **Cover a neighbour**, pick **Flat 6 · Bayo** and tap **Pay for them**. The pot is full and the token appears.
5. Open the same link on a second phone (or a private window) and pick another flat: **the same token is there**.
6. Scroll to **The record**: *Bayo owes Aisha ₦727*. Tap **Light don finish**, then **Start the next pot** → **Open pot**: Bayo's share includes the ₦727 he owes, and Aisha's is reduced by the same amount.
7. Tap **Split → Change** to switch the rule; the change is logged with your name and reason.

Move around with the **back arrow**, **Home**, and the **Tonight · Record · Split · History** bar.

| Cover a neighbour | How we split | Set up your building |
| --- | --- | --- |
| ![Cover](docs/screens/3-cover.png) | ![Split](docs/screens/6-split.png) | ![Setup](docs/screens/7-setup.png) |

## How the money is split
`shared/model.ts` holds the rules as pure, tested functions:
- **Weights.** Equal: every flat counts 1. Rooms: each flat counts its rooms. Appliances: each flat counts 1, plus AC +1, electric cooker +1, freezer +¾, water heater +¾, fridge +½, pressing iron +¼.
- **Whole naira that always add up.** Shares are rounded down and the leftover naira go to the flats with the largest fractions, so the shares sum exactly to the target.
- **IOUs first.** Opening a pot settles open IOUs oldest first: the debtor's share goes up and the creditor's goes down. If the credit is bigger than the creditor's share, the rest carries forward as a new IOU.
- **Example (the sample pot):** ₦6,000 split by appliances, total weight 8.25, so ₦727.27 per point. Chinedu (AC, 2) pays ₦1,455; Mama Tobi (freezer, 1.75) ₦1,273; Sarah (fridge, 1.5) ₦1,091; Matthew, Aisha and Bayo ₦727 each. Total: ₦6,000.

## How it works
```mermaid
flowchart LR
  P[Flat phones] -- pay share or cover a neighbour --> A[/api on Vercel Functions/]
  A -- compare-and-set --> R[(Upstash Redis)]
  A -- pot full: one request claims the purchase --> V[VTpass: verify meter + buy token]
  A -. with key .-> S[Paystack test checkout]
  V -- 20-digit token + units --> A
  A -- every 3 s --> P
```
- **Front end:** React 19 + Vite + TypeScript. Mobile first, refreshes every 3 s, vibrates when the token arrives.
- **API:** `server/api.ts`, one handler shared by the Vercel function (`api/handler.ts`) and a plain Node server (`server/node.ts`).
- **Concurrency:** every write is read → change → write with a version check (compare-and-set: a Lua script on Redis, a lock on disk). When the pot is full, a request must win the switch from `open` to `buying` before it may call VTpass, so **two last payments in the same second buy one token**.
- **VTpass** (`server/vtpass.ts`): `merchant-verify` checks the meter; `pay` buys a prepaid token. Request IDs start with the Lagos date and time, as VTpass requires. Token parsing handles the different reply shapes (`token`, `Token`, `mainToken`, `purchased_code`).
- **Paystack** (`server/paystack.ts`): `transaction/initialize` in test mode, and a callback that **verifies the payment with Paystack and checks the amount equals the share** before marking it paid.
- **Storage:** Upstash Redis on Vercel, a JSON folder on a VPS (`DATA_DIR`), or memory for tests.

```
api/handler.ts        Vercel function (vercel.json rewrites /api/* here)
server/api.ts         routes, compare-and-set updates, the one-purchase claim
server/vtpass.ts      meter check + token purchase
server/paystack.ts    test checkout + verification
server/store.ts       Redis / file / memory stores
server/demo.ts        the sample building
shared/model.ts       split, IOUs, burn rate
src/                  React screens: Landing, Setup, Building, TokenCard
```

## What is real and what is simulated
| Part | On the live app | Notes |
| --- | --- | --- |
| Meter check | **Real**: VTpass sandbox | Test meter `1111111111111` returns "TESTMETER1, ABULE EGBA BU ABULE". |
| Storage | **Real**: Upstash Redis | Buildings persist; every phone sees the same pot. |
| Token purchase | **Simulated**, labelled **SIMULATED** | Our VTpass sandbox account answers `PRODUCT IS NOT WHITELISTED ON YOUR ACCOUNT` to `pay` for every DisCo. The sample building then falls back to a simulated token; a real building shows the error and **Try buying again**. Units use ₦209.5/kWh (NERC Band A). |
| Payments | **Simulated** | Set `PAYSTACK_SECRET_KEY` (`sk_test_…`) to send each share through Paystack test checkout. The sample building always simulates. |

The screen always shows which mode it is in (the tags under the building name), so nobody mistakes a demo for real money.

## Run it yourself
```bash
npm ci
npm test
npm run build && npm start      # http://localhost:8787
```
`npm run dev` runs Vite and the API together. Copy `.env.example` to `.env` (VPS) or add the same names in Vercel → Settings → Environment Variables. With no keys, everything is simulated and the app says so.

| Variable | What |
| --- | --- |
| `VTPASS_API_KEY`, `VTPASS_SECRET_KEY` | VTpass sandbox keys (API Settings → generate public and secret key) |
| `VTPASS_BASE_URL` | Optional. Defaults to the VTpass sandbox |
| `PAYSTACK_SECRET_KEY` | Paystack test secret key (`sk_test_…`) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis (Vercel → Storage → Upstash for Redis adds these). `UPSTASH_REDIS_REST_URL` / `_TOKEN` also work |
| `DATA_DIR` | Folder for JSON storage on a VPS |
| `SIM_NAIRA_PER_KWH` | Rate for simulated units. Default 209.5 |
| `PORT` | Node server port. Default 8787 |

**Deploy on Vercel:** import the repo (framework Vite; the rest comes from `vercel.json`), add Upstash Redis from the Storage tab, add the keys, redeploy.

## Tested
- **15 unit and API tests** (`npm test`, also run by GitHub Actions on every push): shares always add up to the target; IOUs settle and carry over; **two last payments at once buy exactly one token**; the admin key never leaves the server and is required to change the rule; input validation (bad meter, bad target, unknown flat, path tricks); VTpass request IDs in Lagos time; token parsing for different reply shapes.
- **On the live deploy** (Upstash Redis, VTpass sandbox keys): the real meter check returns the test meter's owner; a full pot on the sample building ends with a token, and it is still there after a reload.
- **End to end in headless Chromium** on a Pixel 7 viewport: sample building → pay → cover a neighbour → token appears → a second phone shows the same token → "Light don finish" → the next pot charges the IOU (Bayo ₦727 extra, Aisha ₦0). No console errors.

## Security and safety
- **No secrets in the browser.** VTpass and Paystack keys live only in server environment variables.
- **Admin key** for each building is random, stored on the server, compared in constant time, and never returned again after creation.
- **Paystack callback** verifies the transaction with Paystack and checks the amount equals the share before marking it paid.
- **Inputs** are cleaned and bounded (2–40 flats, targets ₦500–₦500,000, IDs by pattern).
- **Sample buildings** are separate copies per visitor, so one judge can't break another's demo.

## Honest limits
- **Test mode only.** No real money moves. Running this for real needs a Paystack business account, a VTpass live account and a licensed way to hold pooled funds.
- **Token purchase is simulated on the live app** until VTpass enables products on our sandbox account (see the table above).
- **No sign-in.** Anyone with a building's link can pick any flat. Payments record who paid, so misuse is visible; phone-number sign-in is the next step.
- **Polling, not push.** Phones refresh every 3 s.
- The split rule is a people decision. The app records what the building agreed; it can't make neighbours agree.

## What's next
- Phone-number sign-in, and an SMS when the pot opens or the token arrives.
- Live VTpass and Paystack, with pooled funds held by a licensed partner.
- Low-units reminders from the burn rate ("light will finish around Thursday").
- A landlord view across several buildings.

## Credits
- React, Vite, TypeScript, Vitest (MIT). VTpass and Paystack APIs (sandbox / test mode). Upstash Redis on Vercel.
- Built during Zura Hack (7–20 Dec 2026) by [Investorquab](https://github.com/Investorquab), with help from **Claude** (Anthropic's AI coding assistant) for code, tests and docs.

MIT licensed. See [LICENSE](LICENSE).
