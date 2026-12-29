'use client';

/**
 * Analytics Events & Activity Page — admin view of platform event counts
 * and user activity feed.
 *
 * Route: /analytics
 * APIs: GET /v1/analytics/events?from=&to=  GET /v1/analytics/activity?limit=
 */
import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  DEFAULT_LOCALE,
  getAdminAnalyticsMessage,
  normalizeLocale,
  type AdminAnalyticsMessageKey,
} from '@scs/i18n';
import {
  fetchAnalyticsEvents,
  fetchAnalyticsActivity,
  type AnalyticsEventCount,
  type AnalyticsActivityEntry,
} from '../../lib/api';
import { useRequirePerms } from '../../hooks/useRequirePerms';
import { AdminDetailSection, AdminLoadingSkeleton } from '../../components/detail';

function AnalyticsContent() {
  const { hasAccess } = useRequirePerms(['analytics:read']);
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback(
    (key: AdminAnalyticsMessageKey) => getAdminAnalyticsMessage(locale, key),
    [locale],
  );
  const [ready, setReady] = useState(false);
  const [activeView, setActiveView] = useState<'events' | 'activity'>('events');

  // Events state
  const [events, setEvents] = useState<AnalyticsEventCount[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState('');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Activity state
  const [activity, setActivity] = useState<AnalyticsActivityEntry[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [activityLimit, setActivityLimit] = useState(50);
  const eventsRequestVersion = useRef(0);
  const activityRequestVersion = useRef(0);

  useEffect(() => setReady(true), []);

  const loadEvents = useCallback(async () => {
    const requestId = ++eventsRequestVersion.current;
    setEventsLoading(true);
    setEventsError('');
    try {
      const data: AnalyticsEventCount[] = await fetchAnalyticsEvents(fromDate, toDate);
      if (requestId === eventsRequestVersion.current) setEvents(data);
    } catch (err: unknown) {
      if (requestId === eventsRequestVersion.current) {
        setEventsError(err instanceof Error ? err.message : t('eventsLoadFailed'));
      }
    } finally {
      if (requestId === eventsRequestVersion.current) setEventsLoading(false);
    }
  }, [fromDate, toDate, t]);

  const loadActivity = useCallback(async () => {
    const requestId = ++activityRequestVersion.current;
    setActivityLoading(true);
    setActivityError('');
    try {
      const data: AnalyticsActivityEntry[] = await fetchAnalyticsActivity(activityLimit);
      if (requestId === activityRequestVersion.current) setActivity(data);
    } catch (err: unknown) {
      if (requestId === activityRequestVersion.current) {
        setActivityError(err instanceof Error ? err.message : t('activityLoadFailed'));
      }
    } finally {
      if (requestId === activityRequestVersion.current) setActivityLoading(false);
    }
  }, [activityLimit, t]);

  useEffect(() => {
    if (!ready || !hasAccess) return;
    if (activeView === 'events') void loadEvents();
    else void loadActivity();
    return () => {
      eventsRequestVersion.current += 1;
      activityRequestVersion.current += 1;
    };
  }, [ready, hasAccess, activeView, loadEvents, loadActivity]);

  if (!ready) return <AdminLoadingSkeleton kvRows={6} />;
  if (!hasAccess)
    return (
      <div lang={locale} dir={direction} style={{ padding: 32, color: '#991b1b' }}>{t('analyticsAccessDenied')}</div>
    );

  const normalizedEvents = events.map((event) => {
    const count = Number(event.count);
    return { ...event, numericCount: Number.isFinite(count) && count >= 0 ? count : 0 };
  });
  const totalEvents = normalizedEvents.reduce((sum, event) => sum + event.numericCount, 0);
  const maxCount = Math.max(...normalizedEvents.map((event) => event.numericCount), 1);

  return (
    <main lang={locale} dir={direction} style={{ padding: '24px 32px 48px', maxWidth: 1100 }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: '#0f3340', margin: 0 }}>{t('analyticsTitle')}</h1>
        <p style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>
          {t('analyticsSubtitle')}
        </p>
      </div>

      {/* Tab switcher */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: '1px solid #e5e7eb' }}>
        {(['events', 'activity'] as const).map((key) => (
          <button
            key={key}
            onClick={() => setActiveView(key)}
            style={{
              padding: '10px 20px',
              fontSize: 13,
              fontWeight: activeView === key ? 600 : 400,
              color: activeView === key ? '#0f3340' : '#6b7280',
              background: 'none',
              border: 'none',
              borderBottom: `2px solid ${activeView === key ? '#0f3340' : 'transparent'}`,
              marginBottom: -1,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {key === 'events' ? t('eventCounts') : t('activityFeed')}
          </button>
        ))}
      </div>

      {activeView === 'events' && (
        <div>
          {/* Date range controls */}
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginBottom: 20 }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#6b7280',
                  marginBottom: 4,
                }}
              >
                {t('from')}
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                style={{
                  padding: '6px 10px',
                  border: '1px solid #d1d5db',
                  borderRadius: 6,
                  fontSize: 13,
                  fontFamily: 'inherit',
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#6b7280',
                  marginBottom: 4,
                }}
              >
                {t('to')}
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                style={{
                  padding: '6px 10px',
                  border: '1px solid #d1d5db',
                  borderRadius: 6,
                  fontSize: 13,
                  fontFamily: 'inherit',
                }}
              />
            </div>
            <button
              onClick={loadEvents}
              style={{
                padding: '6px 16px',
                fontSize: 13,
                fontWeight: 600,
                background: '#0f3340',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              {t('refresh')}
            </button>
            <span style={{ fontSize: 12, color: '#6b7280', marginLeft: 'auto' }}>
              {new Intl.NumberFormat(locale).format(events.length)} {t('eventTypes')} · {new Intl.NumberFormat(locale).format(totalEvents)} {t('totalEvents')}
            </span>
          </div>

          {eventsLoading && (
            <div style={{ padding: 24, color: '#6b7280', fontSize: 13 }}>{t('loadingEvents')}</div>
          )}
          {eventsError && (
            <div
              role="alert"
              style={{
                padding: 16,
                color: '#991b1b',
                fontSize: 13,
                background: '#fef2f2',
                borderRadius: 6,
              }}
            >
              {eventsError}{' '}
              <button type="button" onClick={() => void loadEvents()}>
                {t('retryEvents')}
              </button>
            </div>
          )}

          {!eventsLoading && !eventsError && events.length === 0 && (
            <div style={{ padding: 24, color: '#6b7280', fontSize: 13, textAlign: 'center' }}>
              {t('noEvents')}
            </div>
          )}

          {events.length > 0 && (
            <AdminDetailSection title={t('eventBreakdown')}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                {[...normalizedEvents]
                  .sort((a, b) => b.numericCount - a.numericCount)
                  .map((ev, idx) => (
                    <div
                      key={ev.eventType}
                      style={{
                        padding: '10px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        background: idx % 2 === 0 ? '#f9fafb' : '#fff',
                        borderBottom: '1px solid #e5e7eb',
                      }}
                    >
                      <span
                        style={{ fontSize: 13, fontWeight: 600, color: '#0f3340', minWidth: 200 }}
                      >
                        {ev.eventType}
                      </span>
                      <div
                        style={{
                          flex: 1,
                          height: 20,
                          background: '#f3f4f6',
                          borderRadius: 4,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            height: '100%',
                            width: `${(ev.numericCount / maxCount) * 100}%`,
                            background: 'linear-gradient(90deg, #0f3340, #1a6b7a)',
                            borderRadius: 4,
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: '#0f3340',
                          minWidth: 60,
                          textAlign: 'right',
                        }}
                      >
                        {ev.numericCount.toLocaleString(locale)}
                      </span>
                    </div>
                  ))}
              </div>
            </AdminDetailSection>
          )}
        </div>
      )}

      {activeView === 'activity' && (
        <div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 20 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#6b7280' }}>{t('limit')}</label>
            <select
              value={activityLimit}
              onChange={(e) => setActivityLimit(Number(e.target.value))}
              style={{
                padding: '6px 10px',
                border: '1px solid #d1d5db',
                borderRadius: 6,
                fontSize: 13,
                fontFamily: 'inherit',
              }}
            >
              {[25, 50, 100, 200].map((n) => (
                <option key={n} value={n}>
                  {n} {t('entries')}
                </option>
              ))}
            </select>
            <button
              onClick={loadActivity}
              style={{
                padding: '6px 16px',
                fontSize: 13,
                fontWeight: 600,
                background: '#0f3340',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              {t('refresh')}
            </button>
          </div>

          {activityLoading && (
            <div style={{ padding: 24, color: '#6b7280', fontSize: 13 }}>{t('loadingActivity')}</div>
          )}
          {activityError && (
            <div
              role="alert"
              style={{
                padding: 16,
                color: '#991b1b',
                fontSize: 13,
                background: '#fef2f2',
                borderRadius: 6,
              }}
            >
              {activityError}{' '}
              <button type="button" onClick={() => void loadActivity()}>
                {t('retryActivity')}
              </button>
            </div>
          )}

          {!activityLoading && !activityError && activity.length === 0 && (
            <div style={{ padding: 24, color: '#6b7280', fontSize: 13, textAlign: 'center' }}>
              {t('noActivity')}
            </div>
          )}

          {activity.length > 0 && (
            <AdminDetailSection title={t('recentActivity')}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                {activity.map((entry, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '10px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      background: idx % 2 === 0 ? '#f9fafb' : '#fff',
                      borderBottom: '1px solid #e5e7eb',
                    }}
                  >
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 700,
                        background: '#e0f2fe',
                        color: '#0369a1',
                      }}
                    >
                      {entry.eventType}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontFamily: 'monospace',
                        color: '#6b7280',
                        minWidth: 100,
                      }}
                    >
                      {entry.userId?.slice(0, 12)}
                      {entry.userId?.length > 12 ? '…' : ''}
                    </span>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: 11, color: '#9ca3af' }}>
                      {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.createdAt))}
                    </span>
                  </div>
                ))}
              </div>
            </AdminDetailSection>
          )}
        </div>
      )}
    </main>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<AdminLoadingSkeleton kvRows={8} />}>
      <AnalyticsContent />
    </Suspense>
  );
}
