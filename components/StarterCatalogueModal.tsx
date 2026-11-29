'use client';

import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle, Download, Search, Sparkles, X } from 'lucide-react';
import { STARTER_CATALOGUE, type StarterCatalogueItem } from '../lib/starter-catalogue';
import { importStarterCatalogue, type CatalogueImportResult } from '../lib/finance';

type DraftRow = StarterCatalogueItem & {
  selected: boolean;
  priceInr: string;
  actualStock: string;
  aliasesText: string;
};

function initialRows(): DraftRow[] {
  return STARTER_CATALOGUE.map((item) => ({
    ...item,
    selected: true,
    priceInr: String(item.suggestedPriceInr),
    actualStock: '0',
    aliasesText: item.aliases.join(', '),
  }));
}

export default function StarterCatalogueModal({
  garageId,
  existingNames = [],
  onClose,
  onImported,
}: {
  garageId: string;
  existingNames?: string[];
  onClose: () => void;
  onImported: (result: CatalogueImportResult) => Promise<void>;
}) {
  const [rows, setRows] = useState<DraftRow[]>(initialRows);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'Part' | 'Labour' | 'Service'>('all');
  const [query, setQuery] = useState('');
  const [approvePrices, setApprovePrices] = useState(true);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const existingSet = useMemo(
    () => new Set(existingNames.map((n) => n.trim().toLowerCase())),
    [existingNames],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (categoryFilter === 'all' || r.category === categoryFilter) &&
        (!q ||
          r.name.toLowerCase().includes(q) ||
          r.aliasesText.toLowerCase().includes(q) ||
          r.compatibilityNote.toLowerCase().includes(q)),
    );
  }, [rows, categoryFilter, query]);

  const selectedCount = rows.filter((r) => r.selected).length;
  const allVisibleSelected = visible.length > 0 && visible.every((r) => r.selected);

  function updateRow(id: string, patch: Partial<DraftRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function toggleVisible(checked: boolean) {
    const visibleIds = new Set(visible.map((v) => v.id));
    setRows((prev) => prev.map((r) => (visibleIds.has(r.id) ? { ...r, selected: checked } : r)));
  }

  function applySuggestedStockToParts() {
    setRows((prev) =>
      prev.map((r) =>
        r.category === 'Part' && r.selected ? { ...r, actualStock: String(r.suggestedStockQty) } : r,
      ),
    );
  }

  function resetStockToZero() {
    setRows((prev) => prev.map((r) => ({ ...r, actualStock: '0' })));
  }

  async function handleImport() {
    if (busy) return;
    const chosen = rows.filter((r) => r.selected);
    if (!chosen.length) {
      setError('Select at least one item to import.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const payload = chosen.map((r) => {
        const parsedPrice = Number(r.priceInr);
        if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
          throw Error(`Enter a valid price for ${r.name}.`);
        }
        const parsedStock = r.category === 'Part' ? Number(r.actualStock || '0') : 0;
        if (!Number.isFinite(parsedStock) || parsedStock < 0) {
          throw Error(`Enter a valid opening stock for ${r.name}.`);
        }
        return {
          name: r.name,
          category: r.category,
          unit: r.unit,
          sellingPaise: Math.round(parsedPrice * 100),
          purchasePaise: 0,
          stockQty: r.category === 'Part' ? parsedStock : 0,
          reorderLevel: r.category === 'Part' ? 2 : 0,
          aliases: r.aliasesText
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean)
            .slice(0, 20),
          compatibilityNote: r.compatibilityNote,
          approvePrice: approvePrices,
          overwriteExisting,
        };
      });

      const result = await importStarterCatalogue(garageId, payload);
      await onImported(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Starter catalogue import failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="panel"
      aria-label="Import two-wheeler starter catalogue"
      style={{ border: '1px solid var(--os-accent, #f97316)' }}
    >
      <div className="pipeline-title">
        <div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} aria-hidden="true" />
            <span>Two-wheeler starter catalogue</span>
          </h2>
          <p style={{ margin: 0 }}>
            Suggested prices are illustrative only. Actual opening stock defaults to 0 until you enter counted stock.
          </p>
        </div>
        <button type="button" className="secondary" onClick={onClose} aria-label="Close starter catalogue">
          <X size={16} aria-hidden="true" />
          <span>Close</span>
        </button>
      </div>

      <div className="tools" style={{ marginBottom: 12, alignItems: 'center' }}>
        <label className="pipeline-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter starter catalogue"
            placeholder="Search parts, services, or aliases"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter starter category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
        >
          <option value="all">All ({rows.length})</option>
          <option value="Part">Spare parts ({rows.filter((r) => r.category === 'Part').length})</option>
          <option value="Labour">Labour ({rows.filter((r) => r.category === 'Labour').length})</option>
          <option value="Service">Services ({rows.filter((r) => r.category === 'Service').length})</option>
        </select>
        <button type="button" className="secondary" onClick={() => toggleVisible(!allVisibleSelected)}>
          {allVisibleSelected ? 'Deselect visible' : 'Select visible'}
        </button>
        <button type="button" className="secondary" onClick={applySuggestedStockToParts}>
          Use suggested part stock
        </button>
        <button type="button" className="secondary" onClick={resetStockToZero}>
          Reset stock to 0
        </button>
      </div>

      <div className="tools" style={{ marginBottom: 14, gap: 16 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, margin: 0 }}>
          <input
            type="checkbox"
            checked={approvePrices}
            onChange={(e) => setApprovePrices(e.target.checked)}
          />
          <span>Approve selected prices for Garage Memory &amp; billing</span>
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, margin: 0 }}>
          <input
            type="checkbox"
            checked={overwriteExisting}
            onChange={(e) => setOverwriteExisting(e.target.checked)}
          />
          <span>Overwrite existing approved prices</span>
        </label>
      </div>

      <div className="bb-table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
        <table className="bb-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Select all visible items"
                  checked={allVisibleSelected}
                  onChange={(e) => toggleVisible(e.target.checked)}
                />
              </th>
              <th>Item</th>
              <th>Category</th>
              <th>Suggested</th>
              <th>Approved price (₹)</th>
              <th>Unit</th>
              <th>Aliases</th>
              <th>Actual stock</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const alreadyExists = existingSet.has(row.name.trim().toLowerCase());
              return (
                <tr key={row.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${row.name}`}
                      checked={row.selected}
                      onChange={(e) => updateRow(row.id, { selected: e.target.checked })}
                    />
                  </td>
                  <td>
                    <strong>{row.name}</strong>
                    {alreadyExists && (
                      <span className="bb-badge bb-badge-neutral" style={{ marginLeft: 6 }}>
                        Existing
                      </span>
                    )}
                    {row.compatibilityNote && (
                      <small style={{ display: 'block', marginTop: 2 }}>{row.compatibilityNote}</small>
                    )}
                  </td>
                  <td>
                    <span className="bb-badge bb-badge-neutral">{row.category}</span>
                  </td>
                  <td>₹{row.suggestedPriceInr}</td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      max="1000000"
                      step="0.01"
                      aria-label={`Approved price for ${row.name}`}
                      value={row.priceInr}
                      onChange={(e) => updateRow(row.id, { priceInr: e.target.value })}
                      style={{ width: 96 }}
                    />
                  </td>
                  <td>{row.unit}</td>
                  <td>
                    <input
                      type="text"
                      aria-label={`Aliases for ${row.name}`}
                      value={row.aliasesText}
                      onChange={(e) => updateRow(row.id, { aliasesText: e.target.value })}
                      style={{ minWidth: 160 }}
                    />
                  </td>
                  <td>
                    {row.category === 'Part' ? (
                      <div style={{ display: 'grid', gap: 2 }}>
                        <input
                          type="number"
                          min="0"
                          max="1000000"
                          step="0.001"
                          aria-label={`Actual opening stock for ${row.name}`}
                          value={row.actualStock}
                          onChange={(e) => updateRow(row.id, { actualStock: e.target.value })}
                          style={{ width: 84 }}
                        />
                        <small>Suggested: {row.suggestedStockQty}</small>
                      </div>
                    ) : (
                      <small>N/A (no stock)</small>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {error && (
        <p className="notice" role="alert" style={{ marginTop: 12 }}>
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      <div className="tools" style={{ marginTop: 14, justifyContent: 'space-between', alignItems: 'center' }}>
        <small>
          {selectedCount} of {rows.length} items selected · Services/labour are never added to physical stock.
        </small>
        <div className="tools">
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" disabled={busy || selectedCount === 0} onClick={() => void handleImport()}>
            {approvePrices ? <CheckCircle size={15} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
            <span>{busy ? 'Importing…' : `Import ${selectedCount} selected`}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
