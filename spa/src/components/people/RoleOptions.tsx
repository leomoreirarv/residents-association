import { roleLabel } from "../../lib/labels";
import { ROLES } from "../../lib/roles";

export default function RoleOptions() {
  return ROLES.map((role) => (
    <option key={role} value={role}>
      {roleLabel(role)}
    </option>
  ));
}
