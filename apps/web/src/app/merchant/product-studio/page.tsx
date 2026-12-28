'use client';

import { useProductStudioMessages } from '../../../hooks/useProductStudioMessages';

import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useProductStudio, STEPS, type Step } from '../../../hooks/useProductStudio';
import { ProductTypeSummary, fetchProductTypes } from '../../../lib/buyer-api';
import { PageHeader } from '@scs/ui-kit';
import ProgressIndicator from './components/ProgressIndicator';
import StepIdentity from './steps/StepIdentity';
import StepSpecifications from './steps/StepSpecifications';
import StepVariants from './steps/StepVariants';
import StepOffer from './steps/StepOffer';
import StepMedia from './steps/StepMedia';
import StepReview from './steps/StepReview';
import { continueProductStudioStep } from '../../../lib/product-studio-flow';
import { useAuth } from '../../../components/AuthProvider';

export default function ProductStudioPage() {
  const t = useProductStudioMessages();
  const router = useRouter();
  const { user } = useAuth();
  const canWriteOffers = !!user?.perms?.includes('catalog:offers:write');
  const studio = useProductStudio();
  const {
    step,
    setStep,
    stepIndex,
    state,
    setState,
    stores,
    categories,
    brands,
    error,
    setError,
    saving,
    isDirty,
    success,
    goNext,
    goPrev,
    handleSaveProduct,
    completeness,
    canonicalMatches,
    canonicalSearchResults,
    searchCanonical,
    searchCanonicalFreeText,
    existingVariants,
    loadExistingVariants,
  } = studio;
  const [productTypes, setProductTypes] = useState<ProductTypeSummary[]>([]);
  const [productTypesLoading, setProductTypesLoading] = useState(true);
  const [productTypesError, setProductTypesError] = useState('');

  const handleStepClick = (targetStep: Step) => {
    const targetIndex = STEPS.findIndex((item) => item.key === targetStep);
    if (saving) return;
    if (targetIndex <= stepIndex) {
      setStep(targetStep);
      return;
    }
    // Allow only the next sequential step. The Offer -> Media transition
    // must use the same persistence gate as the Next button.
    if (targetIndex !== stepIndex + 1) return;
    void continueProductStudioStep({
      step,
      saving,
      isDirty,
      productId: state.productId,
      title: state.title,
      storeId: state.storeId,
      requiresOffer: canWriteOffers,
      offerPriceMinor: state.basePriceMinor,
      saveProduct: handleSaveProduct,
      setError,
      goNext: () => setStep(targetStep),
    });
  };

  // Load published product types on entry and refresh when the merchant
  // returns to this tab after an administrator publishes new taxonomy.
  useEffect(() => {
    let active = true;
    let requestVersion = 0;

    const loadPublishedProductTypes = async () => {
      const currentRequest = ++requestVersion;
      setProductTypesLoading(true);
      setProductTypesError('');
      try {
        const types = await fetchProductTypes({ status: 'PUBLISHED' });
        if (active && currentRequest === requestVersion) setProductTypes(types);
      } catch (err: unknown) {
        if (active && currentRequest === requestVersion) {
          setProductTypesError(
            err instanceof Error ? err.message : t('Unable to load published product types.'),
          );
        }
      } finally {
        if (active && currentRequest === requestVersion) setProductTypesLoading(false);
      }
    };

    void loadPublishedProductTypes();
    window.addEventListener('focus', loadPublishedProductTypes);
    return () => {
      active = false;
      requestVersion += 1;
      window.removeEventListener('focus', loadPublishedProductTypes);
    };
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: '#f7f9fa' }}>
      <PageHeader
        title={t('Product Studio')}
        subtitle={t('Create a product with specifications, variants, and offers')}
        actions={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>
              {t('Step {current} of {total}').replace('{current}', String(stepIndex + 1)).replace('{total}', String(STEPS.length))}
            </span>
          </div>
        }
      />

      {/* Progress Indicator */}
      <ProgressIndicator
        currentStep={step}
        onStepClick={handleStepClick}
        stepIndex={stepIndex}
        disabled={saving}
      />

      {/* Step Content */}
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 16px' }}>
        {error && (
          <div
            style={{
              padding: 12,
              background: '#fbeeec',
              color: '#991b1b',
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
              padding: 12,
              background: '#eaf5ef',
              color: '#1b7a4b',
              borderRadius: 6,
              marginBottom: 16,
            }}
          >
            {success}
          </div>
        )}

        {/* Step 1: Identity */}
        {step === 'identity' && (
          <StepIdentity
            state={state}
            setState={setState}
            stores={stores}
            categories={categories}
            brands={brands}
            productTypes={productTypes}
            productTypesLoading={productTypesLoading}
            productTypesError={productTypesError}
            canonicalMatches={canonicalMatches}
            onSearchCanonical={searchCanonical}
            canonicalSearchResults={canonicalSearchResults}
            onSearchCanonicalFreeText={searchCanonicalFreeText}
          />
        )}

        {/* Step 2: Specifications */}
        {step === 'specifications' && <StepSpecifications state={state} setState={setState} />}

        {/* Step 3: Variants */}
        {step === 'variants' && (
          <StepVariants
            state={state}
            setState={setState}
            existingVariants={existingVariants}
            onLoadExistingVariants={loadExistingVariants}
          />
        )}

        {/* Step 4: Offer */}
        {step === 'offer' && (
          <StepOffer
            state={state}
            setState={setState}
            existingVariants={existingVariants}
            stores={stores}
            canWriteOffers={canWriteOffers}
          />
        )}

        {/* Step 5: Media */}
        {step === 'media' && <StepMedia state={state} setState={setState} />}

        {/* Step 6: Review */}
        {step === 'review' && (
          <StepReview
            state={state}
            stores={stores}
            categories={categories}
            brands={brands}
            completenessScore={completeness()}
          />
        )}

        {/* Navigation */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24, gap: 12 }}>
          <button
            type="button"
            onClick={goPrev}
            disabled={stepIndex === 0 || saving}
            style={{
              padding: '10px 20px',
              borderRadius: 6,
              border: '1px solid #d9e2e6',
              cursor: stepIndex === 0 || saving ? 'not-allowed' : 'pointer',
              opacity: stepIndex === 0 || saving ? 0.5 : 1,
              background: '#fff',
            }}
          >
            {t('Previous')}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {step === 'review' ? (
              <button
                type="button"
                onClick={async () => {
                  const pid = await handleSaveProduct({ includeOffer: canWriteOffers, offerUnavailable: !canWriteOffers });
                  if (pid) router.push('/merchant/catalog');
                }}
                disabled={saving}
                style={{
                  padding: '10px 24px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  background: '#22c55e',
                  color: '#fff',
                  fontWeight: 600,
                }}
              >
                {saving ? t('Saving…') : t('Save Product')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  continueProductStudioStep({
                    step,
                    saving,
                    isDirty,
                    productId: state.productId,
                    title: state.title,
                    storeId: state.storeId,
                    requiresOffer: canWriteOffers,
                    offerPriceMinor: state.basePriceMinor,
                    saveProduct: handleSaveProduct,
                    setError,
                    goNext,
                  })
                }
                disabled={saving}
                style={{
                  padding: '10px 20px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: saving ? 'wait' : 'pointer',
                  opacity: saving ? 0.65 : 1,
                  background: '#0f3340',
                  color: '#fff',
                  fontWeight: 600,
                }}
              >
                {saving ? t('Saving…') : t('Next')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
