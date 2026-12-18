import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { loadData } from './data.js';
import {
  TODAY,
  dayDiff,
  parseDate,
  getPeriodDateRange,
  getDeviceStatus,
  getDeviceStatusOnDate,
  getLastPass,
  getStandardStatus,
  getFailurePanel,
  getOverdueDates,
  getSiteScopedData,
  filterAndSortStandards,
  getTrendSeries,
  latestAttempts
} from './calculations.js';

const statusClass = {
  Overdue: 'status-overdue',
  Expiring: 'status-expiring',
  'In date': 'status-indate',
  'At service': 'status-service',
  New: 'status-new',
  Inactive: 'status-inactive'
};

function formatShortDate(value) {
  if (!value) return '';
  const date = new Date(value + 'T00:00:00Z');
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date);
}

function StatusChip({ status, tailwind = false }) {
  if (tailwind) {
    const colorClass = {
      Overdue: 'tw-bg-[#FBE9E6] tw-text-overdue',
      Expiring: 'tw-bg-[#FDF0D2] tw-text-expiring',
      'In date': 'tw-bg-[#E1F3EA] tw-text-indate',
      Valid: 'tw-bg-[#E1F3EA] tw-text-indate',
      Expired: 'tw-bg-[#FBE9E6] tw-text-overdue',
      'At service': 'tw-bg-[#E4ECF8] tw-text-service',
      New: 'tw-bg-[#E8ECF0] tw-text-muted',
      Inactive: 'tw-bg-[#E8ECF0] tw-text-muted'
    }[status] || 'tw-bg-[#E8ECF0] tw-text-muted';
    const shapeClass = {
      Overdue: 'tw-rotate-45 tw-bg-overdue',
      Expired: 'tw-rotate-45 tw-bg-overdue',
      Expiring: 'tw-rounded-full tw-bg-expiring',
      'In date': 'tw-rounded-[2px] tw-bg-indate',
      Valid: 'tw-rounded-[2px] tw-bg-indate',
      'At service': 'tw-rounded-full tw-border-2 tw-border-service',
      New: 'tw-border tw-border-muted',
      Inactive: 'tw-border tw-border-muted'
    }[status] || 'tw-border tw-border-muted';
    return <span className={`tw-inline-flex tw-w-max tw-items-center tw-gap-2 tw-rounded-full tw-px-2.5 tw-py-1.5 tw-text-xs tw-font-semibold ${colorClass}`}>
      <i aria-hidden="true" className={`tw-inline-block tw-h-2 tw-w-2 ${shapeClass}`} />{status}
    </span>;
  }
  return <span className={`chip ${statusClass[status] || ''}`}><i aria-hidden="true" />{status}</span>;
}

function ResultChip({ result, label }) {
  const passed = result === 'Pass';
  return (
    <span className={`tw-inline-flex tw-items-center tw-gap-2 tw-rounded-full tw-px-2.5 tw-py-1.5 tw-text-xs tw-font-semibold ${passed ? 'tw-bg-[#E1F3EA] tw-text-indate' : 'tw-bg-[#FBE9E6] tw-text-overdue'}`}>
      <i aria-hidden="true" className={`tw-inline-block tw-h-2 tw-w-2 ${passed ? 'tw-rounded-full tw-bg-indate' : 'tw-rotate-45 tw-bg-overdue'}`} />
      {label || (passed ? 'Passed' : 'Failed')}
    </span>
  );
}

function Header({ user, navigate }) {
  const tab = window.location.hash.slice(1).split('/')[0] || 'board';
  return (
    <header className="tw-app-header tw-border-b tw-border-line tw-bg-white print:tw-hidden">
      <div className="tw-mx-auto tw-flex tw-min-h-16 tw-max-w-[1280px] tw-flex-wrap tw-items-center tw-justify-between tw-gap-6 tw-px-4 md:tw-px-8">
        <div className="tw-flex tw-shrink-0 tw-items-center tw-gap-2.5 tw-font-heading tw-text-base tw-font-semibold max-sm:tw-text-sm">
          <span className="tw-text-2xl tw-text-accent" aria-hidden="true">◎</span>
          Fleet management for Color Instruments
        </div>
        <nav className="tw-order-3 tw-flex tw-w-full tw-gap-1 tw-overflow-x-auto lg:tw-order-none lg:tw-w-auto" aria-label="Main">
          {[['board', 'Fleet board'], ['standards', 'Color standards'], ['proof', 'Proof export'], ['alerts', 'Alerts']].map(([route, label]) =>
            <button key={route} className={`tw-min-h-11 tw-shrink-0 tw-border-0 tw-border-b-[3px] tw-border-solid tw-bg-transparent tw-px-3.5 tw-py-2.5 tw-text-sm ${tab === route ? 'tw-border-b-accent tw-font-semibold tw-text-accent' : 'tw-border-b-transparent tw-text-[#2B3946] hover:tw-text-accent'}`} aria-current={tab === route ? 'page' : undefined} onClick={() => navigate(route)}>{label}</button>
          )}
        </nav>
        <div className="tw-text-right tw-text-xs tw-text-muted max-sm:tw-hidden"><b className="tw-block tw-text-[13px] tw-text-ink">{user?.user_name}</b>{user?.role?.replaceAll('_', ' ')}</div>
      </div>
    </header>
  );
}

function ProfileTimeline({ deviceSerial, attempts, services, devices, isNew }) {
  const [tooltip, setTooltip] = useState(null);
  const hideTimer = useRef(null);
  const start = Date.parse('2026-07-01T00:00:00Z');
  const end = Date.parse('2026-12-12T00:00:00Z');
  const span = end - start;
  const position = (value) => {
    const time = typeof value === 'string'
      ? Date.parse(value.length === 10 ? `${value}T00:00:00Z` : `${value.replace(' ', 'T')}Z`)
      : value;
    return Math.max(0, Math.min(100, ((time - start) / span) * 100));
  };
  const deviceAttempts = latestAttempts(attempts.filter((attempt) => attempt.device_serial === deviceSerial));
  const inPeriod = [...deviceAttempts].reverse().filter((attempt) =>
    Date.parse(attempt.attempt_datetime.replace(' ', 'T') + 'Z') >= start &&
    Date.parse(attempt.attempt_datetime.replace(' ', 'T') + 'Z') <= end
  );
  const passes = inPeriod.filter((attempt) => attempt.result === 'Pass');
  const deviceServices = services.filter((service) =>
    service.device_serial === deviceSerial &&
    Date.parse(service.sent_date + 'T00:00:00Z') <= end &&
    (!service.received_date || Date.parse(service.received_date + 'T00:00:00Z') >= start)
  );
  const sameDayPositions = new Map();
  const showTooltip = (attempt, target) => {
    window.clearTimeout(hideTimer.current);
    const rect = target.getBoundingClientRect();
    const width = 300;
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
    const top = rect.top > 170 ? rect.top - 10 : rect.bottom + 10;
    setTooltip({ attempt, left, top, above: rect.top > 170 });
  };
  const scheduleHide = () => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setTooltip(null), 180);
  };

  const tooltipPanel = tooltip?.attempt.result === 'Fail'
    ? getFailurePanel(tooltip.attempt, attempts, devices, [], services)
    : null;

  return (
    <div className="tw-relative tw-h-8 tw-min-w-[220px] tw-border-r-2 tw-border-ink">
      <div className="tw-absolute tw-inset-x-0 tw-top-[11px] tw-h-1.5 tw-rounded-sm tw-bg-[#EEF1F4]" />
      {passes.map((attempt) => {
        const passTime = Date.parse(attempt.attempt_datetime.replace(' ', 'T') + 'Z');
        const validEnd = Math.min(end, passTime + 30 * 86400000);
        const left = position(passTime);
        const width = Math.max(1, ((validEnd - passTime) / span) * 100);
        return <span key={attempt.attempt_id} aria-hidden="true" className="tw-absolute tw-top-[10px] tw-h-2 tw-bg-[#2E8B69]" style={{ left: `${left}%`, width: `${width}%` }} />;
      })}
      {passes.length === 0 && !isNew &&
        <span aria-hidden="true" className="tw-absolute tw-left-0 tw-top-[10px] tw-z-[1] tw-h-2 tw-w-full tw-bg-[repeating-linear-gradient(135deg,#C8483A_0_3px,#FBE9E6_3px_6px)]" />}
      {passes.map((attempt, index) => {
        const passTime = Date.parse(attempt.attempt_datetime.replace(' ', 'T') + 'Z');
        const expiryTime = passTime + 30 * 86400000;
        const nextPassTime = index + 1 < passes.length
          ? Date.parse(passes[index + 1].attempt_datetime.replace(' ', 'T') + 'Z')
          : end;
        if (expiryTime >= nextPassTime || expiryTime >= end) return null;
        const left = ((Math.max(start, expiryTime) - start) / span) * 100;
        const right = ((Math.min(end, nextPassTime) - start) / span) * 100;
        return <span key={`overdue-${attempt.attempt_id}`} aria-hidden="true" className="tw-absolute tw-top-[10px] tw-z-[1] tw-h-2 tw-bg-[repeating-linear-gradient(135deg,#C8483A_0_3px,#FBE9E6_3px_6px)]" style={{ left: `${left}%`, width: `${Math.max(1, right - left)}%` }} />;
      })}
      {deviceServices.map((service) => {
        const left = position(service.sent_date);
        const rightDate = service.received_date || '2026-12-12';
        const right = position(rightDate);
        return <span key={service.service_id} aria-hidden="true" className="tw-absolute tw-top-[5px] tw-z-[2] tw-h-[18px] tw-border tw-border-[#5B759C] tw-bg-[repeating-linear-gradient(135deg,#7D95B8_0_3px,#E4ECF8_3px_6px)]" style={{ left: `${left}%`, width: `${Math.max(1, right - left)}%` }} />;
      })}
      {inPeriod.map((attempt) => {
        const attemptTime = Date.parse(attempt.attempt_datetime.replace(' ', 'T') + 'Z');
        const day = attempt.attempt_datetime.slice(0, 10);
        const sameDayIndex = sameDayPositions.get(day) || 0;
        sameDayPositions.set(day, sameDayIndex + 1);
        const panel = attempt.result === 'Fail' ? getFailurePanel(attempt, attempts, devices, [], services) : null;
        const label = `${attempt.result} on ${attempt.attempt_datetime} by ${attempt.operator_name}; standard ${attempt.standard_serial}; temperature ${attempt.temperature_c} C; unprofiled delta E ${attempt.avg_delta_e_unprofiled}; profiled delta E ${attempt.avg_delta_e_profiled}${panel ? `; likely cause ${panel.cause}: ${panel.evidence}` : ''}`;
        return (
          <button
            key={attempt.attempt_id}
            type="button"
            aria-label={label}
            className={`tw-absolute tw-z-[4] tw-h-2.5 tw-w-2.5 tw-p-0 tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-accent focus-visible:tw-ring-offset-2 ${attempt.result === 'Fail' ? 'tw-rotate-45 tw-border tw-border-white tw-bg-overdue' : 'tw-rounded-full tw-border-2 tw-border-[#17604A] tw-bg-white'}`}
            style={{ left: `${position(attemptTime)}%`, top: `${8 + (sameDayIndex % 3) * 5}px`, marginLeft: '-5px' }}
            onMouseEnter={(event) => showTooltip(attempt, event.currentTarget)}
            onMouseLeave={scheduleHide}
            onFocus={(event) => showTooltip(attempt, event.currentTarget)}
            onBlur={scheduleHide}
          />
        );
      })}
      <span aria-hidden="true" className="tw-absolute tw-right-[-3px] tw-top-[7px] tw-h-[14px] tw-w-0.5 tw-bg-ink" />
      {tooltip && createPortal(
        <div
          role="tooltip"
          className="tw-fixed tw-z-50 tw-w-[300px] tw-rounded-lg tw-border tw-border-line tw-bg-white tw-p-3 tw-text-left tw-text-xs tw-leading-5 tw-text-ink tw-shadow-xl"
          style={{ left: tooltip.left, top: tooltip.top, transform: tooltip.above ? 'translateY(-100%)' : undefined }}
          onMouseEnter={() => window.clearTimeout(hideTimer.current)}
          onMouseLeave={scheduleHide}
        >
          <div className="tw-mb-1 tw-flex tw-items-center tw-justify-between tw-gap-2">
            <b className={tooltip.attempt.result === 'Fail' ? 'tw-text-overdue' : 'tw-text-indate'}>
              {tooltip.attempt.result === 'Fail' ? 'Failed test' : 'Passed test'}
            </b>
            <span>{tooltip.attempt.attempt_datetime}</span>
          </div>
          <div><b>Operator:</b> {tooltip.attempt.operator_name}</div>
          <div><b>Standard:</b> {tooltip.attempt.standard_serial}</div>
          <div><b>Temperature:</b> {tooltip.attempt.temperature_c} °C</div>
          <div><b>ΔE:</b> {tooltip.attempt.avg_delta_e_unprofiled} before · {tooltip.attempt.avg_delta_e_profiled} after</div>
          {tooltipPanel && <div className="tw-mt-1 tw-border-t tw-border-line tw-pt-1"><b>Likely cause: {tooltipPanel.cause}.</b> {tooltipPanel.evidence}</div>}
        </div>,
        document.body
      )}
    </div>
  );
}

function Board({ data, user, navigate }) {
  const [query, setQuery] = useState('');
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [newSerial, setNewSerial] = useState('');
  const [newSite, setNewSite] = useState(() => user?.role === 'site_quality_manager'
    ? data.access.find((row) => row.user_id === user.user_id)?.site_id || ''
    : 'all');
  const [addMessage, setAddMessage] = useState('');
  const [addedDevices, setAddedDevices] = useState([]);
  const [siteFilter, setSiteFilter] = useState(() => ({ userId: user?.user_id, value: 'all' }));
  const groupSiteFilter = siteFilter.userId === user?.user_id ? siteFilter.value : 'all';
  const assignedSiteId = user?.role === 'site_quality_manager'
    ? data.siteIds[0] || 'none'
    : null;
  const activeSiteFilter = assignedSiteId || groupSiteFilter;
  const activeNewSite = assignedSiteId || newSite;
  const siteById = Object.fromEntries(data.sites.map((site) => [site.site_id, site]));
  const allDevices = [...data.devices, ...addedDevices.filter((device) => data.siteIds.includes(device.site_id))];
  const rows = allDevices.map((device) => {
    const result = getDeviceStatus(device, data.attempts, data.services);
    const latest = latestAttempts(data.attempts.filter((attempt) => attempt.device_serial === device.device_serial))[0] || null;
    const licenceRemaining = device.license_expiry ? dayDiff(TODAY, device.license_expiry) : null;
    const licence = device.device_type === 'benchtop'
      ? (licenceRemaining !== null && licenceRemaining <= 0 ? 'Expired'
        : licenceRemaining !== null && licenceRemaining <= 30 ? 'Expiring'
          : 'Valid')
      : null;
    return { ...device, ...result, latest, licence, siteName: siteById[device.site_id]?.city || siteById[device.site_id]?.site_name || device.site_id };
  }).filter((row) => row.status !== 'Inactive')
    .filter((row) => activeSiteFilter === 'all' || row.site_id === activeSiteFilter)
    .filter((row) => !query || row.device_serial.toLowerCase().includes(query.toLowerCase()) || row.model.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      const order = { Overdue: 0, Expiring: 1, 'In date': 2, 'At service': 3, New: 4 };
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      return (b.daysSince || 0) - (a.daysSince || 0);
    });

  const counts = ['Overdue', 'Expiring', 'In date', 'At service', 'New'].reduce((out, status) =>
    ({ ...out, [status]: rows.filter((row) => row.status === status).length }), {});
  const failed = rows.filter((row) => row.latest?.result === 'Fail').length;
  const activeNotService = rows.filter((row) => row.status !== 'At service' && row.status !== 'New');
  const rate = activeNotService.length
    ? Math.round(activeNotService.filter((row) => row.status === 'In date' || row.status === 'Expiring').length / activeNotService.length * 100)
    : 0;
  const risks = rows.filter((row) => {
    if (!row.license_expiry) return false;
    const pass = row.lastPass ? row.lastPass.attempt_datetime.slice(0, 10) : null;
    const nextProfile = pass ? new Date(Date.parse(pass + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10) : 'Never';
    return row.license_expiry < (pass ? nextProfile : '9999-12-31');
  });

  const options = user?.role === 'group_quality_manager'
    ? [{ site_id: 'all', site_name: 'All sites' }, ...data.sites]
    : data.sites.filter((site) => activeSiteFilter === site.site_id);

  const comparison = data.sites.map((site) => {
    const siteRows = allDevices
      .filter((device) => device.site_id === site.site_id)
      .map((device) => ({ ...device, status: getDeviceStatus(device, data.attempts, data.services).status }))
      .filter((device) => device.status !== 'Inactive');
    const counted = siteRows.filter((device) => device.status !== 'At service' && device.status !== 'New');
    const inDate = counted.filter((device) => device.status === 'In date' || device.status === 'Expiring').length;
    const latestFailed = siteRows.filter((device) => {
      const latest = latestAttempts(data.attempts.filter((attempt) => attempt.device_serial === device.device_serial))[0];
      return latest?.result === 'Fail';
    }).length;
    return {
      site,
      total: counted.length,
      rate: counted.length ? Math.round(inDate / counted.length * 100) : 0,
      overdue: siteRows.filter((device) => device.status === 'Overdue').length,
      expiring: siteRows.filter((device) => device.status === 'Expiring').length,
      inDate: siteRows.filter((device) => device.status === 'In date').length,
      atService: siteRows.filter((device) => device.status === 'At service').length,
      latestFailed
    };
  });
  const allComparisonRow = {
    site: { site_id: 'all', site_name: 'All sites' },
    total: activeNotService.length,
    rate,
    overdue: counts.Overdue,
    expiring: counts.Expiring,
    inDate: counts['In date'],
    atService: counts['At service'],
    latestFailed: failed
  };
  const modalSites = user?.role === 'site_quality_manager'
    ? data.sites.filter((site) => site.site_id === activeNewSite)
    : data.sites;

  return (
    <main className="tw-board tw-mx-auto tw-flex tw-w-full tw-max-w-[1280px] tw-flex-col tw-gap-6 tw-bg-ground tw-px-4 tw-pb-14 tw-pt-8 tw-text-ink md:tw-px-8">
      <div className="tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-4">
        <div><h1 className="tw-m-0 tw-font-heading tw-text-3xl tw-font-semibold">Fleet board</h1><p className="tw-mb-0 tw-mt-1.5 tw-text-sm tw-text-muted">{activeSiteFilter === 'all' ? 'All sites' : siteById[activeSiteFilter]?.site_name}. Data as of 12 December 2026.</p></div>
        <button className="tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-accent tw-bg-accent tw-px-5 tw-font-semibold tw-text-white hover:tw-bg-[#0B4A72] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent" onClick={() => { setAddMessage(''); setNewSite(assignedSiteId || 'all'); setShowAddDevice(true); }}>+ Add device</button>
      </div>
      {showAddDevice &&
        <div className="tw-fixed tw-inset-0 tw-z-40 tw-grid tw-place-items-center tw-bg-ink/40 tw-p-4" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowAddDevice(false);
        }}>
          <section className="tw-flex tw-w-full tw-max-w-md tw-flex-col tw-gap-4 tw-rounded-xl tw-bg-white tw-p-6 tw-shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="add-device-title">
            <div className="tw-flex tw-items-center tw-justify-between tw-gap-4">
              <h2 id="add-device-title" className="tw-m-0 tw-font-heading tw-text-xl tw-font-semibold">Add device</h2>
              <button className="tw-h-11 tw-w-11 tw-rounded-lg tw-border tw-border-line tw-bg-white tw-text-2xl tw-text-muted hover:tw-bg-ground" onClick={() => setShowAddDevice(false)} aria-label="Close add device dialog">×</button>
            </div>
            <label className="tw-flex tw-flex-col tw-gap-1.5 tw-text-sm tw-font-medium tw-text-muted">
              Device serial
              <input className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-ink focus:tw-border-accent focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-accent/30" value={newSerial} onChange={(event) => setNewSerial(event.target.value)} placeholder="e.g. VH2-123456" autoFocus />
            </label>
            <label className="tw-flex tw-flex-col tw-gap-1.5 tw-text-sm tw-font-medium tw-text-muted">
              Site
              <select className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-ink focus:tw-border-accent focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-accent/30" value={activeNewSite} onChange={(event) => setNewSite(event.target.value)}>
                {user?.role !== 'site_quality_manager' && <option value="all" disabled>Choose a site</option>}
                {modalSites.map((site) => <option key={site.site_id} value={site.site_id}>{site.site_name}</option>)}
              </select>
            </label>
            {addMessage && <p className="tw-m-0 tw-rounded-lg tw-bg-[#E1F3EA] tw-p-3 tw-text-sm tw-text-indate">{addMessage}</p>}
            <div className="tw-mt-2 tw-flex tw-justify-end tw-gap-2">
              <button className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-4 tw-font-semibold hover:tw-bg-ground" onClick={() => setShowAddDevice(false)}>Cancel</button>
              <button
                className="tw-min-h-11 tw-rounded-lg tw-border tw-border-accent tw-bg-accent tw-px-4 tw-font-semibold tw-text-white disabled:tw-cursor-not-allowed disabled:tw-opacity-50"
                disabled={!newSerial.trim() || activeNewSite === 'all' || activeNewSite === 'none'}
                onClick={() => {
                  const serial = newSerial.trim();
                  if (allDevices.some((device) => device.device_serial === serial)) {
                    setAddMessage('This device is already on the board.');
                    return;
                  }
                  const device = {
                    device_serial: serial,
                    device_type: serial.startsWith('VB') ? 'benchtop' : 'handheld',
                    model: serial.startsWith('VB') ? 'Vireo B500' : 'Vireo H200',
                    site_id: activeNewSite,
                    date_added: '2026-12-12',
                    active: 'Y',
                    license_expiry: ''
                  };
                  setAddedDevices((current) => [...current, device]);
                  setNewSerial('');
                  setAddMessage(`Device ${serial} added.`);
                }}
              >Add device</button>
            </div>
          </section>
        </div>}
      {user?.role === 'group_quality_manager' && activeSiteFilter === 'all' &&
        <section className="tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-4" aria-labelledby="site-comparison-title">
          <div className="tw-mb-2 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-4 tw-gap-y-1">
            <h2 id="site-comparison-title" className="tw-m-0 tw-font-heading tw-text-lg tw-font-semibold">Site comparison</h2>
            <span className="tw-text-xs tw-text-muted">Lowest in-date rate first</span>
          </div>
          <div className="tw-overflow-x-auto tw-rounded-lg tw-border tw-border-line">
            <table className="tw-w-full tw-min-w-[900px] tw-table-fixed tw-border-collapse tw-bg-white tw-text-sm">
              <thead className="tw-bg-[#F8F9FA] tw-text-xs tw-text-[#3D4B59]">
                <tr>
                  <th className="tw-px-3 tw-py-2 tw-text-left tw-font-semibold" style={{ width: '20%' }}>Site</th>
                  <th className="tw-px-3 tw-py-2 tw-text-right tw-font-semibold" style={{ width: '11%' }}>Instruments<br />counted</th>
                  <th className="tw-px-3 tw-py-2 tw-text-right tw-font-semibold" style={{ width: '9%' }}>Overdue</th>
                  <th className="tw-px-3 tw-py-2 tw-text-right tw-font-semibold" style={{ width: '9%' }}>Expiring</th>
                  <th className="tw-px-3 tw-py-2 tw-text-right tw-font-semibold" style={{ width: '9%' }}>In date</th>
                  <th className="tw-px-3 tw-py-2 tw-text-right tw-font-semibold" style={{ width: '10%' }}>At service</th>
                  <th className="tw-px-3 tw-py-2 tw-text-right tw-font-semibold" style={{ width: '12%' }}>Latest attempt failed</th>
                  <th className="tw-px-3 tw-py-2 tw-text-left tw-font-semibold" style={{ width: '20%' }}>In-date rate</th>
                </tr>
              </thead>
              <tbody className="tw-divide-y tw-divide-[#E8ECF0]">
                {[...comparison].sort((a, b) => a.rate - b.rate).map((item) =>
                  <tr key={item.site.site_id} className="tw-cursor-pointer hover:tw-bg-[#F8FAFC]" onClick={() => setSiteFilter({ userId: user?.user_id, value: item.site.site_id })}>
                    <th scope="row" className="tw-px-3 tw-py-2 tw-text-left tw-font-semibold">
                      <button className="tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-font-semibold tw-text-[#0F4C75] focus-visible:tw-rounded focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent">
                        {item.site.city}
                      </button>
                    </th>
                    <td className="tw-px-3 tw-py-2 tw-text-right">{item.total}</td>
                    <td className={`tw-px-3 tw-py-2 tw-text-right ${item.overdue ? 'tw-font-semibold tw-text-overdue' : 'tw-text-muted'}`}>{item.overdue}</td>
                    <td className="tw-px-3 tw-py-2 tw-text-right">{item.expiring}</td>
                    <td className="tw-px-3 tw-py-2 tw-text-right">{item.inDate}</td>
                    <td className={`tw-px-3 tw-py-2 tw-text-right ${item.atService ? '' : 'tw-text-muted'}`}>{item.atService}</td>
                    <td className={`tw-px-3 tw-py-2 tw-text-right ${item.latestFailed ? 'tw-font-semibold tw-text-overdue' : 'tw-text-muted'}`}>{item.latestFailed}</td>
                    <td className="tw-px-3 tw-py-2">
                      <div className="tw-flex tw-items-center tw-gap-2">
                        <span className="tw-relative tw-h-2 tw-flex-1 tw-overflow-hidden tw-rounded-full tw-bg-[#E8ECF0]"><i className="tw-absolute tw-inset-y-0 tw-left-0 tw-rounded-full tw-bg-accent" style={{ width: `${item.rate}%` }} /></span>
                        <b className="tw-min-w-10 tw-text-right">{item.rate}%</b>
                      </div>
                    </td>
                  </tr>)}
              </tbody>
              <tfoot className="tw-border-t tw-border-line tw-bg-[#F8F9FA] tw-font-semibold">
                <tr className="tw-cursor-pointer" onClick={() => setSiteFilter({ userId: user?.user_id, value: 'all' })}>
                  <th scope="row" className="tw-px-3 tw-py-2 tw-text-left">
                    <button className="tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-font-semibold focus-visible:tw-rounded focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent">{allComparisonRow.site.site_name}</button>
                  </th>
                  <td className="tw-px-3 tw-py-2 tw-text-right">{allComparisonRow.total}</td>
                  <td className="tw-px-3 tw-py-2 tw-text-right">{allComparisonRow.overdue}</td>
                  <td className="tw-px-3 tw-py-2 tw-text-right">{allComparisonRow.expiring}</td>
                  <td className="tw-px-3 tw-py-2 tw-text-right">{allComparisonRow.inDate}</td>
                  <td className="tw-px-3 tw-py-2 tw-text-right">{allComparisonRow.atService}</td>
                  <td className="tw-px-3 tw-py-2 tw-text-right">{allComparisonRow.latestFailed}</td>
                  <td className="tw-px-3 tw-py-2">
                    <div className="tw-flex tw-items-center tw-gap-2">
                      <span className="tw-relative tw-h-2 tw-flex-1 tw-overflow-hidden tw-rounded-full tw-bg-[#E8ECF0]"><i className="tw-absolute tw-inset-y-0 tw-left-0 tw-rounded-full tw-bg-accent" style={{ width: `${allComparisonRow.rate}%` }} /></span>
                      <b className="tw-min-w-10 tw-text-right">{allComparisonRow.rate}%</b>
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>}
      <section className="tw-grid tw-grid-cols-2 tw-gap-3 sm:tw-grid-cols-3 lg:tw-grid-cols-7">
        {['Overdue', 'Expiring', 'In date', 'At service', 'New'].map((status) =>
          <div className="tw-flex tw-min-h-[100px] tw-flex-col tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-4" key={status}><StatusChip status={status} tailwind /><strong className="tw-font-heading tw-text-4xl tw-font-semibold">{counts[status]}</strong></div>)}
        <div className="tw-flex tw-min-h-[100px] tw-flex-col tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-4"><span className="tw-text-sm tw-font-semibold">Latest attempt failed</span><strong className="tw-font-heading tw-text-4xl tw-font-semibold">{failed}</strong></div>
        <div className="tw-flex tw-min-h-[100px] tw-flex-col tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-4"><span className="tw-text-sm tw-font-semibold">In-date rate</span><strong className="tw-font-heading tw-text-4xl tw-font-semibold">{rate}%</strong><small className="tw-text-xs tw-text-muted">{activeNotService.filter((row) => row.status === 'In date' || row.status === 'Expiring').length} of {activeNotService.length}</small></div>
      </section>
      {risks.length > 0 &&
        <section className="tw-rounded-xl tw-border tw-border-[#E3B5AD] tw-border-l-4 tw-border-l-overdue tw-bg-white tw-p-4">
          <h2 className="tw-m-0 tw-mb-2.5 tw-flex tw-items-center tw-gap-2 tw-font-heading tw-text-lg tw-font-semibold tw-text-[#7E1F13]">At risk: cannot re-profile <span className="tw-rounded-full tw-bg-[#FBE9E6] tw-px-2 tw-py-1 tw-text-xs tw-text-overdue">{risks.length}</span></h2>
          <div className="tw-overflow-x-auto">
          <table className="tw-w-full tw-min-w-[850px] tw-table-fixed tw-border-collapse tw-bg-white tw-text-sm">
            <thead className="tw-bg-[#F8F9FA] tw-text-xs tw-text-[#3D4B59]"><tr><th className="tw-w-[23%] tw-p-2.5 tw-text-left">Instrument</th><th className="tw-w-[16%] tw-p-2.5 tw-text-left">Site</th><th className="tw-w-[24%] tw-p-2.5 tw-text-left">License</th><th className="tw-w-[14%] tw-p-2.5 tw-text-left">Profile ends</th><th className="tw-w-[12%] tw-p-2.5 tw-text-left">Status</th><th className="tw-w-[11%] tw-p-2.5" /></tr></thead>
            <tbody className="tw-divide-y tw-divide-[#E8ECF0]">{risks.map((row) => {
              const nextProfile = row.lastPass
                ? new Date(Date.parse(row.lastPass.attempt_datetime.slice(0, 10) + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10)
                : null;
              const licenceText = row.licence === 'Expired'
                ? `License expired ${formatShortDate(row.license_expiry)}`
                : `License expires ${formatShortDate(row.license_expiry)}`;
              return (
                <tr key={row.device_serial}>
                  <td className="tw-p-2.5"><b className="tw-font-mono tw-font-semibold">{row.device_serial}</b><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{row.model}, {row.device_type}</small></td>
                  <td className="tw-p-2.5">{row.siteName}</td>
                  <td className="tw-p-2.5"><span className="tw-inline-flex tw-rounded-md tw-bg-[#FBE9E6] tw-px-2 tw-py-1.5 tw-text-xs tw-text-overdue">{licenceText}</span></td>
                  <td className="tw-p-2.5">{nextProfile ? formatShortDate(nextProfile) : 'Never profiled'}</td>
                  <td className="tw-p-2.5"><StatusChip status={row.status} tailwind /></td>
                  <td className="tw-p-2.5"><button className="tw-min-h-11 tw-border-0 tw-bg-transparent tw-font-semibold tw-text-[#0F4C75] hover:tw-underline" onClick={() => navigate(`detail/${row.device_serial}`)}>Open</button></td>
                </tr>
              );
            })}</tbody>
          </table>
          </div>
        </section>}
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
        <input className="tw-min-h-11 tw-w-full tw-max-w-80 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink placeholder:tw-text-[#8795A3] focus:tw-border-accent focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-accent/30" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by serial number or model" aria-label="Search instruments" />
        {user?.role !== 'site_quality_manager' &&
          <select className="tw-min-h-11 tw-min-w-44 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm focus:tw-border-accent focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-accent/30" value={activeSiteFilter} onChange={(event) => setSiteFilter({ userId: user?.user_id, value: event.target.value })} aria-label="Site">
            {options.map((site) => <option key={site.site_id} value={site.site_id}>{site.site_name}</option>)}
          </select>}
        {user?.role === 'site_quality_manager' && <b className="tw-rounded-full tw-bg-[#E4ECF8] tw-px-3.5 tw-py-2 tw-text-sm tw-font-semibold tw-text-service">{siteById[activeSiteFilter]?.site_name}</b>}
        <span className="tw-text-sm tw-text-muted">{rows.length} instruments</span>
      </div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2 tw-text-xs tw-text-muted" aria-label="Timeline key">
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-h-2 tw-w-[22px] tw-bg-[#2E8B69]" />Profile valid (30 days)</span>
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-h-2 tw-w-[22px] tw-bg-[repeating-linear-gradient(135deg,#C8483A_0_3px,#FBE9E6_3px_6px)]" />No valid profile</span>
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-h-3.5 tw-w-[22px] tw-border tw-border-[#5B759C] tw-bg-[repeating-linear-gradient(135deg,#7D95B8_0_3px,#E4ECF8_3px_6px)]" />At service</span>
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-h-2.5 tw-w-2.5 tw-rounded-full tw-border-2 tw-border-[#17604A] tw-bg-white" />Profile passed</span>
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-h-2.5 tw-w-2.5 tw-rotate-45 tw-bg-overdue" />Attempt failed</span>
      </div>
      <div className="tw-overflow-x-auto tw-rounded-xl tw-border tw-border-line tw-bg-white">
        <table className="tw-w-full tw-min-w-[1180px] tw-table-fixed tw-border-collapse tw-bg-white tw-text-sm">
          <thead className="tw-bg-[#F8F9FA] tw-text-left tw-text-xs tw-text-[#3D4B59]"><tr>
            <th className="tw-w-[18%] tw-p-3 tw-font-semibold">Instrument</th><th className="tw-w-[9%] tw-p-3 tw-font-semibold">Site</th><th className="tw-w-[12%] tw-p-3 tw-font-semibold">Status</th><th className="tw-w-[15%] tw-p-3 tw-font-semibold">Last passing profile</th>
            <th className="tw-w-[27%] tw-p-3 tw-font-semibold">Last 6 months
              <div className="tw-mt-2 tw-grid tw-h-4 tw-grid-cols-6 tw-text-[11px] tw-font-medium tw-text-muted"><span>Jul</span><span className="tw-text-center">Aug</span><span className="tw-text-center">Sep</span><span className="tw-text-center">Oct</span><span className="tw-text-center">Nov</span><span className="tw-text-right">Dec</span></div>
            </th>
            <th className="tw-w-[14%] tw-p-3 tw-font-semibold">Flags</th><th className="tw-w-[5%] tw-p-3" />
          </tr></thead>
          <tbody className="tw-divide-y tw-divide-[#E8ECF0]">
            {rows.map((row) => (
              <tr key={row.device_serial} className="hover:tw-bg-[#F8FAFC]">
                <td className="tw-p-3"><b className="tw-font-mono tw-font-semibold tw-text-ink">{row.device_serial}</b><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{row.model}, {row.device_type}</small></td>
                <td className="tw-p-3">{row.siteName}</td>
                <td className="tw-p-3"><StatusChip status={row.status} tailwind /></td>
                <td className="tw-p-3">{row.lastPass ? <><b className={row.status === 'Overdue' ? 'tw-font-semibold tw-text-overdue' : 'tw-font-semibold'}>{row.daysSince} days ago</b><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{formatShortDate(row.lastPass.attempt_datetime.slice(0, 10))}</small></> : row.status === 'New' ? <><b className="tw-font-semibold">Never profiled</b><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">Profile test pending</small></> : <><b className="tw-font-semibold tw-text-overdue">Never profiled</b><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">Counts as Overdue</small></>}</td>
                <td className="tw-px-3 tw-py-2"><ProfileTimeline deviceSerial={row.device_serial} attempts={data.attempts} services={data.services} devices={allDevices} isNew={row.status === 'New'} /></td>
                <td className="tw-p-3">
                  {row.latest?.result === 'Fail' && <span className="tw-mb-1 tw-inline-flex tw-rounded-md tw-bg-[#FBE9E6] tw-px-2 tw-py-1.5 tw-text-xs tw-font-semibold tw-text-overdue">Latest attempt failed</span>}
                  {row.licence === 'Expired' && <span className="tw-mb-1 tw-inline-flex tw-rounded-md tw-bg-[#FBE9E6] tw-px-2 tw-py-1.5 tw-text-xs tw-font-semibold tw-text-overdue">License expired {formatShortDate(row.license_expiry)}</span>}
                  {row.licence === 'Expiring' && <span className="tw-mb-1 tw-inline-flex tw-rounded-md tw-bg-[#FDF0D2] tw-px-2 tw-py-1.5 tw-text-xs tw-font-semibold tw-text-expiring">License expires {formatShortDate(row.license_expiry)}</span>}
                  {!row.latest?.result && row.licence !== 'Expired' && row.licence !== 'Expiring' && <span className="tw-text-muted">None</span>}
                </td>
                <td className="tw-p-2"><button className="tw-h-11 tw-w-11 tw-rounded-lg tw-border tw-border-line tw-bg-white tw-text-2xl tw-text-[#0F4C75] hover:tw-bg-ground focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent" onClick={() => navigate(`detail/${row.device_serial}`)} aria-label={`Open ${row.device_serial}`}>›</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="7" className="tw-p-7 tw-text-center tw-text-muted">No instruments match</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function Detail({ serial, data, navigate }) {
  const [page, setPage] = useState(0);
  const [mode, setMode] = useState('All modes');
  const [color, setColor] = useState('All colors');
  const [period, setPeriod] = useState('Last 12 months');
  const [selectedAttemptId, setSelectedAttemptId] = useState(null);
  const [inactive, setInactive] = useState(false);
  const [reason, setReason] = useState('');
  const device = data.devices.find((item) => item.device_serial === serial);
  if (!device) return <main className="tw-mx-auto tw-w-full tw-max-w-[1280px] tw-px-4 tw-py-8 md:tw-px-8"><h1 className="tw-font-heading tw-text-3xl">Instrument not found</h1></main>;
  const status = getDeviceStatus(device, data.attempts, data.services);
  const attempts = latestAttempts(data.attempts.filter((item) => item.device_serial === serial));
  const latest = attempts[0];
  const selectedAttempt = selectedAttemptId
    ? attempts.find((attempt) => attempt.attempt_id === selectedAttemptId)
    : latest?.result === 'Fail' ? latest : null;
  const failurePanel = selectedAttempt?.result === 'Fail'
    ? getFailurePanel(selectedAttempt, data.attempts, data.devices, data.sites, data.services)
    : null;
  const services = data.services.filter((item) => item.device_serial === serial);
  const modes = [...new Set(data.patchReadings.map((reading) => reading.mode))].sort();
  const colors = [...new Set(data.patchReadings.map((reading) => reading.color))];
  const site = data.sites.find((item) => item.site_id === device.site_id);
  const standard = latest ? getStandardStatus(latest.standard_serial, data.attempts) : null;
  const pageRows = attempts.slice(page * 10, page * 10 + 10);
  const lastPassDate = status.lastPass?.attempt_datetime.slice(0, 10);
  const validUntil = lastPassDate
    ? new Date(Date.parse(`${lastPassDate}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10)
    : null;
  const expiringFrom = lastPassDate
    ? new Date(Date.parse(`${lastPassDate}T00:00:00Z`) + 23 * 86400000).toISOString().slice(0, 10)
    : null;
  const standardType = latest?.standard_serial.startsWith('C') ? 'Printed' : 'Tiles';

  return (
    <main className="tw-mx-auto tw-flex tw-w-full tw-max-w-[1280px] tw-flex-col tw-gap-6 tw-px-4 tw-pb-14 tw-pt-6 tw-text-ink md:tw-px-8">
      <div className="tw-text-sm tw-text-muted"><button className="tw-border-0 tw-bg-transparent tw-p-0 tw-font-semibold tw-text-[#0F4C75] hover:tw-underline" onClick={() => navigate('board')}>Fleet board</button><span> / {site?.city || site?.site_name} / {serial}</span></div>
      <div className="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-4">
        <div>
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
            <h1 className="tw-m-0 tw-font-heading tw-text-3xl tw-font-semibold md:tw-text-4xl">{serial}</h1>
            <StatusChip status={status.status} tailwind />
            {latest?.result === 'Fail' && <ResultChip result="Fail" label="Latest attempt failed" />}
          </div>
          <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-muted">{device.model} {device.device_type} · {site?.site_name} · added {formatShortDate(device.date_added)} {device.date_added?.slice(0, 4)}</p>
        </div>
        <button className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-5 tw-font-semibold hover:tw-bg-ground" onClick={() => setInactive(true)}>Mark inactive</button>
      </div>
      <section className="tw-grid tw-grid-cols-2 tw-gap-4 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5 sm:tw-grid-cols-3 lg:tw-grid-cols-5">
        <div><span className="tw-text-xs tw-text-muted">Last passing profile</span><strong className="tw-mt-1 tw-block tw-text-base">{lastPassDate ? `${formatShortDate(lastPassDate)} ${lastPassDate.slice(0, 4)}` : 'Never'}</strong><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{status.daysSince !== null ? `${status.daysSince} days ago${status.lastPass?.operator_name ? `, ${status.lastPass.operator_name}` : ''}` : 'No passing profile'}</small></div>
        <div><span className="tw-text-xs tw-text-muted">Profile valid until</span><strong className="tw-mt-1 tw-block tw-text-base">{validUntil ? `${formatShortDate(validUntil)} ${validUntil.slice(0, 4)}` : 'Not in date'}</strong><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{expiringFrom ? `Expiring from ${formatShortDate(expiringFrom)}` : 'No passing profile'}</small></div>
        <div><span className="tw-text-xs tw-text-muted">Latest attempt</span><strong className={`tw-mt-1 tw-block tw-text-base ${latest?.result === 'Fail' ? 'tw-text-overdue' : ''}`}>{latest?.result === 'Fail' ? 'Failed' : latest?.result === 'Pass' ? 'Passed' : 'None'}</strong><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{latest ? `Corrected delta E ${latest.avg_delta_e_profiled}` : 'No attempts'}</small></div>
        <div><span className="tw-text-xs tw-text-muted">Current standard</span><strong className="tw-mt-1 tw-block tw-text-base">{latest?.standard_serial || 'None'}</strong><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{standard ? `${standardType}, ${standard.usages}${standardType === 'Printed' ? ' of 26 usages' : ' usages'}, ${standard.status}` : 'No standard used'}</small></div>
        <div><span className="tw-text-xs tw-text-muted">License</span><strong className="tw-mt-1 tw-block tw-text-base">{device.device_type === 'benchtop' ? (device.license_expiry ? `${formatShortDate(device.license_expiry)} ${device.license_expiry.slice(0, 4)}` : 'Not set') : 'Not needed'}</strong><small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{device.device_type === 'benchtop' ? 'Tiles profiling license' : 'Printed standard'}</small></div>
      </section>
      <div className={`tw-grid tw-items-start tw-gap-6 ${selectedAttempt ? 'lg:tw-grid-cols-[1.55fr_1fr]' : 'lg:tw-grid-cols-1'}`}>
        <section className="tw-min-w-0 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5">
          <h2 className="tw-m-0 tw-font-heading tw-text-lg tw-font-semibold">Delta E trend</h2>
          <div className="tw-mt-3 tw-flex tw-flex-wrap tw-gap-3">
            <label className="tw-flex tw-flex-col tw-gap-1 tw-text-xs tw-text-muted">Mode<select className="tw-min-h-10 tw-min-w-36 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={mode} onChange={(event) => setMode(event.target.value)}><option>All modes</option>{modes.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="tw-flex tw-flex-col tw-gap-1 tw-text-xs tw-text-muted">Color<select className="tw-min-h-10 tw-min-w-36 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={color} onChange={(event) => setColor(event.target.value)}><option>All colors</option>{colors.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="tw-flex tw-flex-col tw-gap-1 tw-text-xs tw-text-muted">Period<select className="tw-min-h-10 tw-min-w-40 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={period} onChange={(event) => setPeriod(event.target.value)}><option>Last 30 days</option><option>Last 90 days</option><option>Last 6 months</option><option>Last 12 months</option><option>All time</option></select></label>
          </div>
          <TrendChart
            attempts={attempts}
            readings={data.patchReadings}
            services={services}
            mode={mode}
            color={color}
            period={period}
            selectedAttemptId={selectedAttempt?.attempt_id}
            onPointClick={(attempt) => setSelectedAttemptId(attempt.attempt_id)}
          />
        </section>
        {selectedAttempt && <section className={`tw-min-w-0 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5 ${failurePanel ? 'tw-border-l-4 tw-border-l-overdue' : ''}`} aria-live="polite">
          {failurePanel ? <>
            <h2 className="tw-m-0 tw-font-heading tw-text-lg tw-font-semibold">Why did this profile fail?</h2>
            <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-muted">{selectedAttempt.attempt_datetime} · {selectedAttempt.operator_name} · Corrected delta E {selectedAttempt.avg_delta_e_profiled}</p>
            <h3 className="tw-mb-0 tw-mt-4 tw-font-heading tw-text-xl tw-font-semibold tw-text-overdue">Likely cause: {failurePanel.cause}</h3>
            <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-leading-6">{failurePanel.evidence}</p>
            <div className="tw-mt-4 tw-rounded-lg tw-bg-ground tw-p-3 tw-text-sm tw-leading-6"><b className="tw-mb-1 tw-block tw-text-xs tw-font-semibold tw-text-muted">Suggested action</b>{failurePanel.action}</div>
          </> : <>
            <h2 className="tw-m-0 tw-font-heading tw-text-lg tw-font-semibold">Selected profile</h2>
            <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-muted">{selectedAttempt.attempt_datetime} · {selectedAttempt.operator_name}</p>
            <div className="tw-mt-4 tw-grid tw-grid-cols-2 tw-gap-4 tw-text-sm">
              <div><span className="tw-block tw-text-xs tw-text-muted">Result</span><ResultChip result={selectedAttempt.result} /></div>
              <div><span className="tw-block tw-text-xs tw-text-muted">Standard</span><b>{selectedAttempt.standard_serial}</b></div>
              <div><span className="tw-block tw-text-xs tw-text-muted">Temperature</span><b>{selectedAttempt.temperature_c} °C</b></div>
              <div><span className="tw-block tw-text-xs tw-text-muted">Corrected delta E</span><b>{selectedAttempt.avg_delta_e_profiled}</b></div>
            </div>
          </>}
        </section>}
      </div>
      <div className="tw-grid tw-items-start tw-gap-6 xl:tw-grid-cols-[1.55fr_1fr]">
        <section className="tw-min-w-0 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5">
          <h2 className="tw-m-0 tw-mb-3 tw-font-heading tw-text-lg tw-font-semibold">Profile history</h2>
          <div className="tw-hidden tw-rounded-lg sm:tw-block">
            <table className="tw-w-full tw-table-fixed tw-border-collapse tw-text-xs md:tw-text-sm">
              <colgroup><col className="tw-w-[16%]" /><col className="tw-w-[18%]" /><col className="tw-w-[14%]" /><col className="tw-w-[10%]" /><col className="tw-w-[14%]" /><col className="tw-w-[14%]" /><col className="tw-w-[14%]" /></colgroup>
              <thead className="tw-bg-[#F8F9FA] tw-text-left tw-text-xs tw-text-[#3D4B59]">
                <tr><th className="tw-break-words tw-p-1.5 tw-font-semibold md:tw-p-2.5">Date</th><th className="tw-break-words tw-p-1.5 tw-font-semibold md:tw-p-2.5">Operator</th><th className="tw-break-words tw-p-1.5 tw-font-semibold md:tw-p-2.5">Standard</th><th className="tw-break-words tw-p-1.5 tw-text-right tw-font-semibold md:tw-p-2.5">Temp</th><th className="tw-break-words tw-p-1.5 tw-text-right tw-font-semibold md:tw-p-2.5">Delta E unprofiled</th><th className="tw-break-words tw-p-1.5 tw-text-right tw-font-semibold md:tw-p-2.5">Delta E corrected</th><th className="tw-break-words tw-p-1.5 tw-font-semibold md:tw-p-2.5">Result</th></tr>
              </thead>
              <tbody className="tw-divide-y tw-divide-[#E8ECF0]">{pageRows.map((attempt, index) =>
                <tr key={attempt.attempt_id} className={index === 0 && latest?.result === 'Fail' ? 'tw-bg-[#FDF3F1]' : ''}>
                  <td className="tw-break-words tw-p-1.5 md:tw-p-2.5">{formatShortDate(attempt.attempt_datetime.slice(0, 10))} {attempt.attempt_datetime.slice(0, 4)}<small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{attempt.attempt_datetime.slice(11)}</small></td>
                  <td className="tw-break-words tw-p-1.5 md:tw-p-2.5">{attempt.operator_name}</td><td className="tw-break-all tw-p-1.5 md:tw-p-2.5">{attempt.standard_serial}</td>
                  <td className="tw-break-words tw-p-1.5 tw-text-right md:tw-p-2.5">{attempt.temperature_c} °C</td><td className="tw-p-1.5 tw-text-right md:tw-p-2.5">{attempt.avg_delta_e_unprofiled}</td>
                  <td className="tw-p-1.5 tw-text-right md:tw-p-2.5">{attempt.avg_delta_e_profiled}</td><td className="tw-p-1.5 md:tw-p-2.5"><ResultChip result={attempt.result} /></td>
                </tr>)}</tbody>
            </table>
          </div>
          <div className="tw-flex tw-flex-col tw-gap-3 sm:tw-hidden">
            {pageRows.map((attempt, index) =>
              <article key={attempt.attempt_id} className={`tw-rounded-lg tw-border tw-border-line tw-p-3 ${index === 0 && latest?.result === 'Fail' ? 'tw-bg-[#FDF3F1]' : 'tw-bg-white'}`}>
                <div className="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-2">
                  <div className="tw-text-sm tw-font-semibold">{formatShortDate(attempt.attempt_datetime.slice(0, 10))} {attempt.attempt_datetime.slice(0, 4)}<small className="tw-mt-1 tw-block tw-text-xs tw-font-normal tw-text-muted">{attempt.attempt_datetime.slice(11)}</small></div>
                  <ResultChip result={attempt.result} />
                </div>
                <dl className="tw-mb-0 tw-mt-3 tw-grid tw-grid-cols-2 tw-gap-x-3 tw-gap-y-2">
                  <div className="tw-min-w-0"><dt className="tw-text-xs tw-text-muted">Operator</dt><dd className="tw-m-0 tw-break-words tw-text-sm">{attempt.operator_name}</dd></div>
                  <div className="tw-min-w-0"><dt className="tw-text-xs tw-text-muted">Standard</dt><dd className="tw-m-0 tw-break-all tw-text-sm">{attempt.standard_serial}</dd></div>
                  <div><dt className="tw-text-xs tw-text-muted">Temperature</dt><dd className="tw-m-0 tw-text-sm">{attempt.temperature_c} °C</dd></div>
                  <div><dt className="tw-text-xs tw-text-muted">Delta E unprofiled</dt><dd className="tw-m-0 tw-text-sm">{attempt.avg_delta_e_unprofiled}</dd></div>
                  <div><dt className="tw-text-xs tw-text-muted">Delta E corrected</dt><dd className="tw-m-0 tw-text-sm">{attempt.avg_delta_e_profiled}</dd></div>
                </dl>
              </article>
            )}
          </div>
          <div className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
            <span className="tw-text-sm tw-text-muted">{pageRows.length ? `Showing ${page * 10 + 1} to ${Math.min((page + 1) * 10, attempts.length)} of ${attempts.length}` : '0 records'}</span>
            <div className="tw-flex tw-gap-2">
              <button className={`tw-min-h-10 tw-rounded-lg tw-border tw-px-4 tw-font-medium disabled:tw-cursor-not-allowed disabled:tw-opacity-45 ${page === 0 ? 'tw-border-accent tw-bg-accent tw-text-white' : 'tw-border-[#8795A3] tw-bg-white hover:tw-bg-ground'}`} disabled={page === 0} onClick={() => setPage(0)}>Page 1</button>
              <button className={`tw-min-h-10 tw-rounded-lg tw-border tw-px-4 tw-font-medium disabled:tw-cursor-not-allowed disabled:tw-opacity-45 ${page > 0 ? 'tw-border-accent tw-bg-accent tw-text-white' : 'tw-border-[#8795A3] tw-bg-white hover:tw-bg-ground'}`} disabled={(page + 1) * 10 >= attempts.length} onClick={() => setPage(1)}>Page 2</button>
            </div>
          </div>
        </section>
        <section className="tw-min-w-0 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5">
          <h2 className="tw-m-0 tw-mb-3 tw-font-heading tw-text-lg tw-font-semibold">Service records</h2>
          {services.length ? <div className="tw-border-l-2 tw-border-line tw-pl-4">{services.map((service) =>
            <div key={service.service_id} className="tw-relative tw-mb-5 last:tw-mb-0">
              <i aria-hidden="true" className="tw-absolute tw-left-[-22px] tw-top-1 tw-h-3 tw-w-3 tw-rounded-full tw-border-2 tw-border-white tw-bg-service" />
              <b className="tw-text-sm">{formatShortDate(service.sent_date)} {service.sent_date.slice(0, 4)}</b>
              <span className="tw-mt-1 tw-block tw-text-sm">{service.work_done}</span>
              <small className="tw-mt-1 tw-block tw-text-xs tw-text-muted">{service.received_date ? `Received ${formatShortDate(service.received_date)} ${service.received_date.slice(0, 4)}` : 'At service'}</small>
            </div>)}</div> : <p className="tw-m-0 tw-text-sm tw-text-muted">None</p>}
        </section>
      </div>
      {inactive && <div className="tw-fixed tw-inset-0 tw-z-40 tw-grid tw-place-items-center tw-bg-ink/40 tw-p-4" role="presentation">
        <section className="tw-flex tw-w-full tw-max-w-md tw-flex-col tw-gap-4 tw-rounded-xl tw-bg-white tw-p-6 tw-shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="inactive-title">
          <h2 id="inactive-title" className="tw-m-0 tw-font-heading tw-text-xl tw-font-semibold">Mark device inactive</h2>
          <label className="tw-flex tw-flex-col tw-gap-1.5 tw-text-sm tw-font-medium tw-text-muted">Reason<textarea className="tw-min-h-24 tw-rounded-lg tw-border tw-border-[#8795A3] tw-p-3 tw-text-ink" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="tw-flex tw-justify-end tw-gap-2">
            <button className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-4 tw-font-semibold hover:tw-bg-ground" onClick={() => setInactive(false)}>Cancel</button>
            <button className="tw-min-h-11 tw-rounded-lg tw-border tw-border-accent tw-bg-accent tw-px-4 tw-font-semibold tw-text-white disabled:tw-cursor-not-allowed disabled:tw-opacity-50" disabled={!reason.trim()} onClick={() => { setInactive(false); navigate('board'); }}>Confirm</button>
          </div>
        </section>
      </div>}
    </main>
  );
}

function TrendChart({ attempts, readings, services, mode, color, period, selectedAttemptId, onPointClick }) {
  let startDate;
  if (period !== 'All time') {
    const start = parseDate(TODAY);
    if (period === 'Last 6 months') {
      start.setUTCMonth(start.getUTCMonth() - 6);
    } else if (period === 'Last 12 months') {
      start.setUTCFullYear(start.getUTCFullYear() - 1);
    } else {
      const days = period === 'Last 30 days' ? 30 : 90;
      start.setTime(start.getTime() - (days - 1) * 86400000);
    }
    startDate = start.toISOString().slice(0, 10);
  }
  const visible = getTrendSeries(attempts, readings, { mode, color, startDate, endDate: TODAY });
  const width = 700, height = 280, left = 55, right = 20, bottom = 225, top = 20;
  const plotWidth = width - left - right;
  const timelineStartDate = startDate || visible[0]?.attempt_datetime.slice(0, 10) || TODAY;
  const timelineStart = parseDate(timelineStartDate).getTime();
  const timelineEnd = Math.max(parseDate(TODAY).getTime(), timelineStart + 86400000);
  const x = (value) => {
    const timestamp = parseDate(value).getTime();
    const bounded = Math.max(timelineStart, Math.min(timelineEnd, timestamp));
    return left + ((bounded - timelineStart) / (timelineEnd - timelineStart)) * plotWidth;
  };
  const measurements = visible.flatMap((item) => [
    Number(item.avg_delta_e_unprofiled),
    Number(item.avg_delta_e_profiled)
  ]);
  const measuredMin = measurements.length ? Math.min(...measurements) : 0;
  const measuredMax = measurements.length ? Math.max(...measurements) : 1;
  const padding = Math.max(0.1, (measuredMax - measuredMin) * 0.1);
  const yMin = Math.max(0, Math.floor((measuredMin - padding) * 2) / 2);
  const yMax = Math.max(yMin + 0.5, Math.ceil((measuredMax + padding) * 2) / 2);
  const y = (value) => bottom - ((Number(value) - yMin) / (yMax - yMin)) * (bottom - top);
  const yTicks = Array.from({ length: 5 }, (_, index) => yMin + ((yMax - yMin) * index) / 4);
  const unprofiled = visible.map((item) => `${x(item.attempt_datetime)},${y(item.avg_delta_e_unprofiled)}`).join(' ');
  const profiled = visible.map((item) => `${x(item.attempt_datetime)},${y(item.avg_delta_e_profiled)}`).join(' ');
  const serviceRanges = services.map((service) => {
    const start = Math.max(parseDate(service.sent_date).getTime(), timelineStart);
    const serviceEnd = service.received_date || TODAY;
    const end = Math.min(parseDate(serviceEnd).getTime() + 86400000, timelineEnd);
    const rangeStart = new Date(start).toISOString().slice(0, 10);
    const rangeEnd = new Date(end).toISOString().slice(0, 10);
    return { service, x: x(rangeStart), width: Math.max(0, x(rangeEnd) - x(rangeStart)) };
  }).filter(({ service, width: duration }) => {
    const serviceEnd = service.received_date || TODAY;
    return duration > 0 &&
      parseDate(service.sent_date).getTime() <= timelineEnd &&
      parseDate(serviceEnd).getTime() >= timelineStart;
  });
  const timelineDays = dayDiff(timelineStartDate, TODAY);
  const timelineTicks = [];
  if (timelineDays <= 45) {
    for (let day = 0; day <= timelineDays; day += 7) {
      timelineTicks.push({ date: addDays(timelineStartDate, day), edge: day === 0 });
    }
    if (timelineTicks[timelineTicks.length - 1]?.date !== TODAY) {
      timelineTicks.push({ date: TODAY, edge: true });
    }
  } else {
    const cursor = parseDate(timelineStartDate);
    cursor.setUTCDate(1);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    while (cursor.getTime() < timelineEnd) {
      timelineTicks.push({ date: cursor.toISOString().slice(0, 10), edge: false });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }
  const tickLabel = (date, edge) => {
    const parsed = parseDate(date);
    const month = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
      .format(parsed)
      .replace('Sept', 'Sep');
    if (timelineDays <= 45 || edge) {
      return `${parsed.getUTCDate()} ${month} '${String(parsed.getUTCFullYear()).slice(-2)}`;
    }
    return parsed.getUTCMonth() === 0
      ? `${month} '${String(parsed.getUTCFullYear()).slice(-2)}`
      : month;
  };
  return (
    <>
      {visible.length > 0 ? <svg className="tw-mt-3 tw-w-full" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Delta E trend for ${mode}, ${color}, ${period}`}>
        {serviceRanges.map(({ service, x: startX, width: duration }) => <rect key={service.service_id} x={startX} y={top} width={duration} height={bottom - top} fill="#DDE2E7" fillOpacity="0.7"><title>At service {service.sent_date} to {service.received_date || 'present'}</title></rect>)}
        {yTicks.map((tick, index) => <g key={index}><line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} stroke="#E8ECF0" /><text x={left - 8} y={y(tick) + 4} textAnchor="end" fill="#556372" fontSize="10">{Number(tick.toFixed(1))}</text></g>)}
        {yMin <= 1 && yMax >= 1 && <><line x1={left} x2={width - right} y1={y(1)} y2={y(1)} stroke="#A12A1B" strokeDasharray="5 4" /><text x={width - right} y={y(1) - 6} textAnchor="end" fill="#A12A1B" fontSize="10">Fail above 1</text></>}
        <line x1={left} x2={width - right} y1={bottom} y2={bottom} stroke="#8795A3" />
        {timelineTicks.map(({ date, edge }) => <g key={date}>
          <line x1={x(date)} x2={x(date)} y1={top} y2={bottom} stroke="#F0F2F4" />
          <text x={x(date)} y={bottom + 20} textAnchor={date === timelineStartDate ? 'start' : date === TODAY ? 'end' : 'middle'} fill="#556372" fontSize="9">{tickLabel(date, edge)}</text>
        </g>)}
        <polyline points={unprofiled} fill="none" stroke="#8795A3" strokeWidth="2" strokeDasharray="5 3" />
        <polyline points={profiled} fill="none" stroke="#0F5C8C" strokeWidth="2" />
        {visible.map((item, index) => {
          const selected = item.attempt_id === selectedAttemptId;
          const result = item.result === 'Fail' ? 'Failed' : 'Passed';
          const label = `${result} profile, ${item.attempt_datetime}, ${item.operator_name}, standard ${item.standard_serial}, corrected delta E ${item.avg_delta_e_profiled}`;
          return (
            <g
              key={item.attempt_id}
              className="tw-cursor-pointer"
              role="button"
              tabIndex="0"
              aria-label={label}
              aria-pressed={selected}
              onClick={() => onPointClick(item)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onPointClick(item);
                }
              }}
            >
              <circle cx={x(item.attempt_datetime)} cy={y(item.avg_delta_e_profiled)} r={selected ? '7' : '4'} fill={item.result === 'Fail' ? '#A12A1B' : '#0F5C8C'} stroke="white" strokeWidth={selected ? '2' : '1.5'} />
              <title>{label}</title>
            </g>
          );
        })}
      </svg> : <p className="tw-mb-0 tw-mt-4 tw-rounded-lg tw-bg-ground tw-p-4 tw-text-sm tw-text-muted" role="status">No profile data matches these filters.</p>}
      <div className="tw-mt-2 tw-flex tw-flex-wrap tw-gap-x-5 tw-gap-y-2 tw-text-xs tw-text-[#3D4B59]">
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-w-6 tw-border-t-2 tw-border-dashed tw-border-[#8795A3]" />Unprofiled</span>
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-w-6 tw-border-t-2 tw-border-accent" />Corrected (profiled)</span>
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-h-2.5 tw-w-2.5 tw-rounded-full tw-bg-accent" />Passed</span>
        <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-h-2.5 tw-w-2.5 tw-rotate-45 tw-bg-overdue" />Failed</span>
        {serviceRanges.length > 0 && <span className="tw-inline-flex tw-items-center tw-gap-2"><i className="tw-h-3 tw-w-6 tw-rounded-sm tw-border tw-border-[#B9C2CB] tw-bg-[#DDE2E7]" />Service duration</span>}
      </div>
    </>
  );
}

function Standards({ data, user, navigate }) {
  const [type, setType] = useState('All');
  const [siteFilter, setSiteFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('All');
  const activeSiteFilter = user?.role === 'site_quality_manager'
    ? data.siteIds[0] || 'none'
    : (siteFilter === 'all' || data.siteIds.includes(siteFilter) ? siteFilter : 'all');
  const serials = [...new Set(data.attempts.map((attempt) => attempt.standard_serial))];
  const standards = serials.map((serial) => {
    const info = getStandardStatus(serial, data.attempts);
    const linked = [...new Set(data.attempts.filter((attempt) => attempt.standard_serial === serial).map((attempt) => attempt.device_serial))];
    const devices = linked.map((linkedSerial) => data.devices.find((device) => device.device_serial === linkedSerial)).filter(Boolean);
    const sites = [...new Map(devices
      .map((device) => data.sites.find((site) => site.site_id === device.site_id))
      .filter(Boolean)
      .map((site) => [site.site_id, site])).values()];
    return { serial, ...info, linked, devices, sites };
  }).filter((standard) => type === 'All' || (type === 'Printed' && standard.serial.startsWith('C')) || (type === 'Tiles' && standard.serial.startsWith('T')))
    .filter((standard) => activeSiteFilter === 'all' || standard.sites.some((site) => site.site_id === activeSiteFilter));
  const displayedStandards = filterAndSortStandards(standards, statusFilter);

  const counts = (status) => standards.filter((standard) => standard.status === status).length;
  const helperText = (standard) => {
    const daysToExpiry = standard.expiryDate ? dayDiff(TODAY, standard.expiryDate) : null;
    if (standard.status === 'Expired') {
      if (standard.serial.startsWith('C') && standard.usages >= 26) return `Used up (${standard.usages} of 26)`;
      return standard.expiryDate ? `Expired ${formatShortDate(standard.expiryDate)} ${standard.expiryDate.slice(0, 4)}` : '';
    }
    if (standard.status !== 'Expiring') return '';
    const details = [];
    if (daysToExpiry !== null && daysToExpiry <= 30) {
      details.push(`Ends in ${daysToExpiry} ${daysToExpiry === 1 ? 'day' : 'days'}`);
    }
    if (standard.serial.startsWith('C') && standard.usagesLeft !== null && standard.usagesLeft <= 4) {
      details.push(`${standard.usagesLeft} ${standard.usagesLeft === 1 ? 'usage' : 'usages'} left`);
    }
    return details.join(', ');
  };
  const usageBarColor = (status) => status === 'Expired'
    ? 'tw-bg-overdue'
    : status === 'Expiring' ? 'tw-bg-expiring' : 'tw-bg-accent';
  return (
    <main className="tw-mx-auto tw-flex tw-w-full tw-max-w-[1280px] tw-flex-col tw-gap-6 tw-px-4 tw-pb-14 tw-pt-8 tw-text-ink md:tw-px-8">
      <div>
        <h1 className="tw-m-0 tw-font-heading tw-text-3xl tw-font-semibold">Color standards</h1>
        <p className="tw-mb-0 tw-mt-1.5 tw-text-sm tw-text-muted">Data as of 12 December 2026</p>
      </div>
      <section className="tw-grid tw-grid-cols-1 tw-gap-3 sm:tw-grid-cols-2 xl:tw-grid-cols-4">
        <div className="tw-flex tw-min-h-24 tw-flex-col tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-line tw-border-t-4 tw-border-t-overdue tw-bg-white tw-p-4">
          <strong className="tw-font-heading tw-text-3xl tw-font-semibold tw-text-overdue">{counts('Expired')}</strong><span className="tw-text-sm tw-text-muted">Expired</span>
        </div>
        <div className="tw-flex tw-min-h-24 tw-flex-col tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-line tw-border-t-4 tw-border-t-expiring tw-bg-white tw-p-4">
          <strong className="tw-font-heading tw-text-3xl tw-font-semibold tw-text-expiring">{counts('Expiring')}</strong><span className="tw-text-sm tw-text-muted">Expiring (30 days or 4 usages left)</span>
        </div>
        <div className="tw-flex tw-min-h-24 tw-flex-col tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-line tw-border-t-4 tw-border-t-indate tw-bg-white tw-p-4">
          <strong className="tw-font-heading tw-text-3xl tw-font-semibold tw-text-indate">{counts('Valid')}</strong><span className="tw-text-sm tw-text-muted">Valid</span>
        </div>
        <div className="tw-flex tw-min-h-24 tw-flex-col tw-justify-center tw-gap-2 tw-rounded-xl tw-border tw-border-line tw-border-t-4 tw-border-t-accent tw-bg-white tw-p-4">
          <strong className="tw-font-heading tw-text-3xl tw-font-semibold tw-text-accent">{standards.length}</strong><span className="tw-text-sm tw-text-muted">Standards in use</span>
        </div>
      </section>
      <div className="tw-flex tw-flex-wrap tw-gap-x-8 tw-gap-y-2 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-4 tw-text-sm tw-text-muted">
        <span><b className="tw-text-ink">Printed (C):</b> 1 year or 26 usages</span>
        <span><b className="tw-text-ink">Tiles (T):</b> 2 years, license needed</span>
      </div>
      <div className="tw-flex tw-flex-col tw-gap-4 sm:tw-flex-row sm:tw-flex-wrap sm:tw-items-end sm:tw-gap-5">
      <label className="tw-flex tw-min-w-52 tw-flex-col tw-gap-1.5 tw-text-xs tw-text-muted">Site
        <select className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={activeSiteFilter} onChange={(event) => setSiteFilter(event.target.value)}>
          {user?.role !== 'site_quality_manager' && <option value="all">All sites</option>}
          {data.sites.map((site) => <option key={site.site_id} value={site.site_id}>{site.city}</option>)}
        </select>
      </label>
      <label className="tw-flex tw-min-w-44 tw-flex-col tw-gap-1.5 tw-text-xs tw-text-muted">Type
        <select className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={type} onChange={(event) => setType(event.target.value)}>
          {['All', 'Printed', 'Tiles'].map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <label className="tw-flex tw-min-w-44 tw-flex-col tw-gap-1.5 tw-text-xs tw-text-muted">Status
        <select className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          {['All', 'Expired', 'Expiring', 'Valid'].map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      </div>
      <div className="tw-overflow-x-auto tw-rounded-xl tw-border tw-border-line tw-bg-white">
        <table className="tw-w-full tw-min-w-[1000px] tw-border-collapse tw-text-sm">
          <thead className="tw-bg-[#F8F9FA] tw-text-left tw-text-xs tw-text-[#3D4B59]"><tr><th className="tw-p-3 tw-font-semibold">Serial</th><th className="tw-p-3 tw-font-semibold">Type</th><th className="tw-p-3 tw-font-semibold">Status</th><th className="tw-p-3 tw-font-semibold">Usages</th><th className="tw-p-3 tw-font-semibold">Expiry date</th><th className="tw-p-3 tw-font-semibold">Last used</th><th className="tw-p-3 tw-font-semibold">Site</th><th className="tw-p-3 tw-font-semibold">Devices</th></tr></thead>
          <tbody className="tw-divide-y tw-divide-[#E8ECF0]">{displayedStandards.map((standard) => {
            const isPrinted = standard.serial.startsWith('C');
            const statusDescription = helperText(standard);
            return <tr key={standard.serial}>
              <td className="tw-p-3 tw-font-mono tw-font-semibold">{standard.serial}</td>
              <td className="tw-p-3">{isPrinted ? 'Printed' : 'Tiles'}</td>
              <td className="tw-p-3">
                <StatusChip status={standard.status} tailwind />
                {statusDescription && <small className="tw-mt-2 tw-block tw-max-w-56 tw-text-sm tw-leading-5 tw-text-muted">{statusDescription}</small>}
              </td>
              <td className="tw-p-3">
                {isPrinted
                  ? <div className="tw-flex tw-min-w-44 tw-items-center tw-gap-3">
                    <div className="tw-h-2 tw-w-36 tw-shrink-0 tw-overflow-hidden tw-rounded-full tw-bg-[#E8ECF0]" role="progressbar" aria-label={`${standard.usages} of 26 usages for ${standard.serial}`} aria-valuenow={Math.min(standard.usages, 26)} aria-valuemin="0" aria-valuemax="26">
                      <div className={`tw-h-full tw-rounded-full ${usageBarColor(standard.status)}`} style={{ width: `${Math.min(standard.usages, 26) / 26 * 100}%` }} />
                    </div>
                    <span className="tw-whitespace-nowrap">{standard.usages} of 26</span>
                  </div>
                  : <span className="tw-whitespace-nowrap">{standard.usages} used, no limit</span>}
              </td>
              <td className="tw-p-3 tw-whitespace-nowrap">{standard.expiryDate ? `${formatShortDate(standard.expiryDate)} ${standard.expiryDate.slice(0, 4)}` : '—'}</td>
              <td className="tw-p-3 tw-whitespace-nowrap">{standard.lastUse ? `${formatShortDate(standard.lastUse)} ${standard.lastUse.slice(0, 4)}` : '—'}</td>
              <td className="tw-p-3">{standard.sites.map((site) => site.city).join(', ') || '—'}</td>
              <td className="tw-p-3"><button className="tw-min-h-10 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2 tw-font-semibold tw-text-accent hover:tw-underline" onClick={() => navigate(`standard/${standard.serial}`)}>{standard.linked.length}</button></td>
            </tr>;
          })}
            {standards.length === 0 && <tr><td colSpan="8" className="tw-p-8 tw-text-center tw-text-muted">No standards match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function StandardDetail({ serial, data, navigate }) {
  const info = getStandardStatus(serial, data.attempts);
  const attempts = latestAttempts(data.attempts.filter((attempt) => attempt.standard_serial === serial));
  const linked = [...new Set(attempts.map((attempt) => attempt.device_serial))];
  return (
    <main className="tw-mx-auto tw-flex tw-w-full tw-max-w-[1280px] tw-flex-col tw-gap-6 tw-px-4 tw-pb-14 tw-pt-6 tw-text-ink md:tw-px-8">
      <button className="tw-w-max tw-border-0 tw-bg-transparent tw-p-0 tw-font-semibold tw-text-accent hover:tw-underline" onClick={() => navigate('standards')}>← Color standards</button>
      <div>
        <h1 className="tw-m-0 tw-font-heading tw-text-3xl tw-font-semibold">{serial}</h1>
        <p className="tw-mb-0 tw-mt-1.5 tw-text-sm tw-text-muted">{serial.startsWith('C') ? 'Printed standard' : 'Tiles standard'} · {info.status}</p>
      </div>
      <section className="tw-grid tw-grid-cols-2 tw-gap-4 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5 sm:tw-grid-cols-4">
        <div><span className="tw-text-xs tw-text-muted">First use</span><strong className="tw-mt-1 tw-block">{info.firstUse || 'None'}</strong></div>
        <div><span className="tw-text-xs tw-text-muted">Last use</span><strong className="tw-mt-1 tw-block">{info.lastUse || 'None'}</strong></div>
        <div><span className="tw-text-xs tw-text-muted">Usages</span><strong className="tw-mt-1 tw-block">{serial.startsWith('C') ? `${info.usages} of 26` : `${info.usages} used`}</strong></div>
        <div><span className="tw-text-xs tw-text-muted">Expiry</span><strong className="tw-mt-1 tw-block">{info.expiryDate || 'Not set'}</strong></div>
      </section>
      <section className="tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5">
        <h2 className="tw-m-0 tw-mb-3 tw-font-heading tw-text-lg tw-font-semibold">Linked devices</h2>
        <div className="tw-overflow-x-auto">
          <table className="tw-w-full tw-min-w-[640px] tw-border-collapse tw-text-sm">
            <thead className="tw-bg-[#F8F9FA] tw-text-left tw-text-xs tw-text-[#3D4B59]"><tr><th className="tw-p-3 tw-font-semibold">Instrument</th><th className="tw-p-3 tw-font-semibold">Latest result</th><th className="tw-p-3 tw-font-semibold">Latest date</th><th className="tw-p-3" /></tr></thead>
            <tbody className="tw-divide-y tw-divide-[#E8ECF0]">
              {linked.map((deviceSerial) => {
                const latest = attempts.find((attempt) => attempt.device_serial === deviceSerial);
                return <tr key={deviceSerial}><td className="tw-p-3 tw-font-mono tw-font-semibold">{deviceSerial}</td><td className="tw-p-3"><ResultChip result={latest.result} /></td><td className="tw-p-3">{latest.attempt_datetime}</td><td className="tw-p-3"><button className="tw-h-10 tw-w-10 tw-rounded-lg tw-border tw-border-line tw-bg-white tw-text-2xl tw-text-accent hover:tw-bg-ground" onClick={() => navigate(`detail/${deviceSerial}`)} aria-label={`Open ${deviceSerial}`}>›</button></td></tr>;
              })}
              {linked.length === 0 && <tr><td colSpan="4" className="tw-p-8 tw-text-center tw-text-muted">No linked devices.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

const EXPORT_START = '2025-12-12';
const EXPORT_END = '2026-12-11';
const ALERT_WINDOW_START = '2026-11-28';
const DIGEST_DATE = '2026-12-06';

function addDays(value, days) {
  const date = parseDate(value);
  return new Date(date.getTime() + days * 86400000).toISOString().slice(0, 10);
}

function longDate(value) {
  if (!value) return '';
  const date = parseDate(value);
  const month = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
    .format(date)
    .replace('Sept', 'Sep');
  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`;
}

function formatOverdueRanges(dates) {
  if (!dates.length) return 'No gaps';
  const ranges = [];
  let start = dates[0];
  let end = dates[0];
  const pushRange = () => {
    const startDate = parseDate(start);
    const endDate = parseDate(end);
    const startDay = startDate.getUTCDate();
    const endDay = endDate.getUTCDate();
    const startMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(startDate).replace('Sept', 'Sep');
    const endMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(endDate).replace('Sept', 'Sep');
    ranges.push(start === end
      ? `${startDay} ${startMonth}`
      : startDate.getUTCMonth() === endDate.getUTCMonth()
        ? `${startDay}–${endDay} ${endMonth}`
        : `${startDay} ${startMonth} – ${endDay} ${endMonth}`);
  };
  for (const date of dates.slice(1)) {
    if (dayDiff(end, date) === 1) {
      end = date;
    } else {
      pushRange();
      start = date;
      end = date;
    }
  }
  pushRange();
  return ranges.join(', ');
}

function buildAlertEvents(data) {
  const events = [];
  const siteById = Object.fromEntries(data.sites.map((site) => [site.site_id, site]));
  const inWindow = (date) => date >= ALERT_WINDOW_START && date <= EXPORT_END;
  for (const device of data.devices) {
    const site = siteById[device.site_id]?.city || device.site_id;
    const passes = [...new Set(data.attempts
      .filter((attempt) => attempt.device_serial === device.device_serial && attempt.result === 'Pass')
      .map((attempt) => attempt.attempt_datetime.slice(0, 10)))]
      .sort();
    for (let index = 0; index < passes.length; index += 1) {
      for (const [status, days, kind] of [['Expiring', 23, 'expiring'], ['Overdue', 30, 'overdue']]) {
        const date = addDays(passes[index], days);
        const nextPass = passes[index + 1];
        if (!inWindow(date) || (nextPass && nextPass <= date) ||
          getDeviceStatusOnDate(device, data.attempts, data.services, date, data.inactive) !== status) continue;
        const event = {
          key: `${kind}-${device.device_serial}-${date}`,
          kind,
          date,
          serial: device.device_serial,
          site,
          label: `${device.device_serial} became ${status}`,
          description: kind === 'expiring'
            ? `Profile valid until ${longDate(addDays(passes[index], 30))}${device.license_expiry && device.license_expiry < addDays(passes[index], 30) ? `. License ends ${longDate(device.license_expiry)}` : ''}`
            : `Last passing profile ${longDate(passes[index])}`
        };
        events.push(event);
      }
    }
    if (!passes.length && inWindow(device.date_added) &&
      getDeviceStatusOnDate(device, data.attempts, data.services, device.date_added, data.inactive) === 'Overdue') {
      events.push({
        key: `overdue-${device.device_serial}-${device.date_added}`,
        kind: 'overdue',
        date: device.date_added,
        serial: device.device_serial,
        site,
        label: `${device.device_serial} is Overdue, never profiled`,
        description: `Added ${longDate(device.date_added)}`
      });
    }
    if (device.license_expiry && inWindow(device.license_expiry) && device.license_expiry < TODAY) {
      const lastPass = getLastPass(device, data.attempts);
      events.push({
        key: `license-${device.device_serial}-${device.license_expiry}`,
        kind: 'license',
        date: device.license_expiry,
        serial: device.device_serial,
        site,
        label: `License for ${device.device_serial} expired`,
        description: `Cannot re-profile after ${longDate(lastPass ? addDays(lastPass.attempt_datetime.slice(0, 10), 30) : device.license_expiry)}, when the profile ends`
      });
    }
  }

  const standardUses = new Map();
  for (const attempt of [...data.attempts].sort((a, b) => a.attempt_datetime.localeCompare(b.attempt_datetime))) {
    if (!attempt.standard_serial.startsWith('C')) continue;
    const usages = (standardUses.get(attempt.standard_serial) || 0) + 1;
    standardUses.set(attempt.standard_serial, usages);
    const date = attempt.attempt_datetime.slice(0, 10);
    if (usages !== 25 || !inWindow(date)) continue;
    const device = data.devices.find((item) => item.device_serial === attempt.device_serial);
    const status = getStandardStatus(attempt.standard_serial, data.attempts);
    events.push({
      key: `standard-${attempt.standard_serial}-${date}`,
      kind: 'standard',
      date,
      serial: attempt.standard_serial,
      site: siteById[device?.site_id]?.city || '',
      label: `Standard ${attempt.standard_serial} has 1 usage left`,
      description: `25 of 26 usages. Expires ${longDate(status.expiryDate)}`
    });
  }
  return events.filter((event) => {
    if (event.kind === 'expiring' || event.kind === 'overdue') {
      const device = data.devices.find((item) => item.device_serial === event.serial);
      return getDeviceStatus(device, data.attempts, data.services).status ===
        (event.kind === 'expiring' ? 'Expiring' : 'Overdue');
    }
    if (event.kind === 'standard') {
      return getStandardStatus(event.serial, data.attempts).status === 'Expiring';
    }
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date) || a.label.localeCompare(b.label));
}

function Proof({ data, user }) {
  const [format, setFormat] = useState('PDF');
  const [period, setPeriod] = useState('Last 12 months');
  const [siteId, setSiteId] = useState('all');
  const availableDates = [
    ...data.devices.map((device) => device.date_added),
    ...data.attempts.map((attempt) => attempt.attempt_datetime.slice(0, 10)),
    ...data.services.map((service) => service.sent_date),
    ...data.inactive.map((record) => record.changed_on)
  ].filter(Boolean).sort();
  const { startDate, endDate } = getPeriodDateRange(period, EXPORT_END, availableDates[0] || EXPORT_START);
  const activeSiteId = siteId === 'all' || data.siteIds.includes(siteId) ? siteId : 'all';
  const siteById = Object.fromEntries(data.sites.map((site) => [site.site_id, site]));
  const selectedSite = activeSiteId === 'all' ? null : siteById[activeSiteId];
  const siteLabel = selectedSite?.city || 'All sites';
  const siteListLabel = selectedSite
    ? selectedSite.city
    : data.sites.map((site) => site.city).join(', ');
  const matchesSite = (device) => activeSiteId === 'all' || device.site_id === activeSiteId;
  const filteredAttempts = data.attempts
    .filter((attempt) => {
      const device = data.devices.find((item) => item.device_serial === attempt.device_serial);
      const date = attempt.attempt_datetime.slice(0, 10);
      return date >= startDate && date <= endDate && device && matchesSite(device);
    })
    .sort((a, b) => b.attempt_datetime.localeCompare(a.attempt_datetime));
  const previewRows = filteredAttempts.slice(0, 25);
  const reportRows = data.devices
    .filter((device) => device.date_added <= endDate && matchesSite(device) &&
      getDeviceStatusOnDate(device, data.attempts, data.services, endDate, data.inactive) !== 'Inactive')
    .map((device) => ({
      device,
      site: siteById[device.site_id]?.city || '—',
      status: getDeviceStatusOnDate(device, data.attempts, data.services, endDate, data.inactive),
      overdueDates: getOverdueDates(device, data.attempts, data.services, data.inactive, startDate, endDate),
      attempts: filteredAttempts.filter((attempt) => attempt.device_serial === device.device_serial)
    }))
    .sort((a, b) => b.overdueDates.length - a.overdueDates.length || a.device.device_serial.localeCompare(b.device.device_serial));
  const inactiveRows = data.inactive
    .filter((record) => record.changed_on >= startDate && record.changed_on <= endDate)
    .map((record) => ({
      ...record,
      device: data.devices.find((device) => device.device_serial === record.device_serial)
    }))
    .filter((record) => record.device && matchesSite(record.device));
  const totalOverdueDays = reportRows.reduce((total, row) => total + row.overdueDates.length, 0);
  const noOverdueCount = reportRows.filter((row) =>
    row.overdueDates.length === 0 &&
    data.attempts.some((attempt) =>
      attempt.device_serial === row.device.device_serial &&
      attempt.result === 'Pass' &&
      attempt.attempt_datetime.slice(0, 10) <= endDate
    )
  ).length;
  const serviceCount = reportRows.filter((row) => row.status === 'At service').length;
  const filename = `test-records_${activeSiteId === 'all' ? 'all-sites' : siteLabel.toLowerCase().replace(/\s+/g, '-')}_${startDate}_to_${endDate}.csv`;

  const download = () => {
    if (format === 'PDF') {
      window.print();
      return;
    }
    const headers = ['Instrument serial no.', 'Site', 'Test start date', 'Standard serial no.', 'Test result', 'Operator name'];
    const rows = filteredAttempts.map((attempt) => [
      attempt.device_serial,
      siteById[data.devices.find((item) => item.device_serial === attempt.device_serial)?.site_id]?.city || '',
      attempt.attempt_datetime,
      attempt.standard_serial,
      attempt.result,
      attempt.operator_name
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <main className="tw-mx-auto tw-flex tw-w-full tw-max-w-[1280px] tw-flex-col tw-gap-6 tw-px-4 tw-pb-14 tw-pt-8 tw-text-ink md:tw-px-8 print:tw-max-w-none print:tw-p-0">
      <div>
        <h1 className="tw-m-0 tw-font-heading tw-text-3xl tw-font-semibold">Proof export</h1>
      </div>
      <section className="tw-flex tw-flex-wrap tw-items-end tw-gap-4 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-4 print:tw-hidden">
        <label className="tw-flex tw-min-w-56 tw-flex-1 tw-flex-col tw-gap-1.5 tw-text-xs tw-font-semibold tw-text-muted">
          <span className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3 tw-gap-y-1">
            <span>Period</span>
            <small className="tw-font-normal">{longDate(startDate)} to {longDate(endDate)}</small>
          </span>
          <select className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={period} onChange={(event) => setPeriod(event.target.value)}>
            {['Last 30 days', 'Last 90 days', 'Last 6 months', 'Last 12 months', 'All time'].map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label className="tw-flex tw-min-w-40 tw-flex-col tw-gap-1.5 tw-text-xs tw-font-semibold tw-text-muted">Site
          <select className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={activeSiteId} onChange={(event) => setSiteId(event.target.value)}>
            <option value="all">All sites</option>
            {data.sites.map((site) => <option key={site.site_id} value={site.site_id}>{site.city}</option>)}
          </select>
        </label>
        <div className="tw-flex tw-flex-col tw-gap-1.5">
          <span className="tw-text-xs tw-font-semibold tw-text-muted">Format</span>
          <div className="tw-inline-flex" role="group" aria-label="Export format">
            <button className={`tw-min-h-11 tw-rounded-l-lg tw-border tw-px-4 tw-font-semibold ${format === 'PDF' ? 'tw-border-accent tw-bg-accent tw-text-white' : 'tw-border-[#8795A3] tw-bg-white hover:tw-bg-ground'}`} aria-pressed={format === 'PDF'} onClick={() => setFormat('PDF')}>PDF</button>
            <button className={`tw-min-h-11 tw-rounded-r-lg tw-border tw-border-l-0 tw-px-4 tw-font-semibold ${format === 'CSV' ? 'tw-border-accent tw-bg-accent tw-text-white' : 'tw-border-[#8795A3] tw-bg-white hover:tw-bg-ground'}`} aria-pressed={format === 'CSV'} onClick={() => setFormat('CSV')}>CSV</button>
          </div>
        </div>
        <button className="tw-min-h-11 tw-rounded-lg tw-border tw-border-accent tw-bg-accent tw-px-5 tw-font-semibold tw-text-white hover:tw-bg-[#0B4A72]" onClick={download}>Download {format}</button>
      </section>
      {format === 'PDF' ? <div className="tw-flex tw-flex-col tw-gap-4">
        <p className="tw-m-0 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-muted">Preview of the PDF</p>
        <section className="proof-document tw-flex tw-flex-col tw-gap-5 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5 tw-shadow-sm sm:tw-gap-6 sm:tw-p-8 md:tw-p-10 print:tw-rounded-none print:tw-border-0 print:tw-p-0 print:tw-shadow-none">
          <header className="tw-flex tw-flex-wrap tw-justify-between tw-gap-4 tw-border-b-2 tw-border-ink tw-pb-4">
            <div>
              <h2 className="tw-m-0 tw-font-heading tw-text-2xl tw-font-semibold">Instrument profiling record</h2>
              <p className="tw-mb-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-[#3D4B59]">{data.organisations[0]?.organisation_name} · {selectedSite ? siteLabel : `All sites (${siteListLabel})`}<br />Period: {longDate(startDate)} to {longDate(endDate)}</p>
            </div>
            <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-[#3D4B59] sm:tw-text-right">Generated {longDate(TODAY)}<br />by {user?.user_name}<br />Fleet management for Color Instruments</p>
          </header>
          <section aria-label="Report summary" className="tw-grid tw-grid-cols-1 tw-gap-3 sm:tw-grid-cols-2 xl:tw-grid-cols-4">
            <div className="tw-rounded-lg tw-border tw-border-line tw-border-t-4 tw-border-t-accent tw-bg-white tw-p-4"><strong className="tw-font-heading tw-text-3xl tw-font-semibold tw-text-accent">{reportRows.length}</strong><p className="tw-mb-0 tw-mt-1.5 tw-text-xs tw-leading-5 tw-text-[#3D4B59]">Instruments in the record, including {serviceCount} at service</p></div>
            <div className="tw-rounded-lg tw-border tw-border-line tw-border-t-4 tw-border-t-indate tw-bg-white tw-p-4"><strong className="tw-font-heading tw-text-3xl tw-font-semibold tw-text-indate">{noOverdueCount}</strong><p className="tw-mb-0 tw-mt-1.5 tw-text-xs tw-leading-5 tw-text-[#3D4B59]">Instruments with no Overdue days</p></div>
            <div className="tw-rounded-lg tw-border tw-border-line tw-border-t-4 tw-border-t-overdue tw-bg-white tw-p-4"><strong className="tw-font-heading tw-text-3xl tw-font-semibold tw-text-overdue">{totalOverdueDays}</strong><p className="tw-mb-0 tw-mt-1.5 tw-text-xs tw-leading-5 tw-text-[#3D4B59]">Total days Overdue across instruments</p></div>
            <div className="tw-rounded-lg tw-border tw-border-line tw-border-t-4 tw-border-t-muted tw-bg-white tw-p-4"><strong className="tw-font-heading tw-text-3xl tw-font-semibold tw-text-muted">{inactiveRows.length}</strong><p className="tw-mb-0 tw-mt-1.5 tw-text-xs tw-leading-5 tw-text-[#3D4B59]">Instruments marked inactive, with reasons</p></div>
          </section>
          <section>
            <h3 className="tw-m-0 tw-mb-3 tw-font-heading tw-text-base tw-font-semibold">Days Overdue in the period</h3>
            <div className="tw-overflow-x-auto tw-rounded-lg tw-border tw-border-line">
              <table className="tw-w-full tw-min-w-[950px] tw-border-collapse tw-text-sm">
                <thead className="tw-bg-[#F8F9FA] tw-text-left tw-text-xs tw-text-[#3D4B59]"><tr><th className="tw-p-3 tw-font-semibold">Instrument</th><th className="tw-p-3 tw-font-semibold">Site</th><th className="tw-p-3 tw-font-semibold">Status on {formatShortDate(endDate)}</th><th className="tw-p-3 tw-text-right tw-font-semibold">Days Overdue</th><th className="tw-p-3 tw-font-semibold">Dates Overdue</th><th className="tw-p-3 tw-text-right tw-font-semibold">Attempts in period</th></tr></thead>
                <tbody className="tw-divide-y tw-divide-[#E8ECF0]">{reportRows.map((row) => {
                  const passed = row.attempts.filter((attempt) => attempt.result === 'Pass').length;
                  const failed = row.attempts.length - passed;
                  const neverProfiled = !data.attempts.some((attempt) =>
                    attempt.device_serial === row.device.device_serial &&
                    attempt.result === 'Pass' &&
                    attempt.attempt_datetime.slice(0, 10) <= endDate
                  );
                  return <tr key={row.device.device_serial}>
                    <th scope="row" className="tw-whitespace-nowrap tw-p-3 tw-text-left tw-font-mono tw-font-semibold">{row.device.device_serial}</th>
                    <td className="tw-p-3">{row.site}</td>
                    <td className="tw-p-3"><StatusChip status={row.status} tailwind /></td>
                    <td className="tw-p-3 tw-text-right tw-tabular-nums">{neverProfiled ? <span className="tw-whitespace-nowrap">Never profiled</span> : <strong className={row.overdueDates.length ? 'tw-text-overdue' : 'tw-text-muted'}>{row.overdueDates.length}</strong>}</td>
                    <td className="tw-p-3">{neverProfiled ? 'No passing profile in the period' : formatOverdueRanges(row.overdueDates)}</td>
                    <td className="tw-whitespace-nowrap tw-p-3 tw-text-right tw-tabular-nums">{passed} passed, {failed} failed</td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          </section>
          <section>
            <h3 className="tw-m-0 tw-mb-3 tw-font-heading tw-text-base tw-font-semibold">Instruments marked inactive</h3>
            <div className="tw-overflow-x-auto tw-rounded-lg tw-border tw-border-line">
              <table className="tw-w-full tw-min-w-[700px] tw-border-collapse tw-text-sm">
                <thead className="tw-bg-[#F8F9FA] tw-text-left tw-text-xs tw-text-[#3D4B59]"><tr><th className="tw-p-3 tw-font-semibold">Instrument</th><th className="tw-p-3 tw-font-semibold">Site</th><th className="tw-p-3 tw-font-semibold">Marked inactive</th><th className="tw-p-3 tw-font-semibold">By</th><th className="tw-p-3 tw-font-semibold">Reason</th></tr></thead>
                <tbody className="tw-divide-y tw-divide-[#E8ECF0]">{inactiveRows.map((record) => <tr key={record.device_serial}><th scope="row" className="tw-p-3 tw-text-left tw-font-mono tw-font-semibold">{record.device_serial}</th><td className="tw-p-3">{siteById[record.device.site_id]?.city || '—'}</td><td className="tw-p-3">{longDate(record.changed_on)}</td><td className="tw-p-3">{record.changed_by}</td><td className="tw-p-3">{record.reason}</td></tr>)}
                  {inactiveRows.length === 0 && <tr><td colSpan="5" className="tw-p-5 tw-text-center tw-text-muted">No instruments were marked inactive in this period.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </section>
      </div> : <div className="tw-flex tw-flex-col tw-gap-3">
        <p className="tw-m-0 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-muted">Preview of the CSV file</p>
        <div className="tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-2 tw-text-sm tw-text-[#3D4B59]"><span><b className="tw-text-ink">File:</b> {filename}</span><span><b className="tw-text-ink">Rows:</b> {filteredAttempts.length} test records</span><span><b className="tw-text-ink">Preview:</b> latest {previewRows.length}</span></div>
        <div className="tw-overflow-x-auto tw-rounded-lg tw-border tw-border-[#B9C2CB] tw-bg-white">
          <table className="tw-w-full tw-border-collapse tw-font-mono tw-text-xs">
            <thead className="tw-bg-[#EEF1F4] tw-text-left tw-font-sans tw-text-[#16202A]"><tr><th className="tw-w-11 tw-border tw-border-line tw-p-2 tw-text-right tw-font-normal" scope="col" aria-label="Row number" /><th className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2 tw-font-semibold">Instrument serial no.</th><th className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2 tw-font-semibold">Site</th><th className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2 tw-font-semibold">Test start date</th><th className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2 tw-font-semibold">Standard serial no.</th><th className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2 tw-font-semibold">Test result</th><th className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2 tw-font-semibold">Operator name</th></tr></thead>
            <tbody>{previewRows.map((attempt, index) => {
              const device = data.devices.find((item) => item.device_serial === attempt.device_serial);
              return <tr key={attempt.attempt_id} className="even:tw-bg-[#FAFBFC]">
                <th scope="row" className="tw-border tw-border-line tw-bg-[#EEF1F4] tw-p-2 tw-text-right tw-font-normal tw-text-muted">{index + 1}</th>
                <td className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2">{attempt.device_serial}</td><td className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2">{siteById[device?.site_id]?.city}</td>
                <td className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2">{attempt.attempt_datetime}</td><td className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2">{attempt.standard_serial}</td>
                <td className={`tw-whitespace-nowrap tw-border tw-border-line tw-p-2 ${attempt.result === 'Fail' ? 'tw-font-semibold tw-text-overdue' : ''}`}>{attempt.result}</td><td className="tw-whitespace-nowrap tw-border tw-border-line tw-p-2">{attempt.operator_name}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </div>}
    </main>
  );
}

function Alerts({ data, user, navigate }) {
  const [filter, setFilter] = useState('All');
  const [dismissed, setDismissed] = useState([]);
  const events = buildAlertEvents(data);
  const siteById = Object.fromEntries(data.sites.map((site) => [site.site_id, site]));
  const filteredEvents = events.filter((event) => {
    if (filter === 'Became Expiring') return event.kind === 'expiring';
    if (filter === 'Became Overdue') return event.kind === 'overdue';
    if (filter === 'Standards') return event.kind === 'standard';
    if (filter === 'Licenses') return event.kind === 'license';
    return true;
  });
  const popUps = ['expiring', 'overdue'].map((kind) =>
    events.find((event) => event.kind === kind)
  ).filter((event) => event && !dismissed.includes(event.key));
  const digestEvents = events.filter((event) => event.date === DIGEST_DATE);
  const digestExpiring = digestEvents.filter((event) => event.kind === 'expiring');
  const digestOverdue = digestEvents.filter((event) => event.kind === 'overdue');
  const openEvent = (event) => navigate(event.kind === 'standard' ? `standard/${event.serial}` : `detail/${event.serial}`);
  const categories = ['All', 'Became Expiring', 'Became Overdue', 'Standards', 'Licenses'];

  return (
    <main className="tw-mx-auto tw-flex tw-w-full tw-max-w-[1280px] tw-flex-col tw-gap-6 tw-px-4 tw-pb-14 tw-pt-8 tw-text-ink md:tw-px-8">
      <div>
        <h1 className="tw-m-0 tw-font-heading tw-text-3xl tw-font-semibold">Alerts</h1>
        <p className="tw-mb-0 tw-mt-1.5 tw-text-sm tw-text-muted">In-app alerts and a daily email digest</p>
      </div>
      <div className="tw-grid tw-items-start tw-gap-6 lg:tw-grid-cols-[1.35fr_1fr]">
        <section className="tw-min-w-0 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5">
          <h2 className="tw-m-0 tw-font-heading tw-text-lg tw-font-semibold">Recent alerts</h2>
          <div className="tw-my-4 tw-flex tw-flex-wrap tw-gap-2" role="group" aria-label="Filter recent alerts">
            {categories.map((category) => <button key={category} className={`tw-min-h-9 tw-rounded-full tw-border tw-px-3 tw-text-xs tw-font-semibold ${filter === category ? 'tw-border-accent tw-bg-accent tw-text-white' : 'tw-border-line tw-bg-white tw-text-[#3D4B59] hover:tw-bg-ground'}`} aria-pressed={filter === category} onClick={() => setFilter(category)}>{category}</button>)}
          </div>
          <div className="tw-divide-y tw-divide-[#E8ECF0]">
            {filteredEvents.map((event) => {
              const isOverdue = event.kind === 'overdue';
              const isExpiring = event.kind === 'expiring' || event.kind === 'standard' || event.kind === 'license';
              const chipClass = isOverdue ? 'tw-bg-[#FBE9E6] tw-text-overdue' : isExpiring ? 'tw-bg-[#FDF0D2] tw-text-expiring' : 'tw-bg-[#E4ECF8] tw-text-service';
              const chipLabel = event.kind === 'standard' ? 'Standard' : event.kind === 'license' ? 'License' : isOverdue ? 'Overdue' : 'Expiring';
              return <article key={event.key} className="tw-grid tw-grid-cols-[10px_1fr_auto] tw-gap-3 tw-py-4">
                <span aria-hidden="true" className={`tw-mt-1.5 tw-h-2.5 tw-w-2.5 tw-rounded-full ${isOverdue ? 'tw-bg-overdue' : 'tw-bg-expiring'}`} />
                <div className="tw-min-w-0">
                  <p className="tw-m-0 tw-text-sm tw-font-semibold">{event.label}</p>
                  <p className="tw-mb-2 tw-mt-1 tw-text-xs tw-leading-5 tw-text-muted">{event.description}</p>
                  <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2.5 tw-text-xs tw-text-muted"><span className={`tw-inline-flex tw-items-center tw-rounded-full tw-px-2.5 tw-py-1 tw-font-semibold ${chipClass}`}>{chipLabel}</span><span>{event.site}</span></div>
                </div>
                <div className="tw-flex tw-flex-col tw-items-end tw-gap-1.5 tw-text-right">
                  <time className="tw-whitespace-nowrap tw-text-xs tw-text-muted" dateTime={event.date}>{longDate(event.date)}</time>
                  <button className="tw-min-h-8 tw-border-0 tw-bg-transparent tw-px-0 tw-text-xs tw-font-semibold tw-text-accent hover:tw-underline" onClick={() => openEvent(event)}>{event.kind === 'standard' ? 'View standard' : 'View instrument'}</button>
                </div>
              </article>;
            })}
            {filteredEvents.length === 0 && <p className="tw-mb-0 tw-py-6 tw-text-center tw-text-sm tw-text-muted">No alerts in this category.</p>}
          </div>
        </section>
        <div className="tw-flex tw-flex-col tw-gap-6">
          <section>
            <h2 className="tw-m-0 tw-mb-3 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-muted">In-app pop-ups</h2>
            <div className="tw-flex tw-flex-col tw-gap-3">
              {popUps.map((event) => {
                const overdue = event.kind === 'overdue';
                return <article key={event.key} role="status" className={`tw-rounded-lg tw-border tw-border-line tw-border-l-4 ${overdue ? 'tw-border-l-overdue' : 'tw-border-l-expiring'} tw-bg-white tw-p-4`}>
                  <h3 className={`tw-m-0 tw-font-heading tw-text-sm tw-font-semibold ${overdue ? 'tw-text-overdue' : 'tw-text-expiring'}`}>{event.serial} is now {overdue ? 'Overdue' : 'Expiring'}</h3>
                  <p className="tw-mb-3 tw-mt-1.5 tw-text-xs tw-leading-5 tw-text-muted">{event.site} · {event.description}</p>
                  <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
                    <button className="tw-min-h-9 tw-rounded-md tw-border tw-border-accent tw-bg-accent tw-px-3 tw-text-xs tw-font-semibold tw-text-white hover:tw-bg-[#0B4A72]" onClick={() => openEvent(event)}>View instrument</button>
                    <button className="tw-min-h-9 tw-rounded-md tw-border tw-border-line tw-bg-white tw-px-3 tw-text-xs tw-font-semibold hover:tw-bg-ground" onClick={() => setDismissed((previous) => [...previous, event.key])}>Dismiss</button>
                  </div>
                </article>;
              })}
              {popUps.length === 0 && <p className="tw-m-0 tw-rounded-lg tw-border tw-border-line tw-bg-white tw-p-4 tw-text-sm tw-text-muted">No active pop-ups.</p>}
            </div>
          </section>
          <section>
            <h2 className="tw-m-0 tw-mb-3 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-muted">Daily email digest</h2>
            <article className="tw-overflow-hidden tw-rounded-xl tw-border tw-border-line tw-bg-white">
              <div className="tw-border-b tw-border-line tw-bg-[#F8F9FA] tw-p-4 tw-text-xs tw-leading-5 tw-text-[#3D4B59]">
                <b className="tw-text-ink">To:</b> {user?.email || 'Quality manager'}<br />
                <b className="tw-text-ink">Subject:</b> Fleet digest, {longDate(DIGEST_DATE)}: {digestExpiring.length} Expiring, {digestOverdue.length} Overdue
              </div>
              <div className="tw-flex tw-flex-col tw-gap-4 tw-p-4">
                <div>
                  <h3 className="tw-m-0 tw-mb-2 tw-font-heading tw-text-sm tw-font-semibold">Became Expiring today ({digestExpiring.length})</h3>
                  <div className="tw-overflow-x-auto">
                    <table className="tw-w-full tw-min-w-[380px] tw-border-collapse tw-text-xs"><thead className="tw-bg-[#F8F9FA] tw-text-left tw-text-muted"><tr><th className="tw-p-2 tw-font-semibold">Instrument</th><th className="tw-p-2 tw-font-semibold">Site</th><th className="tw-p-2 tw-font-semibold">Profile valid until</th></tr></thead>
                      <tbody className="tw-divide-y tw-divide-[#E8ECF0]">{digestExpiring.map((event) => {
                        const device = data.devices.find((item) => item.device_serial === event.serial);
                        const profile = getLastPass(device, data.attempts);
                        return <tr key={event.key}><th scope="row" className="tw-whitespace-nowrap tw-p-2 tw-text-left tw-font-semibold">{event.serial}</th><td className="tw-p-2">{siteById[device.site_id]?.city}</td><td className="tw-whitespace-nowrap tw-p-2">{longDate(addDays(profile.attempt_datetime.slice(0, 10), 30))}</td></tr>;
                      })}
                      {digestExpiring.length === 0 && <tr><td colSpan="3" className="tw-p-2 tw-text-muted">None</td></tr>}</tbody>
                    </table>
                  </div>
                </div>
                <div>
                  <h3 className="tw-m-0 tw-mb-2 tw-font-heading tw-text-sm tw-font-semibold">Became Overdue today ({digestOverdue.length})</h3>
                  <div className="tw-overflow-x-auto">
                    <table className="tw-w-full tw-min-w-[380px] tw-border-collapse tw-text-xs"><thead className="tw-bg-[#F8F9FA] tw-text-left tw-text-muted"><tr><th className="tw-p-2 tw-font-semibold">Instrument</th><th className="tw-p-2 tw-font-semibold">Site</th><th className="tw-p-2 tw-font-semibold">Last passing profile</th></tr></thead>
                      <tbody className="tw-divide-y tw-divide-[#E8ECF0]">{digestOverdue.map((event) => {
                        const device = data.devices.find((item) => item.device_serial === event.serial);
                        const profile = getLastPass(device, data.attempts);
                        return <tr key={event.key}><th scope="row" className="tw-whitespace-nowrap tw-p-2 tw-text-left tw-font-semibold">{event.serial}</th><td className="tw-p-2">{siteById[device.site_id]?.city}</td><td className="tw-whitespace-nowrap tw-p-2">{profile ? longDate(profile.attempt_datetime.slice(0, 10)) : 'Never profiled'}</td></tr>;
                      })}
                      {digestOverdue.length === 0 && <tr><td colSpan="3" className="tw-p-2 tw-text-muted">None</td></tr>}</tbody>
                    </table>
                  </div>
                </div>
                <button className="tw-w-max tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-font-semibold tw-text-accent hover:tw-underline" onClick={() => navigate('board')}>Open the fleet board</button>
              </div>
            </article>
          </section>
        </div>
      </div>
    </main>
  );
}

function AddDevice({ data, user, navigate }) {
  const [serial, setSerial] = useState('');
  const [site, setSite] = useState(() => user?.role === 'site_quality_manager'
    ? data.access.find((row) => row.user_id === user.user_id)?.site_id || ''
    : '');
  const [saved, setSaved] = useState(false);
  const allowedSites = user?.role === 'site_quality_manager'
    ? data.sites.filter((item) => item.site_id === site)
    : data.sites;
  return (
    <main className="tw-mx-auto tw-flex tw-w-full tw-max-w-[680px] tw-flex-col tw-gap-6 tw-px-4 tw-pb-14 tw-pt-6 tw-text-ink md:tw-px-8">
      <button className="tw-w-max tw-border-0 tw-bg-transparent tw-p-0 tw-font-semibold tw-text-accent hover:tw-underline" onClick={() => navigate('board')}>← Fleet board</button>
      <section className="tw-flex tw-flex-col tw-gap-5 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5 md:tw-p-6">
        <h1 className="tw-m-0 tw-font-heading tw-text-2xl tw-font-semibold">Add device</h1>
        {saved && <p className="tw-m-0 tw-rounded-lg tw-bg-[#E1F3EA] tw-p-3 tw-text-sm tw-font-medium tw-text-indate" role="status">Device {serial} added.</p>}
        <label className="tw-flex tw-flex-col tw-gap-1.5 tw-text-xs tw-text-muted">Device serial<input className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={serial} onChange={(event) => setSerial(event.target.value)} placeholder="e.g. VH2-123456" /></label>
        <label className="tw-flex tw-flex-col tw-gap-1.5 tw-text-xs tw-text-muted">Site<select className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={site} onChange={(event) => setSite(event.target.value)}><option value="">Choose a site</option>{allowedSites.map((item) => <option key={item.site_id} value={item.site_id}>{item.site_name}</option>)}</select></label>
        <button className="tw-min-h-11 tw-w-max tw-rounded-lg tw-border tw-border-accent tw-bg-accent tw-px-5 tw-font-semibold tw-text-white disabled:tw-cursor-not-allowed disabled:tw-opacity-45" disabled={!serial.trim() || !site} onClick={() => setSaved(true)}>Add device</button>
      </section>
    </main>
  );
}

function SignUp({ data, navigate }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [site, setSite] = useState('');
  const [saved, setSaved] = useState(false);
  return (
    <main className="tw-mx-auto tw-flex tw-w-full tw-max-w-[680px] tw-flex-col tw-gap-6 tw-px-4 tw-pb-14 tw-pt-8 tw-text-ink md:tw-px-8">
      <section className="tw-flex tw-flex-col tw-gap-5 tw-rounded-xl tw-border tw-border-line tw-bg-white tw-p-5 md:tw-p-6">
        <h1 className="tw-m-0 tw-font-heading tw-text-2xl tw-font-semibold">Sign up</h1>
        {saved && <p className="tw-m-0 tw-rounded-lg tw-bg-[#E1F3EA] tw-p-3 tw-text-sm tw-font-medium tw-text-indate" role="status">Account created for {name}.</p>}
        <label className="tw-flex tw-flex-col tw-gap-1.5 tw-text-xs tw-text-muted">Name<input className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="tw-flex tw-flex-col tw-gap-1.5 tw-text-xs tw-text-muted">Email<input className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label className="tw-flex tw-flex-col tw-gap-1.5 tw-text-xs tw-text-muted">Site<select className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-3 tw-text-sm tw-text-ink" value={site} onChange={(event) => setSite(event.target.value)}><option value="">Choose a site</option>{data.sites.map((item) => <option key={item.site_id} value={item.site_id}>{item.site_name}</option>)}</select></label>
        <div className="tw-flex tw-flex-wrap tw-gap-3">
          <button className="tw-min-h-11 tw-w-max tw-rounded-lg tw-border tw-border-accent tw-bg-accent tw-px-5 tw-font-semibold tw-text-white disabled:tw-cursor-not-allowed disabled:tw-opacity-45" disabled={!name || !email || !site} onClick={() => setSaved(true)}>Create account</button>
          {saved && <button className="tw-min-h-11 tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-5 tw-font-semibold hover:tw-bg-ground" onClick={() => navigate('board')}>Open fleet board</button>}
        </div>
      </section>
    </main>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [userId, setUserId] = useState('U001');
  const [hash, setHash] = useState(window.location.hash);

  useEffect(() => {
    loadData().then(setData).catch((err) => setError(err.message));
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (route) => { window.location.hash = route; };
  const route = (hash.slice(1) || 'board').split('/');
  const user = data?.users.find((item) => item.user_id === userId);
  const scopedData = data && user ? getSiteScopedData(data, user) : null;
  const switcherUsers = data
    ? data.users.filter((item) => item.role !== 'super_admin').map((item) => {
      const siteNames = data.access
        .filter((access) => access.user_id === item.user_id)
        .map((access) => data.sites.find((site) => site.site_id === access.site_id)?.site_name)
        .filter(Boolean);
      const role = item.role.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
      return { ...item, roleLabel: role, siteLabel: siteNames.join(', ') || 'No site assigned' };
    })
    : [];

  if (error) return <main className="tw-mx-auto tw-flex tw-w-full tw-max-w-[1280px] tw-flex-col tw-gap-3 tw-px-4 tw-py-8 tw-text-ink md:tw-px-8"><h1 className="tw-m-0 tw-font-heading tw-text-3xl tw-font-semibold">Unable to load data</h1><p className="tw-m-0 tw-text-sm tw-text-muted">{error}</p></main>;
  if (!data) return <main className="tw-mx-auto tw-w-full tw-max-w-[1280px] tw-px-4 tw-py-8 tw-text-sm tw-text-muted md:tw-px-8">Loading fleet data…</main>;

  return (
    <>
      <Header user={user} navigate={navigate} />
      {route[0] !== 'signup' &&
        <div className="tw-user-switcher tw-mx-auto tw-mt-3 tw-w-full tw-max-w-[1280px] tw-px-4 tw-text-right md:tw-px-8 print:tw-hidden"><label className="tw-inline-flex tw-flex-row tw-items-center tw-gap-2 tw-text-xs tw-text-muted">User switcher<select className="tw-min-h-9 tw-max-w-[70vw] tw-rounded-lg tw-border tw-border-[#8795A3] tw-bg-white tw-px-2 tw-text-ink" value={userId} onChange={(event) => setUserId(event.target.value)}>{switcherUsers.map((item) => <option key={item.user_id} value={item.user_id}>{item.user_name} — {item.roleLabel} · {item.siteLabel}</option>)}</select></label></div>}
      {route[0] === 'board' && <Board data={scopedData} user={user} navigate={navigate} />}
      {route[0] === 'detail' && <Detail serial={route[1]} data={scopedData} navigate={navigate} />}
      {route[0] === 'standards' && <Standards data={scopedData} user={user} navigate={navigate} />}
      {route[0] === 'standard' && <StandardDetail serial={route[1]} data={scopedData} navigate={navigate} />}
      {route[0] === 'proof' && <Proof data={scopedData} user={user} />}
      {route[0] === 'alerts' && <Alerts data={scopedData} user={user} navigate={navigate} />}
      {route[0] === 'add-device' && <AddDevice data={scopedData} user={user} navigate={navigate} />}
      {route[0] === 'signup' && <SignUp data={data} navigate={navigate} />}
    </>
  );
}
