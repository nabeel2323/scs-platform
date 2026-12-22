import {
  pgTable,
  uuid,
  varchar,
  char,
  text,
  integer,
  bigint,
  boolean,
  jsonb,
  timestamp,
  numeric,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { stores } from '../merchant/merchant.schema';
import { users } from '../identity/identity.schema';
import { organizations } from '../identity/identity.schema';
import { shipments } from '../orders/shipment.schema';

/**
 * Shipping & Delivery schema (migration 0041, enhanced by 0042, 0043)
 *
 * Tables for M7.2:
 * - shippingMethods: per-store shipping options with CRUD fields (0042)
 * - deliveryZones: geographic zones for shipping availability
 * - deliveryZoneMethods: zone↔method mapping with optional fee override
 * - shipmentLabels: label storage references per shipment (multi-label since 0043)
 * - deliveryProofs: 1:1 proof-of-delivery (photo + signature) per shipment
 * - driverProfiles: driver eligibility metadata
 * - driverStoreAssignments: relational driver↔store assignment
 * - carrierWebhookEvents: inbound carrier webhook dedup log
 *
 * M7.2.3-A carrier integration (0043):
 * - carrierCredentials: encrypted per-org carrier API credentials
 * - carrierConfigurations: org/store-level carrier configuration
 * - shippingMethods: added shippingProviderKey, carrierServiceCode
 * - shipmentLabels: added isVoid, providerKey, labelType; dropped 1:1 constraint
 * - carrierWebhookEvents: added signatureValid, rawBody, processedAt, processingError
 */

// ── Shipping Methods ────────────────────────────────────────────────────────

export const shippingMethods = pgTable('shipping_methods', {
  id: uuid('id').primaryKey(),
  storeId: uuid('store_id')
    .notNull()
    .references(() => stores.id),
  key: varchar('key', { length: 60 }),
  name: varchar('name', { length: 80 }).notNull(),
  description: text('description'),
  fulfillmentMethod: varchar('fulfillment_method', { length: 24 }).notNull(),
  carrierType: varchar('carrier_type', { length: 24 }).notNull().default('MERCHANT'),
  type: varchar('type', { length: 24 }).notNull().default('STANDARD'),
  estimatedDaysMin: integer('estimated_days_min'),
  estimatedDaysMax: integer('estimated_days_max'),
  baseFeeMinor: bigint('base_fee_minor', { mode: 'number' }).notNull().default(0),
  minOrderMinor: bigint('min_order_minor', { mode: 'number' }),
  freeAboveMinor: bigint('free_above_minor', { mode: 'number' }),
  currency: char('currency', { length: 3 }).notNull().default('SAR'),
  isActive: boolean('is_active').notNull().default(true),
  // M7.2.3-A provider binding (0043)
  shippingProviderKey: varchar('shipping_provider_key', { length: 40 }),
  carrierServiceCode: varchar('carrier_service_code', { length: 40 }),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── Delivery Zones ──────────────────────────────────────────────────────────

export const deliveryZones = pgTable('delivery_zones', {
  id: uuid('id').primaryKey(),
  storeId: uuid('store_id')
    .notNull()
    .references(() => stores.id),
  name: varchar('name', { length: 120 }).notNull(),
  type: varchar('type', { length: 24 }).notNull().default('CITY'),
  city: varchar('city', { length: 120 }),
  region: varchar('region', { length: 120 }),
  postalCode: varchar('postal_code', { length: 20 }),
  country: char('country', { length: 2 }).notNull().default('SA'),
  isActive: boolean('is_active').notNull().default(true),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── Delivery Zone ↔ Shipping Method ─────────────────────────────────────────

export const deliveryZoneMethods = pgTable(
  'delivery_zone_methods',
  {
    zoneId: uuid('zone_id')
      .notNull()
      .references(() => deliveryZones.id),
    shippingMethodId: uuid('shipping_method_id')
      .notNull()
      .references(() => shippingMethods.id),
    overrideFeeMinor: bigint('override_fee_minor', { mode: 'number' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    pk: { primaryKey: true, columns: [table.zoneId, table.shippingMethodId] } as any,
  }),
);

// ── Shipment Labels ─────────────────────────────────────────────────────────

export const shipmentLabels = pgTable('shipment_labels', {
  id: uuid('id').primaryKey(),
  shipmentId: uuid('shipment_id')
    .notNull()
    .references(() => shipments.id),
  labelNumber: varchar('label_number', { length: 120 }),
  storageKey: varchar('storage_key', { length: 500 }).notNull(),
  mimeType: varchar('mime_type', { length: 80 }).notNull().default('application/pdf'),
  sizeBytes: integer('size_bytes'),
  trackingUrl: varchar('tracking_url', { length: 500 }),
  // M7.2.3-A multi-label support (0043)
  isVoid: boolean('is_void').notNull().default(false),
  providerKey: varchar('provider_key', { length: 40 }),
  labelType: varchar('label_type', { length: 24 }).notNull().default('SHIPPING'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── Durable carrier-label object cleanup obligations ────────────────────────
// Records an uploaded label object whose metadata insert could not be committed.
// Cleanup is delayed and fenced against live/replayed outbox work by the worker.
export const carrierLabelCleanupIntents = pgTable(
  'carrier_label_cleanup_intents',
  {
    id: uuid('id').primaryKey(),
    eventId: uuid('event_id').notNull(),
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => shipments.id, { onDelete: 'restrict' }),
    storageBucket: varchar('storage_bucket', { length: 120 }).notNull(),
    storageKey: varchar('storage_key', { length: 500 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('PENDING'),
    attemptCount: integer('attempt_count').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    leaseOwner: varchar('lease_owner', { length: 120 }),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    lastErrorCode: varchar('last_error_code', { length: 80 }),
    cleanedAt: timestamp('cleaned_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    eventUnique: uniqueIndex('uq_carrier_label_cleanup_event').on(table.eventId),
    dueIndex: index('idx_carrier_label_cleanup_due').on(
      table.status,
      table.nextAttemptAt,
      table.leaseExpiresAt,
      table.createdAt,
    ),
  }),
);

// ── Delivery Proofs ─────────────────────────────────────────────────────────

export const deliveryProofs = pgTable('delivery_proofs', {
  id: uuid('id').primaryKey(),
  shipmentId: uuid('shipment_id')
    .notNull()
    .references(() => shipments.id),
  photoUrl: varchar('photo_url', { length: 500 }),
  signatureUrl: varchar('signature_url', { length: 500 }),
  receiverName: varchar('receiver_name', { length: 120 }),
  notes: text('notes'),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }).notNull().defaultNow(),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── Driver Profiles ─────────────────────────────────────────────────────────

export const driverProfiles = pgTable('driver_profiles', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id),
  orgId: uuid('org_id')
    .notNull()
    .references(() => organizations.id),
  vehicleType: varchar('vehicle_type', { length: 40 }),
  licenseNumber: varchar('license_number', { length: 80 }),
  isActive: boolean('is_active').notNull().default(true),
  maxDeliveryRadiusKm: integer('max_delivery_radius_km'),
  rating: numeric('rating', { precision: 3, scale: 2 }).default('0.00'),
  totalDeliveries: integer('total_deliveries').notNull().default(0),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── Driver ↔ Store Assignments (relational) ─────────────────────────────────

export const driverStoreAssignments = pgTable(
  'driver_store_assignments',
  {
    driverProfileId: uuid('driver_profile_id')
      .notNull()
      .references(() => driverProfiles.id),
    storeId: uuid('store_id')
      .notNull()
      .references(() => stores.id),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    pk: { primaryKey: true, columns: [table.driverProfileId, table.storeId] } as any,
  }),
);

// ── Carrier Webhook Events (inbound dedup) ──────────────────────────────────

export const carrierWebhookEvents = pgTable(
  'carrier_webhook_events',
  {
    id: uuid('id').primaryKey(),
    providerKey: varchar('provider_key', { length: 40 }).notNull(),
    // Nullable only for legacy rows; all newly ingested events bind the exact
    // credential that verified the HMAC signature.
    credentialId: uuid('credential_id').references(() => carrierCredentials.id, {
      onDelete: 'restrict',
    }),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    externalDeliveryId: varchar('external_delivery_id', { length: 200 }).notNull(),
    shipmentId: uuid('shipment_id').references(() => shipments.id),
    payload: jsonb('payload').notNull().default({}),
    processed: boolean('processed').notNull().default(false),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    // M7.2.3-A webhook security metadata (0043)
    signatureValid: boolean('signature_valid'),
    rawBody: text('raw_body'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    processingError: text('processing_error'),
  },
  (table) => ({
    credentialExternalUnique: uniqueIndex('uq_carrier_webhook_dedup_credential')
      .on(table.credentialId, table.externalDeliveryId)
      .where(sql`${table.credentialId} IS NOT NULL`),
  }),
);

// ── Carrier Credentials (M7.2.3-A, 0043) ────────────────────────────────────
// Encrypted per-org carrier API credentials.  Plaintext secrets are NEVER
// returned through API responses.  Only SUPER_ADMIN/ADMIN may manage these.

export const carrierCredentials = pgTable('carrier_credentials', {
  id: uuid('id').primaryKey(),
  orgId: uuid('org_id')
    .notNull()
    .references(() => organizations.id),
  providerKey: varchar('provider_key', { length: 40 }).notNull(),
  environment: varchar('environment', { length: 16 }).notNull().default('sandbox'),
  label: varchar('label', { length: 120 }).notNull(),
  credentialsEncrypted: text('credentials_encrypted').notNull(), // hex-encoded AES-256-GCM ciphertext
  endpointUrl: varchar('endpoint_url', { length: 500 }),
  webhookSecretEncrypted: text('webhook_secret_encrypted'), // hex-encoded AES-256-GCM ciphertext
  // M7.2.3-B.1: Webhook tenant routing token (0044)
  webhookToken: varchar('webhook_token', { length: 64 }),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── Carrier Configurations (M7.2.3-A, 0043) ─────────────────────────────────
// Org-wide or store-specific carrier configuration.
// storeId = NULL → org-wide default; storeId = X → store-specific override.

export const carrierConfigurations = pgTable('carrier_configurations', {
  id: uuid('id').primaryKey(),
  orgId: uuid('org_id')
    .notNull()
    .references(() => organizations.id),
  credentialId: uuid('credential_id')
    .notNull()
    .references(() => carrierCredentials.id),
  storeId: uuid('store_id').references(() => stores.id),
  providerKey: varchar('provider_key', { length: 40 }).notNull(),
  defaultServiceCode: varchar('default_service_code', { length: 40 }),
  defaultPackageType: varchar('default_package_type', { length: 40 }),
  pickupAddress: jsonb('pickup_address'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
