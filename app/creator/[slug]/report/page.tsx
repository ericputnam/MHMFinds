/**
 * Report a creator page — /creator/[slug]/report/  (2026-11-29)
 *
 * The way for the real creator, or anyone, to tell us a creator page is
 * wrong or was claimed by somebody else. The form posts to
 * /api/creator/report/; a person reviews every report at
 * /admin/creator-claims and can revoke a claim from there.
 *
 * Nested under /creator/ on purpose: no new top-level app/ directory, so no
 * NEXTJS_PREFIXES / OTHER_APP_PREFIXES entry is needed. Utility page:
 * noindex, no ad sidebar (it is not in PAGES_WITH_SIDEBAR and must not
 * declare id="secondary").
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ChevronRight, Home } from 'lucide-react';
import { Navbar } from '../../../../components/Navbar';
import { Footer } from '../../../../components/Footer';
import { CreatorReportForm } from '../../../../components/creator/CreatorReportForm';
import { getCreatorPageData } from '../../../../lib/creators';
import { creatorHref } from '../../../../lib/creatorSlug';
import { reportHref } from '../../../../lib/creatorPageReport';

export const dynamic = 'force-dynamic';

interface ReportPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ReportPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCreatorPageData(slug);
  if (!data) return { title: 'Creator not found | MustHaveMods', robots: { index: false } };
  return {
    title: `Report the ${data.displayName} page | MustHaveMods`,
    description: `Tell MustHaveMods that the ${data.displayName} creator page is wrong or was claimed by someone else.`,
    robots: { index: false, follow: false },
  };
}

export default async function CreatorReportPage({ params }: ReportPageProps) {
  const { slug } = await params;
  const data = await getCreatorPageData(slug);
  if (!data) notFound();
  if (data.redirectTo) permanentRedirect(reportHref(data.redirectTo));

  const claimed = Boolean(data.profile?.isVerified);

  return (
    <div className="min-h-screen bg-mhm-dark text-slate-200 flex flex-col font-sans selection:bg-sims-pink/30 selection:text-white">
      <Navbar />

      <main className="flex-grow">
        <div className="container mx-auto px-4 pt-6">
          <nav className="flex items-center gap-2 text-sm text-slate-400" aria-label="Breadcrumb">
            <Link href="/" className="flex items-center gap-1 hover:text-sims-pink transition-colors">
              <Home size={14} />
              <span>Home</span>
            </Link>
            <ChevronRight size={14} className="text-slate-600" />
            <Link href="/creator/" className="hover:text-sims-pink transition-colors">
              Creators
            </Link>
            <ChevronRight size={14} className="text-slate-600" />
            <Link href={creatorHref(data.slug)} className="hover:text-sims-pink transition-colors truncate">
              {data.displayName}
            </Link>
            <ChevronRight size={14} className="text-slate-600" />
            <span className="text-white font-medium">Report</span>
          </nav>
        </div>

        <header className="container mx-auto px-4 pt-6 pb-6">
          <div className="max-w-2xl">
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-3 tracking-tight">
              Report the {data.displayName} page
            </h1>
            <p className="text-slate-300 leading-relaxed">
              {claimed
                ? 'This page has been claimed by an account on MustHaveMods. If that account is not the creator, tell us here.'
                : 'Nobody has claimed this page. If something on it is wrong, tell us here.'}{' '}
              A person reads every report. Nothing on the page changes until they have looked.
            </p>
          </div>
        </header>

        <div className="container mx-auto px-4 pb-16">
          <div className="max-w-2xl">
            <CreatorReportForm slug={data.slug} displayName={data.displayName} claimed={claimed} />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
