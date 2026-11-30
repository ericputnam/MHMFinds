import Link from 'next/link';
import { Package, FileText } from 'lucide-react';

export default function MyModsPage() {
  return (
    <div>
      <div className="cp-head">
        <div>
          <span className="cp-kicker">Library</span>
          <h1 className="cp-h1">My Mods</h1>
          <p className="cp-sub">View and edit your approved mods</p>
        </div>
      </div>

      <div className="cp-empty">
        <span className="cp-empty-ic" aria-hidden="true">
          <Package />
        </span>
        <p className="cp-empty-t">Your live mods will be listed here</p>
        <p className="cp-empty-n">
          Editing live mods from the portal is on the way. Until then, approved submissions and
          their download counts are on your submissions page.
        </p>
        <Link href="/creators/submissions/" className="cp-btn cp-btn-ghost">
          <FileText aria-hidden="true" />
          Go to submissions
        </Link>
      </div>
    </div>
  );
}
