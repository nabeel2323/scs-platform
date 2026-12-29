'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, formatDate, formatNumber, normalizeLocale, getAdminManagementEntityTitle, getAdminManagementFieldLabel, getAdminManagementMessage, getAdminManagementOptionLabel } from '@scs/i18n';
import { AdminRecord, PaginatedResult } from '../lib/api';
import {
  fieldLabel,
  FilterDefinition,
  managementTables,
  ManagementEntity,
} from '../lib/management-tables';
import { useRequirePerms, AccessDenied } from '../hooks/useRequirePerms';
import { useAdminResource, useAdminTableQuery } from '../hooks/useAdminTable';
import { SkeletonTable } from '@scs/ui-kit';
import TablePagination from './TablePagination';
import DetailDialog from './DetailDialog';
import ProductDetails, { ProductModerationActions } from './ProductDetails';
import { ErrorNotice, PreviewImage, RecordFields, textValue } from './RecordFields';
import {
  CategoryEditor,
  BrandEditor,
  DisputeActions,
  useAdminMutation,
  UserMemberships,
  UserStatusActions,
  userDetailKeys,
  OfferGovernanceActions,
} from './EntityActions';
import styles from './management.module.css';

/** Entities that have dedicated detail pages — clicking View navigates instead of opening a modal. */
const DETAIL_PAGE_ROUTES: Partial<Record<ManagementEntity, (id: string) => string>> = {
  products: (id: string) => `/products/${id}`,
  offers: (id: string) => `/offers/${id}`,
  categories: (id: string) => `/categories/${id}`,
  brands: (id: string) => `/brands/${id}`,
  merchants: (id: string) => `/merchants/${id}`,
  orders: (id: string) => `/orders/${id}`,
  users: (id: string) => `/users/${id}`,
  disputes: (id: string) => `/disputes/${id}`,
};

export default function ManagementPage({ entity }: { entity: ManagementEntity }) {
  return (
    <Suspense
      fallback={
        <div style={{ padding: 32 }}>
          <SkeletonTable rows={6} cols={5} />
        </div>
      }
    >
      <ManagementTable entity={entity} />
    </Suspense>
  );
}

export function rowClickOpensDetail(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    !target.closest('button,a,input,select,textarea,label,[role="button"]') &&
    !window.getSelection()?.toString()
  );
}

function Cell({ row, field, locale }: { row: AdminRecord; field: string; locale: 'ar' | 'en' }) {
  const value = row[field];
  if (field === 'totalMinor')
    return (
      <>
        {formatNumber(Number(value), locale)} {getAdminManagementMessage(locale, 'minorUnits')} ·{' '}
        {textValue(row['currency'] || getAdminManagementMessage(locale, 'unknownCurrency'))}
      </>
    );
  if (['status', 'condition', 'verificationStatus', 'fulfillmentMethod'].includes(field) && typeof value === 'string')
    return <>{getAdminManagementOptionLabel(locale, value)}</>;
  if (field.endsWith('At') && typeof value === 'string')
    return <time dateTime={value}>{formatDate(value, locale)}</time>;
  return (
    <>
      <span dir={field.endsWith('Ar') ? 'rtl' : 'auto'}>{textValue(value, locale)}</span>
      {field === 'storeName' && (
        <>
          <small className={styles['muted']}>{textValue(row['storeSlug'] || row['storeId'], locale)}</small>
          {row['orgName'] ? (
            <small className={styles['muted']}>{textValue(row['orgName'], locale)}</small>
          ) : null}
        </>
      )}
      {field === 'title' && <small className={styles['muted']}>{row.id}</small>}
    </>
  );
}
function VerificationLink({ entity, row, locale }: { entity: ManagementEntity; row: AdminRecord; locale: 'ar' | 'en' }) {
  const { hasAccess } = useRequirePerms(['admin:merchants:read']);
  const { hasAccess: canReview } = useRequirePerms(['merchant:verification:review']);
  if (!hasAccess || !['merchants', 'verification'].includes(entity)) return null;
  return (
    <Link
      href={
        entity === 'verification'
          ? `/verification/${row.id}`
          : row['verificationRequestId']
            ? `/verification/${row['verificationRequestId']}`
            : `/verification?storeId=${row.id}`
      }
    >
      {canReview ? getAdminManagementMessage(locale, 'reviewOrView') : getAdminManagementMessage(locale, 'view')}
    </Link>
  );
}

function ManagementTable({ entity }: { entity: ManagementEntity }) {
  const pathname = usePathname();
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const config = managementTables[entity];
  const { hasAccess, missingPerms } = useRequirePerms([config.permission]);
  const { hasAccess: canCreateProduct } = useRequirePerms(['catalog:products:write']);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const state = useAdminTableQuery(config);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(state.query))
    if (value !== undefined && value !== '') params.set(key, String(value));
  const queryKey = params.toString();
  const list = useAdminResource<PaginatedResult<AdminRecord>>(
    `admin/${config.endpoint}?${queryKey}`,
    ready && hasAccess,
  );
  const rows = useMemo(() => list.data?.data || [], [list.data]);
  const { page, limit, change } = state;
  const total = list.data?.total ?? 0;
  const [selected, setSelected] = useState<AdminRecord | null>(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const deletion = useAdminMutation(() => {
    setSelected(null);
    list.reload();
  });
  useEffect(() => {
    setSelected(null);
    setSelectedId(null);
    setEditing(false);
    setCreating(false);
  }, [queryKey]);
  useEffect(() => {
    if (!list.data || list.loading) return;
    const lastPage = Math.max(0, Math.ceil(list.data.total / limit) - 1);
    if (page > lastPage) change({ page: String(lastPage) }, false);
    if (selectedId && !rows.some((row) => row.id === selectedId)) setSelectedId(null);
  }, [list.data, list.loading, page, limit, change, selectedId, rows]);
  useEffect(() => {
    if (entity !== 'products' || !hasAccess || list.loading) return;
    function shortcut(event: KeyboardEvent) {
      if (
        selected ||
        creating ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.defaultPrevented
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest('input,select,textarea,button,a,[contenteditable=true],dialog')
      )
        return;
      if (event.key === '/') {
        event.preventDefault();
        searchInput.current?.focus();
        return;
      }
      const index = rows.findIndex((row) => row.id === selectedId);
      if (event.key === 'j' || event.key === 'k') {
        event.preventDefault();
        const next =
          rows[Math.max(0, Math.min(rows.length - 1, index + (event.key === 'j' ? 1 : -1)))];
        if (next) setSelectedId(next.id);
      }
      if ((event.key === 'a' || event.key === 'x') && index >= 0) {
        event.preventDefault();
        root.current
          ?.querySelector<HTMLButtonElement>(
            `tr[data-row-id="${rows[index]!.id}"] button[data-moderation="${event.key === 'a' ? 'APPROVED' : 'REJECTED'}"]`,
          )
          ?.click();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [entity, hasAccess, list.loading, rows, selectedId, selected, creating]);
  if (!ready) return <p>{getAdminManagementMessage(locale, 'loadingTable')}</p>;
  if (!hasAccess)
    return <AccessDenied requiredPerms={[config.permission]} missingPerms={missingPerms} />;
  const sortKeys = ['id', ...config.sorts, ...config.dates];
  const filterFields: FilterDefinition[] = [
    ...config.filters,
    { key: 'dateField', label: getAdminManagementMessage(locale, 'dateField'), options: config.dates },
    { key: 'from', label: getAdminManagementMessage(locale, 'from'), type: 'date' },
    { key: 'to', label: getAdminManagementMessage(locale, 'to'), type: 'date' },
  ];
  const open = (row: AdminRecord, edit = false) => {
    setSelectedId(row.id);
    setSelected(row);
    setEditing(edit);
  };
  const remove = (row: AdminRecord) => {
    const confirmation = entity === 'brands'
      ? getAdminManagementMessage(locale, 'deleteBrandConfirm')
      : getAdminManagementMessage(locale, 'deleteCategoryConfirm');
    if (window.confirm(confirmation)) deletion.run(`${entity}/${row.id}`, 'DELETE');
  };
  const sort = (field: string) =>
    state.change({
      sortBy: field,
      sortDir: state.sortBy === field && state.sortDir === 'asc' ? 'desc' : 'asc',
    });
  return (
    <div ref={root} className={styles['shell']} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <header className={styles['header']}>
        <h1>{getAdminManagementEntityTitle(locale, entity)}</h1>
        <p>{getAdminManagementMessage(locale, 'recordsSummary', { count: formatNumber(total, locale) })}</p>
      </header>
      <div className={styles['content']}>
        <div className={styles['toolbar']}>
          <label>
            {getAdminManagementMessage(locale, 'search')}
            <input
              ref={searchInput}
              value={state.search}
              maxLength={200}
              onChange={(e) => state.setSearch(e.target.value)}
              placeholder={getAdminManagementMessage(locale, 'searchPlaceholder')}
            />
          </label>
          <label>
            {getAdminManagementMessage(locale, 'sortBy')}
            <select value={state.sortBy} onChange={(e) => state.change({ sortBy: e.target.value })}>
              {sortKeys.map((key) => (
                <option
                  key={key}
                  value={key}
                  disabled={
                    entity === 'orders' && key === 'totalMinor' && !state.applied['currency']
                  }
                >
                  {getAdminManagementFieldLabel(locale, key, fieldLabel(key))}
                </option>
              ))}
            </select>
          </label>
          <label>
            {getAdminManagementMessage(locale, 'direction')}
            <select
              value={state.sortDir}
              onChange={(e) => state.change({ sortDir: e.target.value })}
            >
              <option value="asc">{getAdminManagementMessage(locale, 'ascending')}</option>
              <option value="desc">{getAdminManagementMessage(locale, 'descending')}</option>
            </select>
          </label>
          <button type="button" onClick={list.reload}>
            {getAdminManagementMessage(locale, 'refresh')}
          </button>
          {entity === 'categories' && (
            <button type="button" onClick={() => setCreating(true)}>
              {getAdminManagementMessage(locale, 'addCategory')}
            </button>
          )}
          {entity === 'brands' && (
            <button type="button" onClick={() => setCreating(true)}>
              {getAdminManagementMessage(locale, 'addBrand')}
            </button>
          )}
          {entity === 'products' && canCreateProduct && (
            <Link
              href="/products/new"
              style={{
                padding: '6px 14px',
                fontSize: 13,
                fontWeight: 600,
                background: '#1e6178',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                textDecoration: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              {getAdminManagementMessage(locale, 'createProduct')}
            </Link>
          )}
        </div>
        <details className={styles['filters']}>
          <summary>{getAdminManagementMessage(locale, 'advancedFilters')}</summary>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              state.apply();
            }}
          >
            <div className={styles['toolbar']}>
              {filterFields.map((filter) => (
                <label key={filter.key}>
                  {getAdminManagementFieldLabel(locale, filter.key, filter.label)}
                  {filter.options ? (
                    <select
                      value={state.draft[filter.key] || ''}
                      onChange={(e) =>
                        state.setDraft({ ...state.draft, [filter.key]: e.target.value })
                      }
                    >
                      <option value="">
                        {filter.key === 'dateField' ? getAdminManagementFieldLabel(locale, config.dates[0]!, fieldLabel(config.dates[0]!)) : getAdminManagementMessage(locale, 'all')}
                      </option>
                      {filter.options.map((option) => (
                        <option key={option} value={option}>
                          {option === 'true'
                            ? getAdminManagementMessage(locale, 'yes')
                            : option === 'false'
                              ? getAdminManagementMessage(locale, 'no')
                              : getAdminManagementOptionLabel(locale, option)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={filter.type || 'text'}
                      min={filter.type === 'number' ? 0 : undefined}
                      step={filter.type === 'number' ? 1 : undefined}
                      value={state.draft[filter.key] || ''}
                      onChange={(e) =>
                        state.setDraft({ ...state.draft, [filter.key]: e.target.value })
                      }
                    />
                  )}
                </label>
              ))}
            </div>
            {entity === 'orders' && (
              <p>
                {getAdminManagementMessage(locale, 'amountFiltersHelp')}
              </p>
            )}
            <div className={styles['actions']}>
              <button>{getAdminManagementMessage(locale, 'applyFilters')}</button>
              <button type="button" onClick={state.reset}>
                {getAdminManagementMessage(locale, 'resetAll')}
              </button>
            </div>
          </form>
        </details>
        <p className={styles['muted']}>
          {getAdminManagementMessage(locale, 'rowHint')}{' '}
          {entity === 'products' && getAdminManagementMessage(locale, 'productShortcuts')}
        </p>
        <ErrorNotice message={list.error} retry={list.reload} />
        <ErrorNotice message={deletion.error} />
        {list.loading ? (
          <SkeletonTable rows={6} cols={config.columns.length} />
        ) : (
          !list.error && (
            <div className={styles['tableWrap']}>
              <table>
                <caption style={{ textAlign: 'start', padding: 12 }}>
                  {getAdminManagementMessage(locale, 'tableCaption', { title: getAdminManagementEntityTitle(locale, entity), count: formatNumber(total, locale) })}
                </caption>
                <thead>
                  <tr>
                    {config.columns.map((field) => (
                      <th
                        key={field}
                        scope="col"
                        aria-sort={
                          state.sortBy === field
                            ? state.sortDir === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : undefined
                        }
                      >
                        {sortKeys.includes(field) ? (
                          <button
                            type="button"
                            onClick={() => sort(field)}
                            disabled={
                              entity === 'orders' &&
                              field === 'totalMinor' &&
                              !state.applied['currency']
                            }
                          >
                            {getAdminManagementFieldLabel(locale, field, fieldLabel(field))}{' '}
                            {state.sortBy === field ? (state.sortDir === 'asc' ? '↑' : '↓') : '↕'}
                          </button>
                        ) : (
                          getAdminManagementFieldLabel(locale, field, fieldLabel(field))
                        )}
                      </th>
                    ))}
                    <th scope="col">{getAdminManagementMessage(locale, 'actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      data-row-id={row.id}
                      data-selected={selectedId === row.id}
                      onClick={(event) => {
                        if (rowClickOpensDetail(event.target)) {
                          if (DETAIL_PAGE_ROUTES[entity]) {
                            window.location.href = DETAIL_PAGE_ROUTES[entity]!(row.id);
                          } else {
                            event.currentTarget
                              .querySelector<HTMLButtonElement>('[data-view]')
                              ?.focus();
                            open(row);
                          }
                        }
                      }}
                    >
                      {config.columns.map((field) => (
                        <td key={field}>
                          <Cell row={row} field={field} locale={locale} />
                        </td>
                      ))}
                      <td>
                        <div className={styles['actions']}>
                          {DETAIL_PAGE_ROUTES[entity] ? (
                            <Link
                              href={DETAIL_PAGE_ROUTES[entity]!(row.id)}
                              className={styles['viewLink']}
                              aria-label={`${getAdminManagementMessage(locale, 'view')} ${row['title'] || row['fullName'] || row['displayName'] || row['name'] || row.id}`}
                            >
                              {getAdminManagementMessage(locale, 'view')}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              data-view
                              onClick={() => open(row)}
                              aria-label={`${getAdminManagementMessage(locale, 'view')} ${row['title'] || row['fullName'] || row['displayName'] || row['name'] || row.id}`}
                            >
                              {getAdminManagementMessage(locale, 'view')}
                            </button>
                          )}
                          {entity === 'products' && (
                            <ProductModerationActions
                              id={row.id}
                              status={String(row['status'])}
                              updatedAt={row['updatedAt'] as string | undefined}
                              onDone={list.reload}
                            />
                          )}
                          {entity === 'offers' && (
                            <OfferGovernanceActions record={row} onDone={list.reload} />
                          )}
                          {entity === 'users' && (
                            <UserStatusActions record={row} onDone={list.reload} />
                          )}
                          <VerificationLink entity={entity} row={row} locale={locale} />
                          {entity === 'categories' && (
                            <>
                              <button type="button" onClick={() => open(row, true)}>
                                {getAdminManagementMessage(locale, 'edit')}
                              </button>
                              <button
                                type="button"
                                disabled={deletion.busy}
                                onClick={() => remove(row)}
                              >
                                {getAdminManagementMessage(locale, 'delete')}
                              </button>
                            </>
                          )}
                          {entity === 'brands' && (
                            <>
                              <button type="button" onClick={() => open(row, true)}>
                                {getAdminManagementMessage(locale, 'edit')}
                              </button>
                              <button
                                type="button"
                                disabled={deletion.busy}
                                onClick={() => remove(row)}
                              >
                                {getAdminManagementMessage(locale, 'deactivate')}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr>
                      <td colSpan={config.columns.length + 1}>{getAdminManagementMessage(locale, 'noMatchingRecords')}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )
        )}
        <TablePagination
          page={state.page}
          total={total}
          limit={state.limit}
          onPageChange={(page) => state.change({ page: String(page) }, false)}
          onLimitChange={(limit) => state.change({ limit: String(limit) })}
          locale={locale}
        />
        {selected && (
          <DetailDialog
            title={`${getAdminManagementMessage(locale, editing ? 'editTitle' : 'details')} — ${textValue(selected['title'] || selected['name'] || selected['fullName'] || selected['displayName'] || selected.id)}`}
            onClose={() => setSelected(null)}
          >
            {entity === 'products' ? (
              <ProductDetails
                key={selected.id}
                id={selected.id}
                returnTo={state.returnTo}
                onChanged={list.reload}
              />
            ) : editing && (entity === 'categories' || entity === 'brands') ? (
              entity === 'categories' ? (
                <CategoryEditor
                  key={selected.id}
                  record={selected}
                  onCancel={() => setEditing(false)}
                  onDone={() => {
                    setSelected(null);
                    list.reload();
                  }}
                />
              ) : (
                <BrandEditor
                  key={selected.id}
                  record={selected}
                  onCancel={() => setEditing(false)}
                  onDone={() => {
                    setSelected(null);
                    list.reload();
                  }}
                />
              )
            ) : (
              <EntityDetails
                key={selected.id}
                entity={entity}
                row={selected}
                locale={locale}
                onChanged={list.reload}
                onEdit={() => setEditing(true)}
              />
            )}
          </DetailDialog>
        )}
        {creating && (
          <DetailDialog
            title={getAdminManagementMessage(locale, entity === 'brands' ? 'newBrand' : 'newCategory')}
            onClose={() => setCreating(false)}
          >
            {entity === 'brands' ? (
              <BrandEditor
                onCancel={() => setCreating(false)}
                onDone={() => {
                  setCreating(false);
                  list.reload();
                }}
              />
            ) : (
              <CategoryEditor
                onCancel={() => setCreating(false)}
                onDone={() => {
                  setCreating(false);
                  list.reload();
                }}
              />
            )}
          </DetailDialog>
        )}
      </div>
    </div>
  );
}

function EntityDetails({
  entity,
  row,
  onChanged,
  onEdit,
  locale,
}: {
  entity: ManagementEntity;
  row: AdminRecord;
  locale: 'ar' | 'en';
  onChanged: () => void;
  onEdit: () => void;
}) {
  const path =
    entity === 'users' || entity === 'orders' || entity === 'disputes'
      ? `admin/${entity}/${row.id}`
      : entity === 'verification'
        ? `verification/${row.id}`
        : entity === 'merchants'
          ? `stores/${row.id}`
          : entity === 'categories'
            ? `categories/${row.id}`
            : entity === 'brands'
              ? `brands/${row.id}`
              : null;
  const detail = useAdminResource<AdminRecord>(path);
  if (detail.loading) return <p role="status">Loading details…</p>;
  if (detail.error) return <ErrorNotice message={detail.error} retry={detail.reload} />;
  const record = { ...row, ...detail.data };
  const changed = () => {
    detail.reload();
    onChanged();
  };
  return (
    <section>
      <div className={styles['toolbar']}>
        <VerificationLink entity={entity} row={record} locale={locale} />
        {entity === 'users' && <UserStatusActions record={record} onDone={changed} />}
        {entity === 'categories' && (
          <button type="button" onClick={onEdit}>
            {getAdminManagementMessage(locale, 'edit')}
          </button>
        )}
        {entity === 'brands' && (
          <button type="button" onClick={onEdit}>
            {getAdminManagementMessage(locale, 'edit')}
          </button>
        )}
      </div>
      <RecordFields
        record={record}
        keys={entity === 'users' ? userDetailKeys : undefined}
        omit={['items', 'history', 'events', 'organizations']}
      />
      {entity === 'categories' && typeof record['imageUrl'] === 'string' && (
        <div className={styles['gallery']}>
          <PreviewImage reference={record['imageUrl']} />
        </div>
      )}
      {entity === 'users' && <UserMemberships record={record} onDone={changed} />}
      {['items', 'history', 'events']
        .filter((key) => Array.isArray(record[key]))
        .map((key) => (
          <section key={key}>
            <h3>
              {getAdminManagementFieldLabel(locale, key, fieldLabel(key))} ({(record[key] as unknown[]).length})
            </h3>
            {(record[key] as AdminRecord[]).map((item, index) => (
              <div className={styles['card']} key={item.id || index}>
                <RecordFields record={item} />
              </div>
            ))}
          </section>
        ))}
      {entity === 'disputes' && <DisputeActions record={record} onDone={changed} />}
    </section>
  );
}
