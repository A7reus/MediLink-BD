# MediLink BD

**Connected pharmacies and emergency blood access for Bangladesh.**

Aethermind 2026 · National Innovation Challenge · Round 1 submission
Category: **Medical and Healthcare** · UN SDG **3, Target 3.8**

## Team JU_MergeConflict

- Twaha Rahman
- Anindya Saha
- Md. Muktadirul Haque Maruf
- Md. Kaif Ibn Zaman

## Links

| Item                           | Link                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| Interactive prototype (Figma)  | https://www.figma.com/proto/IIBuN9buLWRTCKatPywJUd/medilink?node-id=42-21803&t=ssLRceMInliNpQCS-1 |
| Lean Canvas / Pitch Deck (PDF) | `[Google Drive link]`                                                                             |
| Video pitch (YouTube)          | `[YouTube link]`                                                                                  |

## The problem

Local pharmacies are not connected and do not show what they have in stock, so patients, especially in rural and semi-urban areas, visit shop after shop to find the right medicine, strength and quantity. In an emergency, families look for blood donors by contacting people one at a time, with no verified, location-aware way to reach willing donors.

## The idea

MediLink BD is a shared discovery and coordination platform with three connected portals:

- **Patient portal** (with donor mode): search medicine, compare nearby pharmacies with full stock, reserve for pickup or order courier delivery, request blood, and respond to verified requests as a donor.
- **Pharmacy portal**: a free POS with live inventory, online order handling, and B2B restocking from distributors.
- **Institution portal**: hospitals and blood banks verify blood requests, manage blood inventory, and confirm donations.

AI is planned for Bangla/English medicine search with typo and generic-name matching, stock-based ranking, and restock suggestions. AI never prescribes, never auto-substitutes medicine, and never determines blood compatibility. Pharmacists confirm any alternative, and hospitals verify every blood request before any donor is alerted.

More detail is in [`docs/`](docs/):

- [Product overview](docs/product-overview.md)
- [User flows](docs/user-flows.md)
- [Business model](docs/business-model.md)
- [Build plan](docs/build-plan.md)

## Repository status

This repository contains the **complete, working front-end prototype** of MediLink BD in [`frontend/`](frontend/), built 1:1 from the Figma design:

- **Patient app:** medicine search, pharmacy results with map, pharmacy details, checkout, order tracking, blood request, live donor matching, donor mode and profile.
- **Pharmacy portal:** dashboard, point of sale, inventory, online orders, procurement, and analytics with plan upgrade.
- **Institution portal:** blood bank dashboard, blood inventory, request verification and donation confirmation.

All three portals share one persistent demo state in the browser, so an action in one portal (an order, a stock change, a blood request) appears live in the others. The prototype supports English and Bangla, is an installable offline-capable PWA, and is covered by unit and end-to-end tests. It uses demo data only; the backend, database and AI services are planned for the December 11–20 build window. See [`frontend/README.md`](frontend/README.md) to run it.

## AI and third-party tools

Per rulebook Section 7.2, tools used are listed here and will be kept up to date.

- The pitch deck and the documentation in this repository were drafted with help from Claude (Anthropic) and reviewed by the team.
- `[Add any other AI tools, outside APIs or open-source tools the team uses, and what they were used for.]`

No image or video in this repository is fully AI-generated.
`[Edit this line if that changes. Fully AI-made images or videos must carry a clear label.]`

## License

Released under the [MIT License](LICENSE). The team keeps ownership of the product and code.
