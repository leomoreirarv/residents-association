import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type MembersClient } from "../../../src/api/ticketClient";
import MembersPage from "../../../src/components/members/MembersPage";
import type { User } from "../../../src/types";
import { fakeClient } from "../../fakes";

const ana: User = { email: "ana@example.com", role: "resident", isAdmin: true };
const ben: User = { email: "ben@example.com", role: "resident", isAdmin: false };
const sam: User = { email: "sam@example.com", role: "secretary", isAdmin: false };

function setup(overrides: Partial<MembersClient> = {}) {
  const client = fakeClient({ listMembers: vi.fn().mockResolvedValue([ana, ben]), ...overrides });
  const onOwnRoleChanged = vi.fn();
  const onSessionEnded = vi.fn();
  render(
    <MembersPage
      client={client}
      ownEmail={ana.email}
      onOwnRoleChanged={onOwnRoleChanged}
      onSessionEnded={onSessionEnded}
    />,
  );
  return { client, onOwnRoleChanged, onSessionEnded, user: userEvent.setup() };
}

const addButton = () => screen.getByRole("button", { name: "Add member" });

describe("MembersPage", () => {
  it("adds a member with one of the preset roles", async () => {
    const saveMember = vi.fn().mockResolvedValue([ana, ben, sam]);
    const { user, onOwnRoleChanged } = setup({ saveMember });

    const role = await screen.findByLabelText("Role");
    expect([...role.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "Choose a role",
      "Chairperson",
      "Treasurer",
      "Secretary",
      "Resident",
    ]);
    await user.type(screen.getByLabelText("Email address"), "Sam@Example.com");
    expect(addButton()).toBeDisabled(); // no role is chosen for them
    await user.selectOptions(role, "Secretary");
    await user.click(addButton());

    expect(saveMember).toHaveBeenCalledWith("sam@example.com", "secretary");
    expect(await screen.findByText("sam@example.com")).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveValue("");
    expect(onOwnRoleChanged).not.toHaveBeenCalled();
  });

  it("does not add an address twice", async () => {
    const { user } = setup();

    await user.type(await screen.findByLabelText("Email address"), "BEN@example.com");
    await user.selectOptions(screen.getByLabelText("Role"), "Treasurer");

    expect(screen.getByRole("alert")).toHaveTextContent("already on the list");
    expect(addButton()).toBeDisabled();
  });

  it("changes a role, and tells the app when it is your own", async () => {
    const saveMember = vi.fn().mockResolvedValue([{ ...ana, role: "chair_person" }, ben]);
    const { user, onOwnRoleChanged } = setup({ saveMember });

    const select = await screen.findByLabelText("Role of ana@example.com");
    await user.selectOptions(select, "Chairperson");
    const row = select.closest("li")!;
    await user.click(within(row).getByRole("button", { name: "Save role" }));

    expect(saveMember).toHaveBeenCalledWith("ana@example.com", "chair_person");
    expect(onOwnRoleChanged).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Role of ana@example.com")).toHaveValue("chair_person");
  });

  it("asks before it removes a person", async () => {
    const removeMember = vi.fn().mockResolvedValue([ana]);
    const { user } = setup({ removeMember });

    await user.click(await screen.findByRole("button", { name: "Remove ben@example.com" }));
    expect(removeMember).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Yes, remove" }));

    expect(removeMember).toHaveBeenCalledWith("ben@example.com");
    expect(screen.queryByText("ben@example.com")).not.toBeInTheDocument();
  });

  it("does not offer to remove an admin", async () => {
    setup();

    await screen.findByText("ben@example.com");
    expect(screen.queryByRole("button", { name: "Remove ana@example.com" })).toBeNull();
  });

  it("keeps the address when adding fails", async () => {
    const saveMember = vi.fn().mockRejectedValue(new TicketApiError("logged_out", "x"));
    const { user, onSessionEnded } = setup({ saveMember });

    await user.type(await screen.findByLabelText("Email address"), "sam@example.com");
    await user.selectOptions(screen.getByLabelText("Role"), "Secretary");
    await user.click(addButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("You were logged out");
    expect(screen.getByLabelText("Email address")).toHaveValue("sam@example.com");
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });

  it("shows an error when the list cannot be loaded", async () => {
    setup({ listMembers: vi.fn().mockRejectedValue(new TicketApiError("not_allowed", "x")) });

    expect(await screen.findByRole("alert")).toHaveTextContent("Your account cannot do this");
  });
});
