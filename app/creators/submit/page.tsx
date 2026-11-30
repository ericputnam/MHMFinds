'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';
import { ModSubmissionForm, ModFormData } from '@/components/admin/ModSubmissionForm';
import { useCreatorPortalView } from '../creatorView';

export default function CreatorSubmitPage() {
  const router = useRouter();
  const { status } = useSession();
  const { actAsAdmin: isAdmin } = useCreatorPortalView();

  // Check authentication status
  if (status === 'loading') {
    return (
      <div className="cp-loading" aria-busy="true">
        <span className="cp-loading-label">Loading...</span>
        <div className="cp-skel" style={{ height: 220 }} />
      </div>
    );
  }

  if (status === 'unauthenticated') {
    router.push('/admin/login');
    return null;
  }

  const handleSubmit = async (formData: ModFormData) => {
    try {
      // Admins create mods directly, creators submit for review
      const endpoint = isAdmin ? '/api/creators/mods' : '/api/creator/submissions';

      // Prepare data for API
      const modData = {
        ...formData,
        price: formData.isFree ? null : formData.price ? parseFloat(formData.price) : null,
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(modData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to submit mod');
      }

      // Redirect based on role
      if (isAdmin) {
        router.push('/creators/mods');
      } else {
        router.push('/creators/submissions');
      }
    } catch (error) {
      console.error('Submission error:', error);
      throw error;
    }
  };

  return (
    <div>
      <div className="cp-head">
        <div>
          <Link href="/creators/" className="cp-crumb">
            <ArrowLeft aria-hidden="true" />
            Dashboard
          </Link>
          <h1 className="cp-h1">{isAdmin ? 'Add New Mod' : 'Submit a Mod'}</h1>
          <p className="cp-sub">
            {isAdmin
              ? 'Create a new mod entry in the database'
              : 'Submit your mod for admin review and approval'}
          </p>
        </div>
      </div>

      {!isAdmin && (
        <p className="cp-note">
          <Info aria-hidden="true" />
          <span>
            <b>Every submission is reviewed before it goes live.</b> You can follow its status
            on your <Link href="/creators/submissions/">submissions page</Link>.
          </span>
        </p>
      )}

      <ModSubmissionForm
        onSubmit={handleSubmit}
        submitLabel={isAdmin ? 'Create Mod' : 'Submit for Review'}
        showAdminFields={isAdmin}
        allowHostedFile={!isAdmin}
      />
    </div>
  );
}
