# Fleet management for Color Instruments: prototype data

All data is synthetic. Organisation, site, user, operator, device model and serial names are invented. The data reflects the PRD v0.3 rules.

- **Reference date ("today"):** 12 December 2026
- **History:** 12 December 2025 to 11 December 2026 (12 months)
- **Size:** 1 organisation, 3 sites, 25 devices, 353 profiling attempts, 8472 patch readings
- **Files:** CSV, UTF-8, comma separated, one header row, dates as YYYY-MM-DD, times as YYYY-MM-DD HH:MM

## Source data (what the prototype loads)

| File | Columns | Notes |
|---|---|---|
| organisations.csv | organisation_id, organisation_name | One organisation |
| sites.csv | site_id, organisation_id, site_name, city, country | Three sites |
| users.csv | user_id, user_name, email, role, organisation_id | role is site_quality_manager, group_quality_manager or super_admin. The super admin has a blank organisation_id, which means all organisations. |
| user_site_access.csv | user_id, site_id | A site manager has one row. The group manager has one row per site. The super admin has none. |
| devices.csv | device_serial, device_type, model, site_id, date_added, active, license_expiry | device_type is handheld or benchtop. license_expiry is filled for benchtop (tiles) devices only. |
| profiling_attempts.csv | attempt_id, device_serial, attempt_datetime, operator_name, standard_serial, temperature_c, result, avg_delta_e_unprofiled, avg_delta_e_profiled | The shared profiling database. It has no site or customer data. result is Fail when avg_delta_e_profiled is above 1. Standard serials starting with C are printed, T are tiles. |
| patch_readings.csv | attempt_id, mode, color, delta_e_unprofiled, delta_e_profiled | 4 modes (M0 to M3) by 6 colors per attempt. The two averages in the attempts file are the means of these 24 rows. |
| service_records.csv | service_id, device_serial, sent_date, received_date, work_done | A blank received_date means the device is still at service. |
| inactive_log.csv | device_serial, changed_on, changed_by, reason | Two devices marked inactive |

## Expected results (to check the prototype's calculations, not to load)

| File | What it holds |
|---|---|
| expected_device_status.csv | Status today (At service, Overdue, Expiring, In date or Inactive), last passing profile, days since it, latest attempt result, days Overdue over the 12 months, and license status for tiles devices |
| expected_standard_status.csv | Every standard: first and last use, usages, usages left, expiry date and status today (Valid, Expiring or Expired). A standard that was replaced early can still show Valid. Use last_use_date to see whether it is still in use. |
| expected_failure_panel.csv | Every failed attempt with its known cause, the output of the panel rules in the PRD, and whether they match |

## Rules used to calculate the expected results
- A profile applied on a given day is day 0. Expiring is day 23 to 29, Overdue is day 30 or more, In date is day 0 to 22. A device never profiled is Overdue. At service and Inactive devices are not counted.
- Printed standards: 26 usages (every attempt counts) or 1 year from first use. Expiring at 4 or fewer usages left or within 30 days of the date. Tiles standards: 2 years from first use.
- Days Overdue are counted from the device's first passing profile, and skip days when it was inactive or at service.

## Status today (25 devices)
In date 13, Expiring 4, Overdue 3, New 1, At service 2, Inactive 2.
The in-date rate (In date or Expiring, among active, profiled devices not at service) is 17 of 20, about 85%.

## Cases built in, by device serial
| Case | Device |
|---|---|
| New, profile test pending, added 5 Dec 2026 | VH2-616440 |
| Overdue, last pass 36, 42 and 75 days ago | VH2-822117, VH2-113866, VH2-994251 |
| Expiring, last pass 24 to 29 days ago | VH2-237207, VH2-265030, VH2-877130, VB5-667740 |
| At service, sent 3 Nov 2026 (more than 30 days, after 4 failed attempts) | VH2-925075 |
| At service, sent 2 Dec 2026 | VB5-494716 |
| Inactive: sold on 30 Sep 2026, retired on 18 Jun 2026 | VH2-777894, VH2-187292 |
| Latest attempt failed, environment (34.0 degrees C, 11 Dec) | VH2-398453 |
| Latest attempt failed, 2 failures in a row on a device (10 and 11 Dec) | VH2-779832 |
| Tiles license expired on 30 Nov 2026 | VB5-879558 |
| Tiles license expires before the next profile is due | VB5-667740, VB5-958485 |
| Printed standards close to their limit today | C392432, C236310, C669468, C433146 |
| Past service records, with those devices skipping profiling during the visit | VH2-383233, VH2-237207, VH2-746857, VB5-484306, VH2-187292, VH2-204190, VH2-343174 |
| Attempts recorded before the date the device was added to the board | VB5-958485, VB5-494716, VB5-879558, VH2-610792 |

## Failure sample (for the S12 test)
Each failed attempt has a known cause in expected_failure_panel.csv. Counts: Standard 6, Environment 7, Operator 6, Device 14. Running the v0.4 PRD rules in order gives the right cause for 26 of 33 (about 79%): Standard 6 of 6, Environment 5 of 7, Operator 5 of 6, Device 10 of 14. expected_panel_output holds the result of those rules for every failed attempt.
The rules, in order: 1 Standard (same standard failed on 2 or more devices in the last 7 days), 2 Environment (temperature within 2 °C of 10 or 35), 3 Device (2 or more fails in a row on the device by different operators), 4 Operator (a new operator, or the same operator failed 2 or more times in a row), 5 Standard wear (printed standard with 4 or fewer usages left), else Cause unclear. A failure is judged at its own date and time, using only earlier data. In the app the panel shows only when the latest attempt of a device failed.

## Known limits
- No tiles standard is near its 2-year date, because the history is only 12 months. Tiles standards are all Valid.
- Serial numbers and standards follow the PRD formats (C or T prefix) but are not real.
