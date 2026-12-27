# Design guidelines

This file says how our screens look and behave, so that every new screen feels like the same app. Read it before you build a screen. The technical decisions are in [ADR.md](ADR.md).

**Rules for this file**

- It describes what the app does today. Anything not built yet is marked as a proposal.
- The code is the source for exact values. If you change a value listed here, change this file in the same pull request.
- If a screen needs something new (a colour, a size, a kind of button), add it here first. Do not make a one-off.

## Principles

1. **One calm, dark theme.** There is no light mode. Colour is for meaning, not decoration.
2. **The model picks, we design.** The model chooses a card from our fixed list. It never decides colours, layout or HTML ([ADR-003](ADR.md#adr-003-the-model-picks-a-card-type-the-spa-owns-the-cards)).
3. **Colour never works alone.** Every coloured badge, card or error also says it in words.
4. **Reuse before you add.** Use an existing component or variable before you write a new one.

## Colours

The base colours are CSS variables in [`style.css`](../spa/src/style.css). Use the variable, never the hex value.

| Variable | Value | Use |
| --- | --- | --- |
| `--bg` | `#0b0d12` | Page background, under a soft glow at the top |
| `--surface` | `#12151d` | Panels: message box, answers, login |
| `--border` | `#232838` | Lines around panels and secondary buttons |
| `--text` | `#e7e9ee` | Main text |
| `--muted` | `#8b93a7` | Help text, small labels, summaries |
| `--accent` | `#8b9bff` | Focus, hover, "question" cards |
| `--accent-2` | `#c28bff` | Only as the end of the gradient |
| `--accent-soft`, `--accent-line` | `--accent` at 12% and 30% | Fill and line of the user's bubble and the "responsible" badge |
| `--accent-ring` | `--accent` at 25% | Ring around the focused message box, glow of the logo |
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

**Contrast:** normal text needs at least 4.5:1 against its background (WCAG AA). Today `--text` has 15:1 and `--muted` 5.9:1 on a panel, and every badge has at least 6.8:1. Check any new pair.

## Text

We use the system font, so there is nothing to download. Sizes are in `rem`, so they follow the browser's font setting.

| Size | Use |
| --- | --- |
| `1.6rem`, bold | Page title |
| `1.3rem`, bold | Title inside a small panel (login), title of one ticket |
| `1.05rem` | The reply on a card, the most important text there |
| `1rem` | Everything else |
| `0.9rem` | Card summary |
| `0.85rem` | Top bar |
| `0.78rem` | Badges and status labels (semi-bold), hints, the line under a ticket |
| `0.72rem`, capitals, spaced | Small labels: "You", "Assistant", card type |

Text that can run over several lines has a line height of 1.5 or a little more.

## Layout

- **One column**, centred, at most `720px` wide, with `20px` on each side.
- The **login panel** is at most `360px` wide.
- **Phones:** the column shrinks and badges wrap. There are no breakpoints today. Every screen must work at 375px without scrolling sideways.
- **Space** between the main blocks is `22px` to `24px`. Inside a block it is `8px` to `16px`.
- **Corners:** panels `16px`, main button `10px`, secondary button and select `8px`, status label `4px`, badges fully round.
- **Panels** have a fill and a thin border. We do not use shadows for depth.

## Components

Reuse these. The files are in [`spa/src/components`](../spa/src/components).

| Component | Use it for | Rules |
| --- | --- | --- |
| Panel | Any group of content | `--surface`, 1px `--border`, `16px` corners |
| Main button | The one main action on a screen | Class `button-main`. Gradient with dark text. At most one per screen. |
| Secondary button | Other actions, like "Log out" | Class `button`. No fill, thin border. The border turns `--accent` on hover. |
| Page buttons | The two pages at the top | Secondary buttons. The current one has the `--accent-soft` fill and `aria-current="page"`. |
| Text field | One short text, like an email address | Looks like a select, same class. Always with a visible label. |
| Select | One choice from a short list | Class `select`. Always with a visible label. |
| `StatusBadge` | The status of a ticket | See below |
| Ticket row | One ticket in a list | One big button: priority and status first, then the summary, then a muted line |
| `TicketCardShell` | Every ticket | See below |
| Badge | Priority, tone, responsible person | Short text from [`labels.ts`](../spa/src/lib/labels.ts) |
| Google button | Login only | Google draws it. We only choose its dark theme and size. |

### Ticket cards

Every card has the same parts in the same order: **type, reply, summary, badges**. The badges are always priority, tone, responsible person. Only the colour of the left line and the title changes with the type.

An unknown type shows the fallback card: a dashed grey line and the title "Ticket".

A new card type needs a colour in the table above, then the steps in the [SPA README](../spa/README.md#cards-the-generative-ui-part).

### Ticket status

The words are **New, Under review, Acting, Postponed, Rejected, Closed**. A status label has almost square corners and never uses red, amber or green, so nobody reads it as a priority. The colour only says if the ticket is still open. The word says the rest.

### Ticket pages

- Both sides use the same list and the same ticket page, `720px` wide. The committee also gets the "Show" filter, the sender's address and, on tickets they handle, the status form.
- The committee starts on "Tickets" ("All tickets" for an admin): open ones only, high priority first, then newest first. A resident starts on "New ticket", and "My tickets" is newest first.
- A ticket is a conversation. Your own messages are on the right, everybody else's on the left. The label says who wrote it: "You", "Assistant", or the role. An admin with the resident role is "Admin".
- A resident never sees the email address of a committee member.
- A status is saved with a button, not as soon as the select changes, so a wrong key changes nothing.

### Members page

Only an admin sees it. At the top is the form to add a member, with no role chosen in advance. Below is one panel for each person, with their role and "Remove". "Remove" asks once more in the same place, not in a pop-up. An admin has the "Admin" label and no "Remove".

## States

Every screen that loads or sends something needs all of these.

| State | What we do |
| --- | --- |
| Empty | One muted sentence that says what to do next |
| Waiting | A word and three moving dots, in the place where the answer will be |
| Error | Light red text where the answer would be, or next to the control that failed. No pop-ups. |
| Disabled | The control fades and the cursor changes |
| Session ended | The login comes back, and the user's work is kept |

## Words

- Short sentences and simple English. Many readers are not technical.
- An error says **what happened and what to do next**: "Too many attempts. Please wait a minute and try again."
- Never show a status code or a raw value from the API. `chair_person` becomes "Chairperson".
- Use sentence case: "Log out", not "Log Out".
- Always "Log in" and "Log out", not "Sign in". Google's own button is the exception, because Google writes its text.

## Accessibility

- Buttons and selects are at least `44px` high, so they are easy to hit with a thumb.
- Everything works with the keyboard, and the focus is always visible.
- Use the real element: `button`, `h1`, `ul`. A `div` is not a button.
- A field without a visible label has an `aria-label`.
- Errors use `role="alert"`, and waiting text uses `role="status"`, so screen readers announce them.
- Decoration, like the logo and the dots, has `aria-hidden="true"`.
- Motion is short and small, and it stops when the user asks for reduced motion.

## Known differences

The code does not follow this file in these places yet. Fix them when you next touch the file.

- The card and badge colours are written by hand in `cards.css`. They should be variables.
- The gap above the summary on a card is missing. `.card p` overrides the `10px` in `.card__summary`.
- "Log out failed" in the top bar is grey, not the error colour.
