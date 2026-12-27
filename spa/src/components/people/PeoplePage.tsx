import { useCallback, useEffect, useRef, useState } from "react";
import type { MembersClient } from "../../api/ticketClient";
import { focusTitle } from "../../lib/focus";
import { responsibleLabel, roleLabel } from "../../lib/labels";
import { RESPONSIBLES, ROLES } from "../../lib/roles";
import { isConflict, isLoggedOut, isNotFound, ticketErrorMessage } from "../../lib/ticketErrors";
import type { Responsible, Role, User } from "../../types";
import LoadError from "../LoadError";
import PageTitle from "../PageTitle";
import StatusLine from "../StatusLine";
import AddPersonForm from "./AddPersonForm";
import PeopleTable, { roleSelectId } from "./PeopleTable";
import "./people.css";

interface Props {
  client: MembersClient;
  /** The admin who is logged in. */
  user: User;
  /** Their own role changed, so the menu must learn about it. */
  onUserChanged: (user: User) => void;
  onSessionEnded: () => void;
}

/** Who can log in, and with which role. Only for an admin. */
export default function PeoplePage({ client, user, onUserChanged, onSessionEnded }: Props) {
  const [people, setPeople] = useState<User[]>();
  const [loadError, setLoadError] = useState<string>();
  const [message, setMessage] = useState<string>();
  // Whose select gets the focus after the next list. "" is the title of the page.
  const focusNext = useRef<string>(undefined);

  /** Around every call. Rethrows, so that each form shows its own error. */
  const watch = useCallback(
    async <T,>(call: Promise<T>): Promise<T> => {
      try {
        return await call;
      } catch (cause) {
        if (isLoggedOut(cause)) onSessionEnded();
        throw cause;
      }
    },
    [onSessionEnded],
  );

  const load = useCallback(async () => {
    setLoadError(undefined);
    try {
      setPeople(await watch(client.listMembers()));
    } catch (cause) {
      setLoadError(ticketErrorMessage(cause));
    }
  }, [client, watch]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const own = people?.find(({ email }) => email === user.email);
    if (own && own.role !== user.role) onUserChanged(own);
  }, [people, user, onUserChanged]);

  useEffect(() => {
    if (focusNext.current === undefined) return;
    const select = document.getElementById(roleSelectId(focusNext.current));
    focusNext.current = undefined;
    if (select) select.focus();
    else focusTitle();
  }, [people]);

  if (!people) {
    return (
      <div className="page">
        <PageTitle title="People" />
        <StatusLine text={!loadError && "Loading people"} />
        {loadError && <LoadError message={loadError} onRetry={load} />}
      </div>
    );
  }

  const committee = ROLES.flatMap((role) =>
    role === "resident" ? [] : people.filter((person) => person.role === role),
  );
  const residents = people.filter((person) => person.role === "resident");
  const empty = emptyRoles(people);

  function show(next: User[], text: string, focus?: string): void {
    // Somebody who changes the second table does not see the warning above the first one.
    const newlyEmpty = emptyRoles(next).filter((role) => !empty.includes(role));
    focusNext.current = focus;
    setPeople(next);
    setMessage([text, ...newlyEmpty.map(nobodyIs)].join(" "));
  }

  /** Who gets the focus when this person leaves the page: the next one in the same table. */
  function neighbourOf(person: User): string {
    const table = person.role === "resident" ? residents : committee;
    const index = table.indexOf(person);
    return (table[index + 1] ?? table[index - 1])?.email ?? "";
  }

  async function add(email: string, role: Role): Promise<void> {
    setMessage(undefined);
    try {
      const next = await watch(client.addMember(email, role));
      show(next, `${email} can now log in as ${roleLabel(role)}.`);
    } catch (cause) {
      // Another admin was faster. The new list shows the role that the person has.
      if (isConflict(cause)) setPeople(await watch(client.listMembers()));
      throw cause;
    }
  }

  async function changeRole(person: User, role: Role): Promise<void> {
    const { email } = person;
    setMessage(undefined);
    try {
      const next = await watch(client.changeRole(email, role));
      show(next, `${email} is now ${roleLabel(role)}.`, email);
    } catch (cause) {
      if (!isNotFound(cause)) throw cause;
      const next = await watch(client.listMembers());
      show(next, `${email} is not on the list any more.`, neighbourOf(person));
    }
  }

  async function remove(person: User): Promise<void> {
    setMessage(undefined);
    const next = await watch(client.removeMember(person.email));
    show(next, `${person.email} is removed.`, neighbourOf(person));
  }

  const actions = { onSave: changeRole, onRemove: remove };
  return (
    <div className="page">
      <PageTitle title="People" />
      <div className="people__message">
        <StatusLine success text={message} />
      </div>
      <AddPersonForm people={people} onAdd={add} />
      {empty.length > 0 && (
        <p className="warning">
          {empty.map(nobodyIs).join(" ")} Only an admin and the sender see the tickets for a role
          that nobody has.
        </p>
      )}
      <PeopleTable title="Committee" people={committee} {...actions} />
      <PeopleTable title="Residents" people={residents} {...actions} />
    </div>
  );
}

function emptyRoles(people: User[]): Responsible[] {
  return RESPONSIBLES.filter((role) => !people.some((person) => person.role === role));
}

const nobodyIs = (role: Responsible): string => `Nobody is ${responsibleLabel(role)}.`;
