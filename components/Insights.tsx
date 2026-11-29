'use client';

import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { money } from '../lib/engine';
import type { GarageData } from '../lib/cloud';

export function Insights({ data, open }: { data: GarageData; open: (id: string) => void }) {
  const [days, setDays] = useState(7);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const midnight = Date.parse(today + 'T00:00:00+05:30');
  const since = (n: number) => midnight - (n - 1) * 86400000;

  const invoices = data.invoices.filter((i) => !i.voided_at);
  const revenue = (n: number) =>
    money(invoices.filter((i) => Date.parse(i.created_at) >= since(n)).reduce((sum, i) => sum + i.total_paise, 0));

  const logs = data.captures.filter((e) => Date.parse(e.created_at) >= since(days));
  const voice = logs.filter((e) => e.origin === 'voice');

  // Build real daily revenue series for the last 7 days from persisted invoices
  const dailySeries = Array.from({ length: 7 }, (_, idx) => {
    const dayStart = midnight - (6 - idx) * 86400000;
    const dayEnd = dayStart + 86400000;
    const totalPaise = invoices
      .filter((i) => {
        const ts = Date.parse(i.created_at);
        return ts >= dayStart && ts < dayEnd;
      })
      .reduce((sum, i) => sum + i.total_paise, 0);
    const label = new Date(dayStart).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
    });
    return { label, totalPaise };
  });
  const maxDaily = Math.max(...dailySeries.map((d) => d.totalPaise), 0);

  const warnings = data.jobs.flatMap((j) => {
    const rows = data.entries.filter((e) => e.job_id === j.id);
    const issued = invoices.find((i) => i.job_id === j.id);
    const messages: string[] = [];
    if (!rows.length) messages.push('No captured repairs');
    const names = new Set<string>();
    for (const e of rows) {
      const name = e.name.toLowerCase().trim();
      if (names.has(name)) messages.push(e.name + ' appears twice');
      names.add(name);
      if (e.approval === 'pending') messages.push(e.name + ' awaits customer consent');
      if (e.completed && e.unit_paise === null) messages.push(e.name + ' needs a price');
      if (
        issued &&
        e.completed &&
        ['approved', 'none'].includes(e.approval) &&
        !issued.snapshot.items.some((item) => item.id === e.id)
      ) {
        messages.push(e.name + ' missing from invoice');
      }
    }
    return messages.length
      ? [{ id: j.id, label: data.vehicles.find((v) => v.id === j.vehicle_id)?.registration, messages }]
      : [];
  });

  const timings = data.jobs.filter((j) => j.intake_ms != null && Date.parse(j.created_at) >= since(days));
  const metrics = [
    [
      'Mean intake time',
      timings.length ? (timings.reduce((sum, j) => sum + j.intake_ms!, 0) / timings.length / 1000).toFixed(1) + ' s' : '—',
    ],
    [
      'Vehicles invoiced today',
      new Set(
        invoices
          .filter((i) => Date.parse(i.created_at) >= midnight)
          .map((i) => data.jobs.find((j) => j.id === i.job_id)?.vehicle_id),
      ).size,
    ],
    ['Today’s billed revenue', revenue(1)],
    ['Last 7 days', revenue(7)],
    ['Last 30 days', revenue(30)],
    ['Voice share of updates', logs.length ? Math.round((100 * voice.length) / logs.length) + '%' : '—'],
    [
      'Voice corrections',
      voice.length ? Math.round((100 * voice.filter((e) => e.corrected).length) / voice.length) + '%' : '—',
    ],
    [
      'Avg voice duration',
      voice.length ? (voice.reduce((a, e) => a + e.recording_ms, 0) / voice.length / 1000).toFixed(1) + ' s' : '—',
    ],
  ];

  const mechanicCounts = Object.entries(
    data.jobs
      .filter((j) => invoices.some((i) => i.job_id === j.id && Date.parse(i.created_at) >= since(days)))
      .reduce<Record<string, number>>((acc, j) => ({ ...acc, [j.mechanic]: (acc[j.mechanic] || 0) + 1 }), {}),
  );

  return (
    <section className="panel">
      <div className="pipeline-title">
        <h2>Workshop insights</h2>
        <select
          aria-label="Voice and productivity period"
          value={days}
          onChange={(e) => setDays(+e.target.value)}
        >
          <option value={1}>Today</option>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>

      <div className="bb-kpi-grid">
        {metrics.map(([label, v]) => (
          <div key={String(label)} className="bb-kpi-card">
            <small>{label}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>

      {maxDaily > 0 && (
        <div style={{ margin: '18px 0' }}>
          <h3>7-day billed revenue</h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: 8,
              alignItems: 'end',
              height: 110,
              paddingTop: 12,
            }}
          >
            {dailySeries.map((d) => {
              const pct = Math.max(6, Math.round((d.totalPaise / maxDaily) * 100));
              return (
                <div
                  key={d.label}
                  style={{ display: 'grid', gap: 4, justifyItems: 'center', height: '100%', alignItems: 'end' }}
                  title={`${d.label}: ${money(d.totalPaise)}`}
                >
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 36,
                      height: `${pct}%`,
                      background: d.totalPaise > 0 ? 'var(--os-accent)' : 'var(--os-elevated)',
                      borderRadius: '6px 6px 2px 2px',
                    }}
                  />
                  <small>{d.label}</small>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mechanicCounts.length > 0 && (
        <div style={{ margin: '16px 0' }}>
          <h3>Mechanic productivity</h3>
          <div className="tools">
            {mechanicCounts.map(([name, n]) => (
              <span key={name} className="bb-badge bb-badge-neutral">
                {name} · {n} {n === 1 ? 'invoiced job' : 'invoiced jobs'}
              </span>
            ))}
          </div>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <h3>Billing checks</h3>
        {warnings.length ? (
          warnings.map((w) => (
            <button
              type="button"
              className="jobcard os-job-row"
              key={w.id}
              onClick={() => open(w.id)}
            >
              <AlertCircle size={16} aria-hidden="true" />
              <span>
                <strong>{w.label}</strong>
                <small>{w.messages.join(' · ')}</small>
              </span>
            </button>
          ))
        ) : (
          <p>No outstanding billing checks.</p>
        )}
      </div>
    </section>
  );
}
