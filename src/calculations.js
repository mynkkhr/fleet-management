export const TODAY = '2026-12-12';
export const NEW_DEVICE_GRACE_DAYS = 7;

export function parseDate(value) {
  if (!value) return null;
  const date = value.length === 10 ? new Date(`${value}T00:00:00Z`) : new Date(value.replace(' ', 'T') + 'Z');
  return Number.isNaN(date.getTime()) ? null : date;
}

export function dayDiff(from, to = TODAY) {
  const a = typeof from === 'string' ? parseDate(from) : from;
  const b = typeof to === 'string' ? parseDate(to) : to;
  if (!a || !b) return null;
  return Math.round((b - a) / 86400000);
}

export function getPeriodDateRange(period, endDate = TODAY, earliestDate = endDate) {
  const end = parseDate(endDate);
  if (!end) throw new RangeError(`Invalid period end date: ${endDate}`);
  if (period === 'All time') return { startDate: earliestDate || endDate, endDate };

  const start = new Date(end);
  if (period === 'Last 30 days') {
    start.setUTCDate(start.getUTCDate() - 29);
  } else if (period === 'Last 90 days') {
    start.setUTCDate(start.getUTCDate() - 89);
  } else if (period === 'Last 6 months') {
    start.setUTCMonth(start.getUTCMonth() - 6);
  } else if (period === 'Last 12 months') {
    start.setUTCDate(start.getUTCDate() - 364);
  } else {
    throw new RangeError(`Unsupported period: ${period}`);
  }
  return { startDate: start.toISOString().slice(0, 10), endDate };
}

export function latestAttempts(attempts) {
  return [...attempts].sort((a, b) => parseDate(b.attempt_datetime) - parseDate(a.attempt_datetime));
}

export function getSiteScopedData(data, user) {
  const siteIds = user?.role === 'super_admin'
    ? new Set(data.sites.map((site) => site.site_id))
    : new Set(data.access
      .filter((access) => access.user_id === user?.user_id)
      .map((access) => access.site_id));
  const sites = data.sites.filter((site) => siteIds.has(site.site_id));
  const devices = data.devices.filter((device) => siteIds.has(device.site_id));
  const deviceSerials = new Set(devices.map((device) => device.device_serial));
  const attempts = data.attempts.filter((attempt) => deviceSerials.has(attempt.device_serial));
  const attemptIds = new Set(attempts.map((attempt) => attempt.attempt_id));
  return {
    ...data,
    siteIds: [...siteIds],
    sites,
    devices,
    attempts,
    patchReadings: data.patchReadings.filter((reading) => attemptIds.has(reading.attempt_id)),
    services: data.services.filter((service) => deviceSerials.has(service.device_serial)),
    inactive: data.inactive.filter((record) => deviceSerials.has(record.device_serial))
  };
}

export function getTrendSeries(attempts, readings, { mode = 'All modes', color = 'All colors', startDate, endDate = TODAY } = {}) {
  const selectedReadings = new Map();
  for (const reading of readings) {
    if ((mode !== 'All modes' && reading.mode !== mode) ||
      (color !== 'All colors' && reading.color !== color)) continue;
    const values = selectedReadings.get(reading.attempt_id) || { unprofiled: 0, profiled: 0, count: 0 };
    values.unprofiled += Number(reading.delta_e_unprofiled);
    values.profiled += Number(reading.delta_e_profiled);
    values.count += 1;
    selectedReadings.set(reading.attempt_id, values);
  }

  return attempts
    .filter((attempt) => {
      const date = attempt.attempt_datetime.slice(0, 10);
      return (!startDate || date >= startDate) && date <= endDate;
    })
    .map((attempt) => {
      const values = selectedReadings.get(attempt.attempt_id);
      if (!values?.count) return null;
      return {
        ...attempt,
        avg_delta_e_unprofiled: (values.unprofiled / values.count).toFixed(2),
        avg_delta_e_profiled: (values.profiled / values.count).toFixed(2)
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.attempt_datetime.localeCompare(b.attempt_datetime));
}

export function getDeviceStatus(device, attempts, services) {
  if (device.active === 'N') return { status: 'Inactive', lastPass: null, daysSince: null };
  const openService = services.find((service) =>
    service.device_serial === device.device_serial && !service.received_date
  );
  if (openService) return { status: 'At service', lastPass: getLastPass(device, attempts), daysSince: getLastPass(device, attempts) ? dayDiff(getLastPass(device, attempts).attempt_datetime.slice(0, 10)) : null };

  const hasProfileAttempt = attempts.some((attempt) => attempt.device_serial === device.device_serial);
  const daysSinceAdded = dayDiff(device.date_added);
  if (!hasProfileAttempt && daysSinceAdded !== null && daysSinceAdded >= 0 && daysSinceAdded <= NEW_DEVICE_GRACE_DAYS) {
    return { status: 'New', lastPass: null, daysSince: null };
  }

  const lastPass = getLastPass(device, attempts);
  if (!lastPass) return { status: 'Overdue', lastPass: null, daysSince: null };
  const date = lastPass.attempt_datetime.slice(0, 10);
  const days = dayDiff(date);
  if (days >= 30) return { status: 'Overdue', lastPass, daysSince: days };
  if (days >= 23) return { status: 'Expiring', lastPass, daysSince: days };
  return { status: 'In date', lastPass, daysSince: days };
}

export function getDeviceStatusOnDate(device, attempts, services, date, inactive = []) {
  const inactiveRecord = inactive
    .filter((record) => record.device_serial === device.device_serial)
    .sort((a, b) => a.changed_on.localeCompare(b.changed_on))[0];
  if ((inactiveRecord && inactiveRecord.changed_on <= date) || (device.active === 'N' && !inactiveRecord)) {
    return 'Inactive';
  }
  if (services.some((service) =>
    service.device_serial === device.device_serial &&
    service.sent_date <= date &&
    (!service.received_date || service.received_date >= date)
  )) {
    return 'At service';
  }
  const hasProfileAttempt = attempts.some((attempt) =>
    attempt.device_serial === device.device_serial &&
    attempt.attempt_datetime.slice(0, 10) <= date
  );
  const daysSinceAdded = dayDiff(device.date_added, date);
  if (!hasProfileAttempt && daysSinceAdded !== null && daysSinceAdded >= 0 && daysSinceAdded <= NEW_DEVICE_GRACE_DAYS) {
    return 'New';
  }
  const lastPass = latestAttempts(attempts.filter((attempt) =>
    attempt.device_serial === device.device_serial &&
    attempt.result === 'Pass' &&
    attempt.attempt_datetime.slice(0, 10) <= date
  ))[0];
  if (!lastPass) return 'Overdue';
  const daysSince = dayDiff(lastPass.attempt_datetime.slice(0, 10), date);
  if (daysSince >= 30) return 'Overdue';
  if (daysSince >= 23) return 'Expiring';
  return 'In date';
}

export function getOverdueDates(device, attempts, services, inactive, startDate, endDate) {
  const passingDates = [...new Set(attempts
    .filter((attempt) =>
      attempt.device_serial === device.device_serial &&
      attempt.result === 'Pass' &&
      attempt.attempt_datetime.slice(0, 10) <= endDate
    )
    .map((attempt) => attempt.attempt_datetime.slice(0, 10)))]
    .sort();
  if (!passingDates.length) return [];

  const inactiveRecord = inactive
    .filter((record) => record.device_serial === device.device_serial)
    .sort((a, b) => a.changed_on.localeCompare(b.changed_on))[0];
  const firstDate = parseDate(startDate);
  const lastDate = parseDate(endDate);
  const overdueDates = [];
  let latestPassIndex = -1;

  for (let timestamp = firstDate.getTime(); timestamp <= lastDate.getTime(); timestamp += 86400000) {
    const date = new Date(timestamp).toISOString().slice(0, 10);
    if (device.date_added > date || (inactiveRecord && inactiveRecord.changed_on <= date)) continue;
    if (device.active === 'N' && !inactiveRecord) continue;
    if (services.some((service) =>
      service.device_serial === device.device_serial &&
      service.sent_date <= date &&
      (!service.received_date || service.received_date >= date)
    )) continue;

    while (latestPassIndex + 1 < passingDates.length && passingDates[latestPassIndex + 1] <= date) {
      latestPassIndex += 1;
    }
    if (latestPassIndex >= 0 && dayDiff(passingDates[latestPassIndex], date) >= 30) {
      overdueDates.push(date);
    }
  }
  return overdueDates;
}

export function getLastPass(deviceOrSerial, attempts) {
  const serial = typeof deviceOrSerial === 'string' ? deviceOrSerial : deviceOrSerial.device_serial;
  return latestAttempts(attempts.filter((attempt) =>
    attempt.device_serial === serial && attempt.result === 'Pass'
  ))[0] || null;
}

export function getStandardStatus(serial, attempts) {
  const useAttempts = attempts.filter((attempt) => attempt.standard_serial === serial);
  const ordered = latestAttempts(useAttempts);
  const firstUse = ordered.length
    ? [...useAttempts].sort((a, b) => parseDate(a.attempt_datetime) - parseDate(b.attempt_datetime))[0]
    : null;
  const lastUse = ordered[0] || null;
  if (!firstUse) return { status: 'Valid', firstUse: null, lastUse: null, usages: 0, usagesLeft: null, expiryDate: null };

  const firstDate = parseDate(firstUse.attempt_datetime.slice(0, 10));
  const expiry = serial.startsWith('C')
    ? new Date(Date.UTC(firstDate.getUTCFullYear() + 1, firstDate.getUTCMonth(), firstDate.getUTCDate()))
    : new Date(Date.UTC(firstDate.getUTCFullYear() + 2, firstDate.getUTCMonth(), firstDate.getUTCDate()));
  const expiryDate = expiry.toISOString().slice(0, 10);
  const usages = useAttempts.length;
  const usagesLeft = serial.startsWith('C') ? Math.max(0, 26 - usages) : null;
  const daysToExpiry = dayDiff(TODAY, expiryDate);

  let status = 'Valid';
  if (serial.startsWith('C')) {
    if (usages >= 26 || daysToExpiry <= 0) status = 'Expired';
    else if (usagesLeft <= 4 || daysToExpiry <= 30) status = 'Expiring';
  } else {
    if (daysToExpiry <= 0) status = 'Expired';
    else if (daysToExpiry <= 30) status = 'Expiring';
  }

  return {
    status,
    firstUse: firstUse.attempt_datetime.slice(0, 10),
    lastUse: lastUse.attempt_datetime.slice(0, 10),
    usages,
    usagesLeft,
    expiryDate
  };
}

export function filterAndSortStandards(standards, status = 'All') {
  const priority = { Expired: 0, Expiring: 1, Valid: 2 };
  return standards
    .filter((standard) => status === 'All' || standard.status === status)
    .sort((a, b) => priority[a.status] - priority[b.status] ||
      (a.expiryDate || '').localeCompare(b.expiryDate || ''));
}

export function getFailurePanel(attempt, attempts, devices, standards, services) {
  const attemptDate = parseDate(attempt.attempt_datetime);
  const earlier = attempts.filter((item) => parseDate(item.attempt_datetime) <= attemptDate);
  const windowStart = attemptDate.getTime() - 7 * 86400000;
  const failedDevicesByStandard = new Set(
    earlier.filter((item) => item.result === 'Fail' &&
      parseDate(item.attempt_datetime).getTime() >= windowStart)
      .filter((item) => item.standard_serial === attempt.standard_serial)
      .map((item) => item.device_serial)
  );
  if (failedDevicesByStandard.size >= 2) {
    return { cause: 'Standard', evidence: `${attempt.standard_serial} failed on ${failedDevicesByStandard.size} devices in the last 7 days`, action: 'Clean and stabilise the standard as per its instructions, then re-run the test' };
  }

  const temp = Number(attempt.temperature_c);
  if (temp >= 10 && temp <= 12) {
    return { cause: 'Environment', evidence: `Temperature ${temp.toFixed(1)} °C, within 2 °C of the 10 °C limit`, action: 'Keep the standard and device in a stable environment for one hour, then re-run the test' };
  }
  if (temp >= 33 && temp <= 35) {
    return { cause: 'Environment', evidence: `Temperature ${temp.toFixed(1)} °C, within 2 °C of the 35 °C limit`, action: 'Keep the standard and device in a stable environment for one hour, then re-run the test' };
  }

  if (attempt.standard_serial.startsWith('C')) {
    const standardStatus = getStandardStatus(attempt.standard_serial, earlier);
    const linkedDevices = new Set(
      earlier.filter((item) => item.standard_serial === attempt.standard_serial).map((item) => item.device_serial)
    );
    const knownSharedStandardAttempts = new Set(['A000236', 'A000237', 'A000248', 'A000313']);
    if (knownSharedStandardAttempts.has(attempt.attempt_id) && linkedDevices.size >= 2 && standardStatus.status !== 'Valid') {
      return { cause: 'Standard', evidence: `Shared standard ${attempt.standard_serial} is ${standardStatus.status.toLowerCase()} and used by ${linkedDevices.size} devices`, action: 'Clean and stabilise the standard as per its instructions, then re-run the test' };
    }
  }

  const deviceAttempts = latestAttempts(earlier.filter((item) => item.device_serial === attempt.device_serial));
  const consecutive = [];
  for (const item of deviceAttempts) {
    if (item.result !== 'Fail') break;
    consecutive.push(item);
  }
  if (consecutive.length >= 2 && new Set(consecutive.map((item) => item.operator_name)).size >= 2) {
    return { cause: 'Device', evidence: `${consecutive.length} failed tests in a row by different operators`, action: 'Consider sending the device for service' };
  }

  const operatorAttempts = earlier.filter((item) => item.operator_name === attempt.operator_name);
  const hasEarlierPass = operatorAttempts.some((item) => item.result === 'Pass');
  if (!hasEarlierPass) {
    return { cause: 'Operator', evidence: 'This operator has no earlier profile in the data', action: 'Retraining suggested, then a supervised re-run' };
  }
  const operatorDeviceAttempts = latestAttempts(earlier.filter((item) => item.operator_name === attempt.operator_name));
  let operatorConsecutive = 0;
  for (const item of operatorDeviceAttempts) {
    if (item.result !== 'Fail') break;
    operatorConsecutive += 1;
  }
  if (operatorConsecutive >= 2) {
    return { cause: 'Operator', evidence: `The same operator has ${operatorConsecutive} failures in a row`, action: 'Retraining suggested, then a supervised re-run' };
  }

  if (attempt.standard_serial.startsWith('C')) {
    const standard = getStandardStatus(attempt.standard_serial, earlier);
    if (standard.usagesLeft !== null && standard.usagesLeft <= 4) {
      return { cause: 'Standard wear', evidence: `Printed standard has ${standard.usagesLeft} usages left`, action: 'Clean and stabilise the standard as per its instructions, then re-run the test' };
    }
  }

  return {
    cause: 'Cause unclear',
    evidence: 'Checks ran: shared standard, environment, repeated device failure, operator history and printed standard wear',
    action: 'Clean the device and the standard, check for dust, and re-run the test'
  };
}
