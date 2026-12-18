import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getDeviceStatus,
  getDeviceStatusOnDate,
  getStandardStatus,
  filterAndSortStandards,
  getPeriodDateRange,
  getFailurePanel,
  getOverdueDates,
  getSiteScopedData,
  getTrendSeries
} from './calculations.js';

function csv(file) {
  const text = fs.readFileSync(path.join(process.cwd(), 'data', file), 'utf8');
  const [headerLine, ...lines] = text.trim().split(/\r?\n/);
  const headers = headerLine.split(',');
  return lines.filter(Boolean).map((line) => {
    const values = line.split(',');
    return Object.fromEntries(headers.map((header, index) => [header, values[index] || '']));
  });
}

describe('fleet calculations', () => {
  const devices = csv('devices.csv');
  const attempts = csv('profiling_attempts.csv');
  const services = csv('service_records.csv');
  const inactive = csv('inactive_log.csv');
  const expectedDevices = csv('expected_device_status.csv');
  const sites = csv('sites.csv');
  const users = csv('users.csv');
  const access = csv('user_site_access.csv');
  const patchReadings = csv('patch_readings.csv');
  const sourceData = { sites, access, devices, attempts, patchReadings, services, inactive };

  it('matches every expected device status', () => {
    for (const expected of expectedDevices) {
      const device = devices.find((item) => item.device_serial === expected.device_serial);
      expect(getDeviceStatus(device, attempts, services).status).toBe(expected.status_today);
    }
  });

  it('keeps a never-profiled device New through its first seven days', () => {
    const device = devices.find((item) => item.device_serial === 'VH2-616440');

    expect(getDeviceStatus(device, attempts, services).status).toBe('New');
    expect(getDeviceStatusOnDate(device, attempts, services, '2026-12-12', inactive)).toBe('New');
    expect(getDeviceStatusOnDate(device, attempts, services, '2026-12-13', inactive)).toBe('Overdue');
  });

  it('matches expected overdue-day totals while excluding service and inactive days', () => {
    const startDate = '2025-12-12';
    const endDate = '2026-12-11';
    let totalOverdueDays = 0;
    for (const expected of expectedDevices) {
      const device = devices.find((item) => item.device_serial === expected.device_serial);
      const overdueDates = getOverdueDates(device, attempts, services, inactive, startDate, endDate);
      if (expected.days_overdue_in_history_period) {
        expect(overdueDates.length).toBe(Number(expected.days_overdue_in_history_period));
      }
      totalOverdueDays += overdueDates.length;
    }
    expect(totalOverdueDays).toBe(180);
    expect(getDeviceStatusOnDate(
      devices.find((item) => item.device_serial === 'VH2-822117'),
      attempts,
      services,
      endDate,
      inactive
    )).toBe('Overdue');
  });

  it('filters trend readings by mode, color, and date range', () => {
    const attempts = [
      { attempt_id: 'A1', attempt_datetime: '2026-12-10 09:00', result: 'Pass' },
      { attempt_id: 'A2', attempt_datetime: '2026-10-01 09:00', result: 'Pass' }
    ];
    const readings = [
      { attempt_id: 'A1', mode: 'M0', color: 'Red', delta_e_unprofiled: '1.2', delta_e_profiled: '0.2' },
      { attempt_id: 'A1', mode: 'M0', color: 'Blue', delta_e_unprofiled: '1.8', delta_e_profiled: '0.8' },
      { attempt_id: 'A1', mode: 'M1', color: 'Red', delta_e_unprofiled: '2.0', delta_e_profiled: '1.0' },
      { attempt_id: 'A2', mode: 'M0', color: 'Red', delta_e_unprofiled: '3.0', delta_e_profiled: '1.5' }
    ];

    const filtered = getTrendSeries(attempts, readings, {
      mode: 'M0',
      color: 'Red',
      startDate: '2026-12-01',
      endDate: '2026-12-12'
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toMatchObject({
      attempt_id: 'A1',
      avg_delta_e_unprofiled: '1.20',
      avg_delta_e_profiled: '0.20'
    });
  });

  it('calculates the preset export period ranges inclusively', () => {
    expect(getPeriodDateRange('Last 30 days', '2026-12-11')).toEqual({
      startDate: '2026-11-12',
      endDate: '2026-12-11'
    });
    expect(getPeriodDateRange('Last 90 days', '2026-12-11')).toEqual({
      startDate: '2026-09-13',
      endDate: '2026-12-11'
    });
    expect(getPeriodDateRange('Last 6 months', '2026-12-11')).toEqual({
      startDate: '2026-06-11',
      endDate: '2026-12-11'
    });
    expect(getPeriodDateRange('Last 12 months', '2026-12-11')).toEqual({
      startDate: '2025-12-12',
      endDate: '2026-12-11'
    });
    expect(getPeriodDateRange('All time', '2026-12-11', '2025-07-14')).toEqual({
      startDate: '2025-07-14',
      endDate: '2026-12-11'
    });
  });

  it('matches standard statuses and usages left', () => {
    const expected = csv('expected_standard_status.csv');
    for (const row of expected) {
      const actual = getStandardStatus(row.standard_serial, attempts);
      expect(actual.status).toBe(row.status_today);
      expect(actual.usages).toBe(Number(row.usages));
      if (row.usages_left) expect(actual.usagesLeft).toBe(Number(row.usages_left));
    }
  });

  it('filters standards by status and sorts Expired before Expiring and Valid', () => {
    const standards = [
      { serial: 'V1', status: 'Valid', expiryDate: '2027-01-01' },
      { serial: 'E2', status: 'Expiring', expiryDate: '2026-12-20' },
      { serial: 'X2', status: 'Expired', expiryDate: '2026-06-01' },
      { serial: 'E1', status: 'Expiring', expiryDate: '2026-12-15' },
      { serial: 'X1', status: 'Expired', expiryDate: '2026-01-01' }
    ];

    expect(filterAndSortStandards(standards).map((standard) => standard.serial))
      .toEqual(['X1', 'X2', 'E1', 'E2', 'V1']);
    expect(filterAndSortStandards(standards, 'Expiring').map((standard) => standard.serial))
      .toEqual(['E1', 'E2']);
  });

  it('returns the expected panel output for every failed attempt', () => {
    const expected = csv('expected_failure_panel.csv');
    for (const row of expected) {
      const attempt = attempts.find((item) => item.attempt_id === row.attempt_id);
      const panel = getFailurePanel(attempt, attempts, devices, [], services);
      expect(panel.cause).toBe(row.expected_panel_output);
    }
  });

  it.each([
    ['U002', 'SITE-01'],
    ['U003', 'SITE-02'],
    ['U004', 'SITE-03']
  ])('scopes every site manager dataset to %s assigned plant', (userId, expectedSiteId) => {
    const user = users.find((item) => item.user_id === userId);
    const scoped = getSiteScopedData(sourceData, user);
    const deviceSerials = new Set(scoped.devices.map((device) => device.device_serial));
    const attemptIds = new Set(scoped.attempts.map((attempt) => attempt.attempt_id));

    expect(scoped.siteIds).toEqual([expectedSiteId]);
    expect(scoped.sites.map((site) => site.site_id)).toEqual([expectedSiteId]);
    expect(scoped.devices.length).toBeGreaterThan(0);
    expect(scoped.devices.every((device) => device.site_id === expectedSiteId)).toBe(true);
    expect(scoped.attempts.every((attempt) => deviceSerials.has(attempt.device_serial))).toBe(true);
    expect(scoped.patchReadings.every((reading) => attemptIds.has(reading.attempt_id))).toBe(true);
    expect(scoped.services.every((service) => deviceSerials.has(service.device_serial))).toBe(true);
    expect(scoped.inactive.every((record) => deviceSerials.has(record.device_serial))).toBe(true);
  });

  it('keeps all assigned plants visible to the group quality manager', () => {
    const user = users.find((item) => item.user_id === 'U001');
    const scoped = getSiteScopedData(sourceData, user);

    expect(scoped.siteIds.sort()).toEqual(['SITE-01', 'SITE-02', 'SITE-03']);
    expect(scoped.devices).toHaveLength(devices.length);
    expect(scoped.attempts).toHaveLength(attempts.length);
  });
});
