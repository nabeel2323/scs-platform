'use client';

import { useProductStudioMessages } from '../../../../hooks/useProductStudioMessages';

import { useEffect, useState } from 'react';
import { type StudioState } from '../../../../hooks/useProductStudio';
import { isValidOfferPriceMinor, parseMajorUnitPriceToMinor } from '../../../../lib/product-studio-flow';
import { StepCard, Field } from './StepIdentity';
import { ProductVariant } from '../../../../lib/buyer-api';
import { CURRENCY_OPTIONS } from '../../../../lib/reference-data';
import { fetchWarehouses, type Warehouse } from '../../../../lib/api';

interface StepOfferProps {
  state: StudioState;
  setState: React.Dispatch<React.SetStateAction<StudioState>>;
  existingVariants?: ProductVariant[];
  stores?: Array<{ id: string; displayName: string; currency?: string }>;
  canWriteOffers?: boolean;
}

export default function StepOffer({
  state,
  setState,
  existingVariants = [],
  stores = [],
  canWriteOffers = true,
}: StepOfferProps) {
  const t = useProductStudioMessages();
  const [priceInput, setPriceInput] = useState(() =>
    state.basePriceMinor > 0 ? (state.basePriceMinor / 100).toFixed(2) : '',
  );
  const selectedVariant = existingVariants.find(
    (variant) => variant.id === state.selectedExistingVariantId,
  );
  const storeCurrency = stores.find((store) => store.id === state.storeId)?.currency;
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehousesLoading, setWarehousesLoading] = useState(false);
  const [warehouseError, setWarehouseError] = useState('');

  useEffect(() => {
    if (!canWriteOffers || !state.storeId) {
      setWarehouses([]);
      setWarehousesLoading(false);
      setWarehouseError('');
      return;
    }

    let active = true;
    setWarehousesLoading(true);
    setWarehouseError('');
    fetchWarehouses(state.storeId)
      .then((rows) => {
        if (active) setWarehouses(rows);
      })
      .catch((error) => {
        if (active) {
          setWarehouseError(
            error instanceof Error ? error.message : t('Unable to load this store’s warehouses.'),
          );
          setWarehouses([]);
        }
      })
      .finally(() => {
        if (active) setWarehousesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [state.storeId, canWriteOffers]);

  const activeWarehouses = warehouses.filter((warehouse) => warehouse.status === 'ACTIVE');
  if (!canWriteOffers) {
    return (
      <StepCard title={t('Merchant Offer')} subtitle={t('Offer creation is a separate permission from product management')}>
        <p role="status" style={{ margin: 0, padding: 12, borderRadius: 6, background: '#fef3c7', color: '#78350f', fontSize: 13 }}>
          Your account can create and manage products, but it does not have <strong>catalog:offers:write</strong>. You can save the product without an offer; ask an administrator to grant offer-write access when you need to publish pricing.
        </p>
      </StepCard>
    );
  }

  const selectedWarehouseUnavailable =
    Boolean(state.warehouseId) &&
    !activeWarehouses.some((warehouse) => warehouse.id === state.warehouseId);

  return (
    <StepCard
      title={t('Merchant Offer')}
      subtitle={t('Set your pricing, minimum order, and fulfillment details')}
    >
      <div
        style={{
          padding: 12,
          background: '#e0f2fe',
          borderRadius: 6,
          fontSize: 13,
          color: '#16232b',
        }}
      >
        <strong>Note:</strong> Product specs describe WHAT you&apos;re selling. Offer info describes
        HOW YOU SELL IT — price, MOQ, lead time.
      </div>

      {selectedVariant && (
        <div
          style={{
            padding: 10,
            background: '#fefce8',
            borderRadius: 6,
            fontSize: 12,
            color: '#713f12',
            border: '1px solid #fde68a',
          }}
        >
          Offer attached to variant:{' '}
          <strong style={{ fontFamily: 'monospace' }}>{selectedVariant.sku}</strong> —{' '}
          {selectedVariant.title || t('Untitled')}
        </div>
      )}
      {state.useExistingProductId && !selectedVariant && (
        <div
          style={{
            padding: 10,
            background: '#fefce8',
            borderRadius: 6,
            fontSize: 12,
            color: '#713f12',
            border: '1px solid #fde68a',
          }}
        >
          Offer at product level (no specific variant selected).
        </div>
      )}

      {storeCurrency && storeCurrency !== state.currency && (
        <div
          style={{
            padding: 10,
            background: '#fef2f2',
            borderRadius: 6,
            fontSize: 12,
            color: '#991b1b',
            border: '1px solid #fecaca',
          }}
        >
          Your store currency is <strong>{storeCurrency}</strong>, but you&apos;re pricing in{' '}
          <strong>{state.currency}</strong>. Make sure this is intentional.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <Field label={t('Currency')}>
          <select
            value={state.currency}
            onChange={(event) => setState((prev) => ({ ...prev, currency: event.target.value }))}
          >
            {CURRENCY_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Base Price (major units) *')}>
          <input
            type="number"
            min={0.01}
            step={0.01}
            required
            aria-invalid={!isValidOfferPriceMinor(state.basePriceMinor)}
            value={priceInput}
            onChange={(event) => {
              const nextValue = event.target.value;
              setPriceInput(nextValue);
              const minorUnits = parseMajorUnitPriceToMinor(nextValue);
              setState((prev) => ({
                ...prev,
                basePriceMinor: minorUnits ?? Number.NaN,
              }));
            }}
          />
          <span style={{ fontSize: 11, color: '#5b6b74' }}>
            Enter a normal price such as 999.00 {state.currency}. The platform stores it as 99900 minor units.
          </span>
          {!isValidOfferPriceMinor(state.basePriceMinor) && (
            <span role="alert" style={{ fontSize: 12, color: '#b91c1c' }}>
              Enter a positive price with up to two decimal places before continuing.
            </span>
          )}
        </Field>
        <Field label={t('Minimum Order Qty')}>
          <input
            type="number"
            min={1}
            step={1}
            required
            value={state.moq}
            onChange={(event) => setState((prev) => ({ ...prev, moq: Number(event.target.value) }))}
          />
        </Field>
        <Field label={t('Lead Time (days)')}>
          <input
            type="number"
            min={0}
            step={1}
            value={state.leadTimeDays}
            onChange={(event) =>
              setState((prev) => ({ ...prev, leadTimeDays: Number(event.target.value) }))
            }
          />
          <span style={{ fontSize: 11, color: '#5b6b74' }}>
            Estimated days from order to delivery.
          </span>
        </Field>
      </div>

      <Field label={t('Fulfillment Warehouse (optional)')}>
        <select
          value={state.warehouseId}
          disabled={!state.storeId || warehousesLoading || Boolean(warehouseError)}
          onChange={(event) => setState((prev) => ({ ...prev, warehouseId: event.target.value }))}
        >
          <option value="">
            {!state.storeId
              ? t('Select a store first')
              : warehousesLoading
                ? t('Loading warehouses…')
                : t('No warehouse selected')}
          </option>
          {selectedWarehouseUnavailable && (
            <option value={state.warehouseId} disabled>
              Previously selected warehouse is unavailable — choose another
            </option>
          )}
          {activeWarehouses.map((warehouse) => (
            <option key={warehouse.id} value={warehouse.id}>
              {warehouse.name}
            </option>
          ))}
        </select>
        <span style={{ fontSize: 11, color: '#5b6b74' }}>
          Choose an active warehouse belonging to the selected store. Leave blank if this offer is
          not tied to a specific warehouse.
        </span>
        {warehouseError && (
          <span role="alert" style={{ fontSize: 12, color: '#b91c1c' }}>
            {warehouseError}
          </span>
        )}
        {selectedWarehouseUnavailable && !warehouseError && (
          <span role="status" style={{ fontSize: 12, color: '#92400e' }}>
            The previously selected warehouse is no longer active. Select an active warehouse or
            clear the selection.
          </span>
        )}
      </Field>

      {isValidOfferPriceMinor(state.basePriceMinor) && (
        <div
          style={{
            padding: 12,
            background: '#f0fdf4',
            borderRadius: 8,
            border: '1px solid #bbf7d0',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: '#166534', marginBottom: 4 }}>
            Price Preview
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#166534' }}>
            {(state.basePriceMinor / 100).toFixed(2)} {state.currency}
          </div>
          <div style={{ fontSize: 11, color: '#5b6b74', marginTop: 4 }}>
            MOQ: {state.moq} unit(s) · Lead time: {state.leadTimeDays} day(s)
            {selectedVariant && <> · Variant: {selectedVariant.sku}</>}
          </div>
        </div>
      )}
    </StepCard>
  );
}
