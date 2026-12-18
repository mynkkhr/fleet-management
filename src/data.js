async function readCsv(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path}`);
  const text = await response.text();
  const lines = text.trim().split(/\r?\n/);
  const headers = lines.shift().split(',');
  return lines.filter(Boolean).map((line) => {
    const values = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((value) =>
      value.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')
    ) || line.split(',');
    return Object.fromEntries(headers.map((header, index) => [header.trim(), (values[index] || '').trim()]));
  });
}

export async function loadData() {
  const [
    organisations, sites, users, access, devices, attempts, patchReadings, services, inactive
  ] = await Promise.all([
    readCsv('data/organisations.csv'),
    readCsv('data/sites.csv'),
    readCsv('data/users.csv'),
    readCsv('data/user_site_access.csv'),
    readCsv('data/devices.csv'),
    readCsv('data/profiling_attempts.csv'),
    readCsv('data/patch_readings.csv'),
    readCsv('data/service_records.csv'),
    readCsv('data/inactive_log.csv')
  ]);
  return { organisations, sites, users, access, devices, attempts, patchReadings, services, inactive };
}
