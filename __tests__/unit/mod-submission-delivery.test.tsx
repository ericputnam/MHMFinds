/**
 * The submission form asks one question first: "Upload the file" or "Link to
 * it". File mode hides the download link; link mode needs a download link or
 * a blog/source page (either one); a file set aside by switching to links is
 * never sent. The file field follows the chosen game (Sims 4 or Minecraft) and
 * the choice disappears for games we cannot host.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ModSubmissionForm } from '../../components/admin/ModSubmissionForm';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ enabled: true }), { status: 200 })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(initialData: Record<string, unknown> = { title: 'Example', uploadId: 'stale-upload' }) {
  const onSubmit = vi.fn(async () => {});
  const view = render(
    <ModSubmissionForm
      onSubmit={onSubmit}
      allowHostedFile
      showAdminFields={false}
      initialData={initialData as never}
    />,
  );
  const form = view.container.querySelector('form')!;
  const gameSelect = () =>
    Array.from(view.container.querySelectorAll('select')).find((s) =>
      Array.from(s.options).some((o) => o.value === 'Minecraft'),
    )!;
  return { onSubmit, view, form, gameSelect };
}

const radio = (name: string) => screen.getByRole('radio', { name: new RegExp(name) });

describe('file or link choice', () => {
  it('defaults to "Upload the file" once hosting is on, and hides the download link', async () => {
    setup();
    await waitFor(() => expect(radio('Upload the file').getAttribute('aria-checked')).toBe('true'));
    expect(screen.queryByPlaceholderText('https://example.com/download')).toBeNull();
    // Hosting here means nothing to link out to: no source link, no image addresses.
    expect(screen.queryByPlaceholderText('https://patreon.com/post/...')).toBeNull();
    expect(screen.queryByPlaceholderText('https://example.com/image.jpg')).toBeNull();
    expect(screen.getByRole('button', { name: /Upload a thumbnail/ })).toBeTruthy();
    expect(screen.getByText('Your mod file')).toBeTruthy();
  });

  it('file mode needs an uploaded thumbnail, and sends no link fields', async () => {
    const { form, onSubmit } = setup({
      title: 'Example',
      uploadId: 'up-1',
      sourceUrl: 'https://typed-before.example/post',
      downloadUrl: 'https://typed-before.example/dl',
    });
    await waitFor(() => expect(radio('Upload the file').getAttribute('aria-checked')).toBe('true'));
    fireEvent.submit(form);
    await waitFor(() =>
      expect(screen.getByText('Upload a thumbnail', { selector: '.msf-err p' })).toBeTruthy(),
    );
    expect(onSubmit).not.toHaveBeenCalled();
    cleanup();

    const again = setup({
      title: 'Example',
      uploadId: 'up-1',
      thumbnail: 'https://abc.public.blob.vercel-storage.com/creators/u1/images/a.png',
      sourceUrl: 'https://typed-before.example/post',
    });
    await waitFor(() => expect(radio('Upload the file').getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByRole('button', { name: /Replace/ })).toBeTruthy();
    fireEvent.submit(again.form);
    await waitFor(() => expect(again.onSubmit).toHaveBeenCalledTimes(1));
    const sent = (again.onSubmit.mock.calls[0] as unknown[])[0] as { uploadId: unknown; sourceUrl: string; downloadUrl: string };
    expect(sent.uploadId).toBe('up-1');
    expect(sent.sourceUrl).toBe('');
    expect(sent.downloadUrl).toBe('');
  });

  it('link mode keeps the image address fields and offers an upload button', async () => {
    setup();
    await waitFor(() => radio('Link to it'));
    fireEvent.click(radio('Link to it'));
    expect(screen.getAllByPlaceholderText('https://example.com/image.jpg').length).toBe(2);
    expect(screen.getAllByTestId('image-upload-input').length).toBe(2);
  });

  it('in "Upload the file" mode the file is required, so its heading does not say "optional"', async () => {
    setup();
    await waitFor(() => expect(radio('Upload the file').getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByText('Your mod file')).toBeTruthy();
    expect(screen.queryByText(/Host the file on MustHaveMods/)).toBeNull();
    cleanup();

    // Admins too: the form refuses file mode with no file, whoever is filling it in.
    render(<ModSubmissionForm onSubmit={vi.fn(async () => {})} allowHostedFile showAdminFields />);
    await waitFor(() => expect(radio('Upload the file').getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByText('Your mod file')).toBeTruthy();
    expect(screen.queryByText(/Host the file on MustHaveMods/)).toBeNull();
  });

  it('the file field follows the game, and the choice goes away for games we cannot host', async () => {
    const { gameSelect } = setup();
    await waitFor(() => radio('Upload the file'));
    expect(screen.getByText(/Upload your \.package, \.ts4script or \.zip/)).toBeTruthy();

    fireEvent.change(gameSelect(), { target: { value: 'Minecraft' } });
    expect(screen.getByText(/Upload your \.jar, \.mcpack, \.mcaddon, \.mcworld, \.mctemplate or \.zip/)).toBeTruthy();

    fireEvent.change(gameSelect(), { target: { value: 'Stardew Valley' } });
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByPlaceholderText('https://example.com/download')).toBeTruthy();
  });

  it('file mode with no file asks for the file', async () => {
    const { form, onSubmit } = setup({ title: 'Example' });
    await waitFor(() => expect(radio('Upload the file').getAttribute('aria-checked')).toBe('true'));
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByText('Upload the mod file, or switch to "Link to it"')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('link mode needs a download link or a source page, and never sends the set-aside file', async () => {
    const { form, onSubmit } = setup();
    await waitFor(() => radio('Link to it'));
    fireEvent.click(radio('Link to it'));
    expect(screen.getByText(/At least one is required/)).toBeTruthy();

    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByText('Add a download link or a blog/source page')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText('https://patreon.com/post/...'), {
      target: { value: 'https://example.com/my-mod-post' },
    });
    fireEvent.submit(form);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const sent = (onSubmit.mock.calls[0] as unknown[])[0] as { uploadId: unknown; sourceUrl: string; downloadUrl: string };
    expect(sent.uploadId).toBeNull();
    expect(sent.sourceUrl).toBe('https://example.com/my-mod-post');
    expect(sent.downloadUrl).toBe('');
  });

  it('without hosting there is no choice, only the link fields', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ enabled: false }), { status: 200 })));
    setup();
    await waitFor(() => expect(screen.getByText(/At least one is required/)).toBeTruthy());
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});

describe('verified default', () => {
  // The public grid lists only verified mods, so an admin-created mod that
  // starts unverified is reachable by link but missing from browse and search.
  async function submitWith(showAdminFields: boolean, initialData: Record<string, unknown> = {}) {
    const onSubmit = vi.fn(async () => {});
    const view = render(
      <ModSubmissionForm
        onSubmit={onSubmit}
        showAdminFields={showAdminFields}
        initialData={{ title: 'Example', sourceUrl: 'https://example.com/post', ...initialData } as never}
      />,
    );
    fireEvent.submit(view.container.querySelector('form')!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    return (onSubmit.mock.calls[0] as unknown[])[0] as { isVerified: boolean };
  }

  it('an admin creating a mod starts verified', async () => {
    expect((await submitWith(true)).isVerified).toBe(true);
  });

  it('a non-admin submission does not', async () => {
    expect((await submitWith(false)).isVerified).toBe(false);
  });

  it('an explicit value in initialData still wins', async () => {
    expect((await submitWith(true, { isVerified: false })).isVerified).toBe(false);
  });
});
