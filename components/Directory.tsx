'use client';

import { useState } from 'react';
import { ArrowUpRight, Bike, Search, Users } from 'lucide-react';
import { cloudClient, type GarageData } from '../lib/cloud';

export default function Directory({
  data,
  refresh,
  open,
}: {
  data: GarageData;
  refresh: () => Promise<unknown>;
  open: (id: string) => void;
}) {
  const [q, query] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [msg, message] = useState('');
  const [busy, lock] = useState(false);

  async function edit(kind: string, id: string, e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    lock(true);
    message('');
    try {
      const { error } = await cloudClient().rpc('billbol_directory_edit', {
        p_garage: data.garageId,
        p_id: id,
        p_kind: kind,
        p_data: Object.fromEntries(new FormData(e.currentTarget)),
      });
      if (error) {
        throw Error('Check these details, including whether the registration or mobile number already exists.');
      }
      await refresh();
      message('Directory updated.');
    } catch (err) {
      message(err instanceof Error ? err.message : 'Directory unavailable.');
    } finally {
      lock(false);
    }
  }

  const term = q.toLowerCase().trim();
  const customers = data.customers.filter((c) => {
    const jobs = data.jobs.filter((j) => j.customer_id === c.id);
    const vehicles = data.vehicles.filter((v) => jobs.some((j) => j.vehicle_id === v.id));
    return (c.name + ' ' + c.phone + ' ' + vehicles.map((v) => v.registration + ' ' + v.model).join(' '))
      .toLowerCase()
      .includes(term);
  });

  const activeCustomer = customers.find((c) => c.id === selectedId) ?? customers[0];
  const activeJobs = activeCustomer ? data.jobs.filter((j) => j.customer_id === activeCustomer.id) : [];
  const activeVehicles = activeCustomer
    ? data.vehicles.filter((v) => activeJobs.some((j) => j.vehicle_id === v.id))
    : [];

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="panel">
        <div className="pipeline-title">
          <h2>Customers &amp; vehicles</h2>
          <span className="bb-badge bb-badge-neutral">
            {data.customers.length} {data.customers.length === 1 ? 'customer' : 'customers'}
          </span>
        </div>

        <label className="pipeline-search" style={{ marginBottom: 14 }}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search customers or vehicles"
            placeholder="Find a customer, mobile number, or registration"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </label>

        {!customers.length ? (
          <p>
            {data.customers.length
              ? 'No customers match your search.'
              : 'Customers appear here when their first job is opened.'}
          </p>
        ) : (
          <div className="bb-table-wrap">
            <table className="bb-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Mobile</th>
                  <th>Vehicles</th>
                  <th>Jobs</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => {
                  const jobs = data.jobs.filter((j) => j.customer_id === c.id);
                  const vehicles = data.vehicles.filter((v) => jobs.some((j) => j.vehicle_id === v.id));
                  const isSelected = activeCustomer?.id === c.id;
                  return (
                    <tr key={c.id}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <Users size={15} aria-hidden="true" />
                          <strong>{c.name}</strong>
                        </span>
                      </td>
                      <td>{c.phone}</td>
                      <td>{vehicles.map((v) => v.registration).join(', ') || '—'}</td>
                      <td>{jobs.length}</td>
                      <td>
                        <button
                          type="button"
                          className={isSelected ? '' : 'secondary'}
                          onClick={() => setSelectedId(c.id)}
                        >
                          {isSelected ? 'Selected' : 'Manage'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {activeCustomer && (
        <section className="panel" key={activeCustomer.id}>
          <h2>{activeCustomer.name}</h2>
          {msg && (
            <p className="notice" role="status">
              <span>{msg}</span>
            </p>
          )}
          <form onSubmit={(e) => void edit('customer', activeCustomer.id, e)} className="formgrid">
            <label>
              Name
              <input required name="name" maxLength={80} defaultValue={activeCustomer.name} />
            </label>
            <label>
              Mobile
              <input name="phone" required pattern="[6-9][0-9]{9}" defaultValue={activeCustomer.phone} />
            </label>
            <div>
              <button disabled={busy}>Update customer</button>
            </div>
          </form>

          {activeVehicles.length > 0 && (
            <div style={{ marginTop: 20 }}>
              <h3>Registered vehicles</h3>
              {activeVehicles.map((v) => (
                <form
                  key={v.id}
                  className="formgrid"
                  style={{ paddingTop: 12, borderTop: '1px solid var(--os-line)', marginTop: 12 }}
                  onSubmit={(e) => void edit('vehicle', v.id, e)}
                >
                  <label>
                    Registration
                    <input required name="registration" defaultValue={v.registration} />
                  </label>
                  <label>
                    Manufacturer
                    <input name="manufacturer" defaultValue={v.manufacturer} />
                  </label>
                  <label>
                    Model
                    <input required name="model" defaultValue={v.model} />
                  </label>
                  <label>
                    Category
                    <select name="category" defaultValue={v.category}>
                      {['Motorcycle', 'Scooter', 'Electric two-wheeler'].map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                  <div>
                    <button disabled={busy}>Update vehicle</button>
                  </div>
                </form>
              ))}
            </div>
          )}

          {activeJobs.length > 0 && (
            <div style={{ marginTop: 20 }}>
              <h3>Service history</h3>
              <div className="tools">
                {activeJobs.map((j) => (
                  <button key={j.id} type="button" className="secondary" onClick={() => open(j.id)}>
                    <Bike size={15} aria-hidden="true" />
                    <span>
                      {new Date(j.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} ·{' '}
                      {j.status}
                    </span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
