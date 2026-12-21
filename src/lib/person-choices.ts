// Who can be chosen in a select: a client's or project's owner, a task's
// assignee.

export type Choice = { value: string; label: string };

type TeamMember = { id: string; name: string; active: boolean };

/**
 * Every active person in the order given, after an empty first choice when
 * `noneLabel` names one ("No owner"). The person a record has now is always
 * among the choices, even after being deactivated, so that saving other
 * changes does not quietly take the record away from them.
 * Only ids and names come out: this list is sent to the browser.
 */
export function personChoices(
  people: TeamMember[],
  currentId: string | null,
  noneLabel: string | null,
): Choice[] {
  const choices: Choice[] = noneLabel === null ? [] : [{ value: '', label: noneLabel }];
  for (const person of people) {
    if (person.active) {
      choices.push({ value: person.id, label: person.name });
    } else if (person.id === currentId) {
      choices.push({ value: person.id, label: `${person.name} (deactivated)` });
    }
  }
  return choices;
}
