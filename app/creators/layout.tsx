'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { useCreatorPortalView } from './creatorView';
import { BrandMark } from '../../components/launcher/BrandMark';
import { lxFontVars } from '../../components/launcher/fonts';
import {
  LayoutDashboard,
  Package,
  Upload,
  FileText,
  ExternalLink,
  LogOut,
} from 'lucide-react';
import './portal.css';

// Creator navigation - access to creator features only
const creatorNavItems = [
  { href: '/creators/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/creators/submit/', label: 'Submit Mod', icon: Upload },
  { href: '/creators/submissions/', label: 'My Submissions', icon: FileText },
  { href: '/creators/mods/', label: 'My Mods', icon: Package },
];

/** `trailingSlash: true` means the pathname may or may not end in "/". */
const strip = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

function isNavActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  const path = strip(pathname);
  const target = strip(href);
  if (target === '/creators') return path === target;
  return path === target || path.startsWith(`${target}/`);
}

export default function CreatorsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { isAdmin, view, setView } = useCreatorPortalView();

  const handleLogout = async () => {
    await signOut({ callbackUrl: '/' });
  };

  const name = session?.user?.username || session?.user?.email || '';
  const role = isAdmin ? (view === 'creator' ? 'Admin · creator view' : 'Admin') : 'Creator';

  return (
    <div className={`cp ${lxFontVars}`}>
      <header className="cp-hdr">
        <div className="cp-hdr-in">
          <Link href="/" className="brand" aria-label="MustHaveMods home">
            <BrandMark />
          </Link>
          <span className="cp-hdr-div" aria-hidden="true" />
          <span className="cp-hdr-label">Creator Portal</span>

          <div className="cp-hdr-right">
            <Link href="/" target="_blank" className="cp-hdr-link">
              <span className="cp-hide-sm">View site</span>
              <ExternalLink size={14} aria-hidden="true" />
            </Link>
            {session?.user && (
              <div className="cp-user">
                <span className="cp-avatar" aria-hidden="true">
                  {name.charAt(0) || '?'}
                </span>
                <span className="cp-user-meta">
                  <span className="cp-user-name">{name}</span>
                  <span className="cp-user-role">{role}</span>
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="cp-btn cp-btn-ghost cp-btn-sm cp-hdr-signout"
              aria-label="Sign out"
            >
              <LogOut aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {isAdmin && (
        <div className="cp-admin">
          <div className="cp-admin-in">
            <span className="cp-admin-tag">Admin</span>
            <span className="cp-admin-note">
              {view === 'creator'
                ? 'Admin preview: you are seeing the creator experience. Submissions go to the review queue under your account.'
                : 'Admin mode: Submit creates mods directly and Submissions shows every creator’s queue.'}
            </span>
            <div className="cp-seg cp-seg-sm" role="group" aria-label="Portal view">
              <button
                type="button"
                aria-pressed={view === 'creator'}
                onClick={() => setView('creator')}
              >
                Creator view
              </button>
              <button
                type="button"
                aria-pressed={view === 'admin'}
                onClick={() => setView('admin')}
              >
                Admin mode
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="cp-shell">
        <aside className="cp-side">
          <div className="cp-side-h">Your studio</div>
          <nav className="cp-nav" aria-label="Creator portal">
            {creatorNavItems.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="cp-side-foot">
            <button type="button" onClick={handleLogout}>
              <LogOut aria-hidden="true" />
              Sign out
            </button>
          </div>
        </aside>

        <main className="cp-main">{children}</main>
      </div>
    </div>
  );
}
