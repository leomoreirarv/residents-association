# Design guidelines

This file says how our screens look and behave, so that every new screen feels like the same app. Read it before you build a screen. The technical decisions are in [ADR.md](ADR.md).

**Rules for this file**

- It describes what the app does today. Anything not built yet is marked as a proposal.
- The code is the source for exact values. If you change a value listed here, change this file in the same pull request.
- If a screen needs something new (a colour, a size, a kind of button), add it here first. Do not make a one-off.

## Principles

1. **Two themes, one app.** Residents get a calm, dark theme with one thing at a time. The committee gets a light, dense theme, because they work through many tickets. A screen never mixes them.
2. **It is a ticket, not a chat.** Nobody answers at once, so nothing may look like it: no bubbles, no typing dots, no "Assistant".
3. **Residents never see what the AI wrote.** No tone, priority, type, summary or responsible role. The API does not send them, so the page cannot show them by accident.
4. **The model picks, we design.** The model chooses a card from our fixed list. It never decides colours, layout or HTML ([ADR-003](ADR.md#adr-003-the-model-picks-a-card-type-the-spa-owns-the-cards)).
5. **Colour never works alone.** Every coloured label, card or error also says it in words.
6. **Reuse before you add.** Use an existing component or variable before you write a new one.

## Themes

`<html data-theme="resident">` or `<html data-theme="committee">` picks the theme. Both use the **same variable names**, so one component works in both. The values are in [`themes.css`](../spa/src/themes.css), also for sizes, space and corners. Use the variable, never the value.

| Screen | Theme |
| --- | --- |
| Login, New ticket, My tickets / My own tickets | Resident, for everybody |
| Tickets / All tickets, People | Committee |
| One ticket | Committee for the people who work on it, resident for the person who only sent it |

So a committee member's own ticket for another role opens in the resident theme, with the same information a resident gets. Each side has a link to the other: "My own tickets" and "Committee tickets".

The theme also sets `color-scheme`, so that scroll bars and select lists match. While a ticket loads, the theme stays as it was. The page starts dark, because it does not know yet who is logged in. So the committee sees a short dark moment after a reload.

## Colours

### Resident theme (dark)

| Variable | Value | Use |
| --- | --- | --- |
| `--bg` | `#0b0d12` | Page background, under a soft glow at the top |
| `--surface` | `#12151d` | Panels, fields |
| `--border` | `#232838` | Lines around panels and secondary buttons. Too faint for a field. |
| `--field-line` | `#69718a` | Line around text boxes, fields and selects |
| `--text` | `#e7e9ee` | Main text |
| `--muted` | `#8b93a7` | Help text, dates, small labels |
| `--link` | `#aab6ff` | Links in text, always underlined |
| `--accent` | `#8b9bff` | Focus, hover, the line of the current page |
| `--accent-2` | `#c28bff` | Only as the end of the gradient |
| `--accent-soft`, `--accent-line` | `--accent` at 12% and 30% | Fill and line of an open status and of the current page |
| `--error` | `#ff9b9b` | Error text |

The gradient (`--accent` to `--accent-2`) is only for the logo and the main button.

### Committee theme (light)

| Variable | Value | Use |
| --- | --- | --- |
| `--bg` | `#f7f8fa` | Page background |
| `--surface` | `#ffffff` | Panels, table, fields |
| `--surface-2` | `#eef0f4` | Table head, title of a card that is not sorted |
| `--row-hover` | `#f4f5fd` | Table row under the mouse |
| `--border` | `#c3c9d4` | Lines around panels and secondary buttons. Too faint for a field. |
| `--border-soft` | `#e4e7ec` | Lines between rows and inside a panel |
| `--field-line` | `#7a8496` | Line around fields and selects |
| `--text` | `#1a2130` | Main text |
| `--muted` | `#515b6d` | Dates, small labels, finished status, placeholder |
| `--link` | `#2e3aa3` | Links |
| `--accent` | `#3b49c4` | Main button, focus, "New" status, line of the chosen status count |
| `--accent-strong` | `#2e3aa3` | Main button under the mouse |
| `--accent-soft` | `#e6e9fb` | Fill of an open status and of the chosen status count |
| `--accent-line` | `#aab2ea` | Line of an open status |
| `--accent-text` | `#252f8a` | Text on `--accent-soft` |
| `--error` | `#a3211a` | Error text |
| `--ok-bg`, `--ok-border`, `--ok-text` | `#e3f1e8`, `#9ccbad` (1px line), `#14532d` | "It worked" message |
| `--menu` | `#1f2447` | Side menu |
| `--menu-text`, `--menu-muted` | `#ffffff`, `#c4c9ec` | Text in the side menu |
| `--menu-error` | `#ffc2bd` | Error text in the side menu |
| `--menu-line`, `--menu-button-line` | `#434a7d`, `#8d95cf` | Line in the menu, line around "Log out" |

There is no gradient in this theme.

### Colours with a meaning

Only in the committee theme. Residents see none of these.

| Meaning | Colours | Where |
| --- | --- | --- |
| Urgent | `#8f1d18` on `#fbe3e1` | Card title |
| Complaint | `#6b4200` on `#fdeccd` | Card title |
| Question | `#2e3aa3` on `#e6e9fb` | Card title |
| General | `#155041` on `#e3f1ec` | Card title |
| Not sorted | `--text` on `--surface-2` | Card title |
| Warning, such as a role that nobody has | `#6b4200` on `#fdeccd` (`--warning`, `--warning-soft`), 1px line in `--warning` | People |
| High priority | Square `#c62f26`, semi-bold text `#a3211a` | Table |
| Medium priority | Square `#b87400`, normal text | Table |
| Low priority | Square `#7a8496`, normal text | Table |

Do not use red or amber for anything that is not a warning or an error.

**Contrast** (WCAG 2.2 AA): text needs at least 4.5:1 against its background. The line of a field, the focus ring and the mark of a chosen item need 3:1. Today the lowest values are:

| | Text | Field line |
| --- | --- | --- |
| Resident | 5.4:1 (`--muted` on the glow) | 3.4:1 |
| Committee | 6.0:1 (`--muted` on the table head) | 3.5:1 |

Check any new pair. A line around a panel may be fainter, because nobody needs it to understand the page.

## Text

We use the system font, so there is nothing to download and no other company learns who opens the page. Do not add a web font. Use only the weights 400 and 600: Windows has no 500 in its system font and shows it as normal text.

Sizes are in `rem`, so they follow the browser's font setting.

**Resident**

| Size | Use |
| --- | --- |
| `1.6rem`, semi-bold | App name at the top |
| `1.3rem`, semi-bold | Title of a page or a small panel |
| `1.1rem` | The confirmation text; the question above the text box (semi-bold) |
| `1rem` | Everything else |
| `0.85rem` | Top bar, help text under a field |
| `0.8rem` | Status labels (semi-bold), dates |

**Committee**

| Size | Use |
| --- | --- |
| `1.5rem`, semi-bold | Page title |
| `1.25rem`, semi-bold | Number in a status count |
| `1rem`, semi-bold | Title of a panel, name of the app |
| `0.95rem` | Text that somebody wrote: ticket, summary, reply |
| `0.875rem` | Everything else |
| `0.8rem`, semi-bold | Status labels |

Never go below `0.8rem`. Show what people typed with their own line breaks (`white-space: pre-wrap`), and let long words break (`overflow-wrap: anywhere`).

Dates look like "27 Dec, 09:12". From another year, they are "27 Dec 2025".

Text that can run over several lines has a line height of 1.5. Numbers and dates in tables use `font-variant-numeric: tabular-nums`, so they line up.

## Layout

**Resident**

- **One column**, centred, at most `720px` wide, with `20px` on each side.
- The **login panel** is at most `360px` wide.
- **Space** between the main blocks is `24px`. Inside a block it is `8px` to `16px`.
- **Corners:** panels and text boxes `16px`, main button `10px`, secondary button and select `8px`, status label `4px`.

**Committee**

- **Side menu** of `216px` on the left, as high as the screen, then the content over the full width, with `24px 28px` around it.
- **Space** between blocks is `16px`, between panels on a ticket `20px`. The side panel of a ticket is `300px` wide. Inside a panel it is `16px`.
- **Corners:** `4px` everywhere, status label `3px`.

| Screen width | What changes |
| --- | --- |
| 1280px and more | Side menu, table |
| 1080px to 1279px | The menu moves to the top. The table stays. |
| Below 1080px | Every table row becomes a block of a few lines. Space around the content is `16px`. |

**Both**

- Panels have a fill and a thin border. We do not use shadows for depth.
- Every screen must work at 320px without scrolling sideways. That is also what somebody gets who zooms a laptop to 400%.
- Heights are always `min-height`, never `height`, so larger text still fits.

## Components

Reuse these. The files are in [`spa/src/components`](../spa/src/components).

| Component | Use it for | Rules |
| --- | --- | --- |
| Panel | Any group of content | Class `panel`. `--surface`, 1px `--border` |
| Main button | The one main action on a screen | Class `button-main`. Resident: gradient with dark text, one per screen. Committee: `--accent` with white text, one per panel. |
| Secondary button | Other actions, like "Log out" | Class `button`. No fill, thin border that turns `--accent` on hover. |
| Link | Everything that opens another page | `Link`, a real `<a href>`, so it can open in a new tab. Also when it looks like a button or a row. |
| Page links | The pages at the top (resident) | Links that look like secondary buttons. The current one has the `--accent-soft` fill, an `--accent` line and `aria-current="page"`. On one ticket, the link to the list keeps this look, with `aria-current="true"`. |
| `PageTitle` | The `h1` of every page | Takes the focus after a link, after "Try again" and after a login, and sets the title of the browser tab |
| `TextBox` | A text of several lines | `--surface` with a `--field-line` border. Always with a visible label above it. |
| `SubmitButton` | The button that sends a form | See "Forms and saving" |
| Text field | One short text, like an email address | Looks like a select, same class. Always with a visible label. |
| `ActionButton` | A button that sends no form, like "Next" | Can be switched off without losing the focus |
| Select | One choice from a short list | Class `select`. Always with a visible label. |
| `StatusBadge` | The status of a ticket | See below |
| `StatusLine` | "Loading tickets", "Reply sent." | Always on the page, only its text changes |
| Ticket row | One ticket of a resident in a list | One big link: status first, then the text, then a muted line |
| Table | Many rows of the same kind, only for the committee | Classes `table-box` and `table`, from `table.css`. It becomes blocks below 1080px by itself, but needs the `role` attributes, see "Ticket table". |
| Warning | Something is wrong and nobody has to act this second | Class `warning`, full width, in the place where it can be fixed. Not for an error. |
| `TicketCardShell` | Every ticket, only for the committee | See below |
| `Timeline` | What happened to a ticket, for the resident | See below |
| Google button | Login only | Google draws it. We only choose its dark theme and size. It is `40px` high, a little less than our own buttons. |

### Ticket cards

The card is the part of the page that the model picks ([ADR-003](ADR.md#adr-003-the-model-picks-a-card-type-the-spa-owns-the-cards)). Every card has the same parts in the same order: **title, AI summary, what the resident wrote**. The two texts are side by side, and one above the other on a phone. The original text is always there, because the AI can be wrong.

| Type | Title |
| --- | --- |
| `urgent` | Urgent: needs action now |
| `complaint` | Complaint: the resident is unhappy |
| `question` | Question: the resident needs an answer |
| `general` | General message |
| No type yet | Not sorted: choose who is responsible. With a role: "Not sorted" |

Only the colour and the words of the title change with the type. The title is an `h2`, the two parts are `h3`.

A ticket that is not sorted says "The AI has not sorted this ticket." in place of the summary. That is also true in the first seconds. Its type, priority and tone say "Not sorted".

A new card type needs a colour in the table above, then the steps in the [SPA README](../spa/README.md#cards-the-generative-ui-part).

### Ticket status

The words are **New, Under review, Acting, Postponed, Rejected, Closed**. A status label has almost square corners and never uses red, amber or green, so nobody reads it as a priority. The word says it all. The look only helps to find it:

| Status | Resident | Committee |
| --- | --- | --- |
| New | `--accent-soft` fill, `--accent-line` line | `--accent` fill, white text |
| Under review, Acting | Same as New | `--accent-soft` fill, `--accent-line` line, `--accent-text` |
| Postponed | Same as New | No fill, `--accent-line` line, `--accent-text` |
| Rejected, Closed | No fill, `--border` line, `--muted` text | No fill, `--border` line, `--muted` text |

### Forms and saving

- Nothing is saved when a select changes. A button saves it, so a wrong key changes nothing. Filters are the exception: they save nothing, so they work at once.
- A button that cannot be used yet fades. It uses `aria-disabled="true"` and ignores the click, not `disabled`. Otherwise the keyboard focus is lost when a button switches off after it was pressed.
- Something that cannot be undone, or that loses text, asks once more **in the same place**, not in a pop-up. The safe button is first and has the focus: "Cancel", then "Yes, remove".
- In a text box, Enter starts a new line. Only the button sends.
- A text box holds 2,000 characters. From 1,800 on, a line below it says "1850 of 2000 characters".
- When sending fails, the text stays in the box.
- A text that is not sent stays while somebody looks at other pages, and when the session ends. Sending it, "Log out" and a reload clear it.

## Login page

One panel: the app name, the title "Log in", one sentence, and Google's button. An error shows below the button. After "Log out", or when the session ended, the title takes the focus.

## Resident screens

Top bar with the email address and "Log out", then the app name, then two page links: **New ticket** and **My tickets**. A committee member has "My own tickets" in place of "My tickets", and also "Committee tickets".

### New ticket

The question "What do you want to tell the committee?" is the page title and the label of the text box. Below the box: "The committee can read your ticket and see your email address." Then "Send ticket".

### Confirmation card

It takes the place of the form after sending. It has two things only:

1. The text from the API, as it is.
2. The link "Follow ticket #12".

No status, no summary, no words from the AI, and no promise about when an answer comes. The focus moves to the card, so a screen reader reads it. "New ticket" at the top brings back an empty form.

### My tickets

For the committee, this page is called "My own tickets", also in the menu. A list, newest first. Each row is one link: status, the start of what the resident wrote (at most 140 characters), then a muted line with the number and the last change. "Last change" counts replies and status changes. It must not move when the committee sends the ticket to another role, because residents do not see that.

### One ticket

Title "Ticket #12" with the status next to it, the timeline, then "Write a reply" with a text box and "Send reply".

A resident can also reply on a finished ticket. The reply does not open it again.

### Timeline

One panel with an `<ol>`, oldest first. There are no sides and no bubbles.

- Each entry has a muted line, "**Committee** changed the status to Acting, 27 Dec, 09:12", and below it the text, if there is one.
- The names are "You" and "Committee". Never a role, a name or an email address.
- A thin line separates the entries. The time is a `<time>` element.

## Committee screens

The list is called "All tickets" for an admin, and "Tickets for the Secretary" for a committee member. It has only the tickets that the person works on. Their own tickets for another role are under "My own tickets".

### Side menu

- App name, then the pages, then at the bottom the role, the email address and "Log out". A person can be "Admin", "Secretary", or "Admin and Secretary".
- Pages: "Tickets" ("All tickets" for an admin), "New ticket", "My own tickets", and "People" for an admin.
- The current page has the `--accent` fill **and** a white line of `3px` on the left, because the fill alone is too close to the menu colour. It has `aria-current="page"`.
- There are no numbers in the menu. The number of open tickets is in the list, where it is always up to date.
- The focus ring is white here.
- The first thing on the page is a "Skip to content" link, which shows when it gets the focus.

### Status counts

A row of buttons above the table: **All open, New, Under review, Acting, Postponed, Rejected, Closed**. An admin also gets **Not sorted**, after "All open": open tickets that no role has. Each has a large number and the word.

- Pressing one filters the table. It has `aria-pressed`, and the group is called "Status".
- The chosen one has the `--accent-soft` fill **and** a line of `3px` in `--accent` at the bottom.
- "All open" is chosen at the start. It is everything except Rejected and Closed.
- The numbers count all tickets of the list. The other filters do not change them.
- Below 1080px the word and the number are on one line, and there are two or more per row.

### Filters

Search, Priority, Type, Responsible (admin only), Received, then "Clear filters".

- Each has a visible label above it. The placeholder of the search box only gives examples.
- The first choice is always "Any", "Anyone" or "Any time".
- A change goes back to the first page of the table. The text "1 to 12 of 14" has `role="status"`, so a screen reader hears the new number.
- The filters, the order and the page are in the address, so "Back" from a ticket and a reload keep them ([ADR-021](ADR.md#adr-021-filter-the-list-in-the-browser-and-keep-the-filters-in-the-address)).
- **The search text is never in the address**, because it can be the name of a person. It stays while somebody looks at a ticket, and a reload clears it.
- The link to the list in the menu starts without filters.
- Below 1080px, only Search, "Sort by" and a "Filters" button are visible. The button has `aria-expanded` and opens the rest. It says how many are on: "Filters (2)". The search does not count.
- "Clear filters" also clears the search. It does not change the status or the order.

### Ticket table

Columns: **No., Summary, Type, Priority, Status, Responsible (admin only), Resident, Received, Last change**.

- A real `<table>` with a hidden `<caption>` and `<th scope="col">`.
- Rows are at least `44px` high, the head `40px`, with `8px` left and right in each cell.
- The link is the summary, and only that. The row is not clickable, but it gets `--row-hover`.
- The summary takes the free space and ends in "…" when it is too long. The email address stops at `150px`. The whole address and the whole summary are on the ticket page.
- A ticket without a summary shows the start of the original text.
- Every heading is a button that sorts. The sorted column shows ▲ or ▼ and has `aria-sort`. The other columns have no `aria-sort`. A heading is underlined on hover.
- Newest first at the start. The first click on Priority shows high first.
- Dates look like "27 Dec, 09:12". From another year, they are "27 Dec 2025". The `<time>` element has the full date.
- 12 tickets per page, with "Previous" and "Next" in a `<nav aria-label="Table pages">`.
- With very large text, the table scrolls sideways inside its box, and the summary keeps `200px`.
- The box around the table cuts off what sticks out, so the focus ring inside it uses `outline-offset: -2px`. The same is true for the status counts.

**Below 1080px** the same table becomes a list of blocks. The summary is on top, over as many lines as it needs. The rest follows below, with a word where the value alone is not clear: "No. 38", "Low priority", "For: Secretary", "Received 27 Dec, 09:12". The table head is hidden, so "Sort by" does its job. The elements get `role="table"`, `rowgroup`, `row` and `cell`, because some browsers forget them when CSS changes the layout.

### Committee ticket page

"Back to tickets", then the title "#38 Minutes of the December meeting are missing", then three panels. The title stops after 140 characters, because the card has the whole summary. The order in the HTML is card, side panel, history. On a wide screen the side panel is on the right. Below 1080px it comes between the card and the history, so nobody scrolls past a long history to change the status.

**Side panel** ("Change this ticket"): Status, Responsible, "Save changes". Below that the priority, tone, resident and time received, as a `<dl>`.

- One button saves both, in one call. So either both are saved or none ([ADR-022](ADR.md#adr-022-one-call-changes-the-status-and-the-role)).
- "New" is in the list only while the ticket is new, and nobody can choose it.
- When somebody sends the ticket to another role, it leaves their list. They go back to the list, with the message "Ticket #38 sent to the Treasurer. It is no longer in your list." If there is text in the reply box, the page asks first, in the same place: "Back to my reply" (this has the focus) or "Save without my reply". It does not ask an admin, who still sees the ticket.
- After saving, the focus stays on the button.

**History and replies:** an `<ol>`, oldest first, with the time on the left and "**Secretary (sam@example.com)** changed the status to Acting" on the right. The address is there because two people can have the same role. My own entries say "You", and an admin with the resident role is "Admin". It also shows when a ticket went to another role. Below it is "Reply to the resident" with "Send reply". A line under the box says "The resident can read this."

## People page

Only an admin sees it. It uses the committee theme.

- **At the top**, a form in one row: Google email address, role, "Add person". No role is chosen in advance. If the address is already on the list, the page says so while somebody types, and "Add person" is off: "This address is already on the list. Change the role below."
- **A warning** shows above the tables when nobody has a role: "Nobody is Treasurer. Only an admin and the sender see the tickets for a role that nobody has."
- **Below**, two tables with a title and the number of people: "Committee (3)" and "Residents (98)". Columns: Email address, Role, and the actions. The heading of the last column is hidden, but a screen reader reads it.
- Everybody is on the page at once. The committee is in the order Chairperson, Treasurer, Secretary, and the rest is by address. There is no search and there are no pages: the association is small, and the search of the browser finds every address.
- A long address breaks over several lines. It is never cut off, because the admin must see who it is.
- **Role** is a select, called "Role of rita@example.com" for a screen reader. "Save role" shows only when the choice is different from the saved one.
- **Remove** asks once more in the same place, not in a pop-up: "Remove this person? They are logged out at once. Their tickets stay." "Cancel" leads back to "Remove".
- An admin has the "Admin" label (`--accent-soft` fill, `--accent-line` line) and no "Remove".
- **After a change**, a green message says what happened, such as "aisha@example.com is now Treasurer." It also says when a role is now empty: "Nobody is Treasurer." It stays at the top of the screen, also far down in the list, until the next change. It must never cover the control that has the focus, so controls on this page have a `scroll-margin`.
- **The focus** goes with the person to the other table. After "Yes, remove" it goes to the next person in the same table, or to the one before if there is none.
- Below 1080px the rows become blocks, like in the ticket table.

## States

Every screen that loads or sends something needs all of these.

| State | What we do |
| --- | --- |
| Empty | One muted sentence that says what to do next. "You have no tickets yet. Write one under New ticket." |
| Nothing found | "No tickets match these filters. Clear the filters or choose another status." When the whole list is empty: "There are no tickets here yet." |
| Loading | One muted sentence in the place of the content: "Loading tickets". No moving dots. |
| Sending, saving | The button says what it does, "Sending", "Saving", "Adding" or "Removing", and cannot be pressed again |
| It worked | A line next to the button says "Reply sent." or "Changes saved.". It is muted for a resident and green for the committee. On the People page it is at the top of the screen. When the page changes, the green message is above the title of the new page. |
| Error | `--error` text next to the control that failed, or in the place of the content. No pop-ups. |
| Limit reached | "You cannot send more tickets today. Please try again tomorrow." The text stays in the box. |
| No such page | The title "Page not found" and one sentence. The page links stay. |
| No such ticket | "This ticket does not exist, or you cannot see it any more." The same text when the person may not see it. |
| Cannot be used | The control fades and the cursor changes |
| Session ended | The login comes back, and the user's work is kept |

## Words

- Short sentences and simple English. Many readers are not technical.
- An error says **what happened and what to do next**: "Too many attempts. Please wait a minute and try again."
- Never show a status code or a raw value from the API. `chair_person` becomes "Chairperson".
- Use sentence case: "Log out", not "Log Out".
- Always "Log in" and "Log out", not "Sign in". Google's own button is the exception, because Google writes its text.
- It is a **ticket**, not a message or a request. You **send** a ticket and **follow** it.
- It is **responsible**, not "assigned to", and **tone**, not "sentiment".
- Say "AI summary", so the committee knows that a person did not write it.

## Accessibility

We follow WCAG 2.2, level AA.

- **Size:** buttons, links in a menu, fields and selects are at least `44px` high. In the committee theme it is `40px` with a mouse, and `44px` below 1080px or on a touch screen. Nothing is ever smaller than `24px` in any direction.
- **Fields on a phone** have text of at least `1rem`. With less, an iPhone zooms in.
- **Keyboard:** everything works with it. The focus is always visible: a line of `2px` in `--accent`, `2px` away from the control. On the resident main button it is `--text`, and in the side menu it is white.
- **Order:** the order in the HTML is the order on the screen. Do not move a control with CSS.
- **New page:** when the address changes, the focus goes to the `h1` (`tabindex="-1"`), and the title of the browser tab changes too: "Ticket #12, Residents Association".
- **Headings:** one `h1` per page, which says what the page is. The app name is not a heading.
- **Elements:** use the real one: `button`, `a`, `h1`, `ul`, `table`. A `div` is not a button.
- **Names:** every field has a visible label. The only exception is a select in a table row, which has an `aria-label` with the name of the row.
- **Messages:** errors use `role="alert"`, other messages use `role="status"`. The element with `role="status"` is always on the page and only its text changes. Many screen readers miss one that arrives with its text already inside.
- **Decoration**, like the logo, the priority square and the sort arrow, has `aria-hidden="true"`.
- **High contrast mode** in Windows removes fills and shadows. Mark a chosen item with a `border` too.
- **Motion** is short and small, and it stops when the user asks for reduced motion.

### Before a new screen is done

1. Pick its theme, and add it to the table under "Themes".
2. Give it one `PageTitle` and only components from the list above.
3. Build every state under "States" that it can have.
4. Use it with only the keyboard. After each action, the focus is on something that makes sense, and never lost.
5. Look at it at 1440px, 1100px, 390px and 320px, with zoom at 200% and 400%, with very large text, and in high contrast mode.
6. Try it with a very long email address, a very long text, an empty list and the server switched off.

## Known differences

None today. When the code cannot follow this file in some place, say so here.
