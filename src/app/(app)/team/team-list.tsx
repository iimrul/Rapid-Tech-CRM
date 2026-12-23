'use client';

import { useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import type { Person } from '@/server/people/service';
import { PersonMenu } from './person-menu';

/** What the Team screen shows about a person. */
export type TeamPerson = Omit<Person, 'createdAt'>;

function PersonRow({ person, isSelf }: { person: TeamPerson; isSelf: boolean }) {
  // Why the last thing tried on this person was refused, if it was.
  const [error, setError] = useState<string | null>(null);
  const isAdmin = person.role === 'admin';

  return (
    <li className={cn('rounded-card bg-card p-4', !person.active && 'bg-card/60')}>
      <div className="flex items-start gap-3">
        <Avatar name={person.name} className={person.active ? undefined : 'opacity-50'} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-base font-medium">{person.name}</p>
            {isSelf ? <Badge tone="neutral">You</Badge> : null}
            <Badge tone={isAdmin ? 'brand' : 'neutral'}>{isAdmin ? 'Admin' : 'Member'}</Badge>
            {person.active ? null : <Badge tone="danger">Deactivated</Badge>}
          </div>
          <p className="truncate text-sm text-ink-soft">{person.email}</p>
          {person.mustChangePassword ? (
            <p className="mt-1 text-xs text-ink-soft">Has not set a password yet</p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
        {/* Your own role and access are for another admin to change. */}
        {isSelf ? null : <PersonMenu person={person} onResult={setError} />}
      </div>
    </li>
  );
}

export function TeamList({ people, viewerId }: { people: TeamPerson[]; viewerId: string }) {
  return (
    <ul className="flex flex-col gap-3">
      {people.map((person) => (
        <PersonRow key={person.id} person={person} isSelf={person.id === viewerId} />
      ))}
    </ul>
  );
}
