# Fleet management for Color Instruments: prototype

Build a clickable prototype of the product described in `FleetManagement.md` (v0.4). It is a prototype for a portfolio case study, so keep it simple and do not add features the PRD does not list.

## Read first
1. `FleetManagement.md`: what to build. Section 4 has the status rules and the failure panel rules. Section 5 has the stories S1 to S13.
2. `data/README.md`: what each CSV holds and the rules used to calculate the expected results.
3. `design-reference/`: the screens as HTML from the design tool. They need the design tool's runtime, so do not open them in a browser. Read only the file for the screen you are building (see the table below), for layout, labels and sample content. Screenshots, if present, are in `screens/`.

| Screen | File |
|---|---|
| Fleet board, site manager | `Main.dc.html` (uses `BoardTable.dc.html`) |
| Fleet board, group manager | `Board-Group.dc.html` (uses `BoardTable.dc.html`) |
| Instrument detail | `Instrument-Detail.dc.html` |
| Color standards | `Color-Standards.dc.html` |
| Proof export (PDF and CSV preview) | `Proof-Export.dc.html` |
| Alerts | `Alerts.dc.html` |
| Add device, sign up | `Add-device.dc.html`, `Sign-up.dc.html` |

## Save tokens
- Do not open `data/patch_readings.csv` (about 8,500 rows). Read its columns from `data/README.md`, and use `head` if you must look.
- Use `head` on the other CSVs, not a full read. Parse them in code.
- Read `design-reference` files one at a time, only when you build that screen. Ignore the `<style>` block unless you need a value; the tokens below cover it.
- Do not re-read `FleetManagement.md` after the first pass. Use search for a rule when you need it.

## Design tokens
- Colors: ground `#F4F6F8`, surface `#FFFFFF`, ink `#16202A`, muted `#556372`, line `#DDE2E7`, accent `#0F5C8C`.
- Status chips (text on background): Overdue `#A12A1B` on `#FBE9E6`; Expiring `#7A4B00` on `#FDF0D2`; In date `#0E5C45` on `#E1F3EA`; At service `#234E86` on `#E4ECF8`. Every chip has text plus a shape (diamond, circle, square, ring), never color alone.
- Fonts: Inter for text, Space Grotesk for headings and big numbers. Minimum tap target 44 px.
- Timeline: valid band green, no-valid-profile band hatched red, service band hatched blue, passed profile a ring, failed attempt a diamond.

## Stack
A front end only, with no server or database. Read the CSV files in `data/` in the browser (for example a Vite app with React or plain TypeScript, and a CSV parser). Keep all status calculations in one module that does not depend on the UI, so it can be tested.

## Rules to keep
- Use relative paths for all files, for example `data/devices.csv` and not `/data/devices.csv`, and hash routing or a single page with a state switch for screens. The prototype may be hosted later on GitHub Pages under a repo-name path, and hosting is not part of this build.
- "Today" is **2026-12-12**. The history runs from 2025-12-12 to 2026-12-11. Do not use the real clock.
- Status is derived, never stored: At service, Overdue, Expiring, In date, in that order of checking (PRD Section 4). A profile applied on a day is day 0; In date is day 0 to 22, Expiring is day 23 to 29, Overdue is day 30 or more or never profiled.
- Standard status (Valid, Expiring, Expired) is derived from usages and dates, not stored. Printed standards (serial starts with C): 1 year or 26 usages, and every attempt counts. Tiles (T): 2 years.
- The failure panel shows only when the latest attempt of a device failed. It checks the five rules in order and falls back to "Cause unclear" (PRD Section 4). Standard-related actions always say to clean and stabilise the standard, never to replace it.
- Warnings only. Nothing blocks a measurement or a run. Blocking is a question for v2.
- Roles: site quality manager (one site), group quality manager (many sites through `user_site_access.csv`), super admin (all organisations, for the application team). Sign-in can be a simple user switcher.
- Alerts reach the quality manager only: an in-app alert and a daily email digest (design only, no real email).
- Use only the made-up names in the data. Do not add real vendor, product or company names, and do not name the internal data source.
- Keep text short: labels, not explanatory sentences under cards and tables.

## Build order
1. Calculation module and tests: device status, standard status, failure panel.
2. Fleet board: summary tiles, at-risk license block, search by serial or model, site dropdown, one table sorted by status, 6-month timeline.
3. Instrument detail: facts, delta E trend, failure panel, profile history (10 per page, latest first), service records, mark inactive with a reason.
4. Color standards register.
5. Proof export: PDF preview and CSV preview (every test record in the period with instrument serial, site, test start date, standard serial, result and operator).
6. Alerts (including Expiring alerts and the digest preview), sign-up and add device.

## Check the work
Compare your calculated results with the three expected files in `data/`:
- `expected_device_status.csv` must match your device statuses exactly.
- `expected_standard_status.csv` must match your standard statuses and usages left.
- `expected_failure_panel.csv`: your panel must give the same `expected_panel_output` for every failed attempt (26 of 33 match the known cause; that is expected, because the test only checks the logic).
