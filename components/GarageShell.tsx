'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ChartNoAxesCombined,
  CheckCircle,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  Users,
  Wrench,
} from 'lucide-react';
import Brand from './Brand';
import { ThemeToggle, chooseTheme, useTheme } from './Theme';

const sections = [
  ['overview', 'Overview', LayoutDashboard, 'Operations'],
  ['jobs', 'Job cards', ClipboardList, 'Operations'],
  ['approvals', 'Approvals', CheckCircle, 'Operations'],
  ['customers', 'Customers & vehicles', Users, 'Workshop'],
  ['inventory', 'Inventory', Package, 'Workshop'],
  ['price-list', 'Price list', Wrench, 'Workshop'],
  ['invoices', 'Invoices & payments', Receipt, 'Finance & Team'],
  ['insights', 'Insights', ChartNoAxesCombined, 'Finance & Team'],
  ['mechanics', 'Team', UserRound, 'Finance & Team'],
  ['settings', 'Settings', Settings, 'Finance & Team'],
] as const;

export type GarageSection = (typeof sections)[number][0];

function initialsFrom(text: string) {
  const clean = text.trim();
  if (!clean) return 'BB';
  const parts = clean.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export default function GarageShell({
  garage,
  userEmail,
  role,
  section,
  onNavigate,
  onSignOut,
  onRefresh,
  busy,
  children,
}: {
  garage: string;
  userEmail?: string;
  role: 'owner' | 'mechanic';
  section: GarageSection;
  onNavigate: (s: GarageSection) => void;
  onSignOut: () => void;
  onRefresh: () => void;
  busy: boolean;
  children: ReactNode;
}) {
  const [compact, setCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const avatarBtnRef = useRef<HTMLButtonElement>(null);
  const theme = useTheme();

  const nav = sections.filter(
    ([id]) => role === 'owner' || ['overview', 'jobs', 'price-list', 'settings'].includes(id),
  );
  const groups = Array.from(new Set(nav.map(([, , , g]) => g)));

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        avatarBtnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const mobileNav = nav.slice(0, 5);
  const activeTitle =
    role === 'mechanic' && section === 'jobs'
      ? 'Assigned jobs'
      : (nav.find(([id]) => id === section)?.[1] ?? 'Workshop');

  return (
    <div className={'os-shell' + (compact ? ' os-compact' : '')}>
      <a href="#workbench" className="os-skip">
        Skip to workspace
      </a>

      <aside className="os-rail" aria-label="Sidebar">
        <div className="os-rail-head">
          <Brand variant={compact ? 'compact' : 'full'} theme="dark" size="sm" />
          <button
            type="button"
            className="os-collapse"
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!compact}
            onClick={() => setCompact(!compact)}
          >
            <Menu size={18} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Garage navigation">
          {groups.map((group) => (
            <div key={group}>
              <div className="os-rail-group-label">{group}</div>
              {nav
                .filter(([, , , g]) => g === group)
                .map(([id, name, Icon]) => {
                  const displayName = role === 'mechanic' && id === 'jobs' ? 'Assigned jobs' : name;
                  return (
                    <button
                      key={id}
                      type="button"
                      title={displayName}
                      aria-label={displayName}
                      aria-current={id === section ? 'page' : undefined}
                      onClick={() => onNavigate(id)}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>{displayName}</span>
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>
      </aside>

      <div className="production-desk">
        <header className="os-top">
          <div className="os-top-identity">
            <strong>{garage}</strong>
            <span className="os-role-pill">
              <ShieldCheck size={13} aria-hidden="true" />
              {role === 'owner' ? 'Garage owner' : 'Mechanic'}
            </span>
          </div>

          <div className="os-top-actions">
            <ThemeToggle />
            <div className="os-avatar-wrap" ref={menuWrapRef}>
              <button
                ref={avatarBtnRef}
                type="button"
                className="os-avatar-btn"
                aria-label="Account menu"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                {initialsFrom(userEmail || garage)}
              </button>

              {menuOpen && (
                <div className="os-avatar-menu" role="menu" aria-label="Account options">
                  <div className="os-avatar-header">
                    <strong>{garage}</strong>
                    <small>{userEmail || (role === 'owner' ? 'Garage owner' : 'Mechanic')}</small>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="os-menu-item"
                    disabled={busy}
                    onClick={() => {
                      setMenuOpen(false);
                      onRefresh();
                    }}
                  >
                    <RefreshCw size={16} aria-hidden="true" />
                    <span>Refresh records</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="os-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('settings');
                    }}
                  >
                    <Settings size={16} aria-hidden="true" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="os-menu-item"
                    onClick={() => {
                      chooseTheme(theme === 'light' ? 'dark' : 'light');
                      setMenuOpen(false);
                    }}
                  >
                    {theme === 'light' ? (
                      <Moon size={16} aria-hidden="true" />
                    ) : (
                      <Sun size={16} aria-hidden="true" />
                    )}
                    <span>{theme === 'light' ? 'Dark theme' : 'Light theme'}</span>
                  </button>
                  <div className="os-menu-sep" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="os-menu-item danger"
                    disabled={busy}
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="work" id="workbench">
          {section !== 'overview' && (
            <div className="bb-page-head">
              <h1>{activeTitle}</h1>
            </div>
          )}
          {children}
        </main>
      </div>

      <nav className="os-mobile" aria-label="Mobile garage navigation">
        {mobileNav.map(([id, name, Icon]) => {
          const shortName =
            id === 'customers'
              ? 'Customers'
              : id === 'price-list'
                ? 'Prices'
                : id === 'jobs'
                  ? 'Jobs'
                  : name;
          return (
            <button
              key={id}
              type="button"
              aria-current={id === section ? 'page' : undefined}
              onClick={() => onNavigate(id)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{shortName}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
