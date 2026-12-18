# Fleet management for Color Instruments

![Status: prototype](https://img.shields.io/badge/status-prototype-0F5C8C) ![PRD: v0.4](https://img.shields.io/badge/PRD-v0.4-5B3FA6) ![Data: synthetic](https://img.shields.io/badge/data-synthetic-2E7D5B) ![Scope: v1](https://img.shields.io/badge/scope-v1-7A4B00)

A product design and prototype for tracking the profiling status of color measurement instruments (spectrophotometers) on print and packaging press floors. It covers instrument profiling status across sites, the physical color standards used to profile them, and profiling licenses for tiles devices.

> [!NOTE]
> **Prototype.** All data is synthetic. Organisation, site, person and device names are made up, and no real vendor or product names are used. Product requirements version: v0.4 (16 December 2026). Author: Mayank Khare.

**Survey snapshot (three managers, December 2026):** Two of three receive proof requests monthly. Preparing proof takes 15–60 minutes for two managers and more than four hours for one. Listing all in-date instruments takes 5–30 minutes for two and 30 minutes to half a day for one.

## 🎯 The problem

Print and packaging suppliers measure color on the press floor with spectrophotometers, and their brand customers expect every instrument to be profiled regularly. A profile applied to a device is valid for 30 days and then expires.

The quality manager is accountable for this across sites, but cannot easily see every instrument's status in one place, cannot prepare proof of profiling quickly, and cannot see why a profile failed. Instruments that are out of date or failing keep measuring, and runs get approved on readings nobody should trust.

The product leads with two jobs: **see every instrument across all sites in one place**, and **prepare proof of profiling status**. Alerts support these but are not the core.

## 👥 Who uses it

| Role | Relation to the product | Job |
|---|---|---|
| **Site quality manager** | Uses it | Owns instrument quality on one site. Knows each morning which instruments need attention today and why, and sends the right person to fix them. |
| **Group quality manager** | Uses it | Owns quality across sites and answers to brand customers. Sees which sites are slipping and hands a brand customer proof of profiling status for a period. |
| Operator | Does not use it | Runs profiling on the device. Their name is recorded against every run. |
| Brand customer | Does not use it | Receives exported proof during audits. |
| Service coordinator | Does not use it | Sends instruments for service. |

Anyone who signs up is a site quality manager and chooses their site. For an organisation with several sites, the application support team does the initial setup and assigns the admin role to one person, who acts as group quality manager and adds new sites later. A super admin role exists for the application team, with access to all organisations.

## ✅ Goals and non-goals

**Goal.** Every active instrument is in date, and the quality manager can prove it.

**Non-goals**
- Pulling data automatically from every device model
- Predicting device failure
- Changing how profiling works
- Any notification or guidance on the device. Alerts reach the quality manager only
- Blocking measurements or run approval when a device is not profiled. v1 gives warnings only (see [Open questions](#-open-questions))
- Validity windows per customer. The window is a fixed 30 days
- Customer or job data. Proof is per instrument and period, not per job
- Operator-facing screens
- Permissions beyond the two manager roles
- Ordering printed standards or managing care plans

## ⚙️ How it works

The product reads profiling results from a shared profiling database and service records from a services database, matched by device serial number. It does not connect to devices. v1 covers handheld and benchtop color devices. A device appears only after a manager adds it.

### 🖥️ Screens

| Screen | What it shows |
|---|---|
| **Fleet board** | Summary strip (counts per status, including new devices, failed latest attempts, and valid rate); an *At risk* block for tiles devices whose license has expired or ends before the profile does; one table sorted by status with a 6-month timeline per instrument; search by serial number or model; a site dropdown; for group managers, a site comparison that scrolls when there are many sites; add device. |
| **Instrument detail** | A failure reason panel when the latest attempt failed; profile history (date, result, operator, standard, temperature) with pagination; ΔE correction chart with service visits marked; service records; license validity for tiles devices; mark inactive with a reason. |
| **Color standards** | Register of every standard with type, serial, first use, usages, expiry, status and the devices that share it; filter by site, type or status. |
| **Proof export** | Filter by site and period, preview, and export as PDF or CSV. |
| Alerts | In-app alerts and a daily email digest. |
| Sign up and add device | Account creation with site choice; add a device by serial number and site. |

### 🚦 Device status rules

Every added instrument has one status. The rules are checked in this order and the first match wins. A profile applied on a given day is day 0 and expires on day 30. *Overdue* is the status of an instrument, *expired* describes a profile or a standard, and *out of date* means Overdue.

| Order | Status | Rule |
|---|---|---|
| 1 | ⚪ **Inactive** | Marked inactive by a manager. It is excluded from active-device counts. |
| 2 | 🔵 **At service** | Sent for service and not yet received back. Not counted as Overdue, and leaves the valid rate until received. |
| 3 | ⚪ **New** | No profiling attempt yet and added within the first seven days. It does not lower the valid rate during this grace period. |
| 4 | 🔴 **Overdue** | Last passing profile was 30 or more days ago, or there is no passing profile after the new-device grace period. |
| 5 | 🟡 **Expiring** | Last passing profile was 23 to 29 days ago (expires within 7 days). |
| 6 | 🟢 **In date** | Last passing profile was 0 to 22 days ago. |
| Icon | ❗ Failed attempt | The latest attempt failed. The device keeps its last good profile until it expires, so the status does not change. |
| Icon | 🔑 License | A tiles license expires before the next profile is due. Also listed in the At risk block. |

The valid rate counts In date and Expiring instruments, out of active, profiled instruments not at service. New devices are excluded from the denominator for their first seven days. The board lists Overdue first, then Expiring, In date, At service and New, and within each status sorts by days since the last passing profile.

> [!IMPORTANT]
> **A failed attempt changes nothing on the device.** The new profile is not applied, and the device keeps the last good correction until it expires. The profiling software does not accept an expired standard or a printed standard past its 26-usage limit.

### 🔎 Failure reason panel

When the latest attempt on an instrument failed, the detail screen opens with a panel that shows the first matching cause, the evidence behind it and a suggested action. It is not shown when the latest attempt passed. If no rule matches it says ❔ **Cause unclear**, and suggests cleaning the device and the standard, checking for dust, and re-running the test.

| Order | Cause | Rule | Suggested action |
|---|---|---|---|
| 1 | **Standard** | The same standard serial failed on 2 or more devices in the last 7 days | Clean and stabilise the standard as per its instructions, then re-run |
| 2 | **Environment** | Temperature within 2 °C of either limit (10 to 12 °C or 33 to 35 °C) | Keep the standard and device in a stable environment for one hour, then re-run |
| 3 | **Device** | 2 or more failed tests in a row on this device, by different operators | Consider sending the device for service |
| 4 | **Operator** | A new operator with no earlier profile, or the same operator failed 2 or more times in a row | Retraining suggested, then a supervised re-run |
| 5 | **Standard wear** | A printed standard has 4 or fewer usages left | Clean and stabilise the standard as per its instructions, then re-run |

The order matters. The standard comes first because a bad standard makes every device look broken and is the cheapest fix. Environment fires only near a temperature limit. Device comes before operator because repeated failures by different operators point at the instrument. Service is the slowest and most expensive option, so it needs repeated failures. Worn standard comes last so it does not hide an operator or device cause. A wrong confident answer would make managers stop trusting the panel, so it says "Cause unclear" when nothing matches.

### 📈 ΔE correction trend

For each profile the chart plots ΔE for unprofiled readings (before correction) and profiled readings (after correction). The profiling software fails a test when the average profiled ΔE goes above 1. The chart can be switched by measurement mode (M0 to M3) and by color, and service visits are marked on the same timeline.

### 🔔 Alerts

An in-app alert and a daily email digest go to the quality manager. An alert fires when an instrument becomes **Expiring**, while 7 days are still left to act, and again when it becomes **Overdue**. The digest lists instruments that became Expiring today, became Overdue today, or failed since the last digest. Nothing is sent to the device, and nothing blocks run approval.

> [!WARNING]
> Alerts are warnings only. v1 never blocks a measurement or a run.

### 🔑 Licenses

Tiles devices need a profiling license, held in the database. A device whose license has expired, or ends before its current profile does, cannot be profiled again once that profile runs out, so it is listed in the *At risk* block at the top of the board. A small icon on the board row also warns 30 days before expiry and when expired. The warning never changes the instrument's status. Devices that use printed standards need no license.

### 🎨 Color standards

| | Printed standard | Tiles standard |
|---|---|---|
| Type | Serial starts with C | Serial starts with T |
| Validity | 1 year from first use, or 26 usages, whichever comes first | 2 years from first use |
| One usage | Every profiling attempt, pass or fail | Not counted |
| Device license | Not required | Required |
| Sharing | Shared among similar devices | Same |

First use is the date of the first profiling attempt with that standard, pass or fail. Temperature for profiling is 10 to 35 °C, entered by the operator from a thermometer.

A standard is 🟢 **Valid**, 🟡 **Expiring** or 🔴 **Expired**. A printed standard is Expiring with 4 or fewer usages left (22 or more used) or within 30 days of its 1-year date, and Expired when all 26 usages are used or the 1-year date has passed. A tiles standard is Expiring within 30 days of its 2-year date and Expired after it. A warning appears when a standard becomes Expiring, which leaves time for a replacement.

### 📄 Proof export

The manager picks instruments, by site or one by one, and a period. The PDF lists every instrument with its status, the days Overdue in the period with the dates of each gap, and the instruments marked inactive with their reasons. The CSV lists every test record in the period: instrument serial number, site, test start date, standard serial number, test result and operator name. Days when an instrument was inactive or at service are not counted as Overdue. Because the product holds no job or customer data, the export proves instrument status for a period and does not link status to specific runs.

## 📝 User stories

| # | As a | I want to |
|---|---|---|
| S1 | Quality manager | See every instrument's profile status across my sites on one screen |
| S2 | Quality manager | Add a device and set its site |
| S3 | Site quality manager | Hear about instruments before they expire |
| S4 | Quality manager | Hand a brand customer proof in one click |
| S5 | Quality manager | See an instrument's profile history and who profiled it |
| S6 | Quality manager | See the ΔE correction trend of an instrument |
| S7 | Quality manager | See an instrument's past service records |
| S8 | Quality manager | Track every color standard |
| S9 | Quality manager | Be warned before a standard runs out |
| S10 | Quality manager | See the profiling license validity of a tiles device |
| S11 | Quality manager | See which devices share a standard |
| S12 | Quality manager | See the likely reason an instrument failed profiling |
| S13 | Quality manager | Mark a device inactive with a reason |

## 📊 Success metrics

| Metric | Definition | Target |
|---|---|---|
| **Valid rate** (primary) | Active instruments that are In date or Expiring ÷ active, profiled instruments not at service, measured daily. New devices are excluded during their first seven days. | 95% or more |
| **Time to recover** | Hours from a failed attempt to the next passing profile on that instrument | Median goes down |
| **First-attempt pass rate** | Attempts that pass first time ÷ all first attempts | Track, no target in v1 |
| **Time to proof** | Minutes to produce a brand audit export | Under 5 minutes |
| **Guardrail: weekly active managers** | Managers who open the board at least once a week ÷ managers with access | 80% or more |

The failure reason panel is tested on a sample of failures with known causes, and should name the right cause in at least 70% of them. A "Cause unclear" answer counts as a miss. On the synthetic prototype data the five rules named the right cause for 26 of 33 failures, which only checks the logic.

## 🚀 MVP scope

| Must have (v1) | Later |
|---|---|
| Fleet board with status rules, summary strip, search, site dropdown, at-risk license block and site comparison | Job list from the run approval system for per-run proof |
| Add a device with its site, and mark a device inactive with a reason | Ordering printed standards and care plans |
| Instrument detail: profile history, service records, license validity | AI based failure cause, building on the rule-based panel |
| Failure reason panel with five rules | Blocking measurements on an unprofiled device (open question) |
| ΔE chart with mode and color switch and service visits marked | |
| Daily email digest and in-app alerts | |
| Color standards register | |
| Proof export as PDF and CSV | |

## 🧩 Edge cases

- **Device moves between sites.** History stays with the serial.
- **Device retired or sold.** The manager marks it inactive with a reason. It leaves the valid rate, and the change is logged and shown in the export.
- **Device at service.** Between the sent and received dates it shows At service. It is not Overdue and leaves the valid rate, so a long repair does not pull the rate down.
- **Device not added yet.** Its data stays in the data source and appears on the board once a manager adds the device.
- **Operator deletes the applied profile on the device.** Possible but rare, and not tracked in v1.
- **Standard past its limit.** The profiling software does not accept it, so a profile cannot pass with one.
- **Temperature missing or out of range.** Out-of-range values are rejected by the profiling software, so a missing value is treated as a data error.

## ❓ Open questions

- 🚧 **Blocking for v2.** Should a device that is not profiled be blocked from measuring, and in which system would the block sit? v1 keeps warnings only, because this product does not connect to devices and run approval happens in another system.
- 🎯 **Time to recover target.** Set the final figure after a baseline is measured.

## ⚠️ Risks

| Risk | What we do about it |
|---|---|
| Failure panel names the wrong cause and managers stop trusting it | Show the evidence behind every guess, say "Cause unclear" when no rule fires, and test on sample failures first |
| Operators avoid profiling to stay off the failure list | The operator rule needs a new operator or repeated failures, and the wording is "Retraining suggested" |
| Managers mark devices inactive to lift the valid rate | Inactive changes are logged with a reason and shown in the export |
| Devices are never added, so they stay off the board | Tell users to enrol the device when they buy it, since warranty needs registration. The board covers added devices only |
| Brand customers read the export as per-run proof | The export states the period and the instruments it covers, in one line on page 1 |

## 🗂️ Prototype data

The prototype uses synthetic CSV data: one organisation with 3 sites and about 25 devices, 12 months of profiling history, service records, standards and users with site access. Standard status is derived from usages and dates, not stored. Three files hold the expected results for device status, standard status and the failure panel, so the calculations can be checked.
