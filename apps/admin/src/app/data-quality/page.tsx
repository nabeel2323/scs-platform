'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  DEFAULT_LOCALE,
  getAdminAnalyticsMessage,
  normalizeLocale,
  type AdminAnalyticsMessageKey,
} from '@scs/i18n';
import { fetchDataQualityMetrics, DataQualityMetrics } from '../../lib/api';
import { useRequirePerms } from '../../hooks/useRequirePerms';
import { PageHeader, colors, typeScale, radii, shadows } from '@scs/ui-kit';

// ── Metric card config ───────────────────────────────────────────

interface MetricCard {
  key: keyof Omit<DataQualityMetrics, 'totalProducts'>;
  labelKey: AdminAnalyticsMessageKey;
  descriptionKey: AdminAnalyticsMessageKey;
  severity: 'error' | 'warn' | 'info';
}

const METRIC_CARDS: MetricCard[] = [
  {
    key: 'missingImages',
    labelKey: 'missingImages',
    descriptionKey: 'missingImagesDescription',
    severity: 'error',
  },
  {
    key: 'missingDescription',
    labelKey: 'missingDescription',
    descriptionKey: 'missingDescriptionDescription',
    severity: 'warn',
  },
  {
    key: 'missingCategory',
    labelKey: 'noCategory',
    descriptionKey: 'noCategoryDescription',
    severity: 'warn',
  },
  {
    key: 'missingBrand',
    labelKey: 'noBrand',
    descriptionKey: 'noBrandDescription',
    severity: 'info',
  },
  {
    key: 'orphanedVariants',
    labelKey: 'orphanedVariants',
    descriptionKey: 'orphanedVariantsDescription',
    severity: 'error',
  },
  {
    key: 'incompleteOffers',
    labelKey: 'incompleteOffers',
    descriptionKey: 'incompleteOffersDescription',
    severity: 'error',
  },
];

const severityStyles: Record<
  MetricCard['severity'],
  { bg: string; border: string; text: string; barColor: string }
> = {
  error: { bg: '#fef2f2', border: '#fecaca', text: '#991b1b', barColor: '#ef4444' },
  warn: { bg: '#fffbeb', border: '#fde68a', text: '#92400e', barColor: '#f59e0b' },
  info: { bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af', barColor: '#3b82f6' },
};

// ── Page ─────────────────────────────────────────────────────────

export default function DataQualityPage() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback(
    (key: AdminAnalyticsMessageKey) => getAdminAnalyticsMessage(locale, key),
    [locale],
  );
  const { hasAccess } = useRequirePerms(['catalog:product-types:manage']);
  const [metrics, setMetrics] = useState<DataQualityMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const requestVersion = useRef(0);

  const load = useCallback(async () => {
    if (!hasAccess) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const data = await fetchDataQualityMetrics();
      if (requestId === requestVersion.current) setMetrics(data);
    } catch (e: unknown) {
      if (requestId === requestVersion.current) {
        setError(e instanceof Error ? e.message : t('failedToLoadMetrics'));
      }
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [hasAccess, t]);

  useEffect(() => {
    if (!hasAccess) {
      setLoading(false);
      return;
    }
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [hasAccess, load]);

  if (!hasAccess)
    return (
      <main lang={locale} dir={direction}>
        <div role="alert" style={{ padding: 32, color: colors.err }}>{t('dataQualityAccessDenied')}</div>
      </main>
    );

  const total = metrics?.totalProducts ?? 0;
  const pct = (n: number) =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
      total > 0 ? (n / total) * 100 : 0,
    );

  // Overall health score: 100% minus weighted penalties
  const healthScore = metrics
    ? Math.max(
        0,
        Math.round(
          100 -
            (metrics.missingImages / Math.max(total, 1)) * 30 -
            (metrics.missingDescription / Math.max(total, 1)) * 15 -
            (metrics.missingCategory / Math.max(total, 1)) * 15 -
            (metrics.missingBrand / Math.max(total, 1)) * 10 -
            (metrics.orphanedVariants / Math.max(total, 1)) * 20 -
            (metrics.incompleteOffers / Math.max(total, 1)) * 10,
        ),
      )
    : null;

  const healthColor =
    healthScore !== null
      ? healthScore >= 80
        ? colors.ok
        : healthScore >= 50
          ? colors.warn
          : colors.err
      : colors.muted;

  return (
    <main lang={locale} dir={direction}>
      <PageHeader title={t('dataQualityTitle')} subtitle={t('dataQualitySubtitle')} />
      <div style={{ padding: '20px 24px 48px', maxWidth: 1200, margin: '0 auto' }}>
        {/* Error state */}
        {error && (
          <div
            style={{
              padding: 14,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: radii.md,
              marginBottom: 20,
              color: '#991b1b',
              ...typeScale.bodySm,
            }}
          >
            {error}
            <button
              onClick={() => void load()}
              style={{
                marginLeft: 12,
                background: 'none',
                border: '1px solid #991b1b',
                borderRadius: radii.sm,
                padding: '2px 10px',
                cursor: 'pointer',
                color: '#991b1b',
                fontSize: 12,
              }}
            >
              {t('refresh')}
            </button>
          </div>
        )}

        {/* Health score banner */}
        {metrics && (
          <div
            style={{
              padding: '20px 24px',
              marginBottom: 24,
              background: colors.surface,
              border: `1px solid ${colors.border}`,
              borderRadius: radii.lg,
              display: 'flex',
              alignItems: 'center',
              gap: 24,
              flexWrap: 'wrap',
              boxShadow: shadows.sm,
            }}
          >
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                border: `4px solid ${healthColor}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 24,
                fontWeight: 800,
                color: healthColor,
                flexShrink: 0,
              }}
            >
              {healthScore?.toLocaleString(locale)}
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ ...typeScale.h2, color: colors.ink, marginBottom: 4 }}>
                {t('catalogHealthScore')}
              </div>
              <div style={{ ...typeScale.bodySm, color: colors.muted }}>
                {total.toLocaleString(locale)} {t('activeProductsTracked')}
                {healthScore !== null &&
                  healthScore < 80 &&
                  ` ${t('improveDataQuality')}`}
                {healthScore !== null &&
                  healthScore >= 80 &&
                  ` ${t('qualityGood')}`}
              </div>
            </div>
            <button
              onClick={load}
              disabled={loading}
              style={{
                padding: '8px 18px',
                ...typeScale.button,
                color: '#fff',
                background: colors.brand[700],
                border: 'none',
                borderRadius: radii.sm,
                cursor: loading ? 'wait' : 'pointer',
                opacity: loading ? 0.6 : 1,
              }}
            >
              {loading ? t('loading') : t('refresh')}
            </button>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && !metrics && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            {METRIC_CARDS.map((mc) => (
              <div
                key={mc.key}
                style={{
                  height: 120,
                  background: colors.bgSubtle,
                  borderRadius: radii.md,
                  border: `1px solid ${colors.border}`,
                }}
              />
            ))}
          </div>
        )}

        {/* Metric cards grid */}
        {metrics && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            {METRIC_CARDS.map((mc) => {
              const value = metrics[mc.key];
              const percentage = pct(value);
              const styles = severityStyles[mc.severity];
              const barWidth = total > 0 ? Math.min((value / total) * 100, 100) : 0;
              return (
                <div
                  key={mc.key}
                  style={{
                    padding: '18px 20px',
                    background: styles.bg,
                    border: `1px solid ${styles.border}`,
                    borderRadius: radii.md,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                    }}
                  >
                    <div>
                      <div style={{ ...typeScale.bodySm, fontWeight: 600, color: styles.text }}>
                        {t(mc.labelKey)}
                      </div>
                      <div style={{ ...typeScale.caption, color: colors.muted, marginTop: 2 }}>
                        {t(mc.descriptionKey)}
                      </div>
                    </div>
                    <div
                      style={{ fontSize: 28, fontWeight: 800, color: styles.text, lineHeight: 1 }}
                    >
                      {value.toLocaleString(locale)}
                    </div>
                  </div>
                  {/* Progress bar */}
                  <div
                    style={{
                      height: 6,
                      background: 'rgba(0,0,0,0.06)',
                      borderRadius: 3,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${barWidth}%`,
                        background: styles.barColor,
                        borderRadius: 3,
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                  <div style={{ ...typeScale.caption, color: colors.muted }}>
                    {percentage}{t('percentOf')} {total.toLocaleString(locale)} {t('products')}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Responsive: stack cards on mobile */}
        <style>{`
          @media (max-width: 768px) {
            .dq-grid { grid-template-columns: 1fr !important; }
          }
        `}</style>
      </div>
    </main>
  );
}
