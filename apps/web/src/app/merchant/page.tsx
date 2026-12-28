'use client';

import { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, normalizeLocale, merchantDashboardMessages } from '@scs/i18n';
import Link from 'next/link';
import { fetchProfile, fetchMyStores, Store, UserProfile } from '../../lib/api';
import { pickStore, rememberStoreId } from '../../lib/merchant-store';
import { LoadingSpinner, StatusBadge, formatMinor } from '../../components/Shared';
import { useMerchantRealtime } from '../../lib/useMerchantRealtime';
import { useAuth } from '../../components/AuthProvider';
import type { NewOrderEvent } from '../../lib/realtime';
import { PageHeader, Card, colors, typeScale, radii, shadows, transitions } from '@scs/ui-kit';

const CARDS = [
  {
    href: '/merchant/store',
    titleKey: 'storeProfile',
    descKey: 'storeProfileDescription',
    icon: '🏬',
    permission: 'merchant:stores:read',
  },
  {
    href: '/merchant/warehouses',
    titleKey: 'warehouses',
    descKey: 'warehousesDescription',
    icon: '📦',
    permission: 'merchant:stores:read',
  },
  {
    href: '/merchant/catalog',
    titleKey: 'catalog',
    descKey: 'catalogDescription',
    icon: '📦',
    permission: 'catalog:products:read',
  },
  {
    href: '/merchant/orders',
    titleKey: 'orders',
    descKey: 'ordersDescription',
    icon: '🧾',
    permission: 'merchant:orders:read',
  },
  {
    href: '/merchant/settlements',
    titleKey: 'settlements',
    descKey: 'settlementsDescription',
    icon: '💳',
    permission: 'merchant:orders:read',
  },
  {
    href: '/merchant/customers',
    titleKey: 'customers',
    descKey: 'customersDescription',
    icon: '👥',
    permission: 'merchant:orders:read',
  },
  {
    href: '/merchant/inventory',
    titleKey: 'inventory',
    descKey: 'inventoryDescription',
    icon: '📊',
    permission: 'merchant:inventory:read',
  },
  {
    href: '/merchant/pricing',
    titleKey: 'pricing',
    descKey: 'pricingDescription',
    icon: '🏷️',
    permission: 'merchant:pricing:read',
  },
  {
    href: '/merchant/import',
    titleKey: 'import',
    descKey: 'importDescription',
    icon: '⬆️',
    permission: 'merchant:products:write',
  },
  {
    href: '/merchant/requests',
    titleKey: 'catalogRequests',
    descKey: 'catalogRequestsDescription',
    icon: '📋',
    permission: 'catalog:offers:write',
  },
  {
    href: '/merchant/organization',
    titleKey: 'organization',
    descKey: 'organizationDescription',
    icon: '🏢',
    permission: 'merchant:stores:read',
  },
] as const;

export default function MerchantDashboardPage() {
  const pathname = usePathname() || '/';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const messages = merchantDashboardMessages[locale];
  const { user } = useAuth();
  const activeOrgId = user?.activeOrgId ?? null;
  const loadRequestRef = useRef(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const permissions = user?.perms ?? profile?.perms ?? [];
  const visibleCards = CARDS.filter((card) => permissions.includes(card.permission));
  const [stores, setStores] = useState<Store[]>([]);
  const [activeId, setActiveId] = useState('');
  const [loading, setLoading] = useState(true);
  const [newOrderAlert, setNewOrderAlert] = useState<NewOrderEvent | null>(null);

  useEffect(() => {
    const requestId = ++loadRequestRef.current;
    setLoading(true);
    setProfile(null);
    setStores([]);
    setActiveId('');
    setNewOrderAlert(null);

    (async () => {
      try {
        const [p, s] = await Promise.all([
          fetchProfile(),
          fetchMyStores().catch(() => [] as Store[]),
        ]);
        if (requestId !== loadRequestRef.current) return;
        setProfile(p);
        const scopedStores = activeOrgId ? s.filter((store) => store.orgId === activeOrgId) : s;
        setStores(scopedStores);
        setActiveId(pickStore(scopedStores, activeOrgId)?.id || '');
      } catch {
        // Keep the dashboard empty for the new organization rather than
        // retaining the previous organization's profile or store snapshot.
        if (requestId === loadRequestRef.current) {
          setProfile(null);
          setStores([]);
        }
      } finally {
        if (requestId === loadRequestRef.current) setLoading(false);
      }
    })();

    return () => {
      if (requestId === loadRequestRef.current) loadRequestRef.current += 1;
    };
  }, [activeOrgId]);

  // Gap 2: surface incoming orders in real time. The shared hook joins each of
  // this merchant's store rooms and fires whenever a `new_order` broadcast lands
  // for any of them, so the dashboard announces it without a manual refresh.
  useMerchantRealtime((evt) => setNewOrderAlert(evt));

  // A2-1: selecting a store persists the preference, so every merchant tool
  // (orders, catalog, inventory, pricing, store profile) opens on the same one.
  const handleSelectStore = (sid: string) => {
    rememberStoreId(sid);
    setActiveId(sid);
  };

  if (loading) return <LoadingSpinner />;

  const hasOrg = !!profile?.activeOrgId || (profile?.organizations?.length ?? 0) > 0;
  const org =
    profile?.organizations?.find((o) => o.id === profile?.activeOrgId) ||
    profile?.organizations?.[0];
  const store = stores.find((s) => s.id === activeId) || pickStore(stores, activeOrgId);

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      {/* Header Banner */}
      <PageHeader
        title={messages.dashboardTitle}
        subtitle={`${org ? org.name : messages.yourBusiness}${store ? ` · ${store.displayName}` : ''}`}
      />
      <div style={{ padding: '20px 24px 48px' }}>
        {/* New order alert (Gap 2) — dismissible, links straight to the order. */}
        {newOrderAlert && permissions.includes('merchant:orders:read') && (
          <div
            style={{
              background: colors.brand[50],
              border: `1px solid ${colors.brand[500]}`,
              borderRadius: radii.md,
              padding: '12px 16px',
              marginBottom: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span style={{ fontSize: 18 }}>🔔</span>
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: typeScale.body.fontSize,
                  fontWeight: 600,
                  lineHeight: typeScale.body.lineHeight,
                  color: colors.brand[700],
                }}
              >
                {messages.newOrderReceived}
              </div>
              <div style={{ ...typeScale.bodySm, color: colors.brand[500], marginTop: 2 }}>
                {newOrderAlert.itemCount} {messages.items}
                {newOrderAlert.totalMinor > 0
                  ? ` · ${formatMinor(newOrderAlert.totalMinor, stores.find((s) => s.id === newOrderAlert.storeId)?.currency)}`
                  : ''}{' '}
                —{' '}
                <Link
                  href={`/merchant/orders/${newOrderAlert.orderId}`}
                  style={{ color: colors.brand[700], fontWeight: 600, textDecoration: 'underline' }}
                >
                  {messages.viewOrder}
                </Link>
              </div>
            </div>
            <button
              onClick={() => setNewOrderAlert(null)}
              aria-label={messages.dismissNewOrderAlert}
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: 16,
                color: colors.muted,
                padding: '2px 6px',
                lineHeight: 1,
              }}
            >
              ×
            </button>
          </div>
        )}

        {/* Deactivation warning (G16) — mirrors the organization page banner */}
        {org && org.isActive === false && (
          <div
            style={{
              background: colors.errBg,
              border: `1px solid ${colors.err}`,
              borderRadius: radii.md,
              padding: '12px 16px',
              marginBottom: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span style={{ fontSize: 18 }}>⚠</span>
            <div>
              <div
                style={{
                  fontSize: typeScale.body.fontSize,
                  fontWeight: 600,
                  lineHeight: typeScale.body.lineHeight,
                  color: colors.err,
                }}
              >
                {messages.organizationDeactivated}
              </div>
              <div style={{ ...typeScale.bodySm, color: colors.err, marginTop: 2 }}>
                {messages.organizationDeactivatedDescription}
              </div>
            </div>
          </div>
        )}

        {!hasOrg ? (
          <Card style={ctaCard}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🏢</div>
            <h2 style={{ ...typeScale.h2, color: colors.brand[700], marginBottom: 8 }}>
              {messages.registerYourBusiness}
            </h2>
            <p style={{ ...typeScale.body, color: colors.muted, marginBottom: 16, maxWidth: 420 }}>
              {messages.registerDescription}
            </p>
            <Link href="/merchant/register" style={primaryLink}>
              {messages.getStarted}
            </Link>
          </Card>
        ) : !store ? (
          <Card style={ctaCard}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🏬</div>
            <h2 style={{ ...typeScale.h2, color: colors.brand[700], marginBottom: 8 }}>
              {messages.onboardYourStore}
            </h2>
            <p style={{ ...typeScale.body, color: colors.muted, marginBottom: 16, maxWidth: 420 }}>
              {messages.onboardDescriptionBefore} <strong>{org?.name}</strong> {messages.onboardDescriptionAfter}
            </p>
            <Link href="/merchant/onboard" style={primaryLink}>
              {messages.onboardAStore}
            </Link>
          </Card>
        ) : (
          <>
            {stores.length > 1 && (
              <Card style={{ marginBottom: 20, padding: 16 }}>
                <div
                  style={{
                    ...typeScale.bodySm,
                    fontWeight: 600,
                    color: colors.muted,
                    marginBottom: 10,
                  }}
                >
                  {messages.yourStores} ({stores.length}) — {messages.toolsUseSelectedStore}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {stores.map((s) => {
                    const active = s.id === store?.id;
                    return (
                      <button
                        key={s.id}
                        onClick={() => handleSelectStore(s.id)}
                        aria-pressed={active}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 12px',
                          ...typeScale.bodySm,
                          cursor: 'pointer',
                          background: active ? colors.brand[50] : colors.surface,
                          color: colors.brand[700],
                          border: `1px solid ${active ? colors.brand[700] : colors.border}`,
                          borderRadius: radii.md,
                          fontWeight: active ? 600 : 400,
                          transition: `background ${transitions.fast}`,
                        }}
                      >
                        {s.displayName}
                        <StatusBadge status={s.verificationStatus} />
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
              <span style={{ ...typeScale.body, fontWeight: 600, color: colors.brand[700] }}>
                {store.displayName}
              </span>
              <StatusBadge status={store.verificationStatus} />
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: 16,
              }}
            >
              {visibleCards.map((c) => (
                <Link key={c.href} href={c.href} style={card}>
                  <div style={{ fontSize: 28, marginBottom: 10 }}>{c.icon}</div>
                  <div style={{ ...typeScale.h4, color: colors.brand[700], marginBottom: 4 }}>
                    {messages.cards[c.titleKey]}
                  </div>
                  <div style={{ ...typeScale.bodySm, color: colors.muted, lineHeight: 1.4 }}>
                    {messages.cards[c.descKey]}
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const ctaCard: React.CSSProperties = {
  background: colors.surface,
  border: `1px solid ${colors.border}`,
  borderRadius: radii.lg,
  padding: 32,
  textAlign: 'center',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
};

const primaryLink: React.CSSProperties = {
  display: 'inline-block',
  padding: '10px 20px',
  ...typeScale.button,
  background: colors.brand[700],
  color: '#fff',
  borderRadius: radii.md,
  textDecoration: 'none',
};

const card: React.CSSProperties = {
  background: colors.surface,
  border: `1px solid ${colors.border}`,
  borderRadius: radii.lg,
  padding: 20,
  textDecoration: 'none',
  transition: `box-shadow ${transitions.fast}`,
};
