'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { ImageUploadButton } from '@/components/admin/ImageUploadButton';
import { HostedFileUpload, useHostedUploadsEnabled } from '@/components/creator/HostedFileUpload';
import { hostedGameOf } from '@/lib/modFiles/constants';
import {
  Save,
  Loader2,
  Upload,
  Plus,
  X,
  Link as LinkIcon,
  FileArchive,
} from 'lucide-react';

/** Under the "Verified Mod" checkbox: what the flag actually does. */
export const VERIFIED_HINT = 'Shown in browse and search. Unverified mods open only by their link.';

export interface ModFormData {
  title: string;
  description: string;
  shortDescription: string;
  version: string;
  gameVersion: string;
  category: string;
  tags: string[];
  thumbnail: string;
  images: string[];
  downloadUrl: string;
  sourceUrl: string;
  source: string;
  author: string;
  isFree: boolean;
  price: string;
  currency: string;
  isNSFW: boolean;
  isFeatured: boolean;
  isVerified: boolean;
  /** Verified hosted file to attach (creator submissions, or an admin's own upload). */
  uploadId?: string | null;
}

const CATEGORIES = [
  'Gameplay',
  'Build/Buy',
  'CAS',
  'UI/UX',
  'Script Mod',
  'Traits',
  'Careers',
  'Furniture',
  'Clothing',
  'Hair',
  'Makeup',
  'Accessories',
  'Other',
];

const GAME_VERSIONS = [
  'Sims 4',
  'Stardew Valley',
  'Animal Crossing',
  'Minecraft',
  'Other',
];

interface ModSubmissionFormProps {
  initialData?: Partial<ModFormData>;
  onSubmit: (data: ModFormData) => Promise<void>;
  submitLabel?: string;
  showAdminFields?: boolean;
  /** Show the "host the file on MustHaveMods" field. Only for endpoints that
   *  accept `uploadId` (creator submissions). */
  allowHostedFile?: boolean;
}

export function ModSubmissionForm({
  initialData,
  onSubmit,
  submitLabel = 'Submit',
  showAdminFields = true,
  allowHostedFile = false,
}: ModSubmissionFormProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [imageInput, setImageInput] = useState('');
  /** Where players get the mod: a file hosted here, or links elsewhere. */
  const [delivery, setDelivery] = useState<'file' | 'link'>('link');

  const [formData, setFormData] = useState<ModFormData>({
    title: '',
    description: '',
    shortDescription: '',
    version: '',
    gameVersion: 'Sims 4',
    category: 'Gameplay',
    tags: [],
    thumbnail: '',
    images: [],
    downloadUrl: '',
    sourceUrl: '',
    source: 'Manual',
    author: '',
    isFree: true,
    price: '',
    currency: 'USD',
    isNSFW: false,
    isFeatured: false,
    // The public grid and search list only verified mods. An admin creating a
    // mod is the review, so it starts verified; left unchecked, a new mod was
    // reachable by its link but missing from every grid (Center Stage, 11-11).
    isVerified: showAdminFields,
    ...initialData,
  });

  const hostingEnabled = useHostedUploadsEnabled(!allowHostedFile);
  const canHost = allowHostedFile && hostingEnabled === true && hostedGameOf(formData.gameVersion) !== null;
  const fileMode = canHost && delivery === 'file';
  /** A creator hosting the file here: images are uploaded, not linked, and
   *  there is nothing to link out to. Admins keep every field. */
  const uploadOnly = fileMode && !showAdminFields;
  const imageTarget = showAdminFields ? 'admin' : 'creator';

  // Default to "Upload the file" once hosting is known to be on. Only the
  // first time: after that the creator's own choice sticks.
  const [deliveryTouched, setDeliveryTouched] = useState(false);
  useEffect(() => {
    if (hostingEnabled === true && allowHostedFile && !deliveryTouched) setDelivery('file');
  }, [hostingEnabled, allowHostedFile, deliveryTouched]);

  const chooseDelivery = (next: 'file' | 'link') => {
    setDeliveryTouched(true);
    setDelivery(next);
  };

  // Update form data when initialData changes
  useEffect(() => {
    if (initialData) {
      setFormData((prev) => ({ ...prev, ...initialData }));
    }
  }, [initialData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Validate required fields
      if (!formData.title.trim()) {
        throw new Error('Title is required');
      }
      if (fileMode) {
        if (!formData.uploadId) throw new Error('Upload the mod file, or switch to "Link to it"');
        if (uploadOnly && !formData.thumbnail.trim()) throw new Error('Upload a thumbnail');
      } else if (!formData.downloadUrl.trim() && !formData.sourceUrl.trim()) {
        throw new Error('Add a download link or a blog/source page');
      }

      // A file left over from "Upload the file" is not sent once the creator
      // switched to links, so the server never attaches a file they set aside.
      // In upload-only mode the link fields are hidden, so nothing typed there
      // earlier (in link mode) is sent.
      await onSubmit(
        !fileMode
          ? { ...formData, uploadId: null }
          : uploadOnly
            ? { ...formData, downloadUrl: '', sourceUrl: '' }
            : formData
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit');
    } finally {
      setLoading(false);
    }
  };

  const addTag = () => {
    if (tagInput.trim() && !formData.tags.includes(tagInput.trim())) {
      setFormData({
        ...formData,
        tags: [...formData.tags, tagInput.trim()],
      });
      setTagInput('');
    }
  };

  const removeTag = (tag: string) => {
    setFormData({
      ...formData,
      tags: formData.tags.filter((t) => t !== tag),
    });
  };

  const addImage = () => {
    if (imageInput.trim() && !formData.images.includes(imageInput.trim())) {
      setFormData({
        ...formData,
        images: [...formData.images, imageInput.trim()],
      });
      setImageInput('');
    }
  };

  const addUploadedImage = (url: string) => {
    setFormData((prev) =>
      prev.images.includes(url) ? prev : { ...prev, images: [...prev.images, url] }
    );
  };

  const removeImage = (image: string) => {
    setFormData({
      ...formData,
      images: formData.images.filter((img) => img !== image),
    });
  };

  return (
    <>
      {/* Error Message */}
      {error && (
        <div className="msf-err bg-red-500/10 border border-red-500/20 rounded-xl p-4">
          <p className="text-red-500">{error}</p>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Information */}
        <div className="msf-sec bg-slate-900 border border-slate-800 rounded-xl p-6">
          <h2 className="msf-h text-xl font-bold text-white mb-6">Basic Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Title */}
            <div className="md:col-span-2">
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                placeholder="Enter mod title"
              />
            </div>

            {/* Short Description */}
            <div className="md:col-span-2">
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Short Description <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.shortDescription}
                onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                placeholder="Brief one-line description"
                maxLength={150}
              />
            </div>

            {/* Description */}
            <div className="md:col-span-2">
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Full Description <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={6}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent resize-none"
                placeholder="Detailed description of the mod"
              />
            </div>

            {/* Author */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Author/Creator <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.author}
                onChange={(e) => setFormData({ ...formData, author: e.target.value })}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                placeholder="Creator name"
              />
            </div>

            {/* Source */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Source Platform
              </label>
              <select
                value={formData.source}
                onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
              >
                <option value="Manual">Manual Entry</option>
                <option value="Patreon">Patreon</option>
                <option value="CurseForge">CurseForge</option>
                <option value="Tumblr">Tumblr</option>
                <option value="ModTheSims">ModTheSims</option>
                <option value="The Sims Resource">The Sims Resource</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* Category */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Game Version */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Game Version
              </label>
              <select
                value={formData.gameVersion}
                onChange={(e) => setFormData({ ...formData, gameVersion: e.target.value })}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
              >
                {GAME_VERSIONS.map((version) => (
                  <option key={version} value={version}>
                    {version}
                  </option>
                ))}
              </select>
            </div>

            {/* Mod Version */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Mod Version
              </label>
              <input
                type="text"
                value={formData.version}
                onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                placeholder="e.g., 1.0.0"
              />
            </div>

            {/* Currency */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Currency
              </label>
              <select
                value={formData.currency}
                onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                className="msf-in w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                disabled={formData.isFree}
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>
        </div>

        {/* URLs and Media */}
        <div className="msf-sec bg-slate-900 border border-slate-800 rounded-xl p-6">
          <h2 className="msf-h text-xl font-bold text-white mb-6">{uploadOnly ? 'Images' : 'URLs and Media'}</h2>
          <div className="space-y-4">
            {canHost && (
              <div>
                <p className="msf-lbl mb-2 text-sm font-semibold text-slate-300">
                  How do players get the mod? <span className="text-red-500">*</span>
                </p>
                <div role="radiogroup" aria-label="How players get the mod" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      { value: 'file', label: 'Upload the file', hint: 'Players download it from MustHaveMods', Icon: FileArchive },
                      { value: 'link', label: 'Link to it', hint: 'Players go to your download or blog page', Icon: LinkIcon },
                    ] as const
                  ).map(({ value, label, hint, Icon }) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={delivery === value}
                      disabled={loading}
                      onClick={() => chooseDelivery(value)}
                      className={`msf-opt flex items-start gap-3 rounded-lg border p-3 text-left transition-colors disabled:opacity-50 ${
                        delivery === value
                          ? 'border-sims-pink bg-sims-pink/10'
                          : 'border-slate-700 bg-slate-800 hover:border-slate-500'
                      }`}
                    >
                      <Icon className={`mt-0.5 h-5 w-5 flex-shrink-0 ${delivery === value ? 'text-sims-pink' : 'text-slate-400'}`} />
                      <span>
                        <span className="block text-sm font-semibold text-white">{label}</span>
                        <span className="block text-xs text-slate-400">{hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Kept mounted in link mode so a checked file survives a toggle back. */}
            {allowHostedFile && (
              <div hidden={!fileMode}>
                <HostedFileUpload
                  enabled={canHost}
                  gameVersion={formData.gameVersion}
                  disabled={loading}
                  publishesOnSubmit={showAdminFields}
                  required={fileMode}
                  onChange={(uploadId) => setFormData((prev) => ({ ...prev, uploadId }))}
                />
              </div>
            )}

            {/* Download URL: link mode only */}
            {!fileMode && (
              <div>
                <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">Download URL</label>
                <div className="relative">
                  <LinkIcon className="msf-ic absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                  <input
                    type="url"
                    value={formData.downloadUrl}
                    onChange={(e) => setFormData({ ...formData, downloadUrl: e.target.value })}
                    className="msf-in w-full pl-10 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                    placeholder="https://example.com/download"
                  />
                </div>
              </div>
            )}

            {/* Source URL: needed in link mode unless there is a download link. A
                creator hosting the file here has nothing to link out to; an
                admin may still add a credit link. */}
            {!uploadOnly && (
              <div>
                <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                  Blog or Source URL{' '}
                  <span className="font-normal text-slate-500">{fileMode ? '(optional credit)' : ''}</span>
                </label>
                <div className="relative">
                  <LinkIcon className="msf-ic absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                  <input
                    type="url"
                    value={formData.sourceUrl}
                    onChange={(e) => setFormData({ ...formData, sourceUrl: e.target.value })}
                    className="msf-in w-full pl-10 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                    placeholder="https://patreon.com/post/..."
                  />
                </div>
                {!fileMode && (
                  <p className="msf-hint mt-1 text-xs text-slate-400">
                    Add a download link, a blog or source page, or both. At least one is required.
                  </p>
                )}
              </div>
            )}

            {/* Thumbnail */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Thumbnail <span className="text-red-500">*</span>
              </label>
              {uploadOnly ? (
                formData.thumbnail ? (
                  <div className="msf-thumb flex items-end gap-3">
                    <Image
                      src={formData.thumbnail}
                      alt="Thumbnail preview"
                      width={160}
                      height={160}
                      unoptimized
                      className="msf-prev w-40 h-40 object-cover rounded-lg border border-slate-700"
                    />
                    <div className="flex flex-col gap-2">
                      <ImageUploadButton
                        target={imageTarget}
                        label="Replace"
                        disabled={loading}
                        onUploaded={(url) => setFormData((prev) => ({ ...prev, thumbnail: url }))}
                      />
                      <button
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, thumbnail: '' }))}
                        className="msf-cancel px-4 py-2 text-sm text-slate-300 border border-slate-700 rounded-lg"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <ImageUploadButton
                    variant="tile"
                    target={imageTarget}
                    label="Upload a thumbnail"
                    tileHint="The image on your mod card. JPG, PNG, WebP, GIF or AVIF, up to 15 MB."
                    disabled={loading}
                    onUploaded={(url) => setFormData((prev) => ({ ...prev, thumbnail: url }))}
                  />
                )
              ) : (
                <>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Upload className="msf-ic absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                      <input
                        type="url"
                        required
                        value={formData.thumbnail}
                        onChange={(e) => setFormData({ ...formData, thumbnail: e.target.value })}
                        className="msf-in w-full pl-10 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                        placeholder="https://example.com/image.jpg"
                      />
                    </div>
                    <ImageUploadButton
                      target={imageTarget}
                      disabled={loading}
                      onUploaded={(url) => setFormData((prev) => ({ ...prev, thumbnail: url }))}
                    />
                  </div>
                  <p className="msf-hint mt-1 text-xs text-slate-400">
                    Paste an image address or upload a file. For Patreon, save the image and upload it — Patreon
                    image addresses expire.
                  </p>
                  {formData.thumbnail && (
                    <div className="mt-3">
                      <Image
                        src={formData.thumbnail}
                        alt="Thumbnail preview"
                        width={128}
                        height={128}
                        unoptimized
                        className="w-32 h-32 object-cover rounded-lg border border-slate-700"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Additional Images */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                {uploadOnly ? 'More images' : 'Additional Images'}{' '}
                {uploadOnly && <span className="font-normal text-slate-500">(optional)</span>}
              </label>
              {!uploadOnly && (
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Upload className="msf-ic absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                    <input
                      type="url"
                      value={imageInput}
                      onChange={(e) => setImageInput(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addImage())}
                      className="msf-in w-full pl-10 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                      placeholder="https://example.com/image.jpg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addImage}
                    aria-label="Add image address"
                    className="msf-add px-4 py-3 bg-sims-pink hover:bg-sims-pink/90 text-white rounded-lg transition-colors"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                  <ImageUploadButton
                    multiple
                    label="Upload"
                    target={imageTarget}
                    disabled={loading}
                    onUploaded={addUploadedImage}
                  />
                </div>
              )}
              {(formData.images.length > 0 || uploadOnly) && (
                <div className="msf-gallery mt-3 flex flex-wrap gap-2">
                  {formData.images.map((img, idx) => (
                    <div key={img} className="relative group">
                      <Image
                        src={img}
                        alt={`Image ${idx + 1}`}
                        width={96}
                        height={96}
                        unoptimized
                        className="msf-prev w-24 h-24 object-cover rounded-lg border border-slate-700"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(img)}
                        aria-label={`Remove image ${idx + 1}`}
                        className={`msf-rm absolute -top-2 -right-2 p-1 bg-red-500 text-white rounded-full transition-opacity ${
                          uploadOnly ? '' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {uploadOnly && (
                    <div className="msf-gallery-add w-24">
                      <ImageUploadButton
                        variant="tile"
                        multiple
                        target={imageTarget}
                        label="Add"
                        disabled={loading}
                        onUploaded={addUploadedImage}
                      />
                    </div>
                  )}
                </div>
              )}
              {uploadOnly && (
                <p className="msf-hint mt-2 text-xs text-slate-400">
                  Previews, swatches or in-game shots. They appear in the gallery on your mod page.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Tags and Pricing */}
        <div className="msf-sec bg-slate-900 border border-slate-800 rounded-xl p-6">
          <h2 className="msf-h text-xl font-bold text-white mb-6">Tags and Pricing</h2>
          <div className="space-y-4">
            {/* Tags */}
            <div>
              <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                Tags
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                  className="msf-in flex-1 px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                  placeholder="Add a tag"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="msf-add px-4 py-3 bg-sims-pink hover:bg-sims-pink/90 text-white rounded-lg transition-colors"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
              {formData.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {formData.tags.map((tag) => (
                    <span
                      key={tag}
                      className="msf-tag inline-flex items-center gap-1 px-3 py-1 bg-sims-blue/10 text-sims-blue rounded-full text-sm"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        className="hover:text-red-500 transition-colors"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Free Toggle */}
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="isFree"
                checked={formData.isFree}
                onChange={(e) => setFormData({ ...formData, isFree: e.target.checked, price: '' })}
                className="msf-chk w-5 h-5 text-sims-pink bg-slate-800 border-slate-700 rounded focus:ring-sims-pink"
              />
              <label htmlFor="isFree" className="text-sm font-semibold text-slate-300">
                Free Mod
              </label>
            </div>

            {/* Price */}
            {!formData.isFree && (
              <div>
                <label className="msf-lbl block text-sm font-semibold text-slate-300 mb-2">
                  Price
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 text-lg">
                    {formData.currency === 'USD' ? '$' : formData.currency === 'EUR' ? '€' : '£'}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    className="msf-in flex-1 px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sims-pink focus:border-transparent"
                    placeholder="0.00"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Settings - Only show for admins */}
        {showAdminFields && (
          <div className="msf-sec bg-slate-900 border border-slate-800 rounded-xl p-6">
            <h2 className="msf-h text-xl font-bold text-white mb-6">Settings</h2>
            <div className="space-y-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isFeatured}
                  onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                  className="msf-chk w-5 h-5 text-sims-pink bg-slate-800 border-slate-700 rounded focus:ring-sims-pink"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-300">Featured Mod</p>
                  <p className="msf-hint text-xs text-slate-400">Display prominently on the homepage</p>
                </div>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isVerified}
                  onChange={(e) => setFormData({ ...formData, isVerified: e.target.checked })}
                  className="msf-chk w-5 h-5 text-sims-pink bg-slate-800 border-slate-700 rounded focus:ring-sims-pink"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-300">Verified Mod</p>
                  <p className="msf-hint text-xs text-slate-400">{VERIFIED_HINT}</p>
                </div>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isNSFW}
                  onChange={(e) => setFormData({ ...formData, isNSFW: e.target.checked })}
                  className="msf-chk w-5 h-5 text-sims-pink bg-slate-800 border-slate-700 rounded focus:ring-sims-pink"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-300">NSFW Content</p>
                  <p className="msf-hint text-xs text-slate-400">Mark as adult/18+ content</p>
                </div>
              </label>
            </div>
          </div>
        )}

        {/* Non-admin NSFW toggle */}
        {!showAdminFields && (
          <div className="msf-sec bg-slate-900 border border-slate-800 rounded-xl p-6">
            <h2 className="msf-h text-xl font-bold text-white mb-6">Content Rating</h2>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isNSFW}
                onChange={(e) => setFormData({ ...formData, isNSFW: e.target.checked })}
                className="msf-chk w-5 h-5 text-sims-pink bg-slate-800 border-slate-700 rounded focus:ring-sims-pink"
              />
              <div>
                <p className="text-sm font-semibold text-slate-300">NSFW Content</p>
                <p className="msf-hint text-xs text-slate-400">Mark as adult/18+ content</p>
              </div>
            </label>
          </div>
        )}

        {/* Submit Button */}
        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={loading}
            className="msf-submit flex items-center gap-2 px-6 py-3 bg-sims-pink hover:bg-sims-pink/90 text-white font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Save className="h-5 w-5" />
                {submitLabel}
              </>
            )}
          </button>
        </div>
      </form>
    </>
  );
}
