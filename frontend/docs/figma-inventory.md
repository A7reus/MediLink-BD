# Figma inventory

File `IIBuN9buLWRTCKatPywJUd` (read-only). Reconciled against the live file on 2026-12-05: every node ID in the build log still exists with the same name; **87** screen/state frames (29 primaries, 42 linked states, 16 page-08 QA frames). Reference screenshots are captured locally at native size into `frontend/.figma-ref/screens/<node-id>.png` (git-ignored; regenerate from Figma).

Status columns are updated by each feature PR. `extracted` = design context + screenshot obtained; `implemented` = route/state renders from real interactions; `evidence` = e2e test and/or screenshot comparison.

| Screen | Figma node | Viewport | Route | State | Extraction | Implementation | Evidence |
|---|---|---|---|---|---|---|---|
| U01 | `18:271` | 390 mobile | `/patient/` | default | extracted | implemented | e2e + screenshot audit |
| U01 | `19:312` | 1440 web | `/patient/` | default | extracted | implemented | e2e + screenshot audit |
| U01 | `34:3672` | 768 tablet | `/patient/` | navigation drawer open | extracted | implemented | e2e + screenshot audit |
| U02 | `28:1220` | 390 mobile | `/patient/medicines/?q=paracitamol 500` | variant selected | extracted | implemented | e2e + screenshot audit |
| U02 | `28:1386` | 390 mobile | `/patient/medicines/?q=paracitamol 500&qty=0` | invalid quantity | extracted | implemented | e2e + screenshot audit |
| U02 | `28:2808` | 1440 web | `/patient/medicines/?q=paracitamol 500` | variant selected | extracted | implemented | e2e + screenshot audit |
| U02 | `34:615` | 390 mobile | `/patient/medicines/?q=paracitamol 500` (BN) | Bangla | extracted | implemented | e2e + screenshot audit |
| U02 | `34:3445` | 390 mobile | `/patient/medicines/?q=paraxyz` | no match | extracted | implemented | e2e + screenshot audit |
| U03 | `20:436` | 390 mobile | `/patient/results/?variant=paracetamol-500&qty=20&radius=20` | default 20 km | extracted | implemented | e2e + screenshot audit |
| U03 | `20:607` | 390 mobile | `/patient/results/?variant=paracetamol-500&qty=20&radius=5` | 5 km — no full match | extracted | implemented | e2e + screenshot audit |
| U03 | `20:609` | 390 mobile | `/patient/results/?variant=paracetamol-500&qty=20&radius=20&view=map` | map — Riverside selected | extracted | implemented | e2e + screenshot audit |
| U03 | `21:553` | 1440 web | `/patient/results/?variant=paracetamol-500&qty=20&radius=20` | default — Riverside selected | extracted | implemented | e2e + screenshot audit |
| U03 | `33:2141` | 360 mobile | `/patient/results/?variant=paracetamol-500&qty=20&radius=20` | narrow stress | extracted | implemented | e2e + screenshot audit |
| U03 | `34:3362` | 390 mobile | `/patient/results/?…&demo=loading` (also ~0.7 s on every search change) | loading | extracted | implemented | e2e + screenshot audit |
| U03 | `34:3546` | 390 mobile | `/patient/results/?…&demo=error` (also when the browser goes offline) | error + map unavailable | extracted | implemented | e2e + screenshot audit |
| U04 | `28:3038` | 390 mobile | `/patient/pharmacy/?id=ph-riverside&variant=paracetamol-500&qty=20` | default | extracted | implemented | e2e + screenshot audit |
| U04 | `28:3205` | 390 mobile | `/patient/pharmacy/?id=ph-greenfield&variant=paracetamol-500&qty=20` | insufficient stock | extracted | implemented | e2e + screenshot audit |
| U04 | `28:3534` | 1440 web | `/patient/pharmacy/?id=ph-riverside&variant=paracetamol-500&qty=20` | default | extracted | implemented | e2e + screenshot audit |
| U05 | `28:3763` | 390 mobile | `/patient/checkout/` | courier + COD | extracted | implemented | e2e + screenshot audit |
| U05 | `28:3899` | 390 mobile | `/patient/checkout/` | pickup reservation | extracted | implemented | e2e + screenshot audit |
| U05 | `28:4103` | 1440 web | `/patient/checkout/` | courier + COD | extracted | implemented | e2e + screenshot audit |
| U05 | `28:4392` | 1440 web | `/patient/checkout/` | pending prescription review | extracted | implemented | e2e + screenshot audit |
| U05 | `35:1276` | 390 mobile | `/patient/checkout/` | stock changed — revalidation | extracted | implemented | e2e + screenshot audit |
| U06 | `28:4569` | 390 mobile | `/patient/orders/` | reserved | extracted | implemented | e2e + screenshot audit |
| U06 | `28:4696` | 390 mobile | `/patient/orders/` | dispatched | extracted | implemented | e2e + screenshot audit |
| U06 | `28:4789` | 390 mobile | `/patient/orders/` | cancelled — hold released | extracted | implemented | e2e + screenshot audit |
| U06 | `28:4891` | 390 mobile | `/patient/orders/` | empty | extracted | implemented | e2e + screenshot audit |
| U06 | `39:5309` | 390 mobile | `/patient/orders/` | completed | extracted | implemented | e2e + screenshot audit |
| U06 | `28:5164` | 1440 web | `/patient/orders/` | reserved | extracted | implemented | e2e + screenshot audit |
| U06 | `28:5424` | 1440 web | `/patient/orders/` | completed | extracted | implemented | e2e + screenshot audit |
| U06 | `35:1354` | 390 mobile | `/patient/orders/` | prescription rejected | extracted | implemented | e2e + screenshot audit |
| U07 | `28:5690` | 390 mobile | `/patient/blood/request/` | form filled | extracted | implemented | e2e + screenshot audit |
| U07 | `28:5740` | 390 mobile | `/patient/blood/request/` | review before submit | extracted | implemented | e2e + screenshot audit |
| U07 | `28:6007` | 1440 web | `/patient/blood/request/` | form filled | extracted | implemented | e2e + screenshot audit |
| U07 | `34:785` | 390 mobile | `/patient/blood/request/ (BN)` | Bangla | extracted | implemented | e2e + screenshot audit |
| U07 | `35:1453` | 390 mobile | `/patient/blood/request/` | invalid form | extracted | implemented | e2e + screenshot audit |
| U08 | `22:745` | 390 mobile | `/patient/blood/match/?id=…` | pending verification | extracted | implemented | e2e + screenshot audit |
| U08 | `22:841` | 390 mobile | `/patient/blood/match/?id=…` | searching | extracted | implemented | e2e + screenshot audit |
| U08 | `22:949` | 390 mobile | `/patient/blood/match/?id=…` | donor accepted | extracted | implemented | e2e + screenshot audit |
| U08 | `22:1068` | 390 mobile | `/patient/blood/match/?id=…` | 1 of 2 confirmed | extracted | implemented | e2e + screenshot audit |
| U08 | `22:1185` | 390 mobile | `/patient/blood/match/?id=…` | 2 of 2 fulfilled | extracted | implemented | e2e + screenshot audit |
| U08 | `22:1283` | 390 mobile | `/patient/blood/match/?id=…` | no match yet | extracted | implemented | e2e + screenshot audit |
| U08 | `23:749` | 1440 web | `/patient/blood/match/?id=…` | searching | extracted | implemented | e2e + screenshot audit |
| U08 | `23:981` | 1440 web | `/patient/blood/match/?id=…` | pending verification | extracted | implemented | e2e + screenshot audit |
| U08 | `23:1227` | 1440 web | `/patient/blood/match/?id=…` | donor accepted | extracted | implemented | e2e + screenshot audit |
| U08 | `23:1444` | 1440 web | `/patient/blood/match/?id=…` | 2 of 2 fulfilled | extracted | implemented | e2e + screenshot audit |
| U08 | `35:1524` | 390 mobile | `/patient/blood/match/?id=…` | cancelled or expired | extracted | implemented | e2e + screenshot audit |
| U08 | `35:1589` | 390 mobile | `/patient/blood/match/?id=…` | rejected by facility | extracted | implemented | e2e + screenshot audit |
| U09 | `28:6212` | 390 mobile | `/patient/donor/` | incoming verified request | extracted | implemented | e2e + screenshot audit |
| U09 | `28:6352` | 390 mobile | `/patient/donor/` | accepted — appointment | extracted | implemented | e2e + screenshot audit |
| U09 | `28:6558` | 1440 web | `/patient/donor/` | incoming verified request | extracted | implemented | e2e + screenshot audit |
| U09 | `28:6716` | 1440 web | `/patient/donor/` | accepted — appointment | extracted | implemented | e2e + screenshot audit |
| U09 | `35:1605` | 390 mobile | `/patient/donor/` | withdraw confirm | extracted | implemented | e2e + screenshot audit |
| U10 | `28:6999` | 390 mobile | `/patient/profile/` | default | extracted | implemented | e2e + screenshot audit |
| U10 | `28:7041` | 390 mobile | `/patient/profile/` | reset demo confirm | extracted | implemented | e2e + screenshot audit |
| U10 | `28:7427` | 1440 web | `/patient/profile/` | recognition | extracted | implemented | e2e + screenshot audit |
| U10 | `28:7519` | 1440 web | `/patient/profile/` | reset dialog | extracted | implemented | e2e + screenshot audit |
| P01 | `29:1770` | 1440 staff | `/pharmacy/` | default | extracted | implemented | e2e + screenshot audit |
| P02 | `24:83` | 1440 staff | `/pharmacy/pos/` | cart active | extracted | implemented | e2e + screenshot audit |
| P02 | `24:635` | 1440 staff | `/pharmacy/pos/` | empty cart | extracted | implemented | e2e + screenshot audit |
| P02 | `24:1104` | 1440 staff | `/pharmacy/pos/` | invalid quantity | extracted | implemented | e2e + screenshot audit |
| P02 | `24:1614` | 1440 staff | `/pharmacy/pos/` | sale complete — receipt | extracted | implemented | e2e + screenshot audit |
| P02 | `33:2204` | 1024 staff | `/pharmacy/pos/` | compact breakpoint (rail) | extracted | implemented | e2e + screenshot audit |
| P03 | `30:1643` | 1440 staff | `/pharmacy/inventory/` | default | extracted | implemented | e2e + screenshot audit |
| P03 | `30:2185` | 1440 staff | `/pharmacy/inventory/` | after POS sale | extracted | implemented | e2e + screenshot audit |
| P03 | `30:2731` | 1440 staff | `/pharmacy/inventory/` | adjust stock drawer | extracted | implemented | e2e + screenshot audit |
| P04 | `31:2477` | 1440 staff | `/pharmacy/orders/` | reserved — new | extracted | implemented | e2e + screenshot audit |
| P04 | `31:2871` | 1440 staff | `/pharmacy/orders/` | accepted | extracted | implemented | e2e + screenshot audit |
| P04 | `31:3221` | 1440 staff | `/pharmacy/orders/` | dispatched | extracted | implemented | e2e + screenshot audit |
| P04 | `31:3566` | 1440 staff | `/pharmacy/orders/` | completed | extracted | implemented | e2e + screenshot audit |
| P04 | `31:3681` | 1440 staff | `/pharmacy/orders/` | reject with reason | extracted | implemented | e2e + screenshot audit |
| P05 | `32:3490` | 1440 staff | `/pharmacy/procurement/` | catalog + PO draft | extracted | implemented | e2e + screenshot audit |
| P05 | `32:3681` | 1440 staff | `/pharmacy/procurement/` | PO placed | extracted | implemented | e2e + screenshot audit |
| P05 | `32:4080` | 1440 staff | `/pharmacy/procurement/` | stock received | extracted | implemented | e2e + screenshot audit |
| P06 | `26:1143` | 1440 staff | `/pharmacy/analytics/` | free plan | extracted | implemented | e2e + screenshot audit |
| P06 | `26:1264` | 1440 staff | `/pharmacy/analytics/` | confirm Pro modal | extracted | implemented | e2e + screenshot audit |
| P06 | `26:1592` | 1440 staff | `/pharmacy/analytics/` | Pro active | extracted | implemented | e2e + screenshot audit |
| I01 | `32:5656` | 1440 staff | `/institution/` | default | extracted | implemented | e2e + screenshot audit |
| I02 | `33:1466` | 1440 staff | `/institution/inventory/` | default | extracted | implemented | e2e + screenshot audit |
| I02 | `33:1586` | 1440 staff | `/institution/inventory/` | adjust / approve screened unit drawer | extracted | implemented | e2e + screenshot audit |
| I03 | `27:2` | 1440 staff | `/institution/requests/` | pending verification REQ-2412 | extracted | implemented | e2e + screenshot audit |
| I03 | `27:1271` | 1440 staff | `/institution/requests/` | confirm verification dialog | extracted | implemented | e2e + screenshot audit |
| I03 | `27:455` | 1440 staff | `/institution/requests/` | coordinating 1 of 2 | extracted | implemented | e2e + screenshot audit |
| I03 | `27:1486` | 1440 staff | `/institution/requests/` | confirm donation dialog | extracted | implemented | e2e + screenshot audit |
| I03 | `27:886` | 1440 staff | `/institution/requests/` | fulfilled & closed | extracted | implemented | e2e + screenshot audit |
| I03 | `33:2645` | 1024 staff | `/institution/requests/` | compact breakpoint (collapsed rail) | extracted | implemented | e2e + screenshot audit |
| QA | `35:2574` | 1440 | `/dev/components/` | global states & density board | extracted | TODO | — |

## Supporting boards

| Board | Node | Use |
|---|---|---|
| Colour | `42:18039` | token values + contrast pairs |
| Typography | `41:15182` | 38 text styles |
| Layout / spacing / accessibility | `42:397` | grids, spacing, touch targets |
| Icon specimen | `7:1146` (masters `7:2`) | 74 icons |
| Brand identity | `10:175` | symbol, lockup, app icons |
| Illustrations | `11:190`–`11:193` | 4 illustrations |
| Handoff | `43:14034` | flows, role switch, shared state, breakpoints |
| Cover | `42:21803` | index |

Page 09 prototype clones (93 frames) are navigation references only and are not implemented as separate screens.

## Known source gaps (resolved in code, not in Figma)

- No dedicated web frames for U06 dispatched/cancelled, U08 1-of-2, U05 pickup / stock-changed, U07 review/invalid, U09 withdraw: the web layout reuses the mobile state content inside the web composition.
- P03 after-sale → U03 showed a stale listing in the prototype; the app recomputes availability from shared stock.
- Several state frames were unreachable from flow starts in Figma; every state is reachable through real interactions here.
