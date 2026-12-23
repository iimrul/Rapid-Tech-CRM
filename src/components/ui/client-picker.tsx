'use client';

import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import type { Choice } from '@/lib/person-choices';
import { controlClass, fieldAria, FieldShell } from './fields';

type ClientPickerProps = {
  label: string;
  /** The chosen client's id is sent under this name; with nobody chosen, ''. */
  name: string;
  /** Who can be chosen, by id and name. */
  clients: Choice[];
  required?: boolean;
  error?: string;
};

/** At most this many matches show at once: typing more narrows them. */
const SHOWN = 8;

/** The clients whose name holds every word typed, whatever their case. */
export function matchingClients(clients: Choice[], text: string): Choice[] {
  const words = text.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return clients.filter((client) => {
    const name = client.label.toLocaleLowerCase();
    return words.every((word) => name.includes(word));
  });
}

/**
 * A search box for one client: type part of a name, then pick it from the
 * matches with the mouse, or with the arrow keys and Enter (spec 7.5: "search
 * for and pick the client"). Text typed but not picked chooses nobody.
 */
export function ClientPicker({ label, name, clients, required, error }: ClientPickerProps) {
  const id = useId();
  const listId = `${id}-matches`;
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => matchingClients(clients, text).slice(0, SHOWN), [clients, text]);
  const showing = open && matches.length > 0;
  const optionId = (index: number) => `${id}-match-${index}`;

  function choose(client: Choice) {
    setChosen(client);
    setText(client.label);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (showing) setActive((index) => Math.min(index + 1, matches.length - 1));
        else setOpen(true);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive((index) => Math.max(index - 1, 0));
        break;
      case 'Enter':
        // Picks the highlighted match rather than sending the form.
        if (showing) {
          event.preventDefault();
          choose(matches[active]);
        }
        break;
      case 'Escape':
        // Closes the matches; a dialog around them stays open (see Dialog).
        if (showing) {
          event.preventDefault();
          setOpen(false);
        }
        break;
    }
  }

  return (
    <FieldShell id={id} label={label} required={required} error={error} className="relative">
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showing ? optionId(active) : undefined}
        value={text}
        placeholder="Type to search…"
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          setText(event.target.value);
          setChosen(null);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={controlClass}
        {...fieldAria(id, error)}
      />
      <input type="hidden" name={name} value={chosen?.value ?? ''} />
      {showing ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-2xl bg-card p-1 shadow-lg ring-1 ring-line"
        >
          {matches.map((client, index) => (
            <li
              key={client.value}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              // Keeps the focus in the box, so a click picks before the box closes.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(client)}
              onMouseEnter={() => setActive(index)}
              className={cn(
                'cursor-pointer rounded-xl px-3 py-2 text-sm',
                index === active && 'bg-brand-soft',
              )}
            >
              {client.label}
            </li>
          ))}
        </ul>
      ) : null}
      {open && !chosen && text.trim() !== '' && matches.length === 0 ? (
        <p className="text-xs text-ink-soft">No active client matches “{text.trim()}”.</p>
      ) : null}
    </FieldShell>
  );
}
