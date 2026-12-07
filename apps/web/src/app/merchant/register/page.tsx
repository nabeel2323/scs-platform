'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  fetchProfile,
  updateProfile,
  createOrganization,
  joinOrganization,
  createStore,
  fetchStore,
  fetchWarehouses,
  fetchOrgDocuments,
  fetchOrgVerifications,
  createWarehouse,
  registerDocument,
  presignDocumentUpload,
  createDocumentUploadIdempotencyKey,
  resolveDocumentMimeType,
  submitVerification,
  fetchOnboardingCheckpoint,
  saveOnboardingCheckpoint,
  type UserProfile,
} from '../../../lib/api';
import { getUser, switchOrg } from '../../../lib/auth';
import { PageHeader } from '@scs/ui-kit';
import { COUNTRY_OPTIONS, CURRENCY_OPTIONS } from '../../../lib/reference-data';

const STEPS = [
  'Your Profile',
  'Business Details',
  'Store Info',
  'Documents',
  'Review & Submit',
] as const;
type Step = (typeof STEPS)[number];

const ORG_TYPES = [
  { value: 'WHOLESALER', label: 'Wholesaler' },
  { value: 'RETAILER', label: 'Retailer' },
  { value: 'LOGISTICS', label: 'Logistics Provider' },
] as const;

const DOC_TYPES = [
  { value: 'COMMERCIAL_REG', label: 'Commercial Registration' },
  { value: 'TAX_CERT', label: 'Tax Certificate' },
  { value: 'BANK_LETTER', label: 'Bank Letter' },
  { value: 'NATIONAL_ID', label: 'National ID' },
] as const;

export default function MerchantRegistrationPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [checkpointReady, setCheckpointReady] = useState(false);
  const [checkpointError, setCheckpointError] = useState<string | null>(null);
  const [retryingCheckpoint, setRetryingCheckpoint] = useState(false);

  // Step 1: Profile
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  // Step 2: Business
  const [orgName, setOrgName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [orgType, setOrgType] = useState('WHOLESALER');
  const [country, setCountry] = useState('SA');
  const [taxId, setTaxId] = useState('');

  // Step 3: Store
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('SAR');
  const [locale, setLocale] = useState('ar');
  const [city, setCity] = useState('');

  // Step 3b: Warehouse (optional)
  const [warehouseName, setWarehouseName] = useState('');
  const [warehouseCity, setWarehouseCity] = useState('');
  const [managerName, setManagerName] = useState('');

  // Step 4: Documents
  const [documents, setDocuments] = useState<
    { docType: string; fileName: string; fileSize: number; mimeType: string; file: File }[]
  >([]);
  const [newDocType, setNewDocType] = useState('COMMERCIAL_REG');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Created IDs (set during submission flow)
  const [createdOrgId, setCreatedOrgId] = useState<string | null>(null);
  const [createdStoreId, setCreatedStoreId] = useState<string | null>(null);
  const [createdWarehouseId, setCreatedWarehouseId] = useState<string | null>(null);
  const [operationKeys, setOperationKeys] = useState<{ organization?: string; store?: string; warehouse?: string }>({});

  // Org step: create a new org or join an existing one via invite code
  const [orgMode, setOrgMode] = useState<'create' | 'join'>('create');
  const [inviteCode, setInviteCode] = useState('');
  const [success, setSuccess] = useState<string | null>(null);

  const restoreCheckpoint = useCallback(async (p: UserProfile) => {
    setCheckpointError(null);
    setCheckpointReady(false);
    try {
      // Resume only non-sensitive workflow metadata. Form fields and file bytes
      // are intentionally not persisted; users re-enter them after a restart.
      const checkpoint = await fetchOnboardingCheckpoint('REGISTER');
      const ids = checkpoint.resourceIds || {};
      const orgId = checkpoint.orgId || ids.organizationId || null;
      setCreatedOrgId(orgId);
      setCreatedStoreId(ids.storeId || null);
      setCreatedWarehouseId(ids.warehouseId || null);
      setOperationKeys(checkpoint.operationKeys || {});
      const stepByStage: Record<string, number> = {
        PROFILE: 0, BUSINESS: 1, STORE: 2, WAREHOUSE: 2,
        DOCUMENTS: 3, REVIEW: 4, SUBMITTED: 4,
      };
      setCurrentStep(stepByStage[checkpoint.stage] ?? 0);
      if (orgId && p.activeOrgId !== orgId) {
        // Do not continue with a stale tenant token; store creation must run
        // under the organization represented by the durable checkpoint.
        await switchOrg(orgId);
      }
      setCheckpointReady(true);
    } catch (checkpointFailure) {
      setCheckpointError(
        checkpointFailure instanceof Error
          ? `We couldn't safely restore your registration progress: ${checkpointFailure.message}`
          : 'We couldn\'t safely restore your registration progress. Retry before continuing.',
      );
    }
  }, []);

  // Load profile and the durable workflow checkpoint before enabling mutations.
  useEffect(() => {
    async function loadProfile() {
      try {
        const p = await fetchProfile();
        setProfile(p);
        const authUser = getUser();
        const authName = authUser?.fullName;
        setFullName(
          p.fullName !== 'New User'
            ? p.fullName
            : authName && authName !== 'New User'
              ? authName
              : '',
        );
        setEmail(p.email || '');
        await restoreCheckpoint(p);
      } catch {
        router.push('/auth/login');
      } finally {
        setLoadingProfile(false);
      }
    }
    loadProfile();
  }, [router, restoreCheckpoint]);

  function addDocument() {
    if (!selectedFile) return;
    try {
      setDocuments([
        ...documents,
        {
          docType: newDocType,
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          mimeType: resolveDocumentMimeType(selectedFile),
          file: selectedFile,
        },
      ]);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setError(err.message || 'Unsupported document format');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function removeDocument(idx: number) {
    setDocuments(documents.filter((_, i) => i !== idx));
  }

  async function handleNext() {
    setError(null);
    if (!checkpointReady) {
      setError('Registration recovery is not ready. Retry restoring your progress before continuing.');
      return;
    }
    let checkpointOperationKeys = operationKeys;

    if (currentStep === 0) {
      // Update profile
      if (!fullName.trim()) {
        setError('Full name is required');
        return;
      }
      setSubmitting(true);
      try {
        await updateProfile({
          fullName: fullName.trim(),
          email: email.trim() || undefined,
        });
        await saveOnboardingCheckpoint({
          flowType: 'REGISTER', stage: 'BUSINESS', orgId: createdOrgId,
          operationKeys: checkpointOperationKeys,
          resourceIds: {
            ...(createdOrgId ? { organizationId: createdOrgId } : {}),
            ...(createdStoreId ? { storeId: createdStoreId } : {}),
            ...(createdWarehouseId ? { warehouseId: createdWarehouseId } : {}),
          },
        });
        setCurrentStep(1);
      } catch (err: any) {
        setError(err.message || 'Failed to update profile');
      } finally {
        setSubmitting(false);
      }
    } else if (currentStep === 1) {
      // Join an existing organization via invite code (short-circuits the wizard)
      if (orgMode === 'join') {
        if (!inviteCode.trim()) {
          setError('Invite code is required');
          return;
        }
        setSubmitting(true);
        setError(null);
        try {
          const org = await joinOrganization(inviteCode.trim());
          await switchOrg(org.id);
          setSuccess(`You joined ${org.name}! Redirecting to your account...`);
          setTimeout(() => router.push('/account'), 1500);
        } catch (err: any) {
          setError(err.message || 'Failed to join organization');
        } finally {
          setSubmitting(false);
        }
        return;
      }
      // Create organization
      if (!orgName.trim()) {
        setError('Business name is required');
        return;
      }
      setSubmitting(true);
      try {
        const organizationKey = checkpointOperationKeys.organization || crypto.randomUUID();
        const nextOperationKeys = { ...checkpointOperationKeys, organization: organizationKey };
        checkpointOperationKeys = nextOperationKeys;
        await saveOnboardingCheckpoint({
          flowType: 'REGISTER', stage: 'BUSINESS',
          operationKeys: nextOperationKeys,
        });
        setOperationKeys(nextOperationKeys);
        const org = await createOrganization({
          name: orgName.trim(),
          type: orgType,
          country,
          legalName: legalName.trim() || undefined,
          taxId: taxId.trim() || undefined,
        }, organizationKey);
        setCreatedOrgId(org.id);
        // The JWT issued at login predates this org, so it carries no merchant
        // permissions. Re-issue it for the new org (MERCHANT_OWNER) so the gated
        // store/warehouse/document/verification writes below are authorized (API-B6).
        await switchOrg(org.id);
        await saveOnboardingCheckpoint({
          flowType: 'REGISTER', stage: 'STORE', orgId: org.id,
          resourceIds: { organizationId: org.id },
          operationKeys: checkpointOperationKeys,
        });
        setCurrentStep(2);
      } catch (err: any) {
        setError(err.message || 'Failed to create organization');
      } finally {
        setSubmitting(false);
      }
    } else if (currentStep === 2) {
      // Create store + optional warehouse
      if (!displayName.trim()) {
        setError('Store name is required');
        return;
      }
      if (!createdOrgId) {
        setError('Organization not created. Go back.');
        return;
      }
      setSubmitting(true);
      try {
        // Reuse the store if a later step failed after creation. This prevents
        // the deterministic duplicate-store path when warehouse creation fails.
        let store = createdStoreId ? await fetchStore(createdStoreId) : null;
        if (!store) {
          const storeKey = checkpointOperationKeys.store || crypto.randomUUID();
          const nextOperationKeys = { ...checkpointOperationKeys, store: storeKey };
          checkpointOperationKeys = nextOperationKeys;
          await saveOnboardingCheckpoint({
            flowType: 'REGISTER', stage: 'STORE', orgId: createdOrgId,
            resourceIds: { organizationId: createdOrgId },
            operationKeys: nextOperationKeys,
          });
          setOperationKeys(nextOperationKeys);
          store = await createStore({
            orgId: createdOrgId,
            displayName: displayName.trim(),
            description: description.trim() || undefined,
            currency,
            locale,
            address: city ? { city } : undefined,
          }, storeKey);
        }
        if (!createdStoreId) setCreatedStoreId(store.id);

        // A warehouse request may have committed even if its response was lost.
        // Reconcile the store's authoritative warehouse list before retrying.
        let warehouseId = createdWarehouseId;
        if (warehouseName.trim()) {
          const existingWarehouses = await fetchWarehouses(store.id);
          const alreadyCreated = existingWarehouses.some(
            (warehouse) => warehouse.name.trim() === warehouseName.trim(),
          );
          if (!alreadyCreated) {
            const warehouseKey = checkpointOperationKeys.warehouse || crypto.randomUUID();
            const nextOperationKeys = { ...checkpointOperationKeys, warehouse: warehouseKey };
            checkpointOperationKeys = nextOperationKeys;
            await saveOnboardingCheckpoint({
              flowType: 'REGISTER', stage: 'WAREHOUSE', orgId: createdOrgId,
              resourceIds: { organizationId: createdOrgId, storeId: store.id },
              operationKeys: nextOperationKeys,
            });
            setOperationKeys(nextOperationKeys);
            const warehouse = await createWarehouse(store.id, {
              name: warehouseName.trim(),
              address: warehouseCity ? { city: warehouseCity } : undefined,
              managerName: managerName.trim() || undefined,
            }, warehouseKey);
            warehouseId = warehouse.id;
            setCreatedWarehouseId(warehouse.id);
          } else {
            const warehouse = existingWarehouses.find((item) => item.name.trim() === warehouseName.trim());
            if (warehouse) { warehouseId = warehouse.id; setCreatedWarehouseId(warehouse.id); }
          }
        }
        await saveOnboardingCheckpoint({
          flowType: 'REGISTER', stage: 'DOCUMENTS', orgId: createdOrgId,
          resourceIds: {
            organizationId: createdOrgId,
            storeId: store.id,
            ...(warehouseId ? { warehouseId } : {}),
          },
          operationKeys: checkpointOperationKeys,
        });
        setCurrentStep(3);
      } catch (err: any) {
        setError(err.message || 'Failed to create store');
      } finally {
        setSubmitting(false);
      }
    } else if (currentStep === 3) {
      // Register documents
      if (documents.length > 0 && createdStoreId && createdOrgId) {
        setSubmitting(true);
        try {
          // Reconcile already-finalized documents before retrying a partially
          // completed sequential upload batch. Never duplicate a successful prior item.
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
            // Upload the real bytes to quarantine first, then finalize server-side.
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
            // PUT bytes to object storage — fail early so we never register
            // metadata pointing at a non-existent object (NoSuchKey on download).
            const putRes = await fetch(uploadUrl, {
              method: 'PUT',
              body: doc.file,
              headers: { 'Content-Type': doc.mimeType },
            });
            if (!putRes.ok) {
              throw new Error(`Upload of "${doc.fileName}" to storage failed (${putRes.status}). Check bucket CORS rules.`);
            }
            await registerDocument({
              orgId: createdOrgId,
              storeId: createdStoreId,
              docType: doc.docType,
              fileName: doc.fileName,
              mimeType: doc.mimeType,
              fileSize: doc.fileSize,
              storageKey,
            });
          }
        } catch (err: any) {
          setError(err.message || 'Failed to register documents');
          return;
        } finally {
          setSubmitting(false);
        }
      }
      await saveOnboardingCheckpoint({
        flowType: 'REGISTER', stage: 'REVIEW', orgId: createdOrgId,
        resourceIds: {
          organizationId: createdOrgId || undefined,
          storeId: createdStoreId || undefined,
          warehouseId: createdWarehouseId || undefined,
        },
        operationKeys: checkpointOperationKeys,
      });
      setCurrentStep(4);
    }
  }

  async function handleSubmit() {
    if (!createdStoreId) return;
    setSubmitting(true);
    setError(null);
    try {
      if (!createdOrgId) throw new Error('Organization context is missing. Refresh your organization and retry.');
      // Recover a request whose successful response was lost before retrying.
      const history = await fetchOrgVerifications(createdOrgId);
      const pendingRequest = history.find(
        (request) =>
          request.storeId === createdStoreId &&
          ['SUBMITTED', 'UNDER_REVIEW'].includes(request.status),
      );
      if (!pendingRequest) await submitVerification(createdStoreId);
      await saveOnboardingCheckpoint({
        flowType: 'REGISTER', stage: 'SUBMITTED', orgId: createdOrgId,
        resourceIds: {
          organizationId: createdOrgId,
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

  if (loadingProfile) {
    return (
      <main
        style={{
          maxWidth: 720,
          margin: '0 auto',
          padding: '48px 24px',
          textAlign: 'center',
          color: '#5b6b74',
        }}
      >
        Loading your profile...
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 720, margin: '0 auto' }}>
      {/* Header Banner */}
      <PageHeader title="Become a Seller" subtitle="Register your business to start trading on the platform" />
      <div style={{ padding: '20px 24px 48px' }}>

      <p style={{ color: '#5b6b74', marginBottom: 24 }}>
        Create your organization, set up your store, and submit for verification.
      </p>
      {checkpointError && (
        <div role="alert" style={{ border: '1px solid #c62828', padding: 12, borderRadius: 8, marginBottom: 16 }}>
          <p>{checkpointError}</p>
          <button type="button" onClick={async () => {
            if (!profile) return;
            setRetryingCheckpoint(true);
            await restoreCheckpoint(profile);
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
              padding: '8px 4px',
              textAlign: 'center',
              fontSize: 12,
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
        <div
          style={{
            padding: '10px 16px',
            background: '#ffebee',
            color: '#c62828',
            borderRadius: 6,
            marginBottom: 16,
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            padding: '10px 16px',
            background: '#e8f5e9',
            color: '#2e7d32',
            borderRadius: 6,
            marginBottom: 16,
          }}
        >
          {success}
        </div>
      )}

      {/* Step 1: Profile */}
      {currentStep === 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ color: '#8a9ba5', fontSize: 13, margin: 0 }}>
            Tell us about yourself. This information will be visible to platform admins.
          </p>
          <Field label="Full Name *">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              style={inputStyle}
              placeholder="e.g. Ahmed Al-Rashid"
            />
          </Field>
          <Field label="Email Address">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle}
              placeholder="e.g. ahmed@company.com"
            />
          </Field>
          {profile?.phone && (
            <div
              style={{
                padding: '8px 12px',
                background: '#f0f7f4',
                borderRadius: 6,
                fontSize: 13,
                color: '#2e7d32',
              }}
            >
              Phone: <b>{profile.phone}</b> (verified via OTP)
            </div>
          )}
        </div>
      )}

      {/* Step 2: Business Details */}
      {currentStep === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Create a new organization or join an existing one */}
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={() => setOrgMode('create')}
              style={{ ...toggleBtnStyle, ...(orgMode === 'create' ? toggleBtnActive : {}) }}
            >
              Create New Organization
            </button>
            <button
              type="button"
              onClick={() => setOrgMode('join')}
              style={{ ...toggleBtnStyle, ...(orgMode === 'join' ? toggleBtnActive : {}) }}
            >
              Join with Invite Code
            </button>
          </div>

          {orgMode === 'join' ? (
            <>
              <p style={{ color: '#8a9ba5', fontSize: 13, margin: 0 }}>
                Enter the invite code shared by an organization owner to join as a member.
              </p>
              <div style={{ padding: '10px 14px', background: '#e3f2fd', borderRadius: 6, fontSize: 13, color: '#1565c0', marginBottom: 8 }}>
                <strong>Note:</strong> You'll join as a staff member. The store owner manages the catalog and orders. This completes the registration immediately.
              </div>
              <Field label="Invite Code *">
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  style={{ ...inputStyle, letterSpacing: '2px', fontFamily: 'monospace' }}
                  placeholder="e.g. A1B2C3D4E5"
                  maxLength={12}
                />
              </Field>
            </>
          ) : (
            <>
              <p style={{ color: '#8a9ba5', fontSize: 13, margin: 0 }}>
                Enter your business information. This will be used for verification and legal
                compliance.
              </p>
              <Field label="Business Name *">
                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  style={inputStyle}
                  placeholder="e.g. Al-Baraka Trading Co."
                />
              </Field>
              <Field label="Legal Name">
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  style={inputStyle}
                  placeholder="Official registered name (if different)"
                />
              </Field>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <Field label="Business Type *">
                  <select
                    value={orgType}
                    onChange={(e) => setOrgType(e.target.value)}
                    style={inputStyle}
                  >
                    {ORG_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Country *">
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    style={inputStyle}
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Tax ID / VAT">
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    style={inputStyle}
                    placeholder="Optional"
                  />
                </Field>
              </div>
            </>
          )}
        </div>
      )}

      {/* Step 3: Store Info */}
      {currentStep === 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ color: '#8a9ba5', fontSize: 13, margin: 0 }}>
            Set up your storefront on the platform.
          </p>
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
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                style={inputStyle}
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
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

          {/* Warehouse (optional) */}
          <div style={{ borderTop: '1px solid #e0e7eb', paddingTop: 14, marginTop: 4 }}>
            <p style={{ color: '#8a9ba5', fontSize: 13, margin: '0 0 10px' }}>
              Optional: Add a warehouse now (you can add more later).
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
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
            </div>
            <Field label="Manager Name">
              <input
                type="text"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                style={inputStyle}
                placeholder="Optional"
              />
            </Field>
          </div>
        </div>
      )}

      {/* Step 4: Documents */}
      {currentStep === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ color: '#8a9ba5', fontSize: 13, margin: 0 }}>
            Upload verification documents to speed up the approval process. You can skip and add
            later.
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
                    <b>{DOC_TYPES.find((d) => d.value === doc.docType)?.label || doc.docType}</b>
                    {' — '}
                    {doc.fileName}
                    <span style={{ color: '#8a9ba5', marginLeft: 8, fontSize: 12 }}>
                      ({(doc.fileSize / 1024).toFixed(1)} KB)
                    </span>
                  </span>
                  <button onClick={() => removeDocument(idx)} style={linkBtnStyle}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <Field label="Document Type">
              <select
                value={newDocType}
                onChange={(e) => setNewDocType(e.target.value)}
                style={inputStyle}
              >
                {DOC_TYPES.map((dt) => (
                  <option key={dt.value} value={dt.value}>
                    {dt.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Choose File">
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                style={{ ...inputStyle, padding: '6px 8px' }}
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
              />
            </Field>
            <button
              onClick={addDocument}
              disabled={!selectedFile}
              style={{
                ...primaryBtnStyle,
                marginBottom: 0,
                whiteSpace: 'nowrap',
                opacity: selectedFile ? 1 : 0.5,
              }}
            >
              Add
            </button>
          </div>
        </div>
      )}

      {/* Step 5: Review & Submit */}
      {currentStep === 4 && (
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 600, color: '#0f3340', marginBottom: 12 }}>
            Registration Summary
          </h3>
          <div
            style={{
              background: '#f8fafb',
              borderRadius: 8,
              padding: 20,
              border: '1px solid #e0e7eb',
              marginBottom: 16,
            }}
          >
            <SummaryRow label="Your Name" value={fullName} />
            {email && <SummaryRow label="Email" value={email} />}
            <div style={{ height: 8 }} />
            <SummaryRow label="Business" value={orgName} />
            {legalName && <SummaryRow label="Legal Name" value={legalName} />}
            <SummaryRow
              label="Type"
              value={ORG_TYPES.find((t) => t.value === orgType)?.label || orgType}
            />
            <SummaryRow
              label="Country"
              value={COUNTRY_OPTIONS.find((c) => c.value === country)?.label || country}
            />
            {taxId && <SummaryRow label="Tax ID" value={taxId} />}
            <div style={{ height: 8 }} />
            <SummaryRow label="Store" value={displayName} />
            <SummaryRow label="Currency" value={currency} />
            <SummaryRow label="Locale" value={locale} />
            {city && <SummaryRow label="City" value={city} />}
            {warehouseName && <SummaryRow label="Warehouse" value={warehouseName} />}
            <SummaryRow
              label="Documents"
              value={
                documents.length > 0
                  ? `${documents.length} file(s), ${(documents.reduce((s, d) => s + d.fileSize, 0) / 1024).toFixed(1)} KB total`
                  : 'None'
              }
            />
          </div>
          <div
            style={{
              padding: '12px 16px',
              background: '#e3f2fd',
              borderRadius: 6,
              color: '#1565c0',
              fontSize: 14,
              marginBottom: 8,
            }}
          >
            By submitting, your store will be queued for platform verification. An admin will review
            your application and approve or request changes.
          </div>
        </div>
      )}

      {/* Navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 28 }}>
        {currentStep > 0 ? (
          <button onClick={() => setCurrentStep(currentStep - 1)} style={secondaryBtnStyle}>
            &larr; Previous
          </button>
        ) : (
          <div />
        )}

        {currentStep < 4 ? (
          <button onClick={handleNext} disabled={submitting || !checkpointReady} style={primaryBtnStyle}>
            {submitting
              ? 'Processing...'
              : currentStep === 1 && orgMode === 'join'
                ? 'Join Organization'
                : 'Next →'}
          </button>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={submitting || !checkpointReady}
            style={{
              ...primaryBtnStyle,
              background: submitting ? '#8a9ba5' : '#2e7d32',
            }}
          >
            {submitting ? 'Submitting...' : 'Submit for Verification'}
          </button>
        )}
      </div>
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

const toggleBtnStyle: React.CSSProperties = {
  flex: 1,
  padding: '10px 12px',
  borderRadius: 6,
  border: '1px solid #d9e2e6',
  background: '#fff',
  color: '#5b6b74',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
};

const toggleBtnActive: React.CSSProperties = {
  border: '1px solid #174a5b',
  background: '#eef4f6',
  color: '#174a5b',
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
      <label style={{ display: 'block', fontSize: 13, color: '#5b6b74', marginBottom: 4 }}>
        {label}
      </label>
      {children}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        padding: '6px 0',
        borderBottom: '1px solid #eef2f4',
      }}
    >
      <span style={{ color: '#8a9ba5', fontSize: 14 }}>{label}</span>
      <span style={{ color: '#0f3340', fontSize: 14, fontWeight: 500 }}>{value}</span>
    </div>
  );
}
