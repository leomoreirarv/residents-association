import type { User } from "../../types";
import { roleLabel } from "../../lib/labels";

export interface AccountProps {
  user: User;
  logOut: () => void;
  logOutFailed: boolean;
}

interface Props extends AccountProps {
  showRole?: boolean;
}

/** Who is logged in, and the way out. */
export default function Account({ user, logOut, logOutFailed, showRole = false }: Props) {
  return (
    <div className="account">
      {logOutFailed && (
        <p className="error" role="alert">
          Log out failed. Please try again.
        </p>
      )}
      <p className="account__person">
        {showRole && <strong>{rolesOf(user)}</strong>} <span>{user.email}</span>
      </p>
      <button type="button" className="button" onClick={logOut}>
        Log out
      </button>
    </div>
  );
}

function rolesOf({ role, isAdmin }: User): string {
  if (!isAdmin) return roleLabel(role);
  return role === "resident" ? "Admin" : `Admin and ${roleLabel(role)}`;
}
