'use client';

import { useRef, useState, useTransition, type FormEvent } from 'react';
import type { ActionResult } from '@/server/result';
import { answerOf } from './answer-of';

type Refusal = Extract<ActionResult, { ok: false }>;

/**
 * Sends a form to a server action by hand rather than as a form action, so
 * what was typed stays in the fields when the server refuses something.
 * While one send is on its way, another submit is ignored.
 */
export function useSendForm(
  send: (form: FormData) => Promise<ActionResult>,
  onAccepted?: () => void,
) {
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [pending, startTransition] = useTransition();
  const sending = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;

    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      // An action that ends in a redirect never comes back here: the browser
      // is sent on to another page instead. The guard then stays on, on
      // purpose, so a click during the move cannot send the form again.
      // When the server cannot be reached, that comes back as a refusal too.
      const result = await answerOf(() => send(form));
      sending.current = false;
      if (result.ok) {
        setRefusal(null);
        onAccepted?.();
      } else {
        setRefusal(result);
      }
    });
  }

  return { submit, pending, refusal, errors: refusal?.fieldErrors ?? {} };
}
