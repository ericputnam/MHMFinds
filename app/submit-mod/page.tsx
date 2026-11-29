'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { Navbar } from '../../components/Navbar';
import { Footer } from '../../components/Footer';
import { Upload, AlertCircle, CheckCircle2, Loader2, BadgeCheck, ImagePlus, X } from 'lucide-react';
import { shrinkImageForUpload } from '../../lib/shrinkImageForUpload';
import { SUBMISSION_IMAGE_REQUIRED } from '../../lib/submissionImage';
import { Turnstile } from '@marsidev/react-turnstile';
import {
  CLAIM_BODY_FIELD,
  CLAIM_PARAM,
  claimSignInHref,
  claimedPageHref,
  parseClaimSlug,
} from '../../lib/creatorClaim';
import { CreatorProofPanel } from '../../components/creator/CreatorProofPanel';

interface FormData {
  modUrl: string;
  modName: string;
  description: string;
  category: string;
  submitterName: string;
  submitterEmail: string;
}

interface FormErrors {
  [key: string]: string;
}

export default function SubmitModPage() {
  const [formData, setFormData] = useState<FormData>({
    modUrl: '',
    modName: '',
    description: '',
    category: 'Gameplay',
    submitterName: '',
    submitterEmail: '',
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [submitMessage, setSubmitMessage] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  // Preview image, already shrunk to a JPEG data URL (lib/shrinkImageForUpload.ts).
  const [imageData, setImageData] = useState<string | null>(null);
  const [imageProcessing, setImageProcessing] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageProcessing(true);
    setErrors(prev => ({ ...prev, image: '' }));
    try {
      setImageData(await shrinkImageForUpload(file));
    } catch (err) {
      setImageData(null);
      setErrors(prev => ({ ...prev, image: err instanceof Error ? err.message : 'That image could not be used.' }));
    } finally {
      setImageProcessing(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  // Creator claim (E122): the slug of the /creator/[slug]/ page that sent
  // the visitor here. Read from window.location in an effect rather than
  // useSearchParams so this client page needs no Suspense boundary and
  // still prerenders statically.
  const [claimedSlug, setClaimedSlug] = useState<string | null>(null);
  const { data: session, status: sessionStatus } = useSession();
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get(CLAIM_PARAM);
    setClaimedSlug(parseClaimSlug(raw));
  }, []);

  // Client-side validation
  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    // URL validation
    const urlPattern = /^https?:\/\/(www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)$/;
    if (!formData.modUrl.trim()) {
      newErrors.modUrl = 'Mod URL is required';
    } else if (!urlPattern.test(formData.modUrl)) {
      newErrors.modUrl = 'Please enter a valid URL';
    }

    // Mod name validation
    if (!formData.modName.trim()) {
      newErrors.modName = 'Mod name is required';
    } else if (formData.modName.length < 3) {
      newErrors.modName = 'Mod name must be at least 3 characters';
    } else if (formData.modName.length > 200) {
      newErrors.modName = 'Mod name must be less than 200 characters';
    }

    // Description validation
    if (!formData.description.trim()) {
      newErrors.description = 'Description is required';
    } else if (formData.description.length < 20) {
      newErrors.description = 'Description must be at least 20 characters';
    } else if (formData.description.length > 2000) {
      newErrors.description = 'Description must be less than 2000 characters';
    }

    // Submitter name validation
    if (!formData.submitterName.trim()) {
      newErrors.submitterName = 'Your name is required';
    } else if (formData.submitterName.length > 100) {
      newErrors.submitterName = 'Name must be less than 100 characters';
    }

    // Email validation
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.submitterEmail.trim()) {
      newErrors.submitterEmail = 'Email is required';
    } else if (!emailPattern.test(formData.submitterEmail)) {
      newErrors.submitterEmail = 'Please enter a valid email address';
    }

    if (!imageData) {
      newErrors.image = SUBMISSION_IMAGE_REQUIRED;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // Clear error for this field when user starts typing
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    // Validate CAPTCHA
    if (!captchaToken) {
      setSubmitStatus('error');
      setSubmitMessage('Please complete the CAPTCHA verification');
      return;
    }

    setIsSubmitting(true);
    setSubmitStatus('idle');

    try {
      const response = await fetch('/api/submit-mod/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          captchaToken,
          imageData,
          ...(claimedSlug ? { [CLAIM_BODY_FIELD]: claimedSlug } : {}),
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setSubmitStatus('success');
        setSubmitMessage('Thank you! Your mod submission has been received and will be reviewed by our team.');
        // Reset form and captcha
        setFormData({
          modUrl: '',
          modName: '',
          description: '',
          category: 'Gameplay',
          submitterName: '',
          submitterEmail: '',
        });
        setCaptchaToken(null);
        setImageData(null);
      } else {
        if (data.errors?.image) setErrors(prev => ({ ...prev, image: data.errors.image }));
        setSubmitStatus('error');
        setSubmitMessage(data.message || 'Failed to submit mod. Please try again later.');
      }
    } catch (error) {
      setSubmitStatus('error');
      setSubmitMessage('An error occurred. Please try again later.');
      console.error('Submission error:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-mhm-dark text-slate-200 flex flex-col font-sans">
      <Navbar />

      <main className="flex-grow">
        {/* Hero Section */}
        <div className="relative overflow-hidden bg-gradient-to-br from-mhm-dark via-[#1a1f3a] to-mhm-dark border-b border-white/5">
          <div className="absolute inset-0 bg-[url('/grid.svg')] opacity-10"></div>
          <div className="container mx-auto px-4 py-16 relative z-10">
            <div className="max-w-4xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 bg-sims-pink/10 border border-sims-pink/20 rounded-full px-6 py-2 mb-6">
                <Upload className="h-4 w-4 text-sims-pink" />
                <span className="text-sm font-semibold text-sims-pink">Submit</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-extrabold mb-4 leading-tight">
                {claimedSlug ? 'Claim your creator page' : 'Submit a Mod'}
              </h1>
              <p className="text-slate-400 text-lg">
                {claimedSlug
                  ? 'Submit one of your own mods and this page becomes yours.'
                  : 'Found an amazing mod? Share it with our community!'}
              </p>
            </div>
          </div>
        </div>

        {/* Form Section */}
        <div className="container mx-auto px-4 py-16 pb-24">
          <div className="max-w-3xl mx-auto">

            {/* Status Messages */}
            {submitStatus === 'success' && (
              <div className="mb-8 bg-green-500/10 border border-green-500/20 rounded-2xl p-6 flex items-start gap-4">
                <CheckCircle2 className="h-6 w-6 text-green-500 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-lg font-semibold text-green-500 mb-2">Success!</h3>
                  <p className="text-slate-300">{submitMessage}</p>
                </div>
              </div>
            )}

            {submitStatus === 'error' && (
              <div className="mb-8 bg-red-500/10 border border-red-500/20 rounded-2xl p-6 flex items-start gap-4">
                <AlertCircle className="h-6 w-6 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-lg font-semibold text-red-500 mb-2">Error</h3>
                  <p className="text-slate-300">{submitMessage}</p>
                </div>
              </div>
            )}

            {/* Creator claim box (E122) — only when a creator page sent the
                visitor here. Signed out: one link to sign in and come back
                (E118 returnTo keeps the claim in the redirect). Signed in:
                the submission is tied to the account and creates the creator
                profile the scoreboard counts. */}
            {claimedSlug && (
              <div
                className="mb-8 bg-sims-pink/10 border border-sims-pink/20 rounded-2xl p-6"
                data-testid="creator-claim-box"
              >
                <div className="flex items-start gap-4">
                  <BadgeCheck className="h-5 w-5 text-sims-pink flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-slate-300 leading-relaxed flex-1 min-w-0">
                    <p className="mb-2">
                      You are claiming{' '}
                      <a href={claimedPageHref(claimedSlug)} className="text-sims-pink hover:underline">
                        musthavemods.com{claimedPageHref(claimedSlug)}
                      </a>
                      . Submit a link to one of your own mods below; once it is approved, the page is
                      linked to your account and you can add your bio and links.
                    </p>
                    {sessionStatus === 'authenticated' ? (
                      <p className="text-slate-400">
                        Signed in as {session?.user?.name || session?.user?.email} — this submission will
                        count toward your creator profile.
                      </p>
                    ) : sessionStatus === 'unauthenticated' ? (
                      <p className="text-slate-400">
                        <a href={claimSignInHref(claimedSlug)} className="text-sims-pink hover:underline">
                          Sign in or create a free account first
                        </a>{' '}
                        so the claim is tied to you — you will come straight back here.
                      </p>
                    ) : null}
                    {sessionStatus === 'authenticated' && <CreatorProofPanel slug={claimedSlug} />}
                  </div>
                </div>
              </div>
            )}

            {/* Info Box */}
            <div className="mb-8 bg-sims-blue/10 border border-sims-blue/20 rounded-2xl p-6">
              <div className="flex items-start gap-4">
                <AlertCircle className="h-5 w-5 text-sims-blue flex-shrink-0 mt-0.5" />
                <div className="text-sm text-slate-300 leading-relaxed">
                  <p className="mb-2">
                    Submit mods that you think the community would love! Our team will review your submission and add it to our database if approved.
                  </p>
                  <p>
                    Please ensure the mod is safe, works properly, and doesn't violate any terms of service.
                  </p>
                </div>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="bg-white/5 border border-white/10 rounded-2xl p-8 md:p-12 backdrop-blur-sm space-y-6">

              {/* Mod URL */}
              <div>
                <label htmlFor="modUrl" className="block text-sm font-semibold text-white mb-2">
                  Mod URL <span className="text-red-500">*</span>
                </label>
                <input
                  type="url"
                  id="modUrl"
                  name="modUrl"
                  value={formData.modUrl}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 bg-white/5 border ${
                    errors.modUrl ? 'border-red-500' : 'border-white/10'
                  } rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent transition-all`}
                  placeholder="https://example.com/mod-link"
                />
                {errors.modUrl && (
                  <p className="mt-2 text-sm text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-4 w-4" />
                    {errors.modUrl}
                  </p>
                )}
              </div>

              {/* Mod Name */}
              <div>
                <label htmlFor="modName" className="block text-sm font-semibold text-white mb-2">
                  Mod Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="modName"
                  name="modName"
                  value={formData.modName}
                  onChange={handleChange}
                  maxLength={200}
                  className={`w-full px-4 py-3 bg-white/5 border ${
                    errors.modName ? 'border-red-500' : 'border-white/10'
                  } rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent transition-all`}
                  placeholder="Enter the mod name"
                />
                {errors.modName && (
                  <p className="mt-2 text-sm text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-4 w-4" />
                    {errors.modName}
                  </p>
                )}
              </div>

              {/* Category */}
              <div>
                <label htmlFor="category" className="block text-sm font-semibold text-white mb-2">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  id="category"
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg text-slate-200 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent transition-all"
                >
                  <option value="Gameplay">Gameplay</option>
                  <option value="Build/Buy">Build/Buy</option>
                  <option value="CAS">Create-A-Sim (CAS)</option>
                  <option value="UI/UX">UI/UX</option>
                  <option value="Script Mod">Script Mod</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Description */}
              <div>
                <label htmlFor="description" className="block text-sm font-semibold text-white mb-2">
                  Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="description"
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows={6}
                  maxLength={2000}
                  className={`w-full px-4 py-3 bg-white/5 border ${
                    errors.description ? 'border-red-500' : 'border-white/10'
                  } rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent transition-all resize-none`}
                  placeholder="Tell us about this mod. What makes it special? What does it add to the game?"
                />
                <div className="flex justify-between mt-2">
                  <div>
                    {errors.description && (
                      <p className="text-sm text-red-500 flex items-center gap-1">
                        <AlertCircle className="h-4 w-4" />
                        {errors.description}
                      </p>
                    )}
                  </div>
                  <p className="text-sm text-slate-500">
                    {formData.description.length}/2000
                  </p>
                </div>
              </div>

              {/* Preview image */}
              <div>
                <label htmlFor="modImage" className="block text-sm font-semibold text-white mb-2">
                  Preview Image <span className="text-red-500">*</span>
                </label>
                <input
                  ref={imageInputRef}
                  type="file"
                  id="modImage"
                  name="modImage"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  onChange={handleImageChange}
                  className="sr-only"
                />
                {imageData ? (
                  <div className="relative rounded-lg overflow-hidden border border-white/10 bg-white/5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL preview; next/image cannot optimize it */}
                    <img src={imageData} alt="Preview of your mod image" className="w-full max-h-72 object-contain" />
                    <div className="absolute top-2 right-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-md bg-black/70 text-sm text-white hover:bg-black/90"
                      >
                        Change
                      </button>
                      <button
                        type="button"
                        onClick={() => setImageData(null)}
                        aria-label="Remove image"
                        className="p-1.5 rounded-md bg-black/70 text-white hover:bg-black/90"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={imageProcessing}
                    className={`w-full flex flex-col items-center justify-center gap-2 px-4 py-8 bg-white/5 border border-dashed ${
                      errors.image ? 'border-red-500' : 'border-white/20'
                    } rounded-lg text-slate-400 hover:border-sims-pink hover:text-slate-200 transition-all disabled:opacity-60`}
                  >
                    {imageProcessing ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      <ImagePlus className="h-6 w-6" />
                    )}
                    <span className="text-sm font-medium">
                      {imageProcessing ? 'Preparing image…' : 'Choose an image'}
                    </span>
                    <span className="text-xs text-slate-500">JPG, PNG, WebP, GIF or AVIF</span>
                  </button>
                )}
                {errors.image ? (
                  <p className="mt-2 text-sm text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-4 w-4" />
                    {errors.image}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    A screenshot or preview of the mod. This becomes the picture on its mod page.
                  </p>
                )}
              </div>

              {/* Divider */}
              <div className="border-t border-white/10 pt-6">
                <h3 className="text-lg font-semibold text-white mb-4">Your Information</h3>
              </div>

              {/* Submitter Name */}
              <div>
                <label htmlFor="submitterName" className="block text-sm font-semibold text-white mb-2">
                  Your Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="submitterName"
                  name="submitterName"
                  value={formData.submitterName}
                  onChange={handleChange}
                  maxLength={100}
                  className={`w-full px-4 py-3 bg-white/5 border ${
                    errors.submitterName ? 'border-red-500' : 'border-white/10'
                  } rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent transition-all`}
                  placeholder="Enter your name"
                />
                {errors.submitterName && (
                  <p className="mt-2 text-sm text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-4 w-4" />
                    {errors.submitterName}
                  </p>
                )}
              </div>

              {/* Submitter Email */}
              <div>
                <label htmlFor="submitterEmail" className="block text-sm font-semibold text-white mb-2">
                  Your Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  id="submitterEmail"
                  name="submitterEmail"
                  value={formData.submitterEmail}
                  onChange={handleChange}
                  className={`w-full px-4 py-3 bg-white/5 border ${
                    errors.submitterEmail ? 'border-red-500' : 'border-white/10'
                  } rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent transition-all`}
                  placeholder="your.email@example.com"
                />
                {errors.submitterEmail && (
                  <p className="mt-2 text-sm text-red-500 flex items-center gap-1">
                    <AlertCircle className="h-4 w-4" />
                    {errors.submitterEmail}
                  </p>
                )}
                <p className="mt-2 text-sm text-slate-500">
                  We'll only use this to contact you about your submission.
                </p>
              </div>

              {/* CAPTCHA Verification */}
              <div className="flex justify-center">
                <Turnstile
                  siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '1x00000000000000000000AA'}
                  onSuccess={(token) => setCaptchaToken(token)}
                  onError={() => setCaptchaToken(null)}
                  onExpire={() => setCaptchaToken(null)}
                  options={{
                    theme: 'dark',
                    size: 'normal',
                  }}
                />
              </div>

              {/* Submit Button */}
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={isSubmitting || !captchaToken}
                  className="w-full bg-sims-pink hover:bg-sims-pink/90 text-white font-bold px-8 py-4 rounded-lg transition-all duration-300 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Upload className="h-5 w-5" />
                      Submit Mod
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
