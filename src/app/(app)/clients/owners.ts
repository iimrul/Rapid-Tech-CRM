// Who can be chosen as a client's owner.

export type OwnerChoice = { value: string; label: string };

type TeamMember = { id: string; name: string; active: boolean };

/**
 * "No owner", then every active person in the order given. A client's current
 * owner is always among the choices, even after being deactivated, so that
 * saving other changes does not quietly take the client away from them.
 * Only ids and names come out: this list is sent to the browser.
 */
export function ownerChoices(people: TeamMember[], currentOwnerId: string | null): OwnerChoice[] {
  const choices: OwnerChoice[] = [{ value: '', label: 'No owner' }];
  for (const person of people) {
    if (person.active) {
      choices.push({ value: person.id, label: person.name });
    } else if (person.id === currentOwnerId) {
      choices.push({ value: person.id, label: `${person.name} (deactivated)` });
    }
  }
  return choices;
}
