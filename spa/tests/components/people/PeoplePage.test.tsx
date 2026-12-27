import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type MembersClient } from "../../../src/api/ticketClient";
import PeoplePage from "../../../src/components/people/PeoplePage";
import type { User } from "../../../src/types";
import { fakeClient } from "../../fakes";

const person = (name: string, role: User["role"], isAdmin = false): User => ({
  email: `${name}@example.com`,
  role,
  isAdmin,
});
const ana = person("ana", "resident", true);
const ben = person("ben", "resident");
const cleo = person("cleo", "resident");
const rita = person("rita", "chair_person");
const sam = person("sam", "secretary");
const tina = person("tina", "treasurer");
// In the order of the API: by the name of the role, then by address.
const everybody = [rita, ana, ben, cleo, sam, tina];

function setup(overrides: Partial<MembersClient> = {}, people = everybody) {
  const client = fakeClient({ listMembers: vi.fn().mockResolvedValue(people), ...overrides });
  const onUserChanged = vi.fn();
  const onSessionEnded = vi.fn();
  render(
    <PeoplePage
      client={client}
      user={ana}
      onUserChanged={onUserChanged}
      onSessionEnded={onSessionEnded}
    />,
  );
  return { client, onUserChanged, onSessionEnded, user: userEvent.setup() };
}

const answer = (...people: User[]) => vi.fn().mockResolvedValue(people);
const refuse = (kind: "invalid" | "conflict" | "not_found" | "logged_out" | "network") =>
  vi.fn().mockRejectedValue(new TicketApiError(kind, "x"));
const table = (name: RegExp) => screen.getByRole("table", { name });
const emails = (name: RegExp) =>
  within(table(name))
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent!.trim());
const roleOf = (who: User) => screen.findByLabelText(`Role of ${who.email}`);
const button = (name: string) => screen.getByRole("button", { name });
const message = (text: string) => screen.findByText(text, { selector: "[role=status]" });

describe("the lists", () => {
  it("has a table for the committee and one for the residents", async () => {
    setup();
    await roleOf(ben);

    expect(screen.getByRole("heading", { level: 1, name: "People" })).toBeVisible();
    expect(emails(/Committee \(3\)/)).toEqual([rita.email, tina.email, sam.email]);
    expect(emails(/Residents \(3\)/)).toEqual([`${ana.email} Admin`, ben.email, cleo.email]);
    expect(screen.queryByText(/Nobody is/)).not.toBeInTheDocument();
  });

  it("warns about a role that nobody has", async () => {
    setup({}, [ana, sam]);

    expect(await screen.findByText(/Nobody is Chairperson. Nobody is Treasurer. Only an/)).toBeVisible();
  });

  it("shows an error when the list cannot be loaded", async () => {
    setup({ listMembers: refuse("network") });

    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server");
    expect(button("Try again")).toBeVisible();
  });

  it("tells the app when the own role is not the one it knows", async () => {
    const own: User = { ...ana, role: "treasurer" };
    const { onUserChanged } = setup({}, [own, ben]);
    await roleOf(ben);

    expect(onUserChanged).toHaveBeenCalledExactlyOnceWith(own);
  });
});

describe("adding a person", () => {
  const address = () => screen.findByLabelText("Google email address");

  it("needs an address and a role", async () => {
    const dora = person("dora", "secretary");
    const addMember = answer(...everybody, dora);
    const { user, client, onUserChanged } = setup({ addMember });

    await user.type(await address(), "Dora@Example.com");
    expect(button("Add person")).toHaveAttribute("aria-disabled", "true");
    await user.click(button("Add person"));
    expect(addMember).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByLabelText("Role"), "Secretary");
    await user.click(button("Add person"));

    expect(addMember).toHaveBeenCalledWith("dora@example.com", "secretary");
    expect(client.changeRole).not.toHaveBeenCalled();
    expect(await message("dora@example.com can now log in as Secretary.")).toBeVisible();
    expect(emails(/Committee/)).toContain("dora@example.com");
    expect(await address()).toHaveValue("");
    expect(button("Add person")).toHaveFocus();
    expect(onUserChanged).not.toHaveBeenCalled();
  });

  it("does not add an address that is on the list", async () => {
    const { user, client } = setup();

    await user.type(await address(), "BEN@example.com");
    await user.selectOptions(screen.getByLabelText("Role"), "Treasurer");
    await user.click(button("Add person"));

    expect(screen.getByRole("alert")).toHaveTextContent("already on the list");
    expect(client.addMember).not.toHaveBeenCalled();
  });

  it("shows the new list when another admin was faster", async () => {
    const dora = person("dora", "resident");
    const listMembers = vi
      .fn()
      .mockResolvedValueOnce(everybody)
      .mockResolvedValue([...everybody, dora]);
    const { user } = setup({ listMembers, addMember: refuse("conflict") });

    await user.type(await address(), "dora@example.com");
    await user.selectOptions(screen.getByLabelText("Role"), "Treasurer");
    await user.click(button("Add person"));

    expect(await screen.findByRole("alert")).toHaveTextContent("already on the list");
    expect(await roleOf(dora)).toHaveValue("resident");
    await user.type(await address(), "x");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says so at the field when the API refuses the address", async () => {
    const { user } = setup({ addMember: refuse("invalid") });

    await user.type(await address(), "dora@example.com");
    await user.selectOptions(screen.getByLabelText("Role"), "Secretary");
    expect(await address()).toBeValid();
    await user.click(button("Add person"));

    const text = "This is not a valid email address. Check it and try again.";
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(await address()).toBeInvalid();
    expect(await address()).toHaveAccessibleDescription(text);
  });

  it("keeps the address when the session ended", async () => {
    const { user, onSessionEnded } = setup({ addMember: refuse("logged_out") });

    await user.type(await address(), "dora@example.com");
    await user.selectOptions(screen.getByLabelText("Role"), "Secretary");
    await user.click(button("Add person"));

    expect(await screen.findByRole("alert")).toHaveTextContent("You were logged out");
    expect(await address()).toHaveValue("dora@example.com");
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });
});

describe("changing a role", () => {
  it("needs the button, and the focus follows the person to the other table", async () => {
    const changeRole = answer(rita, ana, cleo, sam, { ...ben, role: "treasurer" }, tina);
    const { user } = setup({ changeRole });

    await user.selectOptions(await roleOf(ben), "Treasurer");
    expect(changeRole).not.toHaveBeenCalled();
    await user.click(button("Save role"));

    expect(changeRole).toHaveBeenCalledWith(ben.email, "treasurer");
    expect(await message("ben@example.com is now Treasurer.")).toBeVisible();
    expect(emails(/Committee \(4\)/)).toContain(ben.email);
    expect(await roleOf(ben)).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Save role" })).not.toBeInTheDocument();
  });

  it("offers no button for the saved role, and keeps the choice in another row", async () => {
    const changeRole = answer(rita, ana, ben, cleo, { ...sam, role: "treasurer" }, tina);
    const { user } = setup({ changeRole });
    await user.selectOptions(await roleOf(ben), "Secretary");
    await user.selectOptions(await roleOf(ben), "Resident");
    expect(screen.queryByRole("button", { name: "Save role" })).not.toBeInTheDocument();
    await user.selectOptions(await roleOf(cleo), "Chairperson");

    await user.selectOptions(await roleOf(sam), "Treasurer");
    await user.click(screen.getAllByRole("button", { name: "Save role" })[0]);

    // Sam was the only secretary.
    expect(await message("sam@example.com is now Treasurer. Nobody is Secretary.")).toBeVisible();
    expect(await roleOf(sam)).toHaveFocus();
    expect(await roleOf(cleo)).toHaveValue("chair_person");
  });

  it("tells the app about the own role", async () => {
    const own: User = { ...ana, role: "secretary" };
    const { user, onUserChanged } = setup({ changeRole: answer(own, ben) });

    await user.selectOptions(await roleOf(ana), "Secretary");
    await user.click(button("Save role"));

    expect(onUserChanged).toHaveBeenCalledWith(own);
  });

  it("keeps the choice when saving fails", async () => {
    const { user } = setup({ changeRole: refuse("network") });

    await user.selectOptions(await roleOf(ben), "Treasurer");
    await user.click(button("Save role"));

    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server");
    expect(await roleOf(ben)).toHaveValue("treasurer");
    expect(button("Save role")).toHaveFocus();
    await user.selectOptions(await roleOf(ben), "Secretary");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says so when another admin has removed the person", async () => {
    const listMembers = vi
      .fn()
      .mockResolvedValueOnce(everybody)
      .mockResolvedValue(everybody.filter((one) => one !== ben));
    const { user } = setup({ listMembers, changeRole: refuse("not_found") });

    await user.selectOptions(await roleOf(ben), "Treasurer");
    await user.click(button("Save role"));

    expect(await message("ben@example.com is not on the list any more.")).toBeVisible();
    expect(screen.queryByLabelText("Role of ben@example.com")).not.toBeInTheDocument();
    expect(await roleOf(cleo)).toHaveFocus();
  });
});

describe("removing a person", () => {
  const ask = async (user: ReturnType<typeof userEvent.setup>, who: User) => {
    await roleOf(who);
    await user.click(button(`Remove ${who.email}`));
  };

  it("asks first, in the same place", async () => {
    const removeMember = answer(rita, ana, cleo, sam, tina);
    const { user } = setup({ removeMember });

    await ask(user, ben);
    expect(removeMember).not.toHaveBeenCalled();
    expect(button("Cancel")).toHaveFocus();
    expect(button("Cancel")).toHaveAccessibleDescription(/^Remove this person\? They are logged/);
    await user.click(button("Yes, remove"));

    expect(removeMember).toHaveBeenCalledWith(ben.email);
    expect(await message("ben@example.com is removed.")).toBeVisible();
    expect(screen.queryByText(ben.email)).not.toBeInTheDocument();
    // The next person in the table.
    expect(await roleOf(cleo)).toHaveFocus();
  });

  it("goes back to the button after Cancel", async () => {
    const { user, client } = setup();

    await ask(user, ben);
    await user.click(button("Cancel"));

    expect(button("Remove ben@example.com")).toHaveFocus();
    expect(client.removeMember).not.toHaveBeenCalled();
  });

  it("shows a failed remove next to its button, until Cancel", async () => {
    const { user } = setup({ removeMember: refuse("network") });

    await ask(user, ben);
    await user.click(button("Yes, remove"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Cannot reach the server");
    expect(alert.closest("td")).toContainElement(button("Yes, remove"));
    await user.click(button("Cancel"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    ["the person before, for the last one", [ana, ben, cleo], cleo, "Role of ben@example.com"],
    ["the title, when nobody is left in the table", [ana, sam], sam, "People"],
  ])("moves the focus to %s", async (_where, people, who, name) => {
    const rest = people.filter((one) => one !== who);
    const { user } = setup({ removeMember: answer(...rest) }, people);

    await ask(user, who);
    await user.click(button("Yes, remove"));

    await message(`${who.email} is removed.${who === sam ? " Nobody is Secretary." : ""}`);
    expect(document.activeElement).toHaveAccessibleName(name);
  });

  it("is not offered for an admin", async () => {
    setup();

    expect(await roleOf(ana)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Remove ana@example.com" })).toBeNull();
  });
});
