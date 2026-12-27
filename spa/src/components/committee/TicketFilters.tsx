import { useId, useState } from "react";
import {
  CARD_TYPES,
  PRIORITIES,
  cardTypeLabel,
  priorityLabel,
  responsibleLabel,
} from "../../lib/labels";
import { RESPONSIBLES } from "../../lib/roles";
import { NO_FILTERS, type Filters, type SortKey } from "../../lib/ticketFilters";
import ActionButton from "../ActionButton";
import { columnsFor } from "./columns";

interface Props {
  filters: Filters;
  search: string;
  isAdmin: boolean;
  onChange: (values: Partial<Filters>) => void;
  onSearch: (text: string) => void;
}

/** On a small screen, only the search, "Sort by" and the button "Filters" show at first. */
export default function TicketFilters({ filters, search, isAdmin, onChange, onSearch }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const names = Object.keys(NO_FILTERS) as (keyof typeof NO_FILTERS)[];
  const count = names.filter((name) => filters[name]).length;

  return (
    <div className="filters">
      <label className="field filters__search">
        Search
        <input
          className="select"
          type="search"
          // The browser would offer earlier searches to the next person on this computer.
          autoComplete="off"
          placeholder="Number, text or resident"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      </label>
      <label className="field filters__small">
        Sort by
        <select
          className="select"
          value={`${filters.sort} ${filters.descending ? 1 : 0}`}
          onChange={(event) => {
            const [sort, order] = event.target.value.split(" ");
            onChange({ sort: sort as SortKey, descending: order === "1" });
          }}
        >
          {columnsFor(isAdmin).flatMap(({ key, label, orders }) =>
            orders.map((order, index) => (
              <option key={`${key} ${index}`} value={`${key} ${index}`}>
                {label}, {order}
              </option>
            )),
          )}
        </select>
      </label>
      <button
        type="button"
        className="button filters__small"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        {count > 0 ? `Filters (${count})` : "Filters"}
      </button>
      <div id={panelId} className="filters__more" data-open={open}>
        <Choice
          label="Priority"
          any="Any"
          value={filters.priority}
          options={PRIORITIES.map((value) => [value, priorityLabel(value)])}
          onChange={(priority) => onChange({ priority })}
        />
        <Choice
          label="Type"
          any="Any"
          value={filters.type}
          options={CARD_TYPES.map((value) => [value, cardTypeLabel(value)])}
          onChange={(type) => onChange({ type })}
        />
        {isAdmin && (
          <Choice
            label="Responsible"
            any="Anyone"
            value={filters.responsible}
            options={RESPONSIBLES.map((value) => [value, responsibleLabel(value)])}
            onChange={(responsible) => onChange({ responsible })}
          />
        )}
        <Choice
          label="Received"
          any="Any time"
          value={filters.received}
          options={[
            ["7", "Last 7 days"],
            ["30", "Last 30 days"],
          ]}
          onChange={(received) => onChange({ received })}
        />
        <ActionButton
          off={count === 0 && !search}
          onClick={() => {
            onSearch("");
            onChange(NO_FILTERS);
          }}
        >
          Clear filters
        </ActionButton>
      </div>
    </div>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  any: string;
  value: T | "";
  options: [T, string][];
  onChange: (value: T | "") => void;
}

/** A filter saves nothing, so it works at once. */
function Choice<T extends string>({ label, any, value, options, onChange }: ChoiceProps<T>) {
  return (
    <label className="field">
      {label}
      <select
        className="select"
        value={value}
        onChange={(event) => onChange(event.target.value as T | "")}
      >
        <option value="">{any}</option>
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
