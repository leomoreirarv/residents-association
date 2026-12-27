import { useId, useState, type FormEvent } from "react";
import { useAction } from "../../hooks/useAction";
import { addPersonErrorMessage, INVALID_ADDRESS } from "../../lib/ticketErrors";
import type { Role, User } from "../../types";
import SubmitButton from "../SubmitButton";
import RoleOptions from "./RoleOptions";

interface Props {
  people: User[];
  onAdd: (email: string, role: Role) => Promise<void>;
}

export default function AddPersonForm({ people, onAdd }: Props) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const { busy, error, start, clear } = useAction(addPersonErrorMessage);
  const errorId = useId();
  const cleaned = email.trim().toLowerCase();
  // The API checks this too, because the list on the page can be old.
  const known = !busy && people.some((person) => person.email === cleaned);
  // Other errors, such as no connection, are not about the address.
  const wrongAddress = known || error === INVALID_ADDRESS;

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (role && (await start(() => onAdd(cleaned, role)))) {
      setEmail("");
      setRole("");
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <div className="people__add">
        <label className="field people__address">
          Google email address
          <input
            className="select"
            type="email"
            autoComplete="off"
            value={email}
            readOnly={busy}
            aria-invalid={wrongAddress}
            aria-describedby={wrongAddress ? errorId : undefined}
            onChange={(event) => {
              setEmail(event.target.value);
              clear();
            }}
          />
        </label>
        <label className="field">
          Role
          <select
            className="select"
            value={role}
            onChange={(event) => setRole(event.target.value as Role)}
          >
            <option value="" disabled>
              Choose a role
            </option>
            <RoleOptions />
          </select>
        </label>
        <SubmitButton busy={busy} busyLabel="Adding" off={!cleaned || !role || known}>
          Add person
        </SubmitButton>
      </div>
      {(known || error) && (
        <p id={errorId} className="error" role="alert">
          {known ? "This address is already on the list. Change the role below." : error}
        </p>
      )}
    </form>
  );
}
