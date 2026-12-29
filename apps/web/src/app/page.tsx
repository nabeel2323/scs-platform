'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, normalizeLocale, buyerHomeMessages } from '@scs/i18n';
import Link from 'next/link';
import { AuthCard } from '../components/AuthCard';
import { MerchantRegistrationCard } from '../components/MerchantRegistrationCard';
import { useAuth } from '../components/AuthProvider';
import { isMerchantRole } from '../lib/auth';
import {
  PageHeader, QuickLink,
  IconSearch, IconStore, IconShoppingCart, IconPackage,
  IconBell, IconClipboard, IconHeart,
  colors, typeScale,
} from '@scs/ui-kit';

/* ── Home Page ───────────────────────────────────────────── */

export default function HomePage() {
  const [now, setNow] = useState<Date | null>(null);
  const { user } = useAuth();
  const pathname = usePathname() || '/';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const messages = buyerHomeMessages[locale];
  const isMerchant = isMerchantRole(user?.role);

  useEffect(() => {
    setNow(new Date());
  }, []);

  return (
    <>
      {/* ── Header Banner ─────────────────────────────────── */}
      <PageHeader
        title={messages.pageTitle}
        subtitle={messages.pageSubtitle}
        trailing={now ? (
          <div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)' }}>
              {now.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </div>
            <div style={{ fontSize: typeScale.caption.fontSize, color: 'rgba(255,255,255,0.35)', marginTop: 2 }}>
              {now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        ) : undefined}
      />

      {/* ── Content ───────────────────────────────────────── */}
      <div style={{ padding: '28px 24px 48px', maxWidth: 1080, margin: '0 auto' }}>

        {/* Primary Actions */}
        <SectionTitle>{messages.quickAccess}</SectionTitle>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 32 }}>
          <Link href="/search" style={{ textDecoration: 'none', color: 'inherit' }}><QuickLink icon={<IconSearch size={20} />} title={messages.searchProducts} desc={messages.browseCatalog} /></Link>
          <Link href="/stores" style={{ textDecoration: 'none', color: 'inherit' }}><QuickLink icon={<IconStore size={20} />} title={messages.browseStores} desc={messages.discoverWholesalers} /></Link>
          <Link href="/cart" style={{ textDecoration: 'none', color: 'inherit' }}><QuickLink icon={<IconShoppingCart size={20} />} title={messages.cart} desc={messages.multiSupplierCheckout} /></Link>
          <Link href="/orders" style={{ textDecoration: 'none', color: 'inherit' }}><QuickLink icon={<IconPackage size={20} />} title={messages.myOrders} desc={messages.trackReorder} /></Link>
        </div>

        {/* Secondary Actions */}
        <SectionTitle>{messages.more}</SectionTitle>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
          <Link href="/notifications" style={{ textDecoration: 'none', color: 'inherit' }}><QuickLink icon={<IconBell size={20} />} title={messages.notifications} desc={messages.orderUpdatesAlerts} /></Link>
          {isMerchant && (
            <Link href="/merchant/orders" style={{ textDecoration: 'none', color: 'inherit' }}><QuickLink icon={<IconClipboard size={20} />} title={messages.merchantOrders} desc={messages.manageIncomingOrders} /></Link>
          )}
          <Link href="/reviews" style={{ textDecoration: 'none', color: 'inherit' }}><QuickLink icon={<IconHeart size={20} />} title={messages.reviewsDisputes} desc={messages.rateStoresOrOpenDisputes} /></Link>
          <Link href="/favorites" style={{ textDecoration: 'none', color: 'inherit' }}><QuickLink icon={<IconHeart size={20} />} title={messages.savedSuppliers} desc={messages.favoriteWholesalers} /></Link>
          <MerchantRegistrationCard />
          <AuthCard />
        </div>
      </div>
    </>
  );
}

/* ── Section Title ───────────────────────────────────────── */

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
      <h2 style={{ ...typeScale.h4, color: colors.brand[700], margin: 0 }}>{children}</h2>
      <div style={{ flex: 1, height: 1, background: colors.border }} />
    </div>
  );
}
