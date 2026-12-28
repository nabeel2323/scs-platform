'use client';

import { useProductStudioMessages } from '../../../../hooks/useProductStudioMessages';

import { useState, useRef, useEffect } from 'react';
import { type StudioState } from '../../../../hooks/useProductStudio';
import { presignMedia } from '../../../../lib/buyer-api';
import { StepCard, Field } from './StepIdentity';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_IMAGES = 20;

interface UploadState {
  id: string;
  file: File;
  progress: number; // 0-100
  status: 'uploading' | 'success' | 'error';
  error?: string;
  fileName: string;
  storageKey?: string;
  uploaded?: boolean;
}

interface StepMediaProps {
  state: StudioState;
  setState: React.Dispatch<React.SetStateAction<StudioState>>;
  /** PHASE 4 P6 — Edit mode for media management. */
  editMode?: boolean;
  productId?: string;
  existingMedia?: Array<{
    id: string;
    url: string;
    displayUrl?: string | null;
    altText: string | null;
    sortOrder: number;
    mediaType: string;
  }>;
  onAddMedia?: (url: string, altText?: string) => Promise<boolean>;
  onUpdateMedia?: (mediaId: string, input: { altText?: string | null; altTextAr?: string | null }) => Promise<boolean>;
  onRemoveMedia?: (mediaId: string) => Promise<boolean>;
  onReorderMedia?: (order: string[]) => Promise<boolean>;
}

export default function StepMedia({
  state,
  setState,
  editMode = false,
  onAddMedia,
  onUpdateMedia,
  onRemoveMedia,
  onReorderMedia,
}: StepMediaProps) {
  const t = useProductStudioMessages();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const nextUploadId = useRef(0);
  const persistedAltText = useRef(new Map<string, string>());

  useEffect(() => {
    for (const item of state.mediaItems) {
      if (item.id && !persistedAltText.current.has(item.id)) {
        persistedAltText.current.set(item.id, item.altText || '');
      }
    }
  }, [state.mediaItems]);

  if (state.useExistingProductId) {
    return (
      <StepCard title={t('Product Media')} subtitle={t('Canonical product media is shared across merchants')}>
        <p style={{ color: '#5b6b74', margin: 0 }}>
          {t('Media belongs to the selected canonical product and is not changed when creating a store-specific offer.')}
        </p>
      </StepCard>
    );
  }

  const addImageUrl = async (url: string) => {
    if (!url.trim() || state.mediaItems.length >= MAX_IMAGES) return;
    if (editMode) {
      await onAddMedia?.(url.trim(), '');
      return;
    }
    setState((prev) => ({
      ...prev,
      mediaItems: [
        ...prev.mediaItems,
        {
          storageKey: '',
          url: url.trim(),
          altText: '',
          isPrimary: prev.mediaItems.length === 0,
        },
      ],
    }));
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    e.target.value = ''; // reset for re-selection

    let available = MAX_IMAGES - state.mediaItems.length - uploads.filter((u) => u.status === 'uploading').length;
    for (const file of files) {
      if (available <= 0) break;

      const id = `media-upload-${++nextUploadId.current}`;
      if (!ALLOWED_MIME.includes(file.type)) {
        setUploads((prev) => [...prev, {
          id, file, progress: 0, status: 'error', fileName: file.name,
          error: `Invalid type: ${file.type}. Use JPG, PNG, or WebP.`,
        }]);
        continue;
      }
      if (file.size < 1 || file.size > MAX_FILE_SIZE) {
        setUploads((prev) => [...prev, {
          id, file, progress: 0, status: 'error', fileName: file.name,
          error: file.size < 1 ? t('The selected file is empty.') : `File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Max 5 MB.`,
        }]);
        continue;
      }

      available -= 1;
      setUploads((prev) => [...prev, {
        id, file, progress: 0, status: 'uploading', fileName: file.name,
      }]);
      await uploadFile(file, id);
    }
  };

  const uploadFile = async (
    file: File,
    uploadId: string,
    previousStorageKey?: string,
    alreadyUploaded = false,
  ) => {
    setUploads((prev) => prev.map((u) => u.id === uploadId
      ? { ...u, status: 'uploading', progress: alreadyUploaded ? 100 : 0, error: undefined }
      : u));

    try {
      if (!state.productId) {
        throw new Error(t('Save the product details before uploading images.'));
      }

      let storageKey = previousStorageKey;
      if (!alreadyUploaded || !storageKey) {
        const signed = await presignMedia(state.productId, {
          fileName: file.name,
          mimeType: file.type,
          fileSize: file.size,
        });
        storageKey = signed.storageKey;

        const xhr = new XMLHttpRequest();
        await new Promise<void>((resolve, reject) => {
          xhr.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
              const progress = Math.round((event.loaded / event.total) * 100);
              setUploads((prev) => prev.map((u) => u.id === uploadId ? { ...u, progress } : u));
            }
          });
          xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) resolve();
            else reject(new Error(`Upload failed (${xhr.status})`));
          });
          xhr.addEventListener('error', () => reject(new Error(t('Upload failed'))));
          xhr.open('PUT', signed.uploadUrl);
          xhr.setRequestHeader('Content-Type', file.type);
          xhr.send(file);
        });

        // Keep the uploaded key so an attach retry does not upload a second object.
        setUploads((prev) => prev.map((u) => u.id === uploadId
          ? { ...u, storageKey, uploaded: true, progress: 100 }
          : u));
      }

      if (editMode) {
        const added = await onAddMedia?.(storageKey, '');
        if (!added) throw new Error(t('The uploaded image could not be attached to this product.'));
      } else {
        const apiUrl = process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001';
        const publicUrl = `${apiUrl}/v1/media/${storageKey}`;
        setState((prev) => ({
          ...prev,
          mediaItems: [
            ...prev.mediaItems,
            {
              storageKey,
              url: publicUrl,
              altText: '',
              isPrimary: prev.mediaItems.length === 0,
            },
          ],
        }));
      }

      setUploads((prev) => prev.map((u) => u.id === uploadId
        ? { ...u, progress: 100, status: 'success', uploaded: true, storageKey }
        : u));
    } catch (err) {
      setUploads((prev) => prev.map((u) => u.id === uploadId
        ? {
            ...u,
            status: 'error' as const,
            error: err instanceof Error ? err.message : t('Upload failed'),
          }
        : u));
    }
  };

  const retryUpload = async (uploadId: string) => {
    const upload = uploads.find((item) => item.id === uploadId);
    if (!upload) return;
    await uploadFile(upload.file, upload.id, upload.storageKey, upload.uploaded === true);
  };

  const removeImage = async (index: number) => {
    const item = state.mediaItems[index];
    setConfirmDelete(null);
    if (editMode) {
      // Never silently remove a persisted row from local state when its API identity is missing.
      if (!item?.id || !onRemoveMedia) return;
      await onRemoveMedia(item.id);
      return;
    }
    setState((prev) => {
      const items = prev.mediaItems.filter((_, j) => j !== index);
      if (items.length > 0) items.forEach((mediaItem, itemIndex) => { mediaItem.isPrimary = itemIndex === 0; });
      return { ...prev, mediaItems: items };
    });
  };

  const setPrimary = async (index: number) => {
    const items = [...state.mediaItems];
    if (index < 0 || index >= items.length) return;
    const [selected] = items.splice(index, 1);
    if (!selected) return;
    items.unshift(selected);
    const updated = items.map((item, itemIndex) => ({ ...item, isPrimary: itemIndex === 0 }));
    if (editMode) {
      const order = updated.map((item) => item.id);
      if (order.some((id) => !id) || !onReorderMedia) return;
      if (!(await onReorderMedia(order as string[]))) return;
    }
    setState((prev) => ({ ...prev, mediaItems: updated }));
  };

  const updateAlt = (index: number, altText: string) => {
    setState((prev) => ({
      ...prev,
      mediaItems: prev.mediaItems.map((item, j) => (j === index ? { ...item, altText } : item)),
    }));
  };

  const persistAlt = async (index: number, altText: string) => {
    const item = state.mediaItems[index];
    if (editMode && item?.id && onUpdateMedia) {
      const previous = persistedAltText.current.get(item.id) ?? '';
      const saved = await onUpdateMedia(item.id, { altText });
      if (saved) {
        persistedAltText.current.set(item.id, altText);
      } else {
        setState((prev) => ({
          ...prev,
          mediaItems: prev.mediaItems.map((mediaItem) => mediaItem.id === item.id
            ? { ...mediaItem, altText: previous }
            : mediaItem),
        }));
      }
    }
  };

  const moveImage = async (from: number, direction: -1 | 1) => {
    const to = from + direction;
    const items = [...state.mediaItems];
    if (to < 0 || to >= items.length) return;
    const tmp = items[from]!;
    items[from] = items[to]!;
    items[to] = tmp;
    const updated = items.map((item, index) => ({ ...item, isPrimary: index === 0 }));
    if (editMode) {
      const order = updated.map((item) => item.id);
      if (order.some((id) => !id) || !onReorderMedia) return;
      if (!(await onReorderMedia(order as string[]))) return;
    }
    setState((prev) => ({ ...prev, mediaItems: updated }));
  };

  return (
    <StepCard
      title={t('Product Media')}
      subtitle={t('Upload images or add URLs. Reorder with arrows. First image is primary.')}
    >
      {/* File upload */}
      <div style={{ marginBottom: 12 }}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={state.mediaItems.length + uploads.filter((u) => u.status === 'uploading').length >= MAX_IMAGES}
          style={{
            padding: '8px 16px',
            fontSize: 13,
            border: '1px solid #0f3340',
            borderRadius: 6,
            cursor: state.mediaItems.length + uploads.filter((u) => u.status === 'uploading').length >= MAX_IMAGES ? 'not-allowed' : 'pointer',
            background: '#0f3340',
            color: '#fff',
            fontWeight: 600,
            opacity: state.mediaItems.length + uploads.filter((u) => u.status === 'uploading').length >= MAX_IMAGES ? 0.5 : 1,
          }}
        >
          {t('Upload Images')}
        </button>
        <span style={{ fontSize: 11, color: '#5b6b74', marginLeft: 8 }}>
          JPG, PNG, WebP — max 5 MB each — {state.mediaItems.length}/{MAX_IMAGES}
        </span>
      </div>

      {/* Upload progress */}
      {uploads.filter((u) => u.status === 'uploading' || u.status === 'error').length > 0 && (
        <div style={{ marginBottom: 12 }}>
          {uploads.map(
            (u, i) =>
              (u.status === 'uploading' || u.status === 'error') && (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 4,
                    fontSize: 12,
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {u.fileName}
                  </span>
                  {u.status === 'uploading' && (
                    <>
                      <div style={{ width: 80, height: 6, background: '#e5ecf0', borderRadius: 3 }}>
                        <div
                          style={{
                            width: `${u.progress}%`,
                            height: '100%',
                            background: '#0f3340',
                            borderRadius: 3,
                            transition: 'width 0.2s',
                          }}
                        />
                      </div>
                      <span>{u.progress}%</span>
                    </>
                  )}
                  {u.status === 'error' && (
                    <>
                      <span style={{ color: '#c0392b' }}>{u.error}</span>
                      <button type="button" onClick={() => void retryUpload(u.id)}
                        style={{ padding: '2px 8px', fontSize: 10, border: '1px solid #d9e2e6', borderRadius: 4, cursor: 'pointer', background: '#fff' }}>
                        Retry
                      </button>
                    </>
                  )}
                </div>
              ),
          )}
        </div>
      )}

      {/* URL input */}
      <Field label={t('Or add image URL')}>
        <input
          placeholder="https://example.com/image.jpg"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              void addImageUrl((e.target as HTMLInputElement).value);
              (e.target as HTMLInputElement).value = '';
            }
          }}
        />
      </Field>

      {/* Image grid */}
      {state.mediaItems.length > 0 && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#16232b', marginBottom: 8 }}>
            {state.mediaItems.length} image(s) added
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: 12,
            }}
          >
            {state.mediaItems.map((item, i) => (
              <div
                key={i}
                style={{
                  border: item.isPrimary ? '2px solid #0f3340' : '1px solid #d9e2e6',
                  borderRadius: 8,
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                <img
                  src={item.url}
                  alt={item.altText || `Image ${i + 1}`}
                  style={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }}
                />
                {item.isPrimary && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 4,
                      left: 4,
                      background: '#0f3340',
                      color: '#fff',
                      fontSize: 10,
                      padding: '2px 6px',
                      borderRadius: 4,
                      fontWeight: 600,
                    }}
                  >
                    Primary
                  </span>
                )}
                {confirmDelete === i ? (
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      background: 'rgba(0,0,0,0.7)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                    }}
                  >
                    <span style={{ color: '#fff', fontSize: 11 }}>Delete?</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        onClick={() => void removeImage(i)}
                        style={{
                          padding: '2px 8px',
                          fontSize: 10,
                          border: 'none',
                          borderRadius: 4,
                          cursor: 'pointer',
                          background: '#c0392b',
                          color: '#fff',
                        }}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        style={{
                          padding: '2px 8px',
                          fontSize: 10,
                          border: 'none',
                          borderRadius: 4,
                          cursor: 'pointer',
                          background: '#5b6b74',
                          color: '#fff',
                        }}
                      >
                        No
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(i)}
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      background: 'rgba(0,0,0,0.5)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 4,
                      cursor: 'pointer',
                      fontSize: 12,
                      padding: '2px 6px',
                    }}
                    aria-label={`Remove image ${i + 1}`}
                  >
                    ×
                  </button>
                )}

                <div
                  style={{ padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: 4 }}
                >
                  <input
                    placeholder={t('Alt text')}
                    value={item.altText}
                    onChange={(e) => updateAlt(i, e.target.value)}
                    onBlur={(e) => void persistAlt(i, e.currentTarget.value)}
                    style={{
                      padding: '4px 6px',
                      fontSize: 11,
                      border: '1px solid #e5ecf0',
                      borderRadius: 4,
                      width: '100%',
                    }}
                  />
                  <div style={{ display: 'flex', gap: 4 }}>
                    {!item.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void setPrimary(i)}
                        style={{
                          flex: 1,
                          padding: '3px 6px',
                          fontSize: 10,
                          border: '1px solid #d9e2e6',
                          borderRadius: 4,
                          cursor: 'pointer',
                          background: '#fff',
                        }}
                      >
                        Set Primary
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void moveImage(i, -1)}
                      aria-label={`Move image ${i + 1} up`}
                      disabled={i === 0}
                      style={{
                        padding: '3px 6px',
                        fontSize: 10,
                        border: '1px solid #d9e2e6',
                        borderRadius: 4,
                        cursor: i === 0 ? 'not-allowed' : 'pointer',
                        opacity: i === 0 ? 0.3 : 1,
                        background: '#fff',
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => void moveImage(i, 1)}
                      aria-label={`Move image ${i + 1} down`}
                      disabled={i === state.mediaItems.length - 1}
                      style={{
                        padding: '3px 6px',
                        fontSize: 10,
                        border: '1px solid #d9e2e6',
                        borderRadius: 4,
                        cursor: i === state.mediaItems.length - 1 ? 'not-allowed' : 'pointer',
                        opacity: i === state.mediaItems.length - 1 ? 0.3 : 1,
                        background: '#fff',
                      }}
                    >
                      ↓
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {state.mediaItems.length === 0 &&
        uploads.filter((u) => u.status === 'uploading').length === 0 && (
          <div
            style={{
              padding: 24,
              textAlign: 'center',
              border: '2px dashed #d9e2e6',
              borderRadius: 8,
              color: '#5b6b74',
            }}
          >
            <div style={{ fontSize: 24, marginBottom: 8 }}>🖼</div>
            <div style={{ fontSize: 13 }}>No images yet. Upload files or add image URLs above.</div>
          </div>
        )}
    </StepCard>
  );
}
