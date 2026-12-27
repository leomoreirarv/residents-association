import { useId, useState, type FormEvent } from "react";
import { useAction } from "../../hooks/useAction";
import type { Role, User } from "../../types";
import SubmitButton from "../SubmitButton";
import RoleOptions from "./RoleOptions";
import "../table.css";

interface Actions {
  onSave: (person: User, role: Role) => Promise<void>;
  onRemove: (person: User) => Promise<void>;
}

interface Props extends Actions {
  title: string;
  people: User[];
}

export const roleSelectId = (email: string): string => `role of ${email}`;

/** Everybody is on the page at once, so the search of the browser finds each address. */
export default function PeopleTable({ title, people, ...actions }: Props) {
  const titleId = useId();

  return (
    <section className="people__group">
      <h2 id={titleId} className="panel__title">
        {title} ({people.length})
      </h2>
      {people.length === 0 ? (
        <p className="panel">Nobody is here yet. Add a person above.</p>
      ) : (
        <div className="table-box">
          <table className="table people__table" role="table" aria-labelledby={titleId}>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">
                  Email address
                </th>
                <th scope="col" role="columnheader">
                  Role
                </th>
                <th scope="col" role="columnheader">
                  <span className="hidden-text">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {people.map((person) => (
                <Row key={person.email} person={person} {...actions} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Row({ person, onSave, onRemove }: Actions & { person: User }) {
  const { email, isAdmin } = person;
  // Only what the admin chose. The rest follows the saved role.
  const [chosen, setChosen] = useState<Role>();
  const role = chosen ?? person.role;
  // undefined: not asked yet. false: asked and cancelled.
  const [asking, setAsking] = useState<boolean>();
  const saving = useAction();
  const removing = useAction();
  const questionId = useId();

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (await saving.start(() => onSave(person, role))) setChosen(undefined);
  }

  function remove(event: FormEvent): void {
    event.preventDefault();
    void removing.start(() => onRemove(person));
  }

  return (
    <tr role="row">
      <td role="cell" className="people__email">
        {email} {isAdmin && <span className="people__admin">Admin</span>}
      </td>
      <td role="cell">
        <form className="people__actions" onSubmit={save}>
          <select
            id={roleSelectId(email)}
            className="select"
            aria-label={`Role of ${email}`}
            value={role}
            onChange={(event) => {
              setChosen(event.target.value as Role);
              saving.clear();
            }}
          >
            <RoleOptions />
          </select>
          {role !== person.role && (
            <SubmitButton className="button" busy={saving.busy} busyLabel="Saving">
              Save role
            </SubmitButton>
          )}
        </form>
        {saving.error && (
          <p className="error" role="alert">
            {saving.error}
          </p>
        )}
      </td>
      <td role="cell">
        {/* The API refuses this for an admin, so nobody can lock the admins out. */}
        {!isAdmin && !asking && (
          <button
            type="button"
            className="button"
            aria-label={`Remove ${email}`}
            // Back here after "Cancel", because that button is gone.
            autoFocus={asking === false}
            onClick={() => setAsking(true)}
          >
            Remove
          </button>
        )}
        {asking && (
          <form onSubmit={remove}>
            <p id={questionId} className="people__question">
              Remove this person? They are logged out at once. Their tickets stay.
            </p>
            <div className="people__actions">
              <button
                type="button"
                className="button"
                autoFocus
                aria-describedby={questionId}
                onClick={() => {
                  setAsking(false);
                  removing.clear();
                }}
              >
                Cancel
              </button>
              <SubmitButton className="button" busy={removing.busy} busyLabel="Removing">
                Yes, remove
              </SubmitButton>
            </div>
            {removing.error && (
              <p className="error" role="alert">
                {removing.error}
              </p>
            )}
          </form>
        )}
      </td>
    </tr>
  );
}
