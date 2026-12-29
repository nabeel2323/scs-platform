'use client';

/**
 * Import Job Detail Page — professional import job detail view for Admin.
 *
 * Route: /catalog-import/[id]
 * Shows pipeline progress, summary counts, and error details.
 */
import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { adminRequest, downloadCatalogImportReport, type AdminRecord } from '../../../lib/api';
import { useRequirePerms } from '../../../hooks/useRequirePerms';
import {
  AdminDetailHeader,
  AdminDetailTabs,
  AdminDetailSection,
  AdminKeyValueGrid,
  AdminStatusBadge,
  AdminCopyButton,
  AdminRelatedTable,
  AdminLoadingSkeleton,
  AdminErrorState,
  AdminEmptyState,
  formatDate,
  type KVItem,
  type RelatedColumn,
} from '../../../components/detail';

const PIPELINE_STEPS = ['UPLOADED', 'PARSING', 'VALIDATING', 'READY', 'IMPORTING', 'COMPLETED'];

function getPipelineStage(status: string): number {
  const idx = PIPELINE_STEPS.indexOf(status);
  if (status === 'COMPLETED_WITH_ERRORS') return PIPELINE_STEPS.length - 1;
  if (status === 'FAILED' || status === 'CANCELLED')
    return PIPELINE_STEPS.indexOf(status) >= 0 ? PIPELINE_STEPS.indexOf(status) : -1;
  return idx;
}

function ImportJobDetailContent({ id }: { id: string }) {
  const { hasAccess } = useRequirePerms(['catalog:imports:manage']);
  const [ready, setReady] = useState(false);
  const [job, setJob] = useState<AdminRecord | null>(null);
  const [errors, setErrors] = useState<AdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [errorsLoading, setErrorsLoading] = useState(false);
  const [errorsError, setErrorsError] = useState('');
  const requestVersion = useRef(0);
  const errorsRequestVersion = useRef(0);

  useEffect(() => setReady(true), []);

  const load = useCallback(async () => {
    if (!ready || !hasAccess) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const data = await adminRequest<AdminRecord>(
        `admin/catalog-imports/${encodeURIComponent(id)}`,
      );
      if (requestId === requestVersion.current) setJob(data);
    } catch (err) {
      if (requestId === requestVersion.current) {
        setError(err instanceof Error ? err.message : 'Failed to load import job');
      }
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [id, ready, hasAccess]);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  const loadErrors = useCallback(async () => {
    if (activeTab !== 'errors' || !ready || !hasAccess || !job) return;
    const requestId = ++errorsRequestVersion.current;
    setErrorsLoading(true);
    setErrorsError('');
    setErrors([]);
    try {
      const data = await adminRequest<AdminRecord[]>(
        `admin/catalog-imports/${encodeURIComponent(id)}/errors`,
      );
      if (requestId === errorsRequestVersion.current) setErrors(Array.isArray(data) ? data : []);
    } catch (err) {
      if (requestId === errorsRequestVersion.current) {
        setErrorsError(err instanceof Error ? err.message : 'Failed to load import errors');
      }
    } finally {
      if (requestId === errorsRequestVersion.current) setErrorsLoading(false);
    }
  }, [activeTab, id, ready, hasAccess, job]);

  useEffect(() => {
    void loadErrors();
    return () => {
      errorsRequestVersion.current += 1;
    };
  }, [loadErrors]);

  if (!ready) return <AdminLoadingSkeleton kvRows={6} />;
  if (!hasAccess)
    return (
      <div style={{ padding: 32, color: '#991b1b' }}>
        Access denied. Required: catalog:imports:manage
      </div>
    );
  if (loading) return <AdminLoadingSkeleton kvRows={6} />;
  if (error)
    return <AdminErrorState title="Unable to load import job" message={error} onRetry={load} />;
  if (!job) return null;

  const status = String(job['status'] || '');
  const fileName = String(job['fileName'] || 'Unknown file');
  const currentStage = getPipelineStage(status);
  const asCount = (value: unknown): number => {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const totalRows = asCount(job['totalRows']);
  const processedRows = asCount(job['processedRows']);
  const createdRows = asCount(job['createdRows']);
  const updatedRows = asCount(job['updatedRows']);
  const unchangedRows = asCount(job['unchangedRows']);
  const rejectedRows = asCount(job['rejectedRows']);
  const skippedRows = asCount(job['skippedRows']);
  const classifiedRows =
    createdRows + updatedRows + unchangedRows + rejectedRows + skippedRows;
  const unprocessedRows = totalRows - processedRows;
  const unclassifiedRows = processedRows - classifiedRows;
  const validationErrorCount = asCount(job['errorCount']);
  const validationWarningCount = asCount(job['warningCount']);
  const rowAccountingIssues: string[] = [];
  if (unprocessedRows > 0) rowAccountingIssues.push(`${unprocessedRows} rows not processed`);
  if (unprocessedRows < 0) rowAccountingIssues.push(`${Math.abs(unprocessedRows)} rows over processed`);
  if (unclassifiedRows > 0) rowAccountingIssues.push(`${unclassifiedRows} processed rows have no outcome`);
  if (unclassifiedRows < 0) rowAccountingIssues.push(`${Math.abs(unclassifiedRows)} outcome counts exceed processed rows`);
  const rowAccountingSummary =
    rowAccountingIssues.length === 0
      ? totalRows === processedRows
        ? `All ${totalRows.toLocaleString()} rows have a recorded outcome.`
        : `${processedRows.toLocaleString()} of ${totalRows.toLocaleString()} rows processed; no outcome mismatch detected.`
      : rowAccountingIssues.join('; ');

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'summary', label: 'Summary' },
    { key: 'errors', label: 'Execution Issues' },
  ];

  const overviewItems: KVItem[] = [
    {
      key: 'id',
      label: 'Import ID',
      value: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{id}</span>
          <AdminCopyButton value={id} label="" />
        </span>
      ),
    },
    { key: 'fileName', label: 'File Name', value: fileName },
    {
      key: 'fileSize',
      label: 'File Size',
      value: job['fileSize'] ? `${(Number(job['fileSize']) / 1024).toFixed(1)} KB` : '—',
    },
    { key: 'importType', label: 'Import Type', value: String(job['importType'] || 'Full') },
    { key: 'status', label: 'Status', value: <AdminStatusBadge status={status} /> },
    { key: 'totalRows', label: 'Total Rows', value: String(job['totalRows'] ?? '—') },
    { key: 'processedRows', label: 'Processed', value: String(job['processedRows'] ?? '—') },
    { key: 'createdAt', label: 'Uploaded', value: formatDate(job['createdAt'] as string) },
    { key: 'startedAt', label: 'Started', value: formatDate(job['startedAt'] as string) },
    { key: 'completedAt', label: 'Completed', value: formatDate(job['completedAt'] as string) },
  ];

  const accountingItems: KVItem[] = [
    { key: 'totalRows', label: 'Total rows', value: totalRows.toLocaleString() },
    { key: 'processedRows', label: 'Processed rows', value: processedRows.toLocaleString() },
    { key: 'classifiedRows', label: 'Rows with an outcome', value: classifiedRows.toLocaleString() },
    { key: 'unprocessedRows', label: 'Rows not processed', value: Math.max(0, unprocessedRows).toLocaleString() },
    {
      key: 'outcomeAccounting',
      label: 'Accounting check',
      value: (
        <span style={{ color: rowAccountingIssues.length === 0 ? '#166534' : '#991b1b', fontWeight: 600 }}>
          {rowAccountingSummary}
        </span>
      ),
    },
  ];

  const summaryItems: KVItem[] = [
    { key: 'createdRows', label: 'Created', value: createdRows.toLocaleString() },
    { key: 'updatedRows', label: 'Updated', value: updatedRows.toLocaleString() },
    { key: 'unchangedRows', label: 'Unchanged', value: unchangedRows.toLocaleString() },
    { key: 'rejectedRows', label: 'Rejected', value: rejectedRows.toLocaleString() },
    { key: 'skippedRows', label: 'Skipped', value: skippedRows.toLocaleString() },
    { key: 'errorCount', label: 'Validation errors', value: validationErrorCount.toLocaleString() },
    { key: 'warningCount', label: 'Validation warnings', value: validationWarningCount.toLocaleString() },
  ];

  const errorColumns: RelatedColumn[] = [
    { key: 'sheet', label: 'Sheet', render: (val) => String(val || '—') },
    { key: 'rowNumber', label: 'Row', render: (val) => String(val ?? '—') },
    { key: 'entityType', label: 'Entity', render: (val) => String(val || '—') },
    {
      key: 'field',
      label: 'Field',
      render: (val) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{String(val || '—')}</span>
      ),
    },
    { key: 'errorMessage', label: 'Message', render: (val) => String(val || '—') },
    {
      key: 'severity',
      label: 'Severity',
      render: (val) => <AdminStatusBadge status={String(val || 'ERROR')} />,
    },
  ];

  return (
    <div>
      <AdminDetailHeader
        breadcrumbs={[{ label: 'Catalog Import', href: '/catalog-import' }]}
        backLabel="Back to Catalog Import"
        backHref="/catalog-import"
        title={`Import: ${fileName}`}
        subtitle={
          <>
            <span>{formatDate(job['createdAt'] as string)}</span>
            {job['fileSize'] && (
              <>
                <span style={{ color: '#d9e2e6' }}> · </span>
                <span>{(Number(job['fileSize']) / 1024).toFixed(1)} KB</span>
              </>
            )}
          </>
        }
        status={status}
        entityId={id}
      />

      {/* Pipeline visualization */}
      <div
        style={{
          margin: '0 32px 16px',
          padding: '16px 20px',
          background: '#f7f9fa',
          borderRadius: 8,
          border: '1px solid #e5ecf0',
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 600, color: '#0f3340', marginBottom: 12 }}>
          Import Pipeline
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {PIPELINE_STEPS.map((step, i) => {
            const isComplete = i < currentStage;
            const isCurrent = i === currentStage;
            const isFailed = status === 'FAILED' && i === currentStage;
            return (
              <div key={step} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                <div
                  style={{
                    padding: '6px 12px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    background: isFailed
                      ? '#fee2e2'
                      : isComplete
                        ? '#d1fae5'
                        : isCurrent
                          ? '#dbeafe'
                          : '#f3f4f6',
                    color: isFailed
                      ? '#991b1b'
                      : isComplete
                        ? '#065f46'
                        : isCurrent
                          ? '#1e40af'
                          : '#9ca3af',
                    border: `1px solid ${isFailed ? '#fca5a5' : isComplete ? '#6ee7b7' : isCurrent ? '#93c5fd' : '#e5e7eb'}`,
                  }}
                >
                  {isComplete ? '✓ ' : isFailed ? '✗ ' : isCurrent ? '● ' : ''}
                  {step}
                </div>
                {i < PIPELINE_STEPS.length - 1 && (
                  <div
                    style={{
                      flex: 1,
                      height: 2,
                      background: isComplete ? '#6ee7b7' : '#e5e7eb',
                      margin: '0 4px',
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <AdminDetailTabs tabs={tabs} activeKey={activeTab} onChange={setActiveTab} />

      <div style={{ padding: '0 32px 48px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        {activeTab === 'overview' && (
          <AdminDetailSection title="Import Job Details">
            <AdminKeyValueGrid items={overviewItems} />
          </AdminDetailSection>
        )}

        {activeTab === 'summary' && (
          <>
            <AdminDetailSection title="Row Outcome Accounting">
              <p style={{ margin: '0 0 12px', color: '#5b6b74', fontSize: 12 }}>
                Each processed row is classified once as created, updated, unchanged, rejected or skipped.
                Validation errors and warnings are diagnostic counts; they can overlap with rejected or skipped rows
                and must not be added to the row-outcome total.
              </p>
              <AdminKeyValueGrid items={accountingItems} />
            </AdminDetailSection>
            <AdminDetailSection title="Import Results">
              <AdminKeyValueGrid items={summaryItems} />
            </AdminDetailSection>
          </>
        )}

        {activeTab === 'errors' && (
          <AdminDetailSection title={"Persisted Issue Details (" + errors.length + " records)"}>
            {errorsLoading ? (
              <AdminLoadingSkeleton kvRows={4} />
            ) : errorsError ? (
              <AdminErrorState
                title="Unable to load import issue details"
                message={errorsError}
                onRetry={loadErrors}
              />
            ) : errors.length > 0 ? (
              <>
                <p style={{ margin: '0 0 12px', color: '#5b6b74', fontSize: 12 }}>
                  These are persisted validation or execution issue records. Row outcomes are reported separately
                  in the Summary tab; validation error counts are not additional row outcomes.
                </p>
                <AdminRelatedTable columns={errorColumns} data={errors} />
              </>
            ) : validationErrorCount + validationWarningCount > 0 ? (
              <div
                role="alert"
                style={{
                  padding: 16,
                  border: '1px solid #fcd34d',
                  borderRadius: 8,
                  background: '#fffbeb',
                  color: '#92400e',
                }}
              >
                <p style={{ margin: '0 0 10px', fontSize: 13 }}>
                  The import summary reports {validationErrorCount.toLocaleString()} validation errors and
                  {' '}{validationWarningCount.toLocaleString()} warnings, but the issue-details endpoint returned
                  no persisted records. Do not treat this empty list as proof that the import had no issues.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadCatalogImportReport(id);
                    } catch (err) {
                      setErrorsError(err instanceof Error ? err.message : 'Failed to download the issue report');
                    }
                  }}
                  style={{
                    border: '1px solid #b45309',
                    borderRadius: 6,
                    padding: '7px 11px',
                    background: '#fff',
                    color: '#92400e',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Download issue report
                </button>
              </div>
            ) : (
              <AdminEmptyState
                title="No recorded issue details"
                description="The import has no validation errors, warnings or persisted issue records."
              />
            )}
          </AdminDetailSection>
        )}
      </div>
    </div>
  );
}

export default function ImportJobDetailPage() {
  const params = useParams();
  const id = params['id'] as string;
  return (
    <Suspense fallback={<AdminLoadingSkeleton kvRows={6} />}>
      <ImportJobDetailContent id={id} />
    </Suspense>
  );
}
