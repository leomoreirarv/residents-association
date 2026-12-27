import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { MembersClient } from "../../api/ticketClient";
import { useAction } from "../../hooks/useAction";
import { roleLabel } from "../../lib/labels";
import { ROLES } from "../../lib/roles";
import { isLoggedOut, ticketErrorMessage } from "../../lib/ticketErrors";
import type { Role, User } from "../../types";
import LoadError from "../LoadError";
import PageTitle from "../PageTitle";
import StatusLine from "../StatusLine";
import "../tickets/tickets.css";
import "./members.css";

interface Props {
  client: MembersClient;
  /** Email address of the admin who is logged in. */
  ownEmail: string;
  /** The admin changed their own role, so the rest of the page must learn about it. */
  onOwnRoleChanged: () => void;
  onSessionEnded: () => void;
}

/** The admin area: who can log in, and with which role. */
export default function MembersPage({
  client,
  ownEmail,
  onOwnRoleChanged,
  onSessionEnded,
}: Props) {
  const [members, setMembers] = useState<User[]>();
  const [loadError, setLoadError] = useState<string>();

  /** Rethrows, so that each form shows its own error. */
  const run = useCallback(
    async (call: Promise<User[]>): Promise<void> => {
      try {
        setMembers(await call);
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
      await run(client.listMembers());
    } catch (cause) {
      setLoadError(ticketErrorMessage(cause));
    }
  }, [client, run]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(email: string, role: Role): Promise<void> {
    await run(client.saveMember(email, role));
    if (email === ownEmail) onOwnRoleChanged();
  }

  return (
    <div className="page">
      <PageTitle title="Members" />
      <StatusLine text={!members && !loadError && "Loading members"} />
      {loadError && <LoadError message={loadError} onRetry={load} />}
      {members && (
        <>
          <AddForm members={members} onAdd={save} />
          <ul className="tickets__list" aria-label="Members">
            {members.map((member) => (
              <MemberRow
                // The role is in the key, so the select starts again from the saved value.
                key={`${member.email} ${member.role}`}
                member={member}
                onSave={(role) => save(member.email, role)}
                onRemove={() => run(client.removeMember(member.email))}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function RoleOptions() {
  return ROLES.map((role) => (
    <option key={role} value={role}>
      {roleLabel(role)}
    </option>
  ));
}

interface AddFormProps {
  members: User[];
  onAdd: (email: string, role: Role) => Promise<void>;
}

function AddForm({ members, onAdd }: AddFormProps) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const { busy, error, start } = useAction();
  const cleaned = email.trim().toLowerCase();
  const known = members.some((member) => member.email === cleaned);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!role || known) return;
    if (await start(() => onAdd(cleaned, role))) {
      setEmail("");
      setRole("");
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2 className="title">Add a member</h2>
      <p className="hint">They log in with this Google address.</p>
      <label className="members__field">
        Email address
        <input
          className="select"
          type="email"
          autoComplete="off"
          required
          value={email}
          disabled={busy}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label className="members__field">
        Role
        <select
          className="select"
          required
          value={role}
          disabled={busy}
          onChange={(event) => setRole(event.target.value as Role)}
        >
          <option value="" disabled>
            Choose a role
          </option>
          <RoleOptions />
        </select>
      </label>
      {(known || error) && (
        <p className="error" role="alert">
          {known ? "This address is already on the list. Change the role below." : error}
        </p>
      )}
      <div>
        <button type="submit" className="button-main" disabled={busy || !cleaned || !role || known}>
          Add member
        </button>
      </div>
    </form>
  );
}

interface MemberRowProps {
  member: User;
  onSave: (role: Role) => Promise<void>;
  onRemove: () => Promise<void>;
}

function MemberRow({ member, onSave, onRemove }: MemberRowProps) {
  const [role, setRole] = useState(member.role);
  const [confirming, setConfirming] = useState(false);
  const { busy, error, start } = useAction();

  function submit(event: FormEvent): void {
    event.preventDefault();
    void start(() => onSave(role));
  }

  return (
    <li className="panel">
      <span className="members__email">
        {member.email}
        {member.isAdmin && <span className="status">Admin</span>}
      </span>
      {confirming ? (
        <div className="ticket__choice">
          <span>Remove this person? They are logged out at once. Their tickets stay.</span>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => void start(onRemove)}
          >
            Yes, remove
          </button>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </div>
      ) : (
        <form className="ticket__choice" onSubmit={submit}>
          <select
            className="select"
            aria-label={`Role of ${member.email}`}
            value={role}
            disabled={busy}
            onChange={(event) => setRole(event.target.value as Role)}
          >
            <RoleOptions />
          </select>
          <button type="submit" className="button" disabled={busy || role === member.role}>
            Save role
          </button>
          {/* The API refuses this for an admin, so nobody can lock the admins out. */}
          {!member.isAdmin && (
            <button
              type="button"
              className="button"
              aria-label={`Remove ${member.email}`}
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              Remove
            </button>
          )}
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
