'use client';

import { ImageUp, Trash } from 'lucide-react';
import { useId, useState, useTransition } from 'react';
import { answerOf } from '@/components/ui/answer-of';
import { Card } from '@/components/ui/card';
import { PillButton } from '@/components/ui/pill-button';
import { useSendForm } from '@/components/ui/use-send-form';
import { removeLogoAction, setLogoAction } from '@/server/settings/actions';
import { BAD_LOGO, MAX_LOGO_BYTES } from '@/server/settings/limits';

/** The business logo: shown, replaced or removed. It goes on every invoice. */
export function LogoCard({ hasLogo }: { hasLogo: boolean }) {
  const fileId = useId();
  // A new address after each change, so the browser shows the new picture.
  const [version, setVersion] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, startRemoving] = useTransition();
  const upload = useSendForm(
    async (form) => {
      // Said here, before sending: a large file would not even reach the CRM.
      const file = form.get('logo');
      if (file instanceof File && file.size > MAX_LOGO_BYTES) {
        return { ok: false, error: BAD_LOGO, fieldErrors: { logo: BAD_LOGO } };
      }
      return answerOf(() => setLogoAction(form));
    },
    () => {
      setProblem(null);
      setVersion((before) => before + 1);
    },
  );

  function remove() {
    startRemoving(async () => {
      const result = await answerOf(() => removeLogoAction());
      setProblem(result.ok ? null : result.error);
    });
  }

  const refused = upload.refusal?.fieldErrors?.logo ?? upload.refusal?.error ?? problem;

  return (
    <section aria-label="Logo">
      <Card title="Logo">
        <div className="flex flex-col gap-4">
          {hasLogo ? (
            // On white in night mode too: this shows the logo as the invoice's paper will.
            // eslint-disable-next-line @next/next/no-img-element -- a picture kept in the database, not a static file
            <img
              src={`/settings/logo?v=${version}`}
              alt="Business logo"
              className="max-h-24 max-w-60 self-start rounded-md bg-white object-contain p-2"
            />
          ) : (
            <p className="text-sm text-ink-soft">No logo yet.</p>
          )}
          <form onSubmit={upload.submit} className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <label htmlFor={fileId} className="text-xs text-ink-soft">
                Logo file
              </label>
              <input
                id={fileId}
                type="file"
                name="logo"
                accept="image/png,image/jpeg"
                className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-panel file:px-3 file:py-1.5 file:text-sm"
              />
            </div>
            <PillButton type="submit" icon={ImageUp} disabled={upload.pending}>
              Upload logo
            </PillButton>
            {hasLogo ? (
              <PillButton icon={Trash} onClick={remove} disabled={removing}>
                Remove logo
              </PillButton>
            ) : null}
          </form>
          <p className="text-xs text-ink-soft">A PNG or JPEG of up to 500 KB, for the invoices.</p>
          {refused ? (
            <p role="alert" className="text-sm text-danger">
              {refused}
            </p>
          ) : null}
        </div>
      </Card>
    </section>
  );
}
