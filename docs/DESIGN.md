# Design guidelines

This file says how our screens look and behave, so that every new screen feels like the same app. Read it before you build a screen. The technical decisions are in [ADR.md](ADR.md).

**Rules for this file**

- It describes what the app does today. Anything not built yet is marked as a proposal.
- The code is the source for exact values. If you change a value listed here, change this file in the same pull request.
- If a screen needs something new (a colour, a size, a kind of button), add it here first. Do not make a one-off.

## Principles

1. **One calm, dark theme.** There is no light mode. Colour is for meaning, not decoration.
2. **It is a ticket, not a chat.** Nobody answers at once, so nothing may look like it: no bubbles, no typing dots, no "Assistant".
3. **Residents never see what the AI wrote.** No tone, priority, type, summary or responsible role. The API does not send them, so the page cannot show them by accident.
4. **The model picks, we design.** The model chooses a card from our fixed list. It never decides colours, layout or HTML ([ADR-003](ADR.md#adr-003-the-model-picks-a-card-type-the-spa-owns-the-cards)).
5. **Colour never works alone.** Every coloured label, card or error also says it in words.
6. **Reuse before you add.** Use an existing component or variable before you write a new one.

## Colours

The base colours are CSS variables in [`style.css`](../spa/src/style.css). Use the variable, never the hex value.

| Variable | Value | Use |
| --- | --- | --- |
| `--bg` | `#0b0d12` | Page background, under a soft glow at the top |
| `--surface` | `#12151d` | Panels, fields |
| `--border` | `#232838` | Lines around panels and secondary buttons. Too faint for a field. |
| `--field-line` | `#69718a` | Line around text boxes, fields and selects |
| `--text` | `#e7e9ee` | Main text |
| `--muted` | `#8b93a7` | Help text, dates, small labels |
| `--link` | `#aab6ff` | Links in text, always underlined |
| `--accent` | `#8b9bff` | Focus, hover, the line of the current page, "question" cards |
| `--accent-2` | `#c28bff` | Only as the end of the gradient |
| `--accent-soft`, `--accent-line` | `--accent` at 12% and 30% | Fill and line of an open status and the "responsible" badge |
| `--error` | `#ff9b9b` | Error text |

The gradient (`--accent` to `--accent-2`) is only for the logo and the main button.

### Colours with a meaning

| Meaning | Colour | Where |
| --- | --- | --- |
| Urgent, high priority | Red `#ff6b6b` | Card line and title, badge |
| Complaint, medium priority | Amber `#f5b84b` | Card line and title, badge |
| Question | `--accent` | Card line and title |
| General | Mint `#5ee0b0` | Card line and title |
| Low priority | Green `#4ade80` | Badge |
| Negative, neutral, positive tone | Pink, grey, mint | Badge |
| Responsible person | `--accent` | Badge |
| Error message | `--error` | Text |
| Status of an open ticket | `--accent` line and fill, normal text | Status label |
| Status of a finished ticket | Grey line, muted text, no fill | Status label |

Do not use red or amber for anything that is not a warning. A badge uses its colour three ways: 12% for the fill, 30 to 35% for the line, and a lighter version for the text.

**Contrast:** normal text needs at least 4.5:1 against its background (WCAG AA). Today `--text` has 15:1 on a panel, `--muted` has 5.4:1 or more everywhere, and every badge has at least 6.8:1. The line of a field, the focus ring and the mark of a chosen item need 3:1. `--field-line` has 3.4:1 or more. Check any new pair.

## Text

We use the system font, so there is nothing to download. Sizes are in `rem`, so they follow the browser's font setting.

| Size | Use |
| --- | --- |
| `1.6rem`, semi-bold | App name at the top |
| `1.3rem`, bold | Title of a page or a small panel |
| `1.1rem` | The confirmation text; the question above the text box (semi-bold) |
| `1rem` | Everything else |
| `0.85rem` | Top bar, help text under a field |
| `0.8rem` | Badges and status labels (semi-bold), dates |
| `0.8rem`, capitals, spaced | Card type |

Never go below `0.8rem`. Show what people typed with their own line breaks (`white-space: pre-wrap`), and let long words break (`overflow-wrap: anywhere`).

Dates look like "27 Dec, 09:12". From another year, they are "27 Dec 2025".

Text that can run over several lines has a line height of 1.5 or a little more.

## Layout

- **One column**, centred, at most `720px` wide, with `20px` on each side.
- The **login panel** is at most `360px` wide.
- **Phones:** the column shrinks and badges wrap. There are no breakpoints today. Every screen must work at 320px without scrolling sideways. That is also what somebody gets who zooms a laptop to 400%.
- **Space** between the main blocks is `24px`. Inside a block it is `8px` to `16px`.
- **Corners:** panels and text boxes `16px`, main button `10px`, secondary button and select `8px`, status label `4px`, badges fully round.
- **Panels** have a fill and a thin border. We do not use shadows for depth.

## Components

Reuse these. The files are in [`spa/src/components`](../spa/src/components).

| Component | Use it for | Rules |
| --- | --- | --- |
| Panel | Any group of content | `--surface`, 1px `--border`, `16px` corners |
| Main button | The one main action on a screen | Class `button-main`. Gradient with dark text. At most one per screen. |
| Secondary button | Other actions, like "Log out" | Class `button`. No fill, thin border. The border turns `--accent` on hover. |
| Link | Everything that opens another page | `Link`, a real `<a href>`, so it can open in a new tab. Also when it looks like a button or a row. |
| Page links | The pages at the top | Links that look like secondary buttons. The current one has the `--accent-soft` fill, an `--accent` line and `aria-current="page"`. On one ticket, the link to the list keeps this look, with `aria-current="true"`. |
| `PageTitle` | The `h1` of every page | Takes the focus after a link, after "Try again" and after a login, and sets the title of the browser tab |
| `TextBox` | A text of several lines | `--surface` with a `--field-line` border. Always with a visible label above it. |
| `SubmitButton` | The button that sends a form | See "Forms and saving" |
| Text field | One short text, like an email address | Looks like a select, same class. Always with a visible label. |
| Select | One choice from a short list | Class `select`. Always with a visible label. |
| `StatusBadge` | The status of a ticket | See below |
| Ticket row | One ticket in a list | One big link: labels first, then the text, then a muted line |
| `TicketCardShell` | Every ticket, only for the committee | See below |
| `Timeline` | What happened to a ticket | See below |
| Badge | Priority, tone, responsible person | Short text from [`labels.ts`](../spa/src/lib/labels.ts) |
| Google button | Login only | Google draws it. We only choose its dark theme and size. It is `40px` high, a little less than our own buttons. |

### Ticket cards

Every card has the same parts in the same order: **type, summary, badges**. The badges are always priority, tone, responsible person. Only the colour of the left line and the title changes with the type.

A ticket that is not sorted has a dashed grey line and the title "Not sorted". It has only the badge for the responsible person, which says "Nobody responsible yet" until an admin picks a role.

A new card type needs a colour in the table above, then the steps in the [SPA README](../spa/README.md#cards-the-generative-ui-part).

### Ticket status

The words are **New, Under review, Acting, Postponed, Rejected, Closed**. A status label has almost square corners and never uses red, amber or green, so nobody reads it as a priority. The colour only says if the ticket is still open. The word says the rest.

### Forms and saving

- Nothing is saved when a select changes. A button saves it, so a wrong key changes nothing. Filters are the exception: they save nothing, so they work at once.
- A button that cannot be used yet fades. It uses `aria-disabled="true"` and ignores the click, not `disabled`. Otherwise the keyboard focus is lost when a button switches off after it was pressed.
- In a text box, Enter starts a new line. Only the button sends.
- A text box holds 2,000 characters. From 1,800 on, a line below it says "1850 of 2000 characters".
- When sending fails, the text stays in the box.

## Login page

One panel: the app name, the title "Log in", one sentence, and Google's button. An error shows below the button. After "Log out", or when the session ended, the title takes the focus.

## Resident screens

Top bar with the email address and "Log out", then the app name, then two page links: **New ticket** and **My tickets**.

### New ticket

The question "What do you want to tell the committee?" is the page title and the label of the text box. Below the box: "The committee can read your ticket and see your email address." Then "Send ticket".

### Confirmation card

It takes the place of the form after sending. It has two things only:

1. The text from the API, as it is.
2. The link "Follow ticket #12".

No status, no summary, no words from the AI, and no promise about when an answer comes. The focus moves to the card, so a screen reader reads it. "New ticket" at the top brings back an empty form.

### My tickets

A list, newest first. Each row is one link: status, the start of what the resident wrote (at most 140 characters), then a muted line with the number and the last change. "Last change" counts replies and status changes. It must not move when the committee sends the ticket to another role, because residents do not see that.

### One ticket

Title "Ticket #12" with the status next to it, the timeline, then "Write a reply" with a text box and "Send reply".

A resident can also reply on a finished ticket. The reply does not open it again.

### Timeline

One panel with an `<ol>`, oldest first. There are no sides and no bubbles.

- Each entry has a muted line, "**Committee** changed the status to Acting, 27 Dec, 09:12", and below it the text, if there is one.
- The names are "You" and "Committee". Never a role, a name or an email address.
- A thin line separates the entries. The time is a `<time>` element.

## Committee screens

These keep the dark design until the dashboard exists.

- The page links are "Tickets" ("All tickets" for an admin), then "New ticket", then "Members" for an admin.
- The page is "Tickets", or "All tickets" for an admin: open ones only, high priority first, then newest first. Tickets that are not sorted come before all others, with the label "Not sorted" and the start of the original text. A person's own tickets that somebody else handles come last, with "Your own ticket".
- A ticket shows the card, then the forms for the role and the status that the person may use, then a timeline and a reply form that look like those of a resident. This timeline shows only the ticket and the replies, not yet the changes of status and role. The committee sees the role and the email address of each person. An admin with the resident role is "Admin".
- The form for the role shows only while nobody has the ticket.
- A committee member's own ticket that somebody else handles looks like it does for a resident.

### Members page

Only an admin sees it. At the top is the form to add a member, with no role chosen in advance. Below is one panel for each person, with their role and "Remove". "Remove" asks once more in the same place, not in a pop-up. An admin has the "Admin" label and no "Remove".

## States

Every screen that loads or sends something needs all of these.

| State | What we do |
| --- | --- |
| Empty | One muted sentence that says what to do next. "You have no tickets yet. Write one under New ticket." |
| Loading | One muted sentence in the place of the content: "Loading tickets". No moving dots. |
| Sending, saving | The button says "Sending" or "Saving" and cannot be pressed again |
| It worked | The new entry shows in the timeline, and a muted line says "Reply sent." |
| Error | `--error` text next to the control that failed, or in the place of the content. No pop-ups. |
| Limit reached | "You cannot send more tickets today. Please try again tomorrow." The text stays in the box. |
| No such page | The title "Page not found" and one sentence. The page links stay. |
| No such ticket | "This ticket does not exist." The same text when the person may not see it. |
| Cannot be used | The control fades and the cursor changes |
| Session ended | The login comes back, and the user's work is kept |

## Words

- Short sentences and simple English. Many readers are not technical.
- An error says **what happened and what to do next**: "Too many attempts. Please wait a minute and try again."
- Never show a status code or a raw value from the API. `chair_person` becomes "Chairperson".
- Use sentence case: "Log out", not "Log Out".
- Always "Log in" and "Log out", not "Sign in". Google's own button is the exception, because Google writes its text.
- It is a **ticket**, not a message or a request. You **send** a ticket and **follow** it.

## Accessibility

We follow WCAG 2.2, level AA.

- **Size:** buttons, links in a menu, fields and selects are at least `44px` high. Nothing is ever smaller than `24px` in any direction.
- **Fields on a phone** have text of at least `1rem`. With less, an iPhone zooms in.
- **Keyboard:** everything works with it. The focus is always visible: a line of `2px` in `--accent`, `2px` away from the control. On the main button it is `--text`.
- **Order:** the order in the HTML is the order on the screen. Do not move a control with CSS.
- **New page:** when the address changes, the focus goes to the `h1` (`tabindex="-1"`), and the title of the browser tab changes too: "Ticket #12, Residents Association".
- **Headings:** one `h1` per page, which says what the page is. The app name is not a heading.
- **Elements:** use the real one: `button`, `a`, `h1`, `ul`, `table`. A `div` is not a button.
- **Names:** every field has a visible label. The only exception is a select in a list row, which has an `aria-label` with the name of the row.
- **Messages:** errors use `role="alert"`, other messages use `role="status"`. The element with `role="status"` is always on the page and only its text changes. Many screen readers miss one that arrives with its text already inside.
- **Decoration**, like the logo, has `aria-hidden="true"`.
- **High contrast mode** in Windows removes fills and shadows. Mark a chosen item with a `border` too.
- **Motion** is short and small, and it stops when the user asks for reduced motion.
- **To check a screen:** use it with only the keyboard, zoom to 200% and 400%, and look at it at 320px.

## Known differences

The code does not follow this file in these places yet. Fix them when you next touch the file.

- The card and badge colours are written by hand in `cards.css`. They should be variables.
- On the Members page, buttons that cannot be used are still `disabled`, not `aria-disabled`, and they do not say "Saving".
