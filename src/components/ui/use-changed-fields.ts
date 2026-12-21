'use client';

import { useState } from 'react';

const NOTHING_CHANGED: ReadonlySet<string> = new Set();

/**
 * Keeps track of which fields of an edit form were changed and not saved yet,
 * so a save sends only those: it can never put back an old copy of a field
 * that someone else has changed since the page was opened.
 *
 * `stored` is what the server holds, as one string. `formKey` follows it (use
 * it as the form's `key`, so the form is rebuilt when a save tidies what was
 * typed or a colleague saves something), but never while this page has
 * changes of its own that are not saved yet.
 */
export function useChangedFields(stored: string) {
  const [changed, setChanged] = useState<ReadonlySet<string>>(NOTHING_CHANGED);
  const [formKey, setFormKey] = useState(stored);
  if (formKey !== stored && changed.size === 0) setFormKey(stored);

  /** Call from the form's onInput with the name of the field that changed. */
  function noteChange(field: string) {
    if (field === '') return;
    // Built on the latest set, so two fields changed in quick succession both count.
    setChanged((before) => (before.has(field) ? before : new Set(before).add(field)));
  }

  /**
   * The form's data, cut down to the fields that were changed. A field with
   * several values (ticked boxes of one name) keeps every one of them.
   */
  function onlyChanged(form: FormData): FormData {
    const kept = new FormData();
    for (const name of changed) {
      for (const value of form.getAll(name)) kept.append(name, value);
    }
    return kept;
  }

  /** Call when a save was accepted: nothing is unsaved any more. */
  function clear() {
    setChanged(NOTHING_CHANGED);
  }

  return { changed, formKey, noteChange, onlyChanged, clear };
}
