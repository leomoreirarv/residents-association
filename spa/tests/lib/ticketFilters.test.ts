import { describe, expect, it } from "vitest";
import {
  readFilters,
  selectTickets,
  writeFilters,
  type Filters,
} from "../../src/lib/ticketFilters";
import type { HandlerTicket } from "../../src/types";
import { handlerTicket } from "../fakes";

const normal = readFilters("", true);

describe("the address", () => {
  it("is empty at the start: open tickets, newest first", () => {
    expect(normal).toEqual({
      status: "open",
      priority: "",
      type: "",
      responsible: "",
      received: "",
      sort: "received",
      descending: true,
      page: 1,
    });
    expect(writeFilters(normal)).toBe("");
  });

  it.each<Partial<Filters>>([
    { status: "unsorted", page: 3 },
    { priority: "high", type: "complaint", responsible: "treasurer", received: "30" },
    { sort: "received", descending: false },
    { sort: "priority", descending: true },
    { sort: "priority", descending: false },
    { sort: "summary", descending: true },
  ])("gives the same filters back: %o", (some) => {
    const filters = { ...normal, ...some };

    expect(readFilters(writeFilters(filters), true)).toEqual(filters);
  });

  it("ignores values that do not exist", () => {
    const query = "?status=king&priority=1&type=x&responsible=resident&received=8&sort=mood&page=-2";

    expect(readFilters(query, true)).toEqual(normal);
    expect(readFilters("?page=1.5", true).page).toBe(1);
  });

  it("ignores the filters of an admin for everybody else", () => {
    expect(readFilters("?status=unsorted&responsible=treasurer&sort=responsible", false)).toEqual(
      normal,
    );
  });
});

describe("the tickets", () => {
  const now = Date.parse("2026-12-27T12:00:00Z");
  const result = handlerTicket().result!;
  const ticket = (id: number, values: Partial<HandlerTicket>) =>
    handlerTicket({ id, text: "Text", createdAt: `2026-12-${10 + id}T10:00:00Z`, ...values });
  // Newest first, like the answer of the API.
  const tickets = [
    ticket(16, { result: null, responsible: null, text: "Smoke!" }),
    ticket(15, { status: "closed", result: null, responsible: null }),
    ticket(12, { result: { ...result, priority: "low", cardType: "general", summary: "Émile" } }),
    ticket(11, { status: "acting", responsible: "treasurer", createdBy: "Ana@example.com" }),
    ticket(1, { result: { ...result, summary: "bench" } }),
  ];
  const found = (some: Partial<Filters>, search = "") =>
    selectTickets(tickets, { ...normal, ...some }, search, now).map(({ id }) => id);

  it.each<[Partial<Filters>, number[]]>([
    [{}, [16, 12, 11, 1]],
    [{ status: "unsorted" }, [16]],
    [{ status: "closed" }, [15]],
    [{ status: "acting" }, [11]],
    [{ priority: "low" }, [12]],
    [{ type: "urgent" }, [11, 1]],
    [{ responsible: "treasurer" }, [11]],
    [{ received: "7" }, [16, 12, 11]],
    [{ received: "7", type: "urgent" }, [11]],
  ])("filter %o", (some, ids) => {
    expect(found(some)).toEqual(ids);
  });

  it.each([
    ["1", [16, 12, 11, 1]],
    ["#1", [1]],
    [" smoke ", [16]],
    ["BENCH", [1]],
    ["ana@", [11]],
    ["nothing", []],
    ["undefined", []],
  ])("search for %j", (search, ids) => {
    expect(found({}, search)).toEqual(ids);
  });

  it.each<[Filters["sort"], boolean, number[]]>([
    ["received", false, [1, 11, 12, 16]],
    ["id", true, [16, 12, 11, 1]],
    // Equal ones stay newest first in both directions.
    ["priority", true, [11, 1, 12, 16]],
    ["priority", false, [16, 12, 11, 1]],
    ["summary", false, [1, 12, 16, 11]],
    ["resident", false, [11, 16, 12, 1]],
    ["responsible", false, [16, 12, 1, 11]],
    ["status", true, [11, 16, 12, 1]],
  ])("sort by %s, descending %s", (sort, descending, ids) => {
    expect(found({ sort, descending })).toEqual(ids);
  });
});
