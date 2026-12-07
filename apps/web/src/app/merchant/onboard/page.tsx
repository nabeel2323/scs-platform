'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  createStore, createWarehouse, registerDocument, presignDocumentUpload, createDocumentUploadIdempotencyKey,
  resolveDocumentMimeType, submitVerification, fetchProfile, fetchStore,
  fetchWarehouses, fetchOrgDocuments, fetchOrgVerifications,
  fetchOnboardingCheckpoint, saveOnboardingCheckpoint,
} from '../../../lib/api';
import { getSession } from '../../../lib/auth';
import { PageHeader } from '@scs/ui-kit';
import { CURRENCY_OPTIONS } from '../../../lib/reference-data';

const STEPS = ['Store Info', 'Warehouse', 'Documents', 'Review & Submit'] as const;
type Step = (typeof STEPS)[number];

const DOC_TYPES = [
  { value: 'COMMERCIAL_REG', label: 'Commercial Registration' },
  { value: 'TAX_CERT', label: 'Tax Certificate' },
  { value: 'BANK_LETTER', label: 'Bank Letter' },
  { value: 'NATIONAL_ID', label: 'National ID' },
] as const;

export default function MerchantOnboardingPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [loadingOrg, setLoadingOrg] = useState(true);
  const [checkpointReady, setCheckpointReady] = useState(false);
  const [checkpointError, setCheckpointError] = useState<string | null>(null);
  const [retryingCheckpoint, setRetryingCheckpoint] = useState(false);

  const restoreCheckpoint = useCallback(async (orgId: string) => {
    setCheckpointError(null);
    setCheckpointReady(false);
    try {
      // Restore resource pointers only; sensitive form values and document
      // bytes remain in the browser session and must be re-entered/reselected.
      let checkpoint = await fetchOnboardingCheckpoint('ONBOARD');
      // The first GET creates an empty actor-scoped checkpoint without an org.
      // Bind that empty record to the active org before enabling store creation.
      if (
        !checkpoint.orgId &&
        checkpoint.stage === 'PROFILE' &&
        Object.keys(checkpoint.resourceIds || {}).length === 0 &&
        Object.keys(checkpoint.operationKeys || {}).length === 0
      ) {
        checkpoint = await saveOnboardingCheckpoint({
          flowType: 'ONBOARD',
          stage: 'PROFILE',
          orgId,
        });
      }
      if (checkpoint.orgId !== orgId) {
        throw new Error('The saved onboarding checkpoint belongs to a different organization.');
      }
      const ids = checkpoint.resourceIds || {};
      setCreatedStoreId(ids.storeId || null);
      setCreatedWarehouseId(ids.warehouseId || null);
      setOperationKeys(checkpoint.operationKeys || {});
      const stepByStage: Record<string, number> = {
        PROFILE: 0, STORE: 0, WAREHOUSE: 1,
        DOCUMENTS: 2, REVIEW: 3, SUBMITTED: 3,
      };
      setCurrentStep(stepByStage[checkpoint.stage] ?? 0);
      setCheckpointReady(true);
    } catch (checkpointFailure) {
      setCheckpointError(
        checkpointFailure instanceof Error
          ? `We couldn't safely restore your onboarding progress: ${checkpointFailure.message}`
          : 'We couldn\'t safely restore your onboarding progress. Retry before continuing.',
      );
    }
  }, []);

  // Load the active organization and its durable checkpoint before enabling mutations.
  useEffect(() => {
    async function loadOrg() {
      try {
        const profile = await fetchProfile();
        if (profile.activeOrgId) {
          setActiveOrgId(profile.activeOrgId);
          setCreatedOrgId(profile.activeOrgId);
          await restoreCheckpoint(profile.activeOrgId);
        } else if (!profile.organizations || profile.organizations.length === 0) {
          router.push('/merchant/register');
          return;
        }
      } catch {
        setError('Failed to load organization. Please login again.');
      } finally {
        setLoadingOrg(false);
      }
    }
    loadOrg();
  }, [router, restoreCheckpoint]);

  // Step 1: Store
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('SAR');
  const [locale, setLocale] = useState('ar');
  const [city, setCity] = useState('');

  // Step 2: Warehouse
  const [warehouseName, setWarehouseName] = useState('');
  const [warehouseCity, setWarehouseCity] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerPhone, setManagerPhone] = useState('');

  // Step 3: Documents
  const [documents, setDocuments] = useState<
    { docType: string; fileName: string; fileSize: number; mimeType: string; file: File }[]
  >([]);
  const [newDocType, setNewDocType] = useState('COMMERCIAL_REG');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Created store ID (set after step 1)
  const [createdStoreId, setCreatedStoreId] = useState<string | null>(null);
  const [createdOrgId, setCreatedOrgId] = useState<string | null>(null);
  const [createdWarehouseId, setCreatedWarehouseId] = useState<string | null>(null);
  const [operationKeys, setOperationKeys] = useState<{ organization?: string; store?: string; warehouse?: string }>({});

  function addDocument() {
    if (!selectedFile) return;
    try {
      setDocuments([...documents, {
        docType: newDocType, fileName: selectedFile.name, fileSize: selectedFile.size,
        mimeType: resolveDocumentMimeType(selectedFile), file: selectedFile,
      }]);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setError(err.message || 'Unsupported document format');
    }
  }

  function removeDocument(idx: number) {
    setDocuments(documents.filter((_, i) => i !== idx));
  }

  async function handleNext() {
    setError(null);
    if (!checkpointReady) {
      setError('Onboarding recovery is not ready. Retry restoring your progress before continuing.');
      return;
    }
    let checkpointOperationKeys = operationKeys;

    if (currentStep === 0) {
      // Create store
      if (!displayName.trim()) { setError('Store name is required'); return; }
      if (!activeOrgId) { setError('No active organization. Please complete registration first.'); return; }
      setSubmitting(true);
      try {
        // Reuse a previously created store when a later operation failed.
        // The API-backed idempotency contract remains the protection for lost
        // create responses; this guard prevents same-session duplicate retries.
        let store = createdStoreId ? await fetchStore(createdStoreId) : null;
        if (!store) {
          const storeKey = checkpointOperationKeys.store || crypto.randomUUID();
          const nextOperationKeys = { ...checkpointOperationKeys, store: storeKey };
          checkpointOperationKeys = nextOperationKeys;
          await saveOnboardingCheckpoint({
            flowType: 'ONBOARD', stage: 'STORE', orgId: activeOrgId,
            operationKeys: nextOperationKeys,
          });
          setOperationKeys(nextOperationKeys);
          store = await createStore({
            orgId: activeOrgId,
            displayName: displayName.trim(),
            description: description.trim() || undefined,
            currency,
            locale,
            address: city ? { city } : undefined,
          }, storeKey);
        }
        if (!createdStoreId) setCreatedStoreId(store.id);
        setCreatedOrgId(activeOrgId);
        await saveOnboardingCheckpoint({
          flowType: 'ONBOARD', stage: 'WAREHOUSE', orgId: activeOrgId,
          resourceIds: { organizationId: activeOrgId, storeId: store.id },
          operationKeys: checkpointOperationKeys,
        });
        setCurrentStep(1);
      } catch (err: any) {
        setError(err.message || 'Failed to create store');
      } finally {
        setSubmitting(false);
      }
    } else if (currentStep === 1) {
      // Create warehouse (optional)
      if (warehouseName.trim() && createdStoreId) {
        setSubmitting(true);
        try {
          let warehouseId = createdWarehouseId;
          const existingWarehouses = await fetchWarehouses(createdStoreId);
          const alreadyCreated = existingWarehouses.some(
            (warehouse) => warehouse.name.trim() === warehouseName.trim(),
          );
          if (!alreadyCreated) {
            const warehouseKey = checkpointOperationKeys.warehouse || crypto.randomUUID();
            const nextOperationKeys = { ...checkpointOperationKeys, warehouse: warehouseKey };
            checkpointOperationKeys = nextOperationKeys;
            await saveOnboardingCheckpoint({
              flowType: 'ONBOARD', stage: 'WAREHOUSE', orgId: createdOrgId || activeOrgId,
              resourceIds: { organizationId: createdOrgId || activeOrgId || undefined, storeId: createdStoreId },
              operationKeys: nextOperationKeys,
            });
            setOperationKeys(nextOperationKeys);
            const warehouse = await createWarehouse(createdStoreId, {
              name: warehouseName.trim(),
              address: warehouseCity ? { city: warehouseCity } : undefined,
              managerName: managerName.trim() || undefined,
              managerPhone: managerPhone.trim() || undefined,
            }, warehouseKey);
            warehouseId = warehouse.id;
            setCreatedWarehouseId(warehouse.id);
          } else {
            const warehouse = existingWarehouses.find((item) => item.name.trim() === warehouseName.trim());
            if (warehouse) { warehouseId = warehouse.id; setCreatedWarehouseId(warehouse.id); }
          }
          await saveOnboardingCheckpoint({
            flowType: 'ONBOARD', stage: 'DOCUMENTS', orgId: createdOrgId || activeOrgId,
            resourceIds: {
              organizationId: createdOrgId || activeOrgId || undefined,
              storeId: createdStoreId,
              ...(warehouseId ? { warehouseId } : {}),
            },
            operationKeys: checkpointOperationKeys,
          });
          setCurrentStep(2);
        } catch (err: any) {
          setError(err.message || 'Failed to create warehouse');
          return;
        } finally {
          setSubmitting(false);
        }
      } else {
        await saveOnboardingCheckpoint({
          flowType: 'ONBOARD', stage: 'DOCUMENTS', orgId: createdOrgId || activeOrgId,
          resourceIds: {
            organizationId: createdOrgId || activeOrgId || undefined,
            storeId: createdStoreId || undefined,
            warehouseId: createdWarehouseId || undefined,
          },
          operationKeys: checkpointOperationKeys,
        });
        setCurrentStep(2);
      }
    } else if (currentStep === 2) {
      // Register documents
      if (documents.length > 0 && createdStoreId && createdOrgId) {
        setSubmitting(true);
        try {
          const existingDocuments = await fetchOrgDocuments(createdOrgId);
          for (const doc of documents) {
            const alreadyRegistered = existingDocuments.some(
              (existing) =>
                existing.storeId === createdStoreId &&
                existing.docType === doc.docType &&
                existing.fileName === doc.fileName &&
                existing.fileSize === doc.fileSize,
            );
            if (alreadyRegistered) continue;
            const uploadKey = await createDocumentUploadIdempotencyKey({
              file: doc.file,
              docType: doc.docType,
              orgId: createdOrgId,
              storeId: createdStoreId,
            });
            const intent = await presignDocumentUpload({
              orgId: createdOrgId,
              storeId: createdStoreId,
              fileName: doc.fileName,
              mimeType: doc.mimeType,
              fileSize: doc.fileSize,
            }, uploadKey);
            if (intent.alreadyFinalized) continue;
            if (!intent.uploadUrl) throw new Error('Document upload intent is already being finalized. Retry shortly.');
            const { uploadUrl, storageKey } = intent;
            const upload = await fetch(uploadUrl, {
              method: 'PUT', body: doc.file, headers: { 'Content-Type': doc.mimeType },
            });
            if (!upload.ok) throw new Error(`Upload of "${doc.fileName}" failed (${upload.status}). Check bucket CORS rules.`);
            await registerDocument({
              orgId: createdOrgId, storeId: createdStoreId, docType: doc.docType,
              fileName: doc.fileName, mimeType: doc.mimeType, fileSize: doc.fileSize, storageKey,
            });
          }
          await saveOnboardingCheckpoint({
            flowType: 'ONBOARD', stage: 'REVIEW', orgId: createdOrgId || activeOrgId,
            resourceIds: {
              organizationId: createdOrgId || activeOrgId || undefined,
              storeId: createdStoreId || undefined,
              warehouseId: createdWarehouseId || undefined,
            },
            operationKeys: checkpointOperationKeys,
          });
          setCurrentStep(3);
        } catch (err: any) {
          setError(err.message || 'Failed to register documents');
          return;
        } finally {
          setSubmitting(false);
        }
      } else {
        await saveOnboardingCheckpoint({
          flowType: 'ONBOARD', stage: 'REVIEW', orgId: createdOrgId || activeOrgId,
          resourceIds: {
            organizationId: createdOrgId || activeOrgId || undefined,
            storeId: createdStoreId || undefined,
            warehouseId: createdWarehouseId || undefined,
          },
          operationKeys: checkpointOperationKeys,
        });
        setCurrentStep(3);
      }
    }
  }

  async function handleSubmit() {
    if (!createdStoreId) return;
    setSubmitting(true);
    setError(null);
    try {
      if (!createdOrgId) throw new Error('Organization context is missing. Refresh your organization and retry.');
      const history = await fetchOrgVerifications(createdOrgId);
      const pendingRequest = history.find(
        (request) =>
          request.storeId === createdStoreId &&
          ['SUBMITTED', 'UNDER_REVIEW'].includes(request.status),
      );
      if (!pendingRequest) await submitVerification(createdStoreId);
      await saveOnboardingCheckpoint({
        flowType: 'ONBOARD', stage: 'SUBMITTED', orgId: createdOrgId,
        resourceIds: {
          organizationId: createdOrgId || undefined,
          storeId: createdStoreId,
          warehouseId: createdWarehouseId || undefined,
        },
        operationKeys,
      });
      router.push('/merchant/success');
    } catch (err: any) {
      setError(err.message || 'Failed to submit for verification');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main style={{ maxWidth: 680, margin: '0 auto' }}>
      {/* Header Banner */}
      <PageHeader title="Store Onboarding" subtitle="Set up your store, warehouse & documents" />
      <div style={{ padding: '20px 24px 48px' }}>

      {loadingOrg ? (
        <p style={{ color: '#5b6b74' }}>Loading your organization...</p>
      ) : !activeOrgId ? (
        <div>
          <p style={{ color: '#c62828', marginBottom: 12 }}>No active organization found.</p>
          <Link href="/merchant/register" style={{ color: '#174a5b', fontWeight: 600 }}>
            Complete merchant registration &rarr;
          </Link>
        </div>
      ) : (
      <>
      <h1 style={{ fontSize: 28, fontWeight: 700, color: '#0f3340', marginBottom: 4 }}>
        Merchant Onboarding
      </h1>
      <p style={{ color: '#5b6b74', marginBottom: 24 }}>Set up your store on the platform</p>
      {checkpointError && (
        <div role="alert" style={{ border: '1px solid #c62828', padding: 12, borderRadius: 8, marginBottom: 16 }}>
          <p>{checkpointError}</p>
          <button type="button" onClick={async () => {
            if (!activeOrgId) return;
            setRetryingCheckpoint(true);
            await restoreCheckpoint(activeOrgId);
            setRetryingCheckpoint(false);
          }} disabled={retryingCheckpoint}>
            {retryingCheckpoint ? 'Restoring...' : 'Retry progress recovery'}
          </button>
        </div>
      )}

      {/* Step indicator */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 32 }}>
        {STEPS.map((step, idx) => (
          <div
            key={step}
            style={{
              flex: 1,
              padding: '8px 0',
              textAlign: 'center',
              fontSize: 13,
              fontWeight: idx === currentStep ? 600 : 400,
              color: idx <= currentStep ? '#174a5b' : '#8a9ba5',
              borderBottom: `3px solid ${idx <= currentStep ? '#174a5b' : '#e0e7eb'}`,
            }}
          >
            {idx + 1}. {step}
          </div>
        ))}
      </div>

      {error && (
        <div style={{ padding: '10px 16px', background: '#ffebee', color: '#c62828', borderRadius: 6, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {/* Step 1: Store Info */}
      {currentStep === 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field label="Store Name *">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              style={inputStyle}
              placeholder="e.g. Al-Baraka Wholesale"
            />
          </Field>
          <Field label="Description">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              style={{ ...inputStyle, resize: 'vertical' }}
              placeholder="Brief description of your store..."
            />
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <Field label="Currency">
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={inputStyle}>
                {CURRENCY_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Locale">
              <select value={locale} onChange={(e) => setLocale(e.target.value)} style={inputStyle}>
                <option value="ar">Arabic</option>
                <option value="en">English</option>
              </select>
            </Field>
            <Field label="City">
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                style={inputStyle}
                placeholder="e.g. Riyadh"
              />
            </Field>
          </div>
        </div>
      )}

      {/* Step 2: Warehouse (optional) */}
      {currentStep === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ color: '#8a9ba5', fontSize: 13, margin: 0 }}>
            Optional — you can add warehouses later.
          </p>
          <Field label="Warehouse Name">
            <input
              type="text"
              value={warehouseName}
              onChange={(e) => setWarehouseName(e.target.value)}
              style={inputStyle}
              placeholder="e.g. Main Warehouse"
            />
          </Field>
          <Field label="City">
            <input
              type="text"
              value={warehouseCity}
              onChange={(e) => setWarehouseCity(e.target.value)}
              style={inputStyle}
              placeholder="e.g. Jeddah"
            />
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Manager Name">
              <input
                type="text"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                style={inputStyle}
                placeholder="Optional"
              />
            </Field>
            <Field label="Manager Phone">
              <input
                type="text"
                value={managerPhone}
                onChange={(e) => setManagerPhone(e.target.value)}
                style={inputStyle}
                placeholder="+966..."
              />
            </Field>
          </div>
        </div>
      )}

      {/* Step 3: Documents */}
      {currentStep === 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ color: '#8a9ba5', fontSize: 13, margin: 0 }}>
            Upload verification documents. You can skip and add later.
          </p>

          {documents.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
              {documents.map((doc, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 12px',
                    background: '#f8fafb',
                    borderRadius: 6,
                    border: '1px solid #e0e7eb',
                  }}
                >
                  <span style={{ fontSize: 14, color: '#0f3340' }}>
                    <b>{DOC_TYPES.find(d => d.value === doc.docType)?.label || doc.docType}</b>
                    {' — '}{doc.fileName}
                  </span>
                  <button onClick={() => removeDocument(idx)} style={linkBtnStyle}>Remove</button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <Field label="Document Type">
              <select value={newDocType} onChange={(e) => setNewDocType(e.target.value)} style={inputStyle}>
                {DOC_TYPES.map(dt => (
                  <option key={dt.value} value={dt.value}>{dt.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Choose File">
              <input
                ref={fileInputRef}
                type="file"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                style={{ ...inputStyle, padding: '6px 8px' }}
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
              />
            </Field>
            <button onClick={addDocument} disabled={!selectedFile} style={{ ...primaryBtnStyle, marginBottom: 0, whiteSpace: 'nowrap', opacity: selectedFile ? 1 : 0.5 }}>
              Add
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Review & Submit */}
      {currentStep === 3 && (
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 600, color: '#0f3340', marginBottom: 12 }}>Summary</h3>
          <div style={{ background: '#f8fafb', borderRadius: 8, padding: 20, border: '1px solid #e0e7eb', marginBottom: 16 }}>
            <SummaryRow label="Store" value={displayName} />
            <SummaryRow label="Currency" value={currency} />
            <SummaryRow label="Locale" value={locale} />
            {city && <SummaryRow label="City" value={city} />}
            {warehouseName && <SummaryRow label="Warehouse" value={warehouseName} />}
            <SummaryRow label="Documents" value={`${documents.length} file(s)`} />
          </div>
          <p style={{ color: '#5b6b74', fontSize: 14 }}>
            By submitting, your store will be queued for platform verification.
            An admin will review your documents and approve or request changes.
          </p>
        </div>
      )}

      {/* Navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 28 }}>
        {currentStep > 0 ? (
          <button onClick={() => setCurrentStep(currentStep - 1)} style={secondaryBtnStyle}>
            &larr; Previous
          </button>
        ) : <div />}

        {currentStep < 3 ? (
          <button onClick={handleNext} disabled={submitting || !checkpointReady} style={primaryBtnStyle}>
            {submitting ? 'Processing...' : 'Next →'}
          </button>
        ) : (
          <button onClick={handleSubmit} disabled={submitting || !checkpointReady} style={{
            ...primaryBtnStyle,
            background: submitting ? '#8a9ba5' : '#2e7d32',
          }}>
            {submitting ? 'Submitting...' : 'Submit for Verification'}
          </button>
        )}
      </div>
      </>
      )}
      </div>
    </main>
  );
}

// ── Shared styles ────────────────────────────────────────────

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  borderRadius: 6,
  border: '1px solid #d9e2e6',
  fontSize: 14,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '10px 28px',
  borderRadius: 6,
  border: 'none',
  background: '#174a5b',
  color: '#fff',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
};

const secondaryBtnStyle: React.CSSProperties = {
  padding: '10px 28px',
  borderRadius: 6,
  border: '1px solid #d9e2e6',
  background: '#fff',
  color: '#5b6b74',
  fontSize: 14,
  fontWeight: 500,
  cursor: 'pointer',
};

const linkBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: '#c62828',
  cursor: 'pointer',
  fontSize: 13,
  padding: '2px 8px',
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ flex: 1 }}>
      <label style={{ display: 'block', fontSize: 13, color: '#5b6b74', marginBottom: 4 }}>{label}</label>
      {children}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #eef2f4' }}>
      <span style={{ color: '#8a9ba5', fontSize: 14 }}>{label}</span>
      <span style={{ color: '#0f3340', fontSize: 14, fontWeight: 500 }}>{value}</span>
    </div>
  );
}
