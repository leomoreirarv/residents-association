import { statusLabel } from "../../lib/labels";
import { isFinished } from "../../lib/status";
import type { TicketStatus } from "../../types";

export default function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span className="status" data-status={status} data-finished={isFinished(status)}>
      {statusLabel(status)}
    </span>
  );
}
