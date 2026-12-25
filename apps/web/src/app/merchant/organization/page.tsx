'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  fetchProfile,
  fetchOrganization,
  updateOrganization,
  fetchOrgMembers,
  addOrgMember,
  removeOrgMember,
  lookupOrgMember,
  fetchRoles,
  fetchOrgDocuments,
  presignDocumentDownload,
  presignDocumentUpload,
  createDocumentUploadIdempotencyKey,
  registerDocument,
  resolveDocumentMimeType,
  fetchOrgVerifications,
  submitVerification,
  submitOrgUpdateRequest,
  fetchOrgUpdateRequests,
  fetchMyStores,
  fetchStore,
  updateStore,
  fetchWarehouses,
  Organization,
  OrgMember,
  UserLookupResult,
  RoleInfo,
  BusinessDocument,
  VerificationRequestInfo,
  OrgUpdateRequest,
  Store,
  Warehouse,
} from '../../../lib/api';
import { useAuth } from '../../../components/AuthProvider';
import { DOCUMENT_STATUS_LABELS, UPDATE_REQUEST_STATUS_LABELS } from '@scs/contracts';
import {
  LoadingSpinner,
  ErrorBanner,
  EmptyState,
  StatusBadge,
  formatDate,
} from '../../../components/Shared';
import { PageHeader } from '@scs/ui-kit';
import { COUNTRY_OPTIONS, CURRENCY_OPTIONS } from '../../../lib/reference-data';

const LOCALES: [string, string][] = [
  ['en', 'English'],
  ['ar', 'Arabic'],
];
const ORG_TYPE_LABELS: Record<string, string> = {
  WHOLESALER: 'Wholesaler',
  RETAILER: 'Retailer',
  LOGISTICS: 'Logistics Provider',
};
const DOC_TYPES = [
  { value: 'COMMERCIAL_REG', label: 'Commercial Registration' },
  { value: 'TAX_CERT', label: 'Tax Certificate' },
  { value: 'BANK_LETTER', label: 'Bank Letter' },
  { value: 'NATIONAL_ID', label: 'National ID' },
];

export default function MerchantOrganizationPage() {
  const { user } = useAuth();
  const activeOrgId = user?.activeOrgId ?? null;
  const orgLoadRequestRef = useRef(0);
  const [org, setOrg] = useState<Organization | null>(null);
  const [noOrg, setNoOrg] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  // Editable fields
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [country, setCountry] = useState('SA');
  const [orgType, setOrgType] = useState('RETAILER');

  // Members
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [newUserId, setNewUserId] = useState('');
  const [newRoleId, setNewRoleId] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [rolesError, setRolesError] = useState('');
  const [rolesLoading, setRolesLoading] = useState(false);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<UserLookupResult[]>([]);
  const [lookingUp, setLookingUp] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserLookupResult | null>(null);

  // Documents
  const [documents, setDocuments] = useState<BusinessDocument[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState('');
  const [downloadingDoc, setDownloadingDoc] = useState<string | null>(null);

  // Document upload
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadDocType, setUploadDocType] = useState('COMMERCIAL_REG');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [resubmittingVerification, setResubmittingVerification] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Verification history (admin correction feedback)
  const [verifications, setVerifications] = useState<VerificationRequestInfo[]>([]);
  const [verificationError, setVerificationError] = useState('');
  const [membersError, setMembersError] = useState('');

  // Update requests (admin approval workflow for verified orgs)
  const [updateRequests, setUpdateRequests] = useState<OrgUpdateRequest[]>([]);
  const [updateRequestsError, setUpdateRequestsError] = useState('');

  // Store information (from registration)
  const [stores, setStores] = useState<Store[]>([]);
  const [activeStore, setActiveStore] = useState<Store | null>(null);
  const [storeInfoError, setStoreInfoError] = useState('');
  const [warehousesError, setWarehousesError] = useState('');
  const [warehousesLoading, setWarehousesLoading] = useState(false);
  const [storeSaving, setStoreSaving] = useState(false);
  const [storeDisplayName, setStoreDisplayName] = useState('');
  const [storeDescription, setStoreDescription] = useState('');
  const [storeCurrency, setStoreCurrency] = useState('SAR');
  const [storeCountry, setStoreCountry] = useState('SA');
  const [storeLocale, setStoreLocale] = useState('en');
  const [storeCity, setStoreCity] = useState('');
  const [storeStreet, setStoreStreet] = useState('');
  const [storeZip, setStoreZip] = useState('');
  const [storeTimezone, setStoreTimezone] = useState('');
  const [storeLogoUrl, setStoreLogoUrl] = useState('');
  const [storeCoverUrl, setStoreCoverUrl] = useState('');
  const [storeRegion, setStoreRegion] = useState('');
  const [storeDistrict, setStoreDistrict] = useState('');
  const [storeBuilding, setStoreBuilding] = useState('');
  const [storeAddressLine2, setStoreAddressLine2] = useState('');
  const [storeContactPhone, setStoreContactPhone] = useState('');
  const [storeContactEmail, setStoreContactEmail] = useState('');
  const [storeWebsite, setStoreWebsite] = useState('');

  // Warehouse summary
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  // Remove member confirmation
  const [removeTarget, setRemoveTarget] = useState<OrgMember | null>(null);
  const [removingMember, setRemovingMember] = useState(false);

  // Invite code copy
  const [copied, setCopied] = useState(false);

  const populate = useCallback((o: Organization) => {
    setOrg(o);
    setName(o.name || '');
    setLegalName(o.legalName || '');
    setTaxId(o.taxId || '');
    setCountry(o.country || 'SA');
    setOrgType(o.type || 'RETAILER');
  }, []);

  const loadMembers = useCallback(async (orgId: string) => {
    const requestId = orgLoadRequestRef.current;
    try {
      const result = await fetchOrgMembers(orgId);
      if (requestId !== orgLoadRequestRef.current) return;
      setMembers(result);
      setMembersError('');
    } catch (err: any) {
      if (requestId === orgLoadRequestRef.current) {
        setMembersError(err.message || 'Failed to load members');
      }
    }
  }, []);

  const loadDocuments = useCallback(async (orgId: string) => {
    const requestId = orgLoadRequestRef.current;
    setDocsLoading(true);
    try {
      const result = await fetchOrgDocuments(orgId);
      if (requestId !== orgLoadRequestRef.current) return;
      setDocuments(result);
      setDocsError('');
    } catch (err: any) {
      if (requestId === orgLoadRequestRef.current) {
        setDocsError(err.message || 'Failed to load documents');
      }
    } finally {
      if (requestId === orgLoadRequestRef.current) setDocsLoading(false);
    }
  }, []);

  const loadVerifications = useCallback(async (orgId: string) => {
    const requestId = orgLoadRequestRef.current;
    try {
      const result = await fetchOrgVerifications(orgId);
      if (requestId !== orgLoadRequestRef.current) return;
      setVerifications(result);
      setVerificationError('');
    } catch (err: any) {
      if (requestId === orgLoadRequestRef.current) {
        setVerificationError(err.message || 'Failed to load verification history');
      }
    }
  }, []);

  const loadUpdateRequests = useCallback(async (orgId: string) => {
    const requestId = orgLoadRequestRef.current;
    try {
      const result = await fetchOrgUpdateRequests(orgId);
      if (requestId !== orgLoadRequestRef.current) return;
      setUpdateRequests(result);
      setUpdateRequestsError('');
    } catch (err: any) {
      if (requestId === orgLoadRequestRef.current) {
        setUpdateRequestsError(err.message || 'Failed to load update requests');
      }
    }
  }, []);

  const populateStore = useCallback((s: Store, organizationCountry = 'SA') => {
    setActiveStore(s);
    setStoreDisplayName(s.displayName || '');
    setStoreDescription(s.description || '');
    setStoreCurrency(s.currency || 'SAR');
    const storeAddress = (s.address || {}) as Record<string, unknown>;
    setStoreCountry(String(storeAddress['country'] ?? organizationCountry));
    setStoreLocale(s.locale || 'en');
    const addr = (s.address || {}) as Record<string, unknown>;
    setStoreCity(String(addr['city'] ?? ''));
    setStoreStreet(String(addr['street'] ?? ''));
    setStoreZip(String(addr['zip'] ?? ''));
    setStoreTimezone(s.timezone || '');
    setStoreLogoUrl(s.logoUrl || '');
    setStoreCoverUrl(s.coverUrl || '');
    setStoreRegion(String(addr['region'] ?? addr['state'] ?? ''));
    setStoreDistrict(String(addr['district'] ?? ''));
    setStoreBuilding(String(addr['building'] ?? ''));
    setStoreAddressLine2(String(addr['addressLine2'] ?? ''));
    setStoreContactPhone(String(addr['phone'] ?? ''));
    setStoreContactEmail(String(addr['email'] ?? ''));
    setStoreWebsite(String(addr['website'] ?? ''));
  }, []);

  const loadWarehouses = useCallback(async (storeId: string) => {
    const requestId = orgLoadRequestRef.current;
    setWarehousesLoading(true);
    try {
      const result = await fetchWarehouses(storeId);
      if (requestId !== orgLoadRequestRef.current) return;
      setWarehouses(result);
      setWarehousesError('');
    } catch (err: any) {
      if (requestId === orgLoadRequestRef.current) {
        setWarehousesError(err.message || 'Failed to load warehouses');
      }
    } finally {
      if (requestId === orgLoadRequestRef.current) setWarehousesLoading(false);
    }
  }, []);

  const loadStoreInfo = useCallback(async (organizationCountry = 'SA') => {
    const requestId = orgLoadRequestRef.current;
    setStoreInfoError('');
    try {
      const storeList = await fetchMyStores();
      if (requestId !== orgLoadRequestRef.current) return;
      setStores(storeList);
      const first = storeList[0];
      if (!first) {
        setActiveStore(null);
        setWarehouses([]);
        setWarehousesError('');
        return;
      }
      const full = await fetchStore(first.id);
      if (requestId !== orgLoadRequestRef.current) return;
      populateStore(full, organizationCountry);
      await loadWarehouses(first.id);
    } catch (err: any) {
      if (requestId === orgLoadRequestRef.current) {
        setStoreInfoError(err.message || 'Failed to load store information');
      }
    }
  }, [loadWarehouses, populateStore]);

  useEffect(() => {
    const requestId = ++orgLoadRequestRef.current;
    setLoading(true);
    setNoOrg(false);
    setError('');
    setOrg(null);
    setMembers([]);
    setDocuments([]);
    setVerifications([]);
    setUpdateRequests([]);
    setStores([]);
    setActiveStore(null);
    setWarehouses([]);
    setMembersError('');
    setDocsError('');
    setVerificationError('');
    setUpdateRequestsError('');
    setStoreInfoError('');
    setWarehousesError('');
    setAddOpen(false);
    setUploadOpen(false);
    setRemoveTarget(null);
    setRoles([]);
    setRolesError('');

    (async () => {
      try {
        const profile = await fetchProfile();
        if (requestId !== orgLoadRequestRef.current) return;
        let orgId = profile.activeOrgId;
        if (!orgId) orgId = profile.organizations?.[0]?.id ?? null;
        if (!orgId) {
          setNoOrg(true);
          return;
        }
        const fromProfile = profile.organizations?.find((o) => o.id === orgId);
        const full =
          fromProfile && typeof fromProfile.isActive === 'boolean'
            ? (fromProfile as Organization)
            : await fetchOrganization(orgId);
        if (requestId !== orgLoadRequestRef.current) return;
        populate(full);
        await Promise.all([
          loadMembers(full.id),
          loadDocuments(full.id),
          loadVerifications(full.id),
          loadUpdateRequests(full.id),
          loadStoreInfo(full.country || 'SA'),
        ]);
      } catch (err: any) {
        if (requestId === orgLoadRequestRef.current) {
          setError(err.message || 'Failed to load organization');
        }
      } finally {
        if (requestId === orgLoadRequestRef.current) setLoading(false);
      }
    })();

    return () => {
      if (requestId === orgLoadRequestRef.current) orgLoadRequestRef.current += 1;
    };
  }, [
    activeOrgId,
    populate,
    loadMembers,
    loadDocuments,
    loadVerifications,
    loadUpdateRequests,
    loadStoreInfo,
  ]);

  const loadRoles = useCallback(async () => {
    setRolesLoading(true);
    try {
      setRoles(await fetchRoles());
      setRolesError('');
    } catch (err: any) {
      setRolesError(err.message || 'Failed to load organization roles');
    } finally {
      setRolesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (addOpen && roles.length === 0 && !rolesLoading && !rolesError) void loadRoles();
  }, [addOpen, roles.length, rolesLoading, rolesError, loadRoles]);

  const handleSave = async () => {
    if (!canEditOrganization) return;
    if (!org) return;
    if (!name.trim()) {
      setError('Organization name is required');
      return;
    }
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const updated = await updateOrganization(org.id, {
        name: name.trim(),
        legalName: legalName.trim(),
        taxId: taxId.trim(),
        country,
        type: orgType,
      });
      populate(updated);
      setSavedMsg('Organization details updated successfully');
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  // Verified orgs cannot edit legal details directly — changes go through an
  // admin-approved update request (G5).
  const handleSubmitUpdateRequest = async () => {
    if (!canEditOrganization) return;
    if (!org) return;
    if (!name.trim()) {
      setError('Organization name is required');
      return;
    }
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      await submitOrgUpdateRequest(org.id, {
        name: name.trim(),
        legalName: legalName.trim(),
        taxId: taxId.trim(),
        country,
        type: orgType,
      });
      await loadUpdateRequests(org.id);
      setSavedMsg(
        'Update request submitted — it will take effect once an admin approves it. This page will update automatically.',
      );
      setTimeout(() => setSavedMsg(''), 6000);
    } catch (err: any) {
      setError(err.message || 'Failed to submit update request');
    } finally {
      setSaving(false);
    }
  };

  const handleStoreSave = async () => {
    if (!canEditStore) return;
    if (!activeStore) return;
    if (!storeDisplayName.trim()) {
      setError('Store name is required');
      return;
    }
    setStoreSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const address: Record<string, string> = {
        ...((activeStore.address || {}) as Record<string, string>),
        country: storeCountry,
      };
      if (storeCity.trim()) address['city'] = storeCity.trim();
      else delete address['city'];
      if (storeStreet.trim()) address['street'] = storeStreet.trim();
      else delete address['street'];
      if (storeZip.trim()) address['zip'] = storeZip.trim();
      else delete address['zip'];
      const additionalAddressFields: Record<string, string> = {
        region: storeRegion,
        district: storeDistrict,
        building: storeBuilding,
        addressLine2: storeAddressLine2,
        phone: storeContactPhone,
        email: storeContactEmail,
        website: storeWebsite,
      };
      for (const [key, value] of Object.entries(additionalAddressFields)) {
        if (value.trim()) address[key] = value.trim();
        else delete address[key];
      }
      const updated = await updateStore(activeStore.id, {
        displayName: storeDisplayName.trim(),
        description: storeDescription.trim() || undefined,
        currency: storeCurrency,
        locale: storeLocale,
        timezone: storeTimezone.trim(),
        logoUrl: storeLogoUrl.trim(),
        coverUrl: storeCoverUrl.trim(),
        address: Object.keys(address).length > 0 ? address : undefined,
      });
      populateStore(updated);
      setSavedMsg('Store information updated successfully');
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to save store information');
    } finally {
      setStoreSaving(false);
    }
  };

  const handleAddMember = async () => {
    if (!canEditOrganization) return;
    if (!org || !newUserId.trim() || !newRoleId.trim()) return;
    setAddingMember(true);
    setError('');
    try {
      await addOrgMember(org.id, newUserId.trim(), newRoleId.trim());
      setNewUserId('');
      setNewRoleId('');
      setAddOpen(false);
      setLookupQuery('');
      setLookupResults([]);
      setSelectedUser(null);
      await loadMembers(org.id);
    } catch (err: any) {
      setError(err.message || 'Add member failed');
    } finally {
      setAddingMember(false);
    }
  };

  const handleLookup = async () => {
    if (!canEditOrganization) return;
    if (!org || !lookupQuery.trim() || lookupQuery.trim().length < 3) return;
    setLookingUp(true);
    try {
      const results = await lookupOrgMember(org.id, lookupQuery.trim());
      setLookupResults(results);
    } catch (err: any) {
      setError(err.message || 'Lookup failed');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSelectUser = (user: UserLookupResult) => {
    setSelectedUser(user);
    setNewUserId(user.id);
    setLookupResults([]);
    setLookupQuery('');
  };

  const confirmRemoveMember = async () => {
    if (!canEditOrganization) return;
    if (!org || !removeTarget) return;
    setRemovingMember(true);
    setError('');
    try {
      await removeOrgMember(org.id, removeTarget.userId);
      setRemoveTarget(null);
      await loadMembers(org.id);
    } catch (err: any) {
      setError(err.message || 'Remove member failed');
    } finally {
      setRemovingMember(false);
    }
  };

  const handleCopyInvite = () => {
    if (!org?.inviteCode) return;
    navigator.clipboard.writeText(org.inviteCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDownload = async (docId: string) => {
    setDownloadingDoc(docId);
    setError('');
    try {
      const url = await presignDocumentDownload(docId);
      window.open(url, '_blank', 'noopener');
    } catch (err: any) {
      setError(err.message || 'Failed to download document');
    } finally {
      setDownloadingDoc(null);
    }
  };

  const handleUploadDocument = async () => {
    if (!canEditStore) return;
    if (!org || !uploadFile) return;
    setUploading(true);
    setError('');
    setSavedMsg('');
    try {
      const mimeType = resolveDocumentMimeType(uploadFile);
      // Stable file identity lets the API resume an interrupted upload intent.
      const uploadKey = await createDocumentUploadIdempotencyKey({
        file: uploadFile, docType: uploadDocType, orgId: org.id,
      });
      const intent = await presignDocumentUpload({
        orgId: org.id,
        fileName: uploadFile.name,
        mimeType,
        fileSize: uploadFile.size,
      }, uploadKey);
      if (intent.alreadyFinalized) {
        await loadDocuments(org.id);
        setUploadFile(null);
        setUploadOpen(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setSavedMsg('This document was already uploaded successfully');
        return;
      }
      if (!intent.uploadUrl) throw new Error('Document upload intent is already being finalized. Retry shortly.');
      const { uploadUrl, storageKey } = intent;
      // 2. PUT file bytes directly to S3.
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        body: uploadFile,
        headers: { 'Content-Type': mimeType },
      });
      if (!putRes.ok) throw new Error('Failed to upload file to storage');
      // 3. Register the document in the database
      await registerDocument({
        orgId: org.id,
        docType: uploadDocType,
        fileName: uploadFile.name,
        mimeType,
        fileSize: uploadFile.size,
        storageKey,
      });
      // 4. Refresh document list
      await loadDocuments(org.id);
      setUploadFile(null);
      setUploadOpen(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSavedMsg('Document uploaded successfully');
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to upload document');
    } finally {
      setUploading(false);
    }
  };

  const canEditOrganization = user?.perms?.includes('identity:organizations:write') === true;
  const canEditStore = user?.perms?.includes('merchant:stores:write') === true && org?.isActive !== false;

  const fmtSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const docStatusLabel = (s: string) => DOCUMENT_STATUS_LABELS[s] || s.replace(/_/g, ' ');

  // Latest verification request drives the correction banner (G8): admins
  // return REVISION/REJECTED with notes the merchant must be able to see.
  const latestVerification = verifications[0];
  const needsCorrection =
    latestVerification &&
    (latestVerification.status === 'REVISION' || latestVerification.status === 'REJECTED');

  const handleResubmitVerification = async () => {
    if (!canEditStore || !org || !latestVerification || !needsCorrection || org.isActive === false) return;
    setResubmittingVerification(true);
    setVerificationError('');
    setSavedMsg('');
    try {
      await submitVerification(latestVerification.storeId);
      setSavedMsg('Your updated verification request has been submitted.');
      setTimeout(() => setSavedMsg(''), 6000);
      try {
        const [freshOrg, freshHistory, freshStore] = await Promise.all([
          fetchOrganization(org.id),
          fetchOrgVerifications(org.id),
          fetchStore(latestVerification.storeId),
        ]);
        populate(freshOrg);
        setVerifications(freshHistory);
        populateStore(freshStore);
      } catch {
        setVerificationError(
          'Your request was submitted, but the page could not refresh its status. Retry the verification history shortly.',
        );
      }
    } catch (err: any) {
      setVerificationError(err.message || 'Failed to resubmit verification');
    } finally {
      setResubmittingVerification(false);
    }
  };

  const isVerified = org?.verificationStatus === 'VERIFIED';
  const pendingUpdate = updateRequests.find((r) => r.status === 'PENDING');

  // Refs for polling (avoids stale closures)
  const populateRef = useRef(populate);
  populateRef.current = populate;

  // Re-populate form fields whenever the org data changes (e.g. after admin approval)
  useEffect(() => {
    if (org) populate(org);
    // Only react to org data changes, not every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org?.name, org?.legalName, org?.taxId, org?.country, org?.type]);

  // Auto-poll for update-request approval while a request is pending
  useEffect(() => {
    if (!pendingUpdate || !org) return;
    const interval = setInterval(async () => {
      try {
        const [freshOrg, freshReqs] = await Promise.all([
          fetchOrganization(org.id),
          fetchOrgUpdateRequests(org.id),
        ]);
        const stillPending = freshReqs.find(
          (r) => r.id === pendingUpdate.id && r.status === 'PENDING',
        );
        if (!stillPending) {
          // Request was decided — refresh everything so the merchant sees the result
          populateRef.current(freshOrg);
          setUpdateRequests(freshReqs);
          const approved = freshReqs.find(
            (r) => r.id === pendingUpdate.id && r.status === 'APPROVED',
          );
          if (approved) {
            setSavedMsg('Your update request has been approved and the changes are now reflected.');
            setTimeout(() => setSavedMsg(''), 6000);
          }
        }
      } catch {
        /* non-fatal — will retry next interval */
      }
    }, 15_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingUpdate?.id, org?.id]);

  if (loading) return <LoadingSpinner />;

  if (error && !org && !noOrg) {
    return (
      <div style={{ maxWidth: 900, margin: '0 auto', padding: 24 }}>
        <ErrorBanner message={error} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  if (noOrg || !org) {
    return (
      <div style={{ maxWidth: 900, margin: '0 auto', padding: 24 }}>
        <nav style={breadcrumb}>
          <Link href="/" style={crumbLink}>
            Home
          </Link>{' '}
          <span style={crumbSep}>›</span> <span>Organization</span>
        </nav>
        <h1 style={h1}>Organization</h1>
        <EmptyState
          title="No organization yet"
          description="Register a business organization to get started."
          action={
            <Link href="/merchant/register" style={primaryLink}>
              Register Organization
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <>
      <style>{`
        .tbl-row { transition: background 0.15s ease; }
        .tbl-row:hover { background: #e6f0f5 !important; }
        .tbl-row:nth-child(even) { background: #f8fafb; }
        .tbl-row:nth-child(even):hover { background: #e6f0f5 !important; }
        .metric-card { transition: box-shadow 0.2s ease; }
        .metric-card:hover { box-shadow: 0 4px 16px rgba(15,51,64,0.10) !important; }
        .quick-link { transition: all 0.15s ease; }
        .quick-link:hover { background: #e6f0f5 !important; border-color: #1e6178 !important; }
      `}</style>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        {/* Breadcrumb */}
        <nav style={breadcrumb}>
          <Link href="/" style={crumbLink}>
            Home
          </Link>
          <span style={crumbSep}>›</span>
          <span style={{ color: '#0f3340', fontWeight: 500 }}>Organization</span>
        </nav>

        <PageHeader
          title={org.name}
          subtitle={`${org.legalName || org.name} · ${org.country}`}
          actions={<StatusBadge status={org.verificationStatus} />}
        />

        <div style={{ padding: '0 28px 48px', background: '#f5f7f9', minHeight: 400 }}>
          {/* Deactivation warning */}
          {org.isActive === false && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fca5a5',
                borderRadius: 8,
                padding: '12px 16px',
                marginTop: 20,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <span style={{ fontSize: 18 }}>⚠</span>
              <div>
                <div style={{ fontWeight: 600, color: '#991b1b', fontSize: 14 }}>
                  Organization Deactivated
                </div>
                <div style={{ fontSize: 12, color: '#7f1d1d', marginTop: 2 }}>
                  Your organization has been deactivated by an administrator. Store and catalog
                  changes, document uploads and verification submissions are blocked until it is
                  reactivated. Existing organization data and documents remain viewable. Contact support.
                </div>
              </div>
            </div>
          )}

          {/* Correction requested / rejection banner (admin review feedback) */}
          {needsCorrection && latestVerification && (
            <div
              style={{
                background: latestVerification.status === 'REJECTED' ? '#fef2f2' : '#fffbeb',
                border: `1px solid ${latestVerification.status === 'REJECTED' ? '#fca5a5' : '#fcd34d'}`,
                borderRadius: 8,
                padding: '12px 16px',
                marginTop: org.isActive === false ? 12 : 20,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 18 }}>
                  {latestVerification.status === 'REJECTED' ? '✕' : '⚠'}
                </span>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 14,
                      color: latestVerification.status === 'REJECTED' ? '#991b1b' : '#92400e',
                    }}
                  >
                    {latestVerification.status === 'REJECTED'
                      ? 'Verification Rejected'
                      : 'Correction Requested'}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: latestVerification.status === 'REJECTED' ? '#7f1d1d' : '#78350f',
                      marginTop: 2,
                    }}
                  >
                    {latestVerification.status === 'REJECTED'
                      ? 'Your verification request was rejected. Review the reasons below and submit a new request once resolved.'
                      : 'An administrator has requested changes to your verification. Review the notes below and resubmit.'}
                    {latestVerification.reviewedAt
                      ? ` Reviewed ${formatDate(latestVerification.reviewedAt)}.`
                      : ''}
                  </div>
                </div>
              </div>
              {latestVerification.rejectionReasons?.length > 0 && (
                <ul style={{ margin: '8px 0 0', paddingLeft: 34, fontSize: 12, color: '#7f1d1d' }}>
                  {latestVerification.rejectionReasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
              {latestVerification.decisionNotes && (
                <div
                  style={{
                    margin: '8px 0 0 34',
                    fontSize: 12,
                    color: '#5b6b74',
                    fontStyle: 'italic',
                  }}
                >
                  Reviewer notes: {latestVerification.decisionNotes}
                </div>
              )}
              {canEditStore && org.isActive !== false && (
                <button
                  onClick={handleResubmitVerification}
                  disabled={resubmittingVerification}
                  style={{ ...primaryBtn, marginTop: 14, marginLeft: 34 }}
                >
                  {resubmittingVerification ? 'Submitting…' : 'Resubmit for verification'}
                </button>
              )}
            </div>
          )}

          {error && (
            <div style={{ marginTop: 20 }}>
              <ErrorBanner message={error} />
            </div>
          )}
          {verificationError && (
            <div style={{ marginTop: 12 }}>
              <ErrorBanner
                message={verificationError}
                onRetry={() => org && loadVerifications(org.id)}
              />
            </div>
          )}
          {savedMsg && <div style={successBanner}>{savedMsg}</div>}

          {/* Metrics Dashboard */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 16,
              marginTop: 20,
            }}
          >
            <div className="metric-card" style={metricCard}>
              <div style={metricLabel}>Verification</div>
              <div style={{ marginTop: 6 }}>
                <StatusBadge status={org.verificationStatus} />
              </div>
            </div>
            <div className="metric-card" style={metricCard}>
              <div style={metricLabel}>Members</div>
              <div style={metricValue}>{members.length}</div>
              <div style={metricHint}>
                {members.filter((m) => m.roleKey === 'MERCHANT_OWNER').length} owner(s)
              </div>
            </div>
            <div className="metric-card" style={metricCard}>
              <div style={metricLabel}>Documents</div>
              <div style={metricValue}>{docsError ? '—' : documents.length}</div>
              <div style={metricHint}>
                {docsError
                  ? 'Unavailable'
                  : `${documents.filter((d) => d.verificationStatus === 'VERIFIED').length} verified`}
              </div>
            </div>
            <div
              className="metric-card"
              style={{ ...metricCard, cursor: org.inviteCode ? 'pointer' : 'default' }}
              onClick={handleCopyInvite}
            >
              <div style={metricLabel}>Invite Code</div>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: '#0f3340',
                  fontFamily: 'monospace',
                  marginTop: 4,
                  letterSpacing: '1px',
                }}
              >
                {org.inviteCode || '—'}
              </div>
              <div style={metricHint}>{copied ? '✓ Copied!' : 'Click to copy'}</div>
            </div>
          </div>

          {/* Business Details */}
          <div style={{ ...card, marginTop: 24 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <h2 style={sectionTitle}>Business Details</h2>
              {!canEditOrganization && (
                <span style={{ fontSize: 11, color: '#9ca3af', fontStyle: 'italic' }}>
                  Read-only
                </span>
              )}
            </div>

            <div style={grid}>
              <label style={label}>
                Organization Name *
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={input}
                  disabled={!canEditOrganization}
                  aria-label="Organization name"
                />
              </label>
              <label style={label}>
                Legal Name
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  style={input}
                  disabled={!canEditOrganization}
                  placeholder="As registered with authorities"
                  aria-label="Legal name"
                />
              </label>
              <label style={label}>
                Tax ID / VAT Number
                <input
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  style={input}
                  disabled={!canEditOrganization}
                  placeholder="e.g. 300000000000003"
                  aria-label="Tax ID"
                />
              </label>
            </div>

            <div style={readOnlyRow}>
              <label style={label}>
                Country *
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  style={{ ...input, width: '100%' }}
                  disabled={!canEditOrganization}
                  aria-label="Organization country"
                >
                  {COUNTRY_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label} ({item.value})
                    </option>
                  ))}
                </select>
              </label>
              <label style={label}>
                Business Type *
                <select
                  value={orgType}
                  onChange={(e) => setOrgType(e.target.value)}
                  style={{ ...input, width: '100%' }}
                  disabled={!canEditOrganization}
                  aria-label="Organization business type"
                >
                  {Object.entries(ORG_TYPE_LABELS).map(([value, labelText]) => (
                    <option key={value} value={value}>
                      {labelText}
                    </option>
                  ))}
                </select>
              </label>
              <ReadOnlyField
                label="Member Since"
                value={
                  org.createdAt
                    ? new Date(org.createdAt).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                      })
                    : '—'
                }
              />
            </div>

            {canEditOrganization && isVerified && (
              <div
                style={{
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 8,
                  padding: '10px 14px',
                  marginTop: 16,
                  fontSize: 12,
                  color: '#1e40af',
                }}
              >
                Your organization is verified — changes to business details require admin approval.
                Submitting creates an update request that takes effect once approved.
              </div>
            )}

            {canEditOrganization && (
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  marginTop: 20,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                {isVerified ? (
                  <>
                    <button
                      onClick={handleSubmitUpdateRequest}
                      disabled={saving || !name.trim() || !!pendingUpdate || !!updateRequestsError}
                      style={{ ...primaryBtn, opacity: saving || !!pendingUpdate ? 0.6 : 1 }}
                    >
                      {saving ? 'Submitting…' : 'Submit Update Request'}
                    </button>
                    {pendingUpdate && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 12px',
                          borderRadius: 12,
                          fontSize: 11,
                          fontWeight: 600,
                          background: '#fef3c7',
                          color: '#92400e',
                        }}
                      >
                        ⏳ Update pending approval (submitted {formatDate(pendingUpdate.createdAt)})
                      </span>
                    )}
                  </>
                ) : (
                  <button onClick={handleSave} disabled={saving || !name.trim()} style={primaryBtn}>
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                )}
                <button
                  onClick={async () => {
                    if (!org) return;
                    try {
                      const full = await fetchOrganization(org.id);
                      populate(full);
                      await loadUpdateRequests(org.id);
                      setSavedMsg('Page refreshed with latest data');
                      setTimeout(() => setSavedMsg(''), 3000);
                    } catch (err: any) {
                      setError(err.message || 'Failed to refresh');
                    }
                  }}
                  style={ghostBtn}
                >
                  ↻ Refresh
                </button>
                <button
                  onClick={() => {
                    setName(org.name || '');
                    setLegalName(org.legalName || '');
                    setTaxId(org.taxId || '');
                    setCountry(org.country || 'SA');
                    setOrgType(org.type || 'RETAILER');
                  }}
                  style={ghostBtn}
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Store Information */}
          {storeInfoError && (
            <div style={{ marginTop: 20 }}>
              <ErrorBanner message={storeInfoError} onRetry={() => void loadStoreInfo(org?.country || 'SA')} />
            </div>
          )}
          {activeStore && (
            <div style={{ ...card, marginTop: 20 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16,
                }}
              >
                <h2 style={sectionTitle}>Store Information</h2>
                <Link
                  href="/merchant/store"
                  style={{
                    fontSize: 12,
                    color: '#1e6178',
                    textDecoration: 'none',
                    fontWeight: 500,
                  }}
                >
                  Full store settings →
                </Link>
              </div>
              <div style={grid}>
                <label style={label}>
                  Store Name *
                  <input
                    type="text"
                    value={storeDisplayName}
                    onChange={(e) => setStoreDisplayName(e.target.value)}
                    style={input}
                    disabled={!canEditStore}
                    aria-label="Store name"
                  />
                </label>
                <label style={label}>
                  Currency
                  <select
                    value={storeCurrency}
                    onChange={(e) => setStoreCurrency(e.target.value)}
                    style={{ ...input, width: '100%' }}
                    disabled={!canEditStore}
                    aria-label="Currency"
                  >
                    {CURRENCY_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={label}>
                  Country
                  <select
                    value={storeCountry}
                    onChange={(e) => setStoreCountry(e.target.value)}
                    style={{ ...input, width: '100%' }}
                    disabled={!canEditStore}
                    aria-label="Store country"
                  >
                    {COUNTRY_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label} ({item.value})
                      </option>
                    ))}
                  </select>
                </label>
                <label style={label}>
                  Locale
                  <select
                    value={storeLocale}
                    onChange={(e) => setStoreLocale(e.target.value)}
                    style={{ ...input, width: '100%' }}
                    disabled={!canEditStore}
                    aria-label="Locale"
                  >
                    {LOCALES.map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label style={{ ...label, marginTop: 8 }}>
                Description
                <textarea
                  value={storeDescription}
                  onChange={(e) => setStoreDescription(e.target.value)}
                  style={{ ...input, minHeight: 60, resize: 'vertical' }}
                  disabled={!canEditStore}
                  placeholder="Brief description of your store"
                  aria-label="Store description"
                />
              </label>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#5b6b74',
                  marginBottom: 8,
                  marginTop: 12,
                }}
              >
                Store Address
              </div>
              <div style={grid}>
                <label style={label}>
                  Street
                  <input
                    type="text"
                    value={storeStreet}
                    onChange={(e) => setStoreStreet(e.target.value)}
                    style={input}
                    disabled={!canEditStore}
                    placeholder="Street address"
                    aria-label="Street"
                  />
                </label>
                <label style={label}>
                  City
                  <input
                    type="text"
                    value={storeCity}
                    onChange={(e) => setStoreCity(e.target.value)}
                    style={input}
                    disabled={!canEditStore}
                    placeholder="City"
                    aria-label="City"
                  />
                </label>
                <label style={label}>
                  ZIP / Postal Code
                  <input
                    type="text"
                    value={storeZip}
                    onChange={(e) => setStoreZip(e.target.value)}
                    style={input}
                    disabled={!canEditStore}
                    placeholder="ZIP code"
                    aria-label="ZIP code"
                  />
                </label>
              </div>
              <div style={{ ...grid, marginTop: 12 }}>
                <label style={label}>Timezone
                  <input type="text" value={storeTimezone} onChange={(e) => setStoreTimezone(e.target.value)} style={input} disabled={!canEditStore} placeholder="e.g. Asia/Riyadh" aria-label="Store timezone" />
                </label>
                <label style={label}>Region / State
                  <input type="text" value={storeRegion} onChange={(e) => setStoreRegion(e.target.value)} style={input} disabled={!canEditStore} aria-label="Region or state" />
                </label>
                <label style={label}>District
                  <input type="text" value={storeDistrict} onChange={(e) => setStoreDistrict(e.target.value)} style={input} disabled={!canEditStore} aria-label="District" />
                </label>
                <label style={label}>Building
                  <input type="text" value={storeBuilding} onChange={(e) => setStoreBuilding(e.target.value)} style={input} disabled={!canEditStore} aria-label="Building" />
                </label>
                <label style={label}>Address line 2
                  <input type="text" value={storeAddressLine2} onChange={(e) => setStoreAddressLine2(e.target.value)} style={input} disabled={!canEditStore} aria-label="Address line 2" />
                </label>
                <label style={label}>Contact phone
                  <input type="tel" value={storeContactPhone} onChange={(e) => setStoreContactPhone(e.target.value)} style={input} disabled={!canEditStore} aria-label="Store contact phone" />
                </label>
                <label style={label}>Contact email
                  <input type="email" value={storeContactEmail} onChange={(e) => setStoreContactEmail(e.target.value)} style={input} disabled={!canEditStore} aria-label="Store contact email" />
                </label>
                <label style={label}>Website
                  <input type="url" value={storeWebsite} onChange={(e) => setStoreWebsite(e.target.value)} style={input} disabled={!canEditStore} aria-label="Store website" />
                </label>
                <label style={label}>Logo URL
                  <input type="url" value={storeLogoUrl} onChange={(e) => setStoreLogoUrl(e.target.value)} style={input} disabled={!canEditStore} aria-label="Store logo URL" />
                </label>
                <label style={label}>Cover image URL
                  <input type="url" value={storeCoverUrl} onChange={(e) => setStoreCoverUrl(e.target.value)} style={input} disabled={!canEditStore} aria-label="Store cover image URL" />
                </label>
              </div>
              {canEditStore && (
                <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                  <button
                    onClick={handleStoreSave}
                    disabled={storeSaving || !storeDisplayName.trim()}
                    style={primaryBtn}
                  >
                    {storeSaving ? 'Saving…' : 'Save Store Info'}
                  </button>
                  <button
                    onClick={() => activeStore && populateStore(activeStore)}
                    style={ghostBtn}
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Warehouse Summary */}
          <div style={{ ...card, marginTop: 20 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <h2 style={sectionTitle}>Warehouses ({warehousesError ? '—' : warehouses.length})</h2>
              <Link
                href="/merchant/warehouses"
                style={{ fontSize: 12, color: '#1e6178', textDecoration: 'none', fontWeight: 500 }}
              >
                Manage warehouses →
              </Link>
            </div>
            {warehousesError && (
              <ErrorBanner
                message={warehousesError}
                onRetry={() => activeStore && void loadWarehouses(activeStore.id)}
              />
            )}
            {warehousesLoading && warehouses.length === 0 ? (
              <LoadingSpinner />
            ) : warehouses.length === 0 && !warehousesError ? (
              <div
                style={{ textAlign: 'center', padding: '20px 0', color: '#5b6b74', fontSize: 13 }}
              >
                {stores.length === 0 ? (
                  'Create a store before adding warehouses.'
                ) : (
                  <>
                    No warehouses configured.{' '}
                    <Link href="/merchant/warehouses" style={{ color: '#1e6178' }}>
                      Add one
                    </Link>
                  </>
                )}
              </div>
            ) : warehouses.length > 0 ? (
              <div style={tableWrap}>
                <table style={table}>
                  <thead>
                    <tr style={theadRow}>
                      <th style={th}>Name</th>
                      <th style={th}>Manager</th>
                      <th style={th}>Phone</th>
                      <th style={th}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warehouses.map((wh) => {
                      const addr = (wh.address || {}) as Record<string, unknown>;
                      const city = String(addr['city'] ?? '');
                      return (
                        <tr key={wh.id} className="tbl-row" style={tbodyRow}>
                          <td style={{ ...td, fontWeight: 600, color: '#0f3340' }}>
                            {wh.name}
                            {city ? ` — ${city}` : ''}
                          </td>
                          <td style={td}>{wh.managerName || '—'}</td>
                          <td style={{ ...td, color: '#5b6b74', fontSize: 12 }}>
                            {wh.managerPhone || '—'}
                          </td>
                          <td style={td}>
                            <StatusBadge status={wh.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>

          {/* Update Requests (admin approval history) */}
          {(updateRequestsError || updateRequests.length > 0) && (
            <div style={{ ...card, marginTop: 20 }}>
              <h2 style={sectionTitle}>Update Requests</h2>
              {updateRequestsError && (
                <ErrorBanner
                  message={updateRequestsError}
                  onRetry={() => org && void loadUpdateRequests(org.id)}
                />
              )}
              {updateRequests.length > 0 && (
                <div style={tableWrap}>
                  <table style={table}>
                    <thead>
                      <tr style={theadRow}>
                        <th style={th}>Submitted</th>
                        <th style={th}>Proposed Changes</th>
                        <th style={th}>Status</th>
                        <th style={th}>Decision</th>
                      </tr>
                    </thead>
                    <tbody>
                      {updateRequests.map((r) => (
                        <tr key={r.id} className="tbl-row" style={tbodyRow}>
                          <td
                            style={{ ...td, color: '#5b6b74', fontSize: 12, whiteSpace: 'nowrap' }}
                          >
                            {formatDate(r.createdAt)}
                          </td>
                          <td style={{ ...td, fontSize: 12 }}>{summarizePayload(r.payload)}</td>
                          <td style={td}>
                            <span style={updateReqChip(r.status)}>
                              {UPDATE_REQUEST_STATUS_LABELS[r.status] ?? r.status}
                            </span>
                          </td>
                          <td style={{ ...td, fontSize: 12, color: '#5b6b74' }}>
                            {r.decisionNotes ? (
                              <span style={{ fontStyle: 'italic' }}>
                                “{r.decisionNotes}”
                                {r.decidedAt ? ` — ${formatDate(r.decidedAt)}` : ''}
                              </span>
                            ) : r.decidedAt ? (
                              formatDate(r.decidedAt)
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Verification Documents */}
          <div style={{ ...card, marginTop: 20 }}>
            <h2 style={sectionTitle}>Verification Documents</h2>
            {docsError && (
              <div style={{ padding: '12px 0' }}>
                <ErrorBanner
                  message={docsError}
                  onRetry={() => org && void loadDocuments(org.id)}
                />
              </div>
            )}
            {docsLoading && documents.length === 0 ? (
              <LoadingSpinner />
            ) : documents.length === 0 && !docsError ? (
              <div
                style={{ textAlign: 'center', padding: '24px 0', color: '#5b6b74', fontSize: 13 }}
              >
                No documents submitted yet. Documents are uploaded during the registration process.
              </div>
            ) : documents.length > 0 ? (
              <div style={tableWrap}>
                <table style={table}>
                  <thead>
                    <tr style={theadRow}>
                      <th style={th}>Document</th>
                      <th style={th}>Type</th>
                      <th style={th}>Status</th>
                      <th style={th}>Size</th>
                      <th style={th}>Uploaded</th>
                      <th style={th}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((doc) => (
                      <tr key={doc.id} className="tbl-row" style={tbodyRow}>
                        <td style={td}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={docIcon}>
                              {doc.mimeType?.includes('pdf') ? 'PDF' : 'DOC'}
                            </span>
                            <div>
                              <div style={{ fontWeight: 600, color: '#0f3340', fontSize: 13 }}>
                                {doc.fileName}
                              </div>
                              <div style={{ fontSize: 11, color: '#9ca3af' }}>
                                {doc.mimeType || 'unknown'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td style={td}>
                          <span style={chip}>{doc.docType.replace(/_/g, ' ')}</span>
                        </td>
                        <td style={td}>
                          <StatusBadge status={docStatusLabel(doc.verificationStatus)} />
                        </td>
                        <td style={{ ...td, color: '#5b6b74', fontSize: 12 }}>
                          {fmtSize(doc.fileSize)}
                        </td>
                        <td style={{ ...td, color: '#5b6b74', fontSize: 12 }}>
                          {formatDate(doc.createdAt)}
                        </td>
                        <td style={td}>
                          <button
                            onClick={() => handleDownload(doc.id)}
                            disabled={downloadingDoc === doc.id}
                            style={downloadBtn}
                            aria-label={`Download ${doc.fileName}`}
                          >
                            {downloadingDoc === doc.id ? '…' : '↓ Download'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {/* Upload new document */}
            {canEditStore && (
              <div style={{ marginTop: 16, borderTop: '1px solid #eef2f5', paddingTop: 16 }}>
                {!uploadOpen ? (
                  <button onClick={() => setUploadOpen(true)} style={ghostBtn}>
                    + Upload Document
                  </button>
                ) : (
                  <div
                    style={{
                      background: '#f7f9fa',
                      border: '1px solid #b8d4e3',
                      borderRadius: 8,
                      padding: 16,
                    }}
                  >
                    <div
                      style={{ fontSize: 13, fontWeight: 600, color: '#0f3340', marginBottom: 12 }}
                    >
                      Upload New Document
                    </div>
                    <div style={grid}>
                      <label style={label}>
                        Document Type
                        <select
                          value={uploadDocType}
                          onChange={(e) => setUploadDocType(e.target.value)}
                          style={{ ...input, width: '100%' }}
                          aria-label="Document type"
                        >
                          {DOC_TYPES.map((dt) => (
                            <option key={dt.value} value={dt.value}>
                              {dt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label style={label}>
                        File
                        <input
                          ref={fileInputRef}
                          type="file"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            setUploadFile(f);
                          }}
                          style={{ ...input, padding: '6px 10px' }}
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          aria-label="Select file"
                        />
                      </label>
                    </div>
                    {uploadFile && (
                      <div style={{ fontSize: 11, color: '#5b6b74', marginTop: 4 }}>
                        {uploadFile.name} — {fmtSize(uploadFile.size)}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button
                        onClick={handleUploadDocument}
                        disabled={uploading || !uploadFile}
                        style={primaryBtn}
                      >
                        {uploading ? 'Uploading…' : 'Upload'}
                      </button>
                      <button
                        onClick={() => {
                          setUploadOpen(false);
                          setUploadFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        style={ghostBtn}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Members */}
          <div style={{ ...card, marginTop: 20 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <h2 style={{ ...sectionTitle, marginBottom: 0 }}>
                Members ({membersError ? '—' : members.length})
              </h2>
              {canEditOrganization && (
                <button onClick={() => setAddOpen((v) => !v)} style={ghostBtn}>
                  {addOpen ? '✕ Close' : '+ Add Member'}
                </button>
              )}
            </div>

            {addOpen && (
              <div
                style={{
                  background: '#f7f9fa',
                  border: '1px solid #d9e2e6',
                  borderRadius: 8,
                  padding: 16,
                  marginBottom: 16,
                }}
              >
                <p style={{ fontSize: 12, color: '#5b6b74', marginBottom: 12 }}>
                  Search for a user by phone or email (min 3 characters), then assign a role.
                </p>

                {/* User Lookup */}
                {!selectedUser ? (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      <input
                        type="text"
                        placeholder="Phone or email…"
                        value={lookupQuery}
                        onChange={(e) => setLookupQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                        style={{ ...input, flex: 1 }}
                        aria-label="Search users by phone or email"
                      />
                      <button
                        onClick={handleLookup}
                        disabled={lookingUp || lookupQuery.trim().length < 3}
                        style={{
                          ...primaryBtn,
                          whiteSpace: 'nowrap',
                          opacity: lookingUp || lookupQuery.trim().length < 3 ? 0.5 : 1,
                        }}
                      >
                        {lookingUp ? 'Searching…' : 'Search'}
                      </button>
                    </div>
                    {lookupResults.length > 0 && (
                      <div
                        style={{
                          background: '#fff',
                          border: '1px solid #d9e2e6',
                          borderRadius: 6,
                          maxHeight: 200,
                          overflowY: 'auto',
                        }}
                        role="listbox"
                        aria-label="User search results"
                      >
                        {lookupResults.map((user) => (
                          <div
                            key={user.id}
                            onClick={() => handleSelectUser(user)}
                            style={{
                              padding: '10px 12px',
                              cursor: 'pointer',
                              borderBottom: '1px solid #f0f2f4',
                              fontSize: 13,
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = '#f0f7fa')}
                            onMouseLeave={(e) => (e.currentTarget.style.background = '#fff')}
                            role="option"
                            aria-selected={false}
                          >
                            <div style={{ fontWeight: 600, color: '#0f3340' }}>
                              {user.fullName || 'Unknown'}
                            </div>
                            <div style={{ fontSize: 11, color: '#5b6b74' }}>
                              {user.phone || '—'}
                              {user.email ? ` · ${user.email}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {lookupResults.length === 0 && lookupQuery.trim().length >= 3 && !lookingUp && (
                      <p style={{ fontSize: 12, color: '#8a9ba5', margin: '8px 0 0' }}>
                        No users found. Try a different phone or email.
                      </p>
                    )}
                  </div>
                ) : (
                  <div
                    style={{
                      background: '#e8f5e9',
                      border: '1px solid #a5d6a7',
                      borderRadius: 6,
                      padding: '10px 14px',
                      marginBottom: 14,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: '#2e7d32', fontSize: 13 }}>
                        {selectedUser.fullName || 'Unknown'}
                      </div>
                      <div style={{ fontSize: 11, color: '#5b6b74' }}>
                        {selectedUser.phone || '—'}
                        {selectedUser.email ? ` · ${selectedUser.email}` : ''}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedUser(null);
                        setNewUserId('');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#c62828',
                        cursor: 'pointer',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      Change
                    </button>
                  </div>
                )}

                {/* Role Selection */}
                <div style={{ marginBottom: 14 }}>
                  <label
                    style={{ display: 'block', fontSize: 12, color: '#5b6b74', marginBottom: 4 }}
                  >
                    Role *
                  </label>
                  <select
                    value={newRoleId}
                    onChange={(e) => setNewRoleId(e.target.value)}
                    style={{ ...input, fontSize: 13, width: '100%' }}
                    aria-label="Select role"
                    disabled={rolesLoading || !!rolesError}
                  >
                    <option value="">{rolesLoading ? 'Loading roles…' : 'Select a role…'}</option>
                    {roles.map((r) => {
                      const canAssign = r.permissions.every((permission) =>
                        user?.perms?.includes(permission),
                      );
                      return (
                        <option key={r.id} value={r.id} disabled={!canAssign}>
                          {r.name} ({r.key}){canAssign ? '' : ' — insufficient permissions'}
                        </option>
                      );
                    })}
                  </select>
                  {rolesError && (
                    <div style={{ marginTop: 8 }}>
                      <ErrorBanner message={rolesError} onRetry={() => void loadRoles()} />
                    </div>
                  )}
                </div>

                <button
                  onClick={handleAddMember}
                  disabled={addingMember || !newUserId.trim() || !newRoleId.trim()}
                  style={primaryBtn}
                >
                  {addingMember ? 'Adding…' : 'Add Member'}
                </button>
              </div>
            )}

            {membersError && (
              <div style={{ padding: '12px 0' }}>
                <ErrorBanner
                  message={membersError}
                  onRetry={() => org && void loadMembers(org.id)}
                />
              </div>
            )}
            {members.length === 0 && !membersError ? (
              <p style={{ fontSize: 13, color: '#5b6b74', textAlign: 'center', padding: '20px 0' }}>
                No members found.
              </p>
            ) : members.length > 0 ? (
              <div style={tableWrap}>
                <table style={table}>
                  <thead>
                    <tr style={theadRow}>
                      <th style={th}>Member</th>
                      <th style={th}>Phone</th>
                      <th style={th}>Role</th>
                      <th style={th}>Status</th>
                      <th style={th}>Joined</th>
                      {canEditOrganization && <th style={th}>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.userId} className="tbl-row" style={tbodyRow}>
                        <td style={td}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={avatarCircle}>
                              {(m.fullName || '?').charAt(0).toUpperCase()}
                            </div>
                            <span style={{ fontWeight: 600, color: '#0f3340' }}>
                              {m.fullName || 'Unknown'}
                            </span>
                          </div>
                        </td>
                        <td style={{ ...td, color: '#5b6b74' }}>{m.phone || '—'}</td>
                        <td style={td}>
                          <span style={roleChip(m.roleKey)}>{m.roleKey.replace(/_/g, ' ')}</span>
                        </td>
                        <td style={td}>
                          <StatusBadge status={m.status} />
                        </td>
                        <td style={{ ...td, color: '#5b6b74', fontSize: 12 }}>
                          {m.joinedAt ? formatDate(m.joinedAt) : '—'}
                        </td>
                        {canEditOrganization && (
                          <td style={td}>
                            <button
                              onClick={() => setRemoveTarget(m)}
                              style={deleteBtn}
                              aria-label={`Remove ${m.fullName}`}
                            >
                              Remove
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>

          {/* Quick Links */}
          <div style={{ ...card, marginTop: 20 }}>
            <h2 style={sectionTitle}>Quick Links</h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 12,
              }}
            >
              <Link href="/merchant/stores" className="quick-link" style={quickLink}>
                <span style={quickLinkIcon}>🏪</span>
                <div>
                  <div style={{ fontWeight: 600, color: '#0f3340', fontSize: 13 }}>My Stores</div>
                  <div style={{ fontSize: 11, color: '#5b6b74' }}>Manage store settings</div>
                </div>
              </Link>
              <Link href="/merchant/catalog" className="quick-link" style={quickLink}>
                <span style={quickLinkIcon}>📦</span>
                <div>
                  <div style={{ fontWeight: 600, color: '#0f3340', fontSize: 13 }}>
                    Product Catalog
                  </div>
                  <div style={{ fontSize: 11, color: '#5b6b74' }}>Manage products & variants</div>
                </div>
              </Link>
              <Link href="/merchant/orders" className="quick-link" style={quickLink}>
                <span style={quickLinkIcon}>📋</span>
                <div>
                  <div style={{ fontWeight: 600, color: '#0f3340', fontSize: 13 }}>Orders</div>
                  <div style={{ fontSize: 11, color: '#5b6b74' }}>View & manage orders</div>
                </div>
              </Link>
              <Link href="/merchant/pricing" className="quick-link" style={quickLink}>
                <span style={quickLinkIcon}>💲</span>
                <div>
                  <div style={{ fontWeight: 600, color: '#0f3340', fontSize: 13 }}>Pricing</div>
                  <div style={{ fontSize: 11, color: '#5b6b74' }}>Price lists & tiers</div>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Remove Member Confirmation Modal */}
      {removeTarget && (
        <div style={overlay}>
          <div style={dialog}>
            <h3 style={{ fontSize: 16, fontWeight: 600, color: '#0f3340', marginBottom: 8 }}>
              Remove Member
            </h3>
            <p style={{ fontSize: 13, color: '#5b6b74', marginBottom: 20, lineHeight: 1.5 }}>
              Are you sure you want to remove{' '}
              <strong style={{ color: '#0f3340' }}>{removeTarget.fullName || 'this user'}</strong>{' '}
              from the organization? They will lose access immediately. This action cannot be
              undone.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                onClick={() => setRemoveTarget(null)}
                style={ghostBtn}
                disabled={removingMember}
              >
                Cancel
              </button>
              <button onClick={confirmRemoveMember} style={dangerBtn} disabled={removingMember}>
                {removingMember ? 'Removing…' : 'Remove Member'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ReadOnlyField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div style={{ flex: 1, minWidth: 160 }}>
      <div
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: '#5b6b74',
          textTransform: 'uppercase',
          letterSpacing: '0.4px',
          marginBottom: 4,
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: 13, color: '#0f3340', fontFamily: mono ? 'monospace' : undefined }}>
        {value}
      </div>
    </div>
  );
}

function summarizePayload(p: { name?: string; legalName?: string; taxId?: string; country?: string; type?: string }): string {
  const parts: string[] = [];
  if (p.name !== undefined) parts.push(`Name: ${p.name || '—'}`);
  if (p.legalName !== undefined) parts.push(`Legal: ${p.legalName || '—'}`);
  if (p.taxId !== undefined) parts.push(`Tax ID: ${p.taxId || '—'}`);
  if (p.country !== undefined) parts.push(`Country: ${p.country || '—'}`);
  if (p.type !== undefined) parts.push(`Business type: ${p.type || '—'}`);
  return parts.join(' · ') || '—';
}

function updateReqChip(status: string): React.CSSProperties {
  const colors: Record<string, { bg: string; text: string }> = {
    PENDING: { bg: '#fef3c7', text: '#92400e' },
    APPROVED: { bg: '#d1fae5', text: '#065f46' },
    REJECTED: { bg: '#fee2e2', text: '#991b1b' },
  };
  const c = colors[status] || { bg: '#edf2f7', text: '#4a5568' };
  return {
    display: 'inline-block',
    padding: '2px 10px',
    borderRadius: 12,
    fontSize: 11,
    fontWeight: 600,
    background: c.bg,
    color: c.text,
  };
}

// ── Styles ────────────────────────────────────────────────────

const breadcrumb: React.CSSProperties = {
  padding: '16px 0 0',
  fontSize: 13,
  color: '#5b6b74',
  display: 'flex',
  alignItems: 'center',
  gap: 6,
};
const crumbLink: React.CSSProperties = { color: '#5b6b74', textDecoration: 'none' };
const crumbSep: React.CSSProperties = { color: '#d9e2e6' };
const h1: React.CSSProperties = {
  fontSize: 24,
  fontWeight: 700,
  color: '#0f3340',
  marginBottom: 4,
};
const primaryLink: React.CSSProperties = {
  display: 'inline-block',
  padding: '8px 16px',
  fontSize: 13,
  fontWeight: 600,
  background: '#0f3340',
  color: '#fff',
  borderRadius: 6,
  textDecoration: 'none',
};
const card: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #d9e2e6',
  borderRadius: 10,
  padding: 24,
  boxShadow: '0 1px 3px rgba(22,35,43,.04)',
};
const sectionTitle: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 600,
  color: '#0f3340',
  marginBottom: 12,
};
const metricCard: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  padding: '16px 18px',
  boxShadow: '0 1px 3px rgba(22,35,43,.04)',
};
const metricLabel: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  color: '#5b6b74',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
};
const metricValue: React.CSSProperties = {
  fontSize: 28,
  fontWeight: 700,
  color: '#0f3340',
  marginTop: 4,
  lineHeight: 1,
};
const metricHint: React.CSSProperties = { fontSize: 11, color: '#9ca3af', marginTop: 4 };
const grid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
  gap: 12,
  marginBottom: 12,
};
const label: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12,
  fontWeight: 600,
  color: '#5b6b74',
  marginBottom: 8,
};
const input: React.CSSProperties = {
  padding: '8px 12px',
  border: '1px solid #d9e2e6',
  borderRadius: 6,
  fontSize: 13,
  fontWeight: 400,
  color: '#1f2937',
  background: '#fff',
};
const primaryBtn: React.CSSProperties = {
  padding: '8px 16px',
  fontSize: 13,
  fontWeight: 600,
  background: '#0f3340',
  color: '#fff',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
};
const ghostBtn: React.CSSProperties = {
  padding: '6px 14px',
  fontSize: 13,
  fontWeight: 600,
  background: '#fff',
  color: '#5b6b74',
  border: '1px solid #d9e2e6',
  borderRadius: 6,
  cursor: 'pointer',
};
const dangerBtn: React.CSSProperties = {
  padding: '8px 16px',
  fontSize: 13,
  fontWeight: 600,
  background: '#dc2626',
  color: '#fff',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
};
const deleteBtn: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: 11,
  fontWeight: 600,
  background: '#fff',
  color: '#991b1b',
  border: '1px solid #fca5a5',
  borderRadius: 4,
  cursor: 'pointer',
};
const downloadBtn: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: 11,
  fontWeight: 600,
  background: '#e6f0f5',
  color: '#0f3340',
  border: '1px solid #b8d4e3',
  borderRadius: 4,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};
const successBanner: React.CSSProperties = {
  background: '#d1fae5',
  border: '1px solid #6ee7b7',
  color: '#065f46',
  borderRadius: 8,
  padding: '10px 14px',
  marginTop: 16,
  fontSize: 13,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};
const chip: React.CSSProperties = {
  display: 'inline-block',
  padding: '2px 10px',
  borderRadius: 12,
  fontSize: 11,
  fontWeight: 600,
  background: '#edf2f7',
  color: '#4a5568',
};
const readOnlyRow: React.CSSProperties = {
  display: 'flex',
  gap: 24,
  flexWrap: 'wrap',
  padding: '14px 0 0',
  borderTop: '1px solid #eef2f5',
  marginTop: 4,
};
const tableWrap: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: 14,
  overflow: 'hidden',
  boxShadow: '0 1px 3px rgba(22,35,43,.06), 0 4px 14px rgba(22,35,43,.04)',
};
const table: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const theadRow: React.CSSProperties = {
  background: 'linear-gradient(135deg, #0f3340 0%, #1a4a5c 100%)',
};
const tbodyRow: React.CSSProperties = { borderBottom: '1px solid #e2e8f0' };
const th: React.CSSProperties = {
  textAlign: 'left',
  padding: '14px 18px',
  fontWeight: 600,
  color: 'rgba(255,255,255,0.92)',
  fontSize: 11,
  textTransform: 'uppercase',
  letterSpacing: '0.6px',
};
const td: React.CSSProperties = { padding: '14px 18px', color: '#1e2d35', fontSize: 13 };
const overlay: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(15,51,64,0.35)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 200,
  padding: 16,
};
const dialog: React.CSSProperties = {
  background: '#fff',
  borderRadius: 12,
  padding: 24,
  width: '100%',
  maxWidth: 420,
  boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
};
const avatarCircle: React.CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: '50%',
  background: 'linear-gradient(135deg, #0f3340, #1e6178)',
  color: '#fff',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 13,
  fontWeight: 700,
  flexShrink: 0,
};
const docIcon: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 36,
  height: 36,
  borderRadius: 8,
  background: '#edf2f7',
  color: '#0f3340',
  fontSize: 10,
  fontWeight: 700,
  flexShrink: 0,
};

function roleChip(key: string): React.CSSProperties {
  const colors: Record<string, { bg: string; text: string }> = {
    MERCHANT_OWNER: { bg: '#fef3c7', text: '#92400e' },
    MERCHANT_STAFF: { bg: '#dbeafe', text: '#1e40af' },
    ADMIN: { bg: '#ede9fe', text: '#5b21b6' },
    SUPER_ADMIN: { bg: '#fce7f3', text: '#9d174d' },
  };
  const c = colors[key] || { bg: '#edf2f7', text: '#4a5568' };
  return {
    display: 'inline-block',
    padding: '2px 10px',
    borderRadius: 12,
    fontSize: 11,
    fontWeight: 600,
    background: c.bg,
    color: c.text,
  };
}

const quickLink: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '14px 16px',
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  textDecoration: 'none',
  background: '#fff',
};
const quickLinkIcon: React.CSSProperties = { fontSize: 22, flexShrink: 0 };
