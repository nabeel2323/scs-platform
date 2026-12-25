'use client';

import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { fetchMyStores, type Store } from '../../../lib/api';
import { authFetch } from '../../../lib/auth';
import { useAuth } from '../../../components/AuthProvider';
import { filterStoresByAccess, pickStore } from '../../../lib/merchant-store';

const API = process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3000';
const MAX_BYTES = 25 * 1024 * 1024;
const FIELDS = [
  { key: 'name', label: 'Product name', required: true },
  { key: 'sku', label: 'SKU', required: true },
  { key: 'priceMinor', label: 'Price (minor units)', required: true },
  { key: 'nameAr', label: 'Arabic name' }, { key: 'barcode', label: 'Barcode' },
  { key: 'category', label: 'Category' }, { key: 'brand', label: 'Platform brand' },
  { key: 'unit', label: 'Unit' }, { key: 'moq', label: 'Minimum order quantity' },
  { key: 'description', label: 'Description' }, { key: 'stock', label: 'Stock' },
];
type Job = {
  id: string; storeId: string; fileName: string; fileType: string; fileSize: number;
  status: string; totalRows?: number; errorRows?: number; createdAt: string;
  columnMapping?: Record<string, string>;
};
type Preview = {
  totalRows: number; validRows: number; errorCount: number; warningCount: number;
  errors: Array<{ rowNumber?: number; field?: string; message?: string; suggestedFix?: string | null }>;
};
type Chunk = { id: string; chunkIndex: number; status: string; totalRows: number; processedRows: number; createdCount: number; updatedCount: number; errorCount: number };

function parseCsv(source: string) {
  const matrix: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell); matrix.push(row); row = []; cell = '';
    } else cell += ch;
  }
  row.push(cell); if (row.some((v) => v.trim())) matrix.push(row);
  if (matrix.length < 2) throw new Error('CSV must contain a header row and at least one data row.');
  const headerRow = matrix[0];
  if (!headerRow) throw new Error('CSV header row is missing.');
  const seen = new Map<string, number>();
  const headers = headerRow.map((v) => {
    const name = v.replace(/^\uFEFF/, '').trim();
    if (!name) throw new Error('Every CSV column must have a header.');
    const count = (seen.get(name) || 0) + 1; seen.set(name, count);
    return count === 1 ? name : name + '_' + count;
  });
  const rows = matrix.slice(1).filter((values) => values.some((v) => v.trim())).map((values) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => { record[header] = values[index] || ''; });
    return record;
  });
  if (!rows.length) throw new Error('CSV contains no data rows.');
  return { headers, rows };
}
function suggested(headers: string[]) {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const aliases: Record<string, string[]> = {
    name: ['name', 'productname', 'title'], sku: ['sku', 'productsku', 'itemcode'],
    priceMinor: ['priceminor', 'price', 'unitprice', 'sellingprice'],
    nameAr: ['namear', 'arabicname'], barcode: ['barcode', 'ean', 'upc'],
    category: ['category', 'categoryname'], brand: ['brand', 'brandname'],
    unit: ['unit', 'uom'], moq: ['moq', 'minimumorderquantity'],
    description: ['description', 'details'], stock: ['stock', 'quantity', 'qty'],
  };
  const result: Record<string, string> = {};
  Object.entries(aliases).forEach(([key, names]) => {
    const found = headers.find((h) => names.includes(normalize(h)));
    if (found) result[key] = found;
  });
  return result;
}
async function responseError(res: Response, fallback: string) {
  try { const body = await res.clone().json(); return new Error(body?.detail || body?.message || fallback); }
  catch { return new Error(fallback); }
}

export default function MerchantImportWorkspace({ historyOnly = false }: { historyOnly?: boolean }) {
  const { user } = useAuth();
  const orgId = user?.activeOrgId ?? null;
  const canWrite = user?.perms?.includes('merchant:products:write') === true;
  const [store, setStore] = useState<Store | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<Job | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noStore, setNoStore] = useState(false);

  const loadJobs = useCallback(async (storeId: string) => {
    const res = await authFetch(API + '/v1/stores/' + storeId + '/imports');
    if (!res.ok) throw await responseError(res, 'Could not load import history.');
    const list = await res.json() as Job[]; setJobs(list); return list;
  }, []);
  const refreshSelected = useCallback(async (job: Job) => {
    const [jobRes, chunkRes] = await Promise.all([
      authFetch(API + '/v1/imports/' + job.id), authFetch(API + '/v1/imports/' + job.id + '/chunks'),
    ]);
    if (!jobRes.ok) throw await responseError(jobRes, 'Could not refresh import.');
    const latest = await jobRes.json() as Job; setSelected(latest);
    if (chunkRes.ok) setChunks(await chunkRes.json() as Chunk[]);
    if (store) await loadJobs(store.id);
  }, [loadJobs, store]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true); setError('');
      try {
        const stores = await fetchMyStores();
        const scoped = orgId ? stores.filter((s) => s.orgId === orgId) : stores;
        const accessible = await filterStoresByAccess(scoped, async (candidate) => {
          const res = await authFetch(API + '/v1/stores/' + candidate.id + '/imports');
          return res.ok;
        });
        if (!active) return;
        const chosen = pickStore(accessible, orgId);
        if (!chosen) { setNoStore(true); return; }
        setStore(chosen); await loadJobs(chosen.id);
      } catch (e) { if (active) setError(e instanceof Error ? e.message : 'Could not load imports.'); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [orgId, loadJobs]);

  useEffect(() => {
    if (!selected || selected.status !== 'PROCESSING') return;
    const timer = window.setInterval(() => { void refreshSelected(selected).catch((e) => setError(e.message)); }, 4000);
    return () => window.clearInterval(timer);
  }, [selected, refreshSelected]);

  const startImport = async () => {
    if (!store || !file || !canWrite) return;
    setWorking(true); setError(''); setNotice(''); setPreview(null); setSelected(null);
    try {
      if (!file.size || file.size > MAX_BYTES) throw new Error('Choose a file between 1 byte and 25 MB.');
      const ext = file.name.toLowerCase().split('.').pop();
      if (ext !== 'csv' && ext !== 'xlsx') throw new Error('Only CSV and XLSX files are supported.');
      const parsed = ext === 'csv' ? parseCsv(await file.text()) : null;
      const createRes = await authFetch(API + '/v1/stores/' + store.id + '/imports', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, fileType: ext === 'csv' ? 'CSV' : 'XLSX', fileSize: file.size }),
      });
      if (!createRes.ok) throw await responseError(createRes, 'Could not create import job.');
      const job = await createRes.json() as Job;
      const uploadRes = await authFetch(API + '/v1/imports/' + job.id + '/upload', {
        method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file,
      });
      if (!uploadRes.ok) throw await responseError(uploadRes, 'File upload failed.');
      const upload = await uploadRes.json() as { detectedHeaders?: string[]; columnMapping?: Record<string, string> };
      const detected = parsed?.headers || upload.detectedHeaders || [];
      for (let offset = 0; parsed && offset < parsed.rows.length; offset += 200) {
        const stageRes = await authFetch(API + '/v1/imports/' + job.id + '/rows', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: parsed.rows.slice(offset, offset + 200), append: offset > 0 }),
        });
        if (!stageRes.ok) throw await responseError(stageRes, 'Could not stage CSV rows.');
      }
      setSelected(job); setHeaders(detected);
      setMapping(parsed ? suggested(detected) : (upload.columnMapping || suggested(detected)));
      await loadJobs(store.id);
      setNotice('File uploaded. Review the column mapping before previewing.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Import setup failed.'); }
    finally { setWorking(false); }
  };

  const previewImport = async () => {
    if (!selected || !canWrite) return;
    setWorking(true); setError(''); setNotice('');
    try {
      for (const key of ['name', 'sku', 'priceMinor']) if (!mapping[key]) throw new Error('Map product name, SKU, and price before previewing.');
      const mapRes = await authFetch(API + '/v1/imports/' + selected.id + '/mapping', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ columnMapping: mapping }),
      });
      if (!mapRes.ok) throw await responseError(mapRes, 'Could not save mapping.');
      const res = await authFetch(API + '/v1/imports/' + selected.id + '/preview', { method: 'POST' });
      if (!res.ok) throw await responseError(res, 'Preview failed.');
      setPreview(await res.json() as Preview);
      const updated = await loadJobs(store!.id);
      setSelected(updated.find((j) => j.id === selected.id) || selected);
      setNotice('Preview completed. No products have been created yet.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Preview failed.'); }
    finally { setWorking(false); }
  };

  const processImport = async () => {
    if (!selected || !canWrite) return;
    setWorking(true); setError('');
    try {
      const res = await authFetch(API + '/v1/imports/' + selected.id + '/process', { method: 'POST' });
      if (!res.ok) throw await responseError(res, 'Could not start processing.');
      setNotice('Processing started. Progress refreshes automatically.');
      await refreshSelected(selected);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not process import.'); }
    finally { setWorking(false); }
  };

  const jobAction = async (action: 'cancel' | 'retry') => {
    if (!selected || !canWrite) return;
    setWorking(true); setError('');
    try {
      const res = await authFetch(API + '/v1/imports/' + selected.id + '/' + action, { method: 'POST' });
      if (!res.ok) throw await responseError(res, 'Could not ' + action + ' import.');
      await refreshSelected(selected);
      setNotice(action === 'cancel' ? 'Cancellation requested.' : 'Failed chunks have been queued for retry.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Import action failed.'); }
    finally { setWorking(false); }
  };

  const downloadErrors = async () => {
    if (!selected) return;
    try {
      const res = await authFetch(API + '/v1/imports/' + selected.id + '/errors');
      if (!res.ok) throw await responseError(res, 'Could not download error report.');
      const url = URL.createObjectURL(await res.blob());
      const anchor = document.createElement('a'); anchor.href = url;
      anchor.download = 'import-errors-' + selected.id + '.csv'; anchor.click(); URL.revokeObjectURL(url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Download failed.'); }
  };

  if (loading) return <main style={shell}>Loading merchant import workspace…</main>;
  if (noStore) return <main style={shell}><h1>Product imports</h1><p>No accessible store was found in your active organization.</p><Link href="/merchant/onboard">Onboard a store</Link></main>;
  const processed = chunks.reduce((sum, c) => sum + (c.processedRows || 0), 0);
  const chunkTotal = chunks.reduce((sum, c) => sum + (c.totalRows || 0), 0);

  return <main style={shell}>
    <header style={header}><div><h1 style={heading}>{historyOnly ? 'Import history' : 'Import products'}</h1><p style={muted}>{store?.displayName} · Store-scoped CSV/XLSX imports</p></div>
      <nav style={nav}><Link href="/merchant/import">New import</Link><Link href="/merchant/imports">Import history</Link><Link href="/merchant/catalog">Product catalogue</Link></nav>
    </header>
    {error && <div role="alert" style={alert}>{error}</div>}
    {notice && <div role="status" style={success}>{notice}</div>}
    {!canWrite && <div style={alert}>You can view import history, but your account cannot create or change imports.</div>}
    {!historyOnly && <section style={panel}><h2 style={subheading}>1. Upload a product file</h2>
      <p style={muted}>CSV or XLSX, up to 25 MB. Required fields: product name, SKU, and price in minor currency units (1250 = 12.50).</p>
      <div style={row}><input type="file" accept=".csv,.xlsx" disabled={!canWrite || working} onChange={(e) => { setFile(e.target.files?.[0] || null); setSelected(null); setPreview(null); }} />
        <button style={primary} disabled={!file || !canWrite || working} onClick={() => void startImport()}>{working ? 'Uploading…' : 'Upload file'}</button></div>
    </section>}
    {selected && !historyOnly && <section style={panel}><h2 style={subheading}>2. Map columns · {selected.fileName}</h2>
      <p style={muted}>Unknown platform brands are validation errors. Merchant imports cannot create shared platform brands.</p>
      <div style={grid}>{FIELDS.map((field) => <label key={field.key} style={fieldStyle}>{field.label}{'required' in field && field.required ? ' *' : ''}
        <select style={selectStyle} value={mapping[field.key] || ''} disabled={!canWrite || working || selected.status === 'PROCESSING'} onChange={(e) => setMapping((old) => ({ ...old, [field.key]: e.target.value }))}>
          <option value="">— Not mapped —</option>{headers.map((h) => <option key={h} value={h}>{h}</option>)}
        </select></label>)}</div>
      <button style={primary} disabled={!canWrite || working || !headers.length} onClick={() => void previewImport()}>{working ? 'Validating…' : 'Save mapping & preview'}</button>
      {preview && <div style={{ marginTop: 18 }}><h3 style={subheading}>3. Validation preview</h3>
        <div style={stats}><span>{preview.totalRows} rows</span><span>{preview.validRows} valid</span><span>{preview.errorCount} errors</span><span>{preview.warningCount} warnings</span></div>
        {preview.errors.length > 0 && <div style={{ overflowX: 'auto', marginTop: 12 }}><table style={table}><thead><tr><th>Row</th><th>Field</th><th>Issue</th><th>Suggested fix</th></tr></thead><tbody>{preview.errors.slice(0, 30).map((item, index) => <tr key={String(item.rowNumber) + '-' + index}><td>{item.rowNumber ?? '—'}</td><td>{item.field ?? '—'}</td><td>{item.message ?? '—'}</td><td>{item.suggestedFix ?? '—'}</td></tr>)}</tbody></table></div>}
        <div style={row}><button style={primary} disabled={!canWrite || working || preview.validRows === 0} onClick={() => void processImport()}>{working ? 'Starting…' : 'Process valid rows'}</button><button style={secondary} onClick={() => void downloadErrors()}>Download error report</button></div>
      </div>}
    </section>}
    <section style={panel}><div style={between}><h2 style={subheading}>Import jobs</h2><button style={secondary} onClick={() => store && void loadJobs(store.id).catch((e) => setError(e.message))}>Refresh</button></div>
      {!jobs.length ? <p style={muted}>No import jobs for this store yet.</p> : <div style={{ overflowX: 'auto' }}><table style={table}><thead><tr><th>File</th><th>Status</th><th>Rows</th><th>Errors</th><th>Created</th><th>Details</th></tr></thead><tbody>
        {jobs.map((job) => <tr key={job.id}><td>{job.fileName}</td><td>{job.status}</td><td>{job.totalRows ?? 0}</td><td>{job.errorRows ?? 0}</td><td>{new Date(job.createdAt).toLocaleString()}</td><td><button style={linkButton} onClick={() => { setSelected(job); setPreview(null); setHeaders(Object.values(job.columnMapping || {})); setMapping(job.columnMapping || {}); void refreshSelected(job).catch((e) => setError(e.message)); }}>View</button></td></tr>)}
      </tbody></table></div>}
    </section>
    {historyOnly && selected && <section style={panel}><div style={between}><h2 style={subheading}>{selected.fileName} · {selected.status}</h2><button style={secondary} onClick={() => void refreshSelected(selected).catch((e) => setError(e.message))}>Refresh details</button></div>
      <p style={muted}>Job ID: {selected.id}</p><div style={stats}><span>{selected.totalRows ?? 0} total rows</span><span>{selected.errorRows ?? 0} error rows</span><span>{processed}/{chunkTotal} processed</span></div>
      <div style={row}><button style={secondary} onClick={() => void downloadErrors()}>Download error report</button>
        {canWrite && ['READY', 'PROCESSING'].includes(selected.status) && <button style={secondary} disabled={working} onClick={() => void jobAction('cancel')}>Cancel</button>}
        {canWrite && ['FAILED', 'CANCELLED'].includes(selected.status) && <button style={primary} disabled={working} onClick={() => void jobAction('retry')}>Retry failed rows</button>}</div>
      {chunks.length > 0 && <div style={{ overflowX: 'auto', marginTop: 14 }}><table style={table}><thead><tr><th>Chunk</th><th>Status</th><th>Rows</th><th>Processed</th><th>Created</th><th>Updated</th><th>Errors</th></tr></thead><tbody>{chunks.map((c) => <tr key={c.id}><td>{c.chunkIndex + 1}</td><td>{c.status}</td><td>{c.totalRows}</td><td>{c.processedRows}</td><td>{c.createdCount}</td><td>{c.updatedCount}</td><td>{c.errorCount}</td></tr>)}</tbody></table></div>}
    </section>}
  </main>;
}

const shell: CSSProperties = { maxWidth: 1180, margin: '0 auto', padding: '28px 24px 56px', color: '#17313b' };
const header: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap', marginBottom: 24 };
const heading: CSSProperties = { margin: 0, fontSize: 28, fontWeight: 700 };
const subheading: CSSProperties = { margin: '0 0 12px', fontSize: 18, fontWeight: 650 };
const muted: CSSProperties = { color: '#60747b', marginTop: 6, lineHeight: 1.5 };
const panel: CSSProperties = { border: '1px solid #d9e2e6', borderRadius: 10, padding: 20, marginBottom: 18, background: '#fff' };
const row: CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 12 };
const between: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 };
const nav: CSSProperties = { display: 'flex', gap: 14, flexWrap: 'wrap' };
const primary: CSSProperties = { background: '#123b49', color: '#fff', border: 0, borderRadius: 6, padding: '10px 16px', cursor: 'pointer' };
const secondary: CSSProperties = { background: '#fff', color: '#123b49', border: '1px solid #b9cbd1', borderRadius: 6, padding: '9px 14px', cursor: 'pointer' };
const linkButton: CSSProperties = { background: 'none', color: '#075a77', border: 0, padding: 0, cursor: 'pointer', textDecoration: 'underline' };
const alert: CSSProperties = { background: '#fff1f0', border: '1px solid #efc1bc', color: '#8c2920', borderRadius: 8, padding: 12, marginBottom: 16 };
const success: CSSProperties = { background: '#eff8f2', border: '1px solid #c4e2ce', color: '#23643a', borderRadius: 8, padding: 12, marginBottom: 16 };
const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 14, margin: '16px 0' };
const fieldStyle: CSSProperties = { display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 };
const selectStyle: CSSProperties = { width: '100%', padding: 9, border: '1px solid #b9cbd1', borderRadius: 6, background: '#fff' };
const stats: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 16, padding: 12, background: '#f2f6f7', borderRadius: 8, margin: '12px 0' };
const table: CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
