'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { isAuthenticated, getUser, logout } from '../lib/auth';
import './AdminSidebar.css';
import { hasAdminNavAccess } from '../lib/admin-nav-permissions';
import { DEFAULT_LOCALE, normalizeLocale, stripLocalePrefix, adminNavigationMessages } from '@scs/i18n';
import { LocaleSwitcher } from './LocaleSwitcher';
import {
  IconHome,
  IconUsers,
  IconPackage,
  IconStore,
  IconBuilding,
  IconShield,
  IconFolder,
  IconTag,
  IconScale,
  IconBox,
  IconBarChart,
  IconClipboard,
  IconLock,
  IconLogOut,
  IconMenu,
  IconX,
  IconSettings,
  IconFilter,
  IconStar,
  IconActivity,
  IconUpload,
} from '@scs/ui-kit';

/** Navigation grouped by the operational domain while preserving each route's permission contract. */
type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  perms: string[];
  anyPerms?: string[];
};
const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: 'Overview',
    items: [{ href: '/', label: 'Dashboard', icon: <IconHome size={18} />, perms: [] }],
  },
  {
    label: 'Platform Management',
    items: [
      {
        href: '/users',
        label: 'Users',
        icon: <IconUsers size={18} />,
        perms: ['admin:users:read'],
      },
      {
        href: '/roles',
        label: 'Roles',
        icon: <IconShield size={18} />,
        perms: ['admin:users:read'],
      },
      {
        href: '/merchants',
        label: 'Merchants',
        icon: <IconStore size={18} />,
        perms: ['admin:merchants:read'],
      },
      {
        href: '/organizations',
        label: 'Organizations',
        icon: <IconBuilding size={18} />,
        perms: ['admin:users:read'],
      },
      {
        href: '/verification',
        label: 'Verification',
        icon: <IconShield size={18} />,
        perms: ['merchant:verification:review'],
      },
    ],
  },
  {
    label: 'Orders & Fulfillment',
    items: [
      {
        href: '/orders',
        label: 'Orders',
        icon: <IconPackage size={18} />,
        perms: ['admin:orders:read'],
      },
      {
        href: '/shipments',
        label: 'Ship Operations',
        icon: <IconBox size={18} />,
        perms: ['fulfillment:shipments:read'],
      },
      {
        href: '/carrier',
        label: 'Carrier & Recovery',
        icon: <IconSettings size={18} />,
        perms: [],
        anyPerms: ['admin:carrier:read', 'admin:shipping:recovery'],
      },
      {
        href: '/returns',
        label: 'Returns',
        icon: <IconPackage size={18} />,
        perms: ['admin:returns:read'],
      },
    ],
  },
  {
    label: 'Catalog',
    items: [
      {
        href: '/categories',
        label: 'Categories',
        icon: <IconFolder size={18} />,
        perms: ['catalog:categories:write'],
      },
      {
        href: '/brands',
        label: 'Brands',
        icon: <IconTag size={18} />,
        perms: ['catalog:brands:manage'],
      },
      {
        href: '/attributes',
        label: 'Attributes',
        icon: <IconSettings size={18} />,
        perms: ['catalog:attributes:manage'],
      },
      {
        href: '/attribute-groups',
        label: 'Attr. Groups',
        icon: <IconFilter size={18} />,
        perms: ['catalog:attributes:manage'],
      },
      {
        href: '/product-types',
        label: 'Product Types',
        icon: <IconStar size={18} />,
        perms: ['catalog:product-types:manage'],
      },
      {
        href: '/products',
        label: 'Products',
        icon: <IconBox size={18} />,
        perms: ['admin:merchants:read'],
      },
      {
        href: '/offers',
        label: 'Offers',
        icon: <IconBox size={18} />,
        perms: ['catalog:offers:govern'],
      },
      {
        href: '/requests',
        label: 'Requests',
        icon: <IconClipboard size={18} />,
        perms: ['catalog:requests:manage'],
      },
      {
        href: '/data-quality',
        label: 'Data Quality',
        icon: <IconActivity size={18} />,
        perms: ['catalog:product-types:manage'],
      },
      {
        href: '/catalog-import',
        label: 'Import Center',
        icon: <IconUpload size={18} />,
        perms: ['catalog:imports:manage'],
      },
    ],
  },
  {
    label: 'Finance',
    items: [
      {
        href: '/payments',
        label: 'Payments',
        icon: <IconShield size={18} />,
        perms: [],
        anyPerms: ['admin:payments:read', 'admin:payments:verify', 'admin:refunds:approve'],
      },
      {
        href: '/settlements',
        label: 'Settlements',
        icon: <IconBarChart size={18} />,
        perms: ['admin:settlements:read'],
      },
      {
        href: '/commission',
        label: 'Commission',
        icon: <IconBarChart size={18} />,
        perms: ['admin:commission:read'],
      },
      {
        href: '/settlement-adjustments',
        label: 'Adjustments',
        icon: <IconClipboard size={18} />,
        perms: ['admin:adjustments:read'],
      },
      {
        href: '/reconciliation',
        label: 'Reconciliation',
        icon: <IconActivity size={18} />,
        perms: ['admin:reconciliation:read'],
      },
    ],
  },
  {
    label: 'Analytics & Governance',
    items: [
      {
        href: '/offers-kpis',
        label: 'Offer KPIs',
        icon: <IconBarChart size={18} />,
        perms: ['admin:kpis:read'],
      },
      {
        href: '/offers-trend',
        label: 'Offer Trend',
        icon: <IconBarChart size={18} />,
        perms: ['admin:kpis:read'],
      },
      {
        href: '/kpis',
        label: 'KPIs',
        icon: <IconBarChart size={18} />,
        perms: ['admin:kpis:read'],
      },
      {
        href: '/analytics',
        label: 'Analytics',
        icon: <IconActivity size={18} />,
        perms: ['analytics:read'],
      },
      {
        href: '/audit',
        label: 'Audit Log',
        icon: <IconClipboard size={18} />,
        perms: ['admin:audit:read'],
      },
      {
        href: '/disputes',
        label: 'Disputes',
        icon: <IconScale size={18} />,
        perms: ['support:disputes:resolve'],
      },
    ],
  },
  {
    label: 'Account',
    items: [
      { href: '/account', label: 'Account Security', icon: <IconLock size={18} />, perms: [] },
    ],
  },
];

const SIDEBAR_WIDTH = 220;
const COLLAPSED_WIDTH = 56;

export function AdminSidebar() {
  const pathname = usePathname();
  const routePathname = stripLocalePrefix(pathname);
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const messages = adminNavigationMessages[locale];
  const isRtl = locale === 'ar';
  const router = useRouter();
  const user = getUser();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Responsive breakpoint detection
  useEffect(() => {
    const check = () => {
      const mobile = window.innerWidth < 1080;
      setIsMobile(mobile);
      if (mobile) setCollapsed(false);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Close mobile overlay on navigation
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = useCallback(async () => {
    await logout();
    router.push('/auth/login');
  }, [router]);

  const sidebarWidth = isMobile ? 0 : collapsed ? COLLAPSED_WIDTH : SIDEBAR_WIDTH;

  // Sync sidebar width to a CSS variable so the layout content area can respond
  useEffect(() => {
    document.documentElement.style.setProperty('--admin-sidebar-width', `${sidebarWidth}px`);
    return () => {
      document.documentElement.style.removeProperty('--admin-sidebar-width');
    };
  }, [sidebarWidth]);

  const sidebarContent = (
    <>
      {/* Header */}
      <div
        style={{
          padding: collapsed && !isMobile ? '24px 12px 20px' : '24px 20px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed && !isMobile ? 'center' : 'space-between',
        }}
      >
        {(!collapsed || isMobile) && (
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#fff', letterSpacing: '-0.3px' }}>
              SCS Admin
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 2 }}>
              {messages.platformOperations}
            </div>
          </div>
        )}
        {collapsed && !isMobile && (
          <div style={{ fontSize: 18, fontWeight: 700, color: '#fff' }}>S</div>
        )}
        {isMobile && (
          <button
            onClick={() => setMobileOpen(false)}
            style={{
              background: 'none',
              border: 'none',
              color: 'rgba(255,255,255,0.7)',
              cursor: 'pointer',
              padding: 4,
            }}
            aria-label={messages.closeMenu}
          >
            <IconX size={20} />
          </button>
        )}
      </div>

      <div style={{ padding: '8px 16px' }}>
        <LocaleSwitcher />
      </div>

      {/* Navigation */}
      <nav
        className="admin-sidebar-nav"
        aria-label={messages.mainNavigation}
        dir={isRtl ? "rtl" : "ltr"}
        style={{ flex: 1, padding: '12px 0', overflowY: 'auto' }}
      >
        {navGroups.map((group, groupIndex) => {
          const userPerms = user?.perms ?? [];
          const visibleItems = group.items.filter((item) => hasAdminNavAccess(item, userPerms));
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label} role="group" aria-label={messages.groups[group.label as keyof typeof messages.groups]}>
              {!collapsed || isMobile ? (
                <div className="admin-sidebar-group-label">{messages.groups[group.label as keyof typeof messages.groups]}</div>
              ) : groupIndex > 0 ? (
                <div className="admin-sidebar-group-divider" aria-hidden="true" />
              ) : null}
              {visibleItems.map((item) => {
                const isActive =
                  routePathname === item.href || (item.href !== '/' && routePathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="admin-sidebar-link"
                    data-active={isActive}
                    style={{
                      padding: collapsed && !isMobile ? '10px 0' : '10px 20px',
                      justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
                      fontSize: 13,
                      fontWeight: isActive ? 600 : 400,
                      color: isActive ? '#fff' : 'rgba(255,255,255,0.65)',
                    }}
                  >
                    <span
                      style={{
                        color: isActive ? '#fff' : 'rgba(255,255,255,0.55)',
                        flexShrink: 0,
                        display: 'flex',
                      }}
                    >
                      {item.icon}
                    </span>
                    {(!collapsed || isMobile) && messages.items[item.label as keyof typeof messages.items]}
                    {collapsed && !isMobile && (
                      <span className="admin-sidebar-tooltip">{messages.items[item.label as keyof typeof messages.items]}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer */}
      <div
        role="contentinfo"
        style={{
          padding: collapsed && !isMobile ? '12px 8px' : '12px 20px',
          borderTop: '1px solid rgba(255,255,255,0.1)',
        }}
      >
        {(!collapsed || isMobile) && user && (
          <div style={{ marginBottom: 8 }}>
            <div
              style={{
                fontSize: 12,
                color: 'rgba(255,255,255,0.8)',
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {user.fullName}
            </div>
            <div
              style={{
                fontSize: 10,
                color: 'rgba(255,255,255,0.4)',
                textTransform: 'uppercase',
                letterSpacing: '0.3px',
              }}
            >
              {user.role}
            </div>
          </div>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: collapsed && !isMobile ? 'center' : 'space-between',
            alignItems: 'center',
          }}
        >
          {(!collapsed || isMobile) && (
            <button
              onClick={() => setCollapsed(true)}
              style={{
                background: 'none',
                border: 'none',
                color: 'rgba(255,255,255,0.45)',
                cursor: 'pointer',
                padding: 4,
                display: 'flex',
              }}
              aria-label={messages.collapseSidebar}
              title={messages.collapseSidebar}
            >
              <IconMenu size={16} />
            </button>
          )}
          {collapsed && !isMobile && (
            <button
              onClick={() => setCollapsed(false)}
              style={{
                background: 'none',
                border: 'none',
                color: 'rgba(255,255,255,0.45)',
                cursor: 'pointer',
                padding: 4,
                display: 'flex',
              }}
              aria-label={messages.expandSidebar}
              title={messages.expandSidebar}
            >
              <IconMenu size={16} />
            </button>
          )}
          {isAuthenticated() && (
            <button
              onClick={handleLogout}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: collapsed && !isMobile ? '4px' : '4px 8px',
                fontSize: 11,
                color: 'rgba(255,255,255,0.5)',
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: 4,
                cursor: 'pointer',
                transition: 'background 0.15s ease',
              }}
              title={messages.logout}
            >
              <IconLogOut size={14} />
              {(!collapsed || isMobile) && messages.logout}
            </button>
          )}
        </div>
      </div>
    </>
  );

  // Mobile: overlay sidebar
  if (isMobile) {
    return (
      <>
        {/* Hamburger button */}
        {!mobileOpen && (
          <button
            onClick={() => setMobileOpen(true)}
            style={{
              position: 'fixed',
              top: 12,
              left: isRtl ? 'auto' : 12,
              right: isRtl ? 12 : 'auto',
              zIndex: 99,
              width: 40,
              height: 40,
              borderRadius: 8,
              background: '#0f3340',
              color: '#fff',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            }}
            aria-label={messages.openNavigationMenu}
          >
            <IconMenu size={20} />
          </button>
        )}
        {/* Overlay */}
        {mobileOpen && (
          <>
            <div
              onClick={() => setMobileOpen(false)}
              style={{ position: 'fixed', inset: 0, background: 'rgba(7,30,50,0.5)', zIndex: 100 }}
            />
            <aside
              style={{
                position: 'fixed',
                top: 0,
                left: isRtl ? 'auto' : 0,
                right: isRtl ? 0 : 'auto',
                bottom: 0,
                width: SIDEBAR_WIDTH,
                background: '#0f3340',
                color: '#fff',
                display: 'flex',
                flexDirection: 'column',
                direction: isRtl ? 'rtl' : 'ltr',
                zIndex: 101,
              }}
            >
              {sidebarContent}
            </aside>
          </>
        )}
        {/* Spacer to offset the main content when sidebar is hidden */}
        <div style={{ display: 'none' }} />
      </>
    );
  }

  // Desktop: fixed sidebar
  return (
    <aside
      className={collapsed ? 'admin-sidebar-collapsed' : ''}
      style={{
        position: 'fixed',
        top: 0,
        left: isRtl ? 'auto' : 0,
        right: isRtl ? 0 : 'auto',
        bottom: 0,
        width: sidebarWidth,
        background: '#0f3340',
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s ease',
        zIndex: 100,
        overflow: 'hidden',
        direction: isRtl ? 'rtl' : 'ltr',
      }}
    >
      {sidebarContent}
    </aside>
  );
}
