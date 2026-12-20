# Light Contri

**The shared meter's money pot.** Everyone in a building pays their share, and the moment the pot is full it buys the prepaid token itself and shows the token and the units to every flat. No caretaker holding cash, no "who never pay" fights.

Built for **Zura Hack: Beta Edition**, Fintech and payments track. #zurahack

**Live:** https://light-contri.vercel.app — tap "Try the sample building".

## The problem
In "face me, I face you" buildings, several flats share one prepaid meter. Someone has to collect cash, chase the flats that haven't paid, buy the token and pass it round. Since the Band A tariff rise, that has become a nightly fight:
- A 20-unit building pools about ₦2,000 a night; *"If the building wants to buy light, I have to pay my share, even if I didn't use electricity."* One building went months without light after a quarrel when units ran out. ([TechCabal](https://techcabal.com/2025/01/03/band-a-tarriffs/))
- Four flats tapped onto one tenant's meter: police, eviction threats. ([The Sun](https://thesun.ng/war-over-prepaid-meter/))
- In Delta, a landlord was stabbed to death in an argument over a ₦1,500 electricity bill. ([AllAfrica, Dec 2025](https://allafrica.com/stories/202512230598.html))

## What it does
- **One building, one meter.** Set the DisCo and the prepaid meter number. It is checked with the DisCo through VTpass.
- **A split the building agrees on:** equal, by rooms, or by the heavy appliances each flat has (AC, freezer…). Flats that are away are excused for that pot. Every change to the rule is logged with who made it and why.
- **Tonight's pot:** a target, each flat's share, and a battery that fills flat by flat so everyone sees who has paid.
- **Pay my share** (Paystack test mode), or **cover a neighbour**: that becomes an IOU, settled first in the next pot (they pay more, you pay less; it still adds up).
- **The pot buys the token.** When the last share is in, one purchase is made (even if two people pay in the same second) and the token appears on every phone, with Copy and Send on WhatsApp.
- **The record:** every token bought, what each flat paid in 30 days, open IOUs, and a "Light don finish" tap that turns into how long a token lasts and what light costs per day. That is the evidence when there's an argument.

## Try it
Open the app and tap **Open a sample building**. You get your own copy of a made-up six-flat building with three weeks of history. Pick Flat 5, pay your share, cover Flat 6, and the token appears. Open the same link on a second phone as another flat: it shows the same token.

## How it's built
- `shared/model.ts`: the rules (split, IOUs, burn rate). Pure functions with tests.
- `server/api.ts`: the API. Writes use a version check (compare-and-set) so concurrent payments can't overwrite each other, and only one request may buy the token.
- `server/vtpass.ts`: VTpass `merchant-verify` and `pay` for prepaid electricity ([docs](https://www.vtpass.com/documentation/?p=536)). Sandbox by default.
- `server/paystack.ts`: Paystack `transaction/initialize` and `verify` in test mode; the callback checks the amount against the share before marking it paid.
- Storage: Upstash Redis on Vercel, a JSON folder on a VPS (`DATA_DIR`), or memory.
- `api/handler.ts`: Vercel function. `server/node.ts`: the same API plus the app as a plain Node server.
- React + Vite front end. No sign-in: members pick their flat from the building's link.

## Run it
```bash
npm ci
npm test
npm run build && npm start      # http://localhost:8787
```
Copy `.env.example` to `.env` (VPS) or add the same names in Vercel. Without keys, payments and tokens are **simulated** and the app says so on screen.

| Variable | What |
| --- | --- |
| `VTPASS_API_KEY`, `VTPASS_SECRET_KEY` | VTpass sandbox keys. Test meter `1111111111111` (Ikeja Electric) |
| `PAYSTACK_SECRET_KEY` | Paystack test secret key (`sk_test_…`) |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis (Vercel Storage tab) |
| `DATA_DIR` | Folder for JSON storage on a VPS |

## Tested
- 15 unit and API tests: splits always add up; IOUs settle and carry over; two last payments at once buy one token; admin key never leaves the server; input validation; VTpass request IDs in Lagos time; token parsing for different reply shapes.
- On the live Vercel deploy (Upstash Redis storage, VTpass sandbox keys set): the real VTpass `merchant-verify` call returns the test meter's owner ("TESTMETER1, ABULE EGBA BU ABULE"); a full pot on the sample building ends with a token on every phone.
- End to end in headless Chromium on a phone viewport against the Node server: sample building → pay → cover a neighbour → token shown in under 0.1 s (simulated vend) → a second phone shows the same token → "Light don finish" → the next pot charges the IOU (Bayo ₦727 extra, Aisha ₦0).

## Honest limits
- **Test mode only.** No real money moves. Running this for real needs a Paystack business account, a VTpass live account and a licensed way to hold pooled funds.
- **Token purchase is simulated for now.** Meter verification is real (VTpass sandbox), but our sandbox account answers `PRODUCT IS NOT WHITELISTED ON YOUR ACCOUNT` for every DisCo's `pay` call. The sample building then falls back to a token marked **SIMULATED** (units at ₦209.5/kWh, NERC's Band A rate, set with `SIM_NAIRA_PER_KWH`); a real building shows the error and a Retry button. The `pay` code path is written to the VTpass docs and unit-tested against their reply shapes.
- **Payments are simulated** (no Paystack key set). With `PAYSTACK_SECRET_KEY` the app sends each share through Paystack test checkout.
- **No sign-in.** Anyone with a building's link can pick any flat. Payments record who paid, so misuse is visible; phone-number sign-in is the next step.
- The split rule is a people decision. The app records what the building agreed; it can't make neighbours agree.

## Credits
React, Vite, TypeScript, Vitest (MIT). VTpass and Paystack APIs (sandbox / test mode). Upstash Redis. Built with help from Claude (AI coding assistant).

## License
MIT
