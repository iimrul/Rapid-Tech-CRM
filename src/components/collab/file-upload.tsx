'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { PillButton } from '@/components/ui/pill-button';
import { FILE_TOO_BIG, MAX_FILE_BYTES } from '@/server/files/names';
import type { Target } from '@/server/targets';

type UploadAnswer = { ok: boolean; error?: string; fieldErrors?: Record<string, string> };

/** Chooses a file and sends it to /files/upload; says plainly when it is refused. */
export function FileUpload({ target }: { target: Target }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const file = form.get('file');
    if (!(file instanceof File) || file.name === '') {
      setProblem('Choose a file.');
      return;
    }
    // Said at once, instead of after sending 25 MB for nothing.
    if (file.size > MAX_FILE_BYTES) {
      setProblem(FILE_TOO_BIG);
      return;
    }
    form.set('kind', target.kind);
    form.set('id', target.id);

    setPending(true);
    setProblem(null);
    try {
      const response = await fetch('/files/upload', { method: 'POST', body: form });
      const answer = (await response.json().catch(() => null)) as UploadAnswer | null;
      if (answer?.ok) {
        formRef.current?.reset();
        router.refresh();
      } else {
        setProblem(
          answer?.fieldErrors?.file ?? answer?.error ?? 'The file could not be added. Please try again.',
        );
      }
    } catch {
      setProblem('The file could not be sent. Check the connection and try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={submit} className="flex flex-wrap items-end gap-3" noValidate>
      <label className="flex min-w-0 flex-col gap-1 text-xs text-ink-soft">
        Add a file (up to 25 MB)
        <input type="file" name="file" className="max-w-full text-sm text-ink" />
      </label>
      <PillButton type="submit" variant="primary" disabled={pending}>
        {pending ? 'Uploading…' : 'Upload'}
      </PillButton>
      {problem ? (
        <p role="alert" className="w-full text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </form>
  );
}
