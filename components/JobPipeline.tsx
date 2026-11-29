'use client';

import { useState } from 'react';
import { ArrowUpRight, Bike, Search } from 'lucide-react';
import { money, displayDate } from '../lib/engine';
import type { GarageData } from '../lib/cloud';

const labels = {
  active: 'Active',
  review: 'Awaiting approval',
  invoiced: 'Invoiced',
} as const;

const badgeClass = {
  active: 'bb-badge bb-badge-amber',
  review: 'bb-badge bb-badge-blue',
  invoiced: 'bb-badge bb-badge-green',
} as const;

export default function JobPipeline({
  data,
  open,
  owner,
  approvals = false,
}: {
  data: GarageData;
  open: (id: string) => void;
  owner: boolean;
  approvals?: boolean;
}) {
  const [filter, setFilter] = useState('all');
  const [query, search] = useState('');

  const jobs = data.jobs.filter(
    (job) => !approvals || data.entries.some((e) => e.job_id === job.id && e.approval === 'pending'),
  );

  const visible = jobs
    .filter((job) => {
      const v = data.vehicles.find((veh) => veh.id === job.vehicle_id);
      const c = data.customers.find((cust) => cust.id === job.customer_id);
      return (
        (filter === 'all' || job.status === filter) &&
        [v?.registration, v?.model, c?.name, job.mechanic]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase().trim())
      );
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const countLabel = `${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}`;

  return (
    <section className="panel pipeline">
      <div className="pipeline-title">
        <h2>{approvals ? 'Customer approvals' : owner ? 'Repair pipeline' : 'Assigned repairs'}</h2>
        <span className="bb-badge bb-badge-neutral">{countLabel}</span>
      </div>

      <div className="tools" style={{ marginBottom: 12 }}>
        <label className="pipeline-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search job cards"
            placeholder="Search registration, vehicle, customer, or mechanic"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter by job status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All stages</option>
          {Object.entries(labels).map(([key, name]) => (
            <option key={key} value={key}>
              {name} ({jobs.filter((j) => j.status === key).length})
            </option>
          ))}
        </select>
      </div>

      {visible.map((job) => {
        const v = data.vehicles.find((veh) => veh.id === job.vehicle_id);
        const c = data.customers.find((cust) => cust.id === job.customer_id);
        const inv = data.invoices.find((i) => i.job_id === job.id && !i.voided_at);
        return (
          <button key={job.id} type="button" className="jobcard os-job-row" onClick={() => open(job.id)}>
            <Bike size={18} aria-hidden="true" />
            <span>
              <strong>
                {v?.manufacturer} {v?.model}
              </strong>
              <small>
                {v?.registration} · {c?.name} · {job.mechanic}
              </small>
            </span>
            <span style={{ textAlign: 'right' }}>
              <span className={badgeClass[job.status]}>{labels[job.status]}</span>
              <small style={{ marginTop: 4 }}>
                {inv ? money(inv.total_paise) : displayDate(job.created_at)}
              </small>
            </span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
        );
      })}

      {!visible.length && (
        <p style={{ margin: '16px 0 4px' }}>
          {jobs.length
            ? 'No jobs match this search.'
            : approvals
              ? 'No repair is waiting for a customer decision.'
              : owner
                ? 'Open a job card to start recording repairs.'
                : 'Your assigned repair jobs will appear here.'}
        </p>
      )}
    </section>
  );
}

export function Activity({ data }: { data: GarageData }) {
  return (
    <section className="panel">
      <h2>Recent activity</h2>
      {!data.events.length && <p>Changes to jobs will appear here.</p>}
      {[...data.events]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 6)
        .map((e) => (
          <p key={e.id} className="activity">
            <strong style={{ color: 'var(--os-fg)', fontWeight: 500 }}>
              {e.action.replaceAll('_', ' ')}
            </strong>{' '}
            <small>{displayDate(e.created_at)}</small>
          </p>
        ))}
    </section>
  );
}
