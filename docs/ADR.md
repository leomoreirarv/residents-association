# Architecture Decision Records

An ADR (Architecture Decision Record) says what we decided, why, and what it costs us. All the records are in this one file, in number order.

**Rules**

- Add a new record at the end, with the next number. Copy the [template](#template).
- Do not rewrite an old decision. Add a new record, and mark the old one `Superseded by ADR-NNN`.
- Update the status in the pull request that changes it.

**Statuses**

- `Proposed`: not decided yet.
- `Accepted`: decided. If the code is not merged or not deployed yet, the status says so.
- `Superseded`: replaced by a newer record.

| # | Decision | Status |
| --- | --- | --- |
| [001](#adr-001-layers-in-the-api) | Layers in the API | Accepted |
| [002](#adr-002-langchain-with-structured-output) | LangChain with structured output | Accepted |
| [003](#adr-003-the-model-picks-a-card-type-the-spa-owns-the-cards) | The model picks a card type, the SPA owns the cards | Accepted |
| [004](#adr-004-react-and-typescript-for-the-spa) | React and TypeScript for the SPA | Accepted |
| [005](#adr-005-docker-compose-for-local-runs) | Docker Compose for local runs | Accepted |
| [006](#adr-006-two-apps-on-flyio-with-a-private-api) | Two apps on Fly.io, with a private API | Accepted |
| [007](#adr-007-shared-password-and-rate-limit-in-nginx) | Shared password and rate limit in nginx | Rate limit accepted, password superseded by 009 |
| [008](#adr-008-limits-on-model-cost) | Limits on model cost | Accepted |
| [009](#adr-009-google-login-for-approved-addresses-with-two-roles) | Google login for approved addresses, with two roles | Accepted, the two roles are superseded by 013 |
| [010](#adr-010-our-own-session-token-in-an-httponly-cookie) | Our own session token in an HttpOnly cookie | Accepted |
| [011](#adr-011-sqlite-on-a-fly-volume) | SQLite on a Fly volume | Accepted, "never the ticket text" is superseded by 012 |
| [012](#adr-012-save-tickets-and-replies-in-the-same-sqlite-file) | Save tickets and replies in the same SQLite file | Accepted |
| [013](#adr-013-named-committee-roles-with-the-same-rights) | Named committee roles with the same rights | Accepted, "the same rights" is superseded by 016 |
| [014](#adr-014-ticket-statuses-and-who-can-change-them) | Ticket statuses, and who can change them | Accepted, "the committee can choose" is superseded by 016, "not who changed it" by 017 |
| [015](#adr-015-an-admin-permission-and-a-members-page) | An admin permission and a Members page | Accepted, "no access to tickets" is superseded by 016 |
| [016](#adr-016-each-role-handles-its-own-tickets-and-an-admin-handles-all) | Each role handles its own tickets, and an admin handles all | Accepted, not merged yet |
| [017](#adr-017-a-history-of-status-changes-and-forwards) | A history of status changes and forwards | Accepted, not merged yet |

Still open: [how long to keep tickets](#not-decided-yet).

---

## ADR-001: Layers in the API

- **Date:** 2026-12-15
- **Status:** Accepted

**Context:** The API depends on two things that can change: the web framework and the model provider.

**Decision:** Split the API into `domain`, `application` and `adapters`. Dependencies point inward. FastAPI and LangChain live only in adapters, and `main.py` is the only file that builds the real objects.

**Consequences:**

- We can replace the model provider or FastAPI with one new adapter.
- Tests use fakes, so they need no network and no API key.
- There are more files than a small API strictly needs.

## ADR-002: LangChain with structured output

- **Date:** 2026-12-15
- **Status:** Accepted

**Context:** The app needs fixed fields (priority, summary, responsible, sentiment, reply), not free text. Learning LangChain is also a goal of the project.

**Decision:** Use a LangChain chain, `prompt | llm.with_structured_output(...)`, with Claude as the model. The model name is a setting (`ANTHROPIC_MODEL`). The domain checks the result again, for example the text lengths.

**Consequences:**

- The rest of the code gets typed data and never parses model text.
- An answer that breaks a rule becomes a `502`, not a broken card.
- LangChain is one more dependency for a single model call. We accept that because learning it is a goal.

## ADR-003: The model picks a card type, the SPA owns the cards

- **Date:** 2026-12-20
- **Status:** Accepted

**Context:** We want generative UI: the model influences what the resident sees.

**Decision:** The model returns one `card_type`: `urgent`, `question`, `complaint` or `general`. If more than one fits, it uses the first in that order. The SPA maps the value to a React component. It works like a router where the model picks the route.

**Alternative not chosen:** let the model write the HTML. Its output would then need cleaning before we could show it safely, and the design would change from answer to answer.

**Consequences:**

- The design stays in our components, and the model cannot inject markup.
- A new card type needs a change in both the API and the SPA.
- The API and the SPA must be deployed together when the list changes. The SPA treats an unknown value as an error.

## ADR-004: React and TypeScript for the SPA

- **Date:** 2026-12-20
- **Status:** Accepted

**Context:** The prototype page was written in Vue 3.

**Decision:** Rewrite the SPA in React with TypeScript, built with Vite. The reason for leaving Vue was not written down at the time.

**Consequences:**

- The card map is a typed `Record<CardType, Component>`, so TypeScript reports a missing card.
- The Vue code is gone from the repository, except in the git history.

## ADR-005: Docker Compose for local runs

- **Date:** 2026-12-20
- **Status:** Accepted

**Context:** The app has two parts that must run together, and the local setup should be close to production.

**Decision:** Each folder has its own `Dockerfile`, and one `docker-compose.yml` at the root starts both. nginx serves the built SPA and forwards API calls. The API container runs as a normal user, and the API key is read when the container starts.

**Consequences:**

- One command starts everything, with the same images that Fly builds.
- The browser sees one address, so we need no CORS setup.
- Docker is optional. The API and the SPA still run without it.

## ADR-006: Two apps on Fly.io, with a private API

- **Date:** 2026-12-20
- **Status:** Accepted

**Context:** The app needs cheap hosting for a small committee. Every ticket costs a model call, so the API should not be open to the internet.

**Decision:** Deploy two Fly apps. `ra-tickets-spa` is public. `ra-tickets-api` has no public address, and nginx in the SPA app reaches it over Fly's private network.

**Alternatives not chosen:**

- **Render, free plan:** no cost, but the plan for it needed a public API with CORS.
- **Hetzner:** more expensive for this size.
- **Checking the request's origin in the API:** a script can fake that header, so it does not protect the budget.

**Consequences:**

- Nobody can call the API directly from the internet.
- The SPA machine stops when idle, so the first request takes a few seconds. The API machine stays on.
- The API must listen on IPv6 for the private network and on IPv4 for Fly's health check. `app/serve.py` does this.

## ADR-007: Shared password and rate limit in nginx

- **Date:** 2026-12-20
- **Status:** The rate limit is accepted. The shared password is superseded by ADR-009 and was removed on 2026-12-26, with `DISABLE_AUTH`.

**Context:** The first public version needed protection without building a login.

**Decision:** nginx asks for one shared user name and password, and allows 6 tickets per minute for each client. The SPA container does not start without a password, unless `DISABLE_AUTH=1` is set for local use.

**Consequences:**

- It needed no application code.
- We cannot tell people apart, or remove one person without changing the password for everybody.
- The rate limit does not stop a slow, constant stream: about 8,600 tickets a day from one address. ADR-008 covers that.

## ADR-008: Limits on model cost

- **Date:** 2026-12-23
- **Status:** Accepted. Merged on 2026-12-26 in #4, and the limit per person in #5. Deployed on 2026-12-26. A ticket works on the live site with the real model.

**Context:** One very long ticket, or many tickets, could run up the bill overnight. The association has at most 70 houses, so normal use is small.

**Decision:** Use several limits, so that one failure does not remove them all.

| Limit | Value | Where |
| --- | --- | --- |
| Ticket length | 2,000 characters | API and text box |
| Model tokens per person | 40,000 a day, about 30 tickets | API |
| Model tokens for everybody | 130,000 a day, about 100 tickets | API |
| Money | EUR 50 a month, with an alert at about EUR 10 | Claude Console |

**Consequences:**

- The worst day should cost about $1. This and the ticket counts are estimates until we see real usage.
- The Console limit works even if our code has a bug. It is set by hand, outside this repository.
- On a very busy day, a resident can be told to come back tomorrow, even for an urgent ticket.

## ADR-009: Google login for approved addresses, with two roles

- **Date:** 2026-12-26
- **Status:** Accepted. Merged on 2026-12-26 in #5. Deployed on 2026-12-26, and the login works on the live site. The two roles are superseded by ADR-013.

**Context:** Limits per person need one login per person. Residents send tickets, and the committee will see and address them, so there are two levels of access.

**Decision:** People log in with Google's button. The API checks Google's ID token and lets in only the email addresses we approved. Each account is `resident` or `committee`. The first login ties the address to that Google account.

**Alternatives not chosen:**

- **One shared login:** no limits per person, and removing one person affects everybody.
- **Our own passwords:** this was built first, on 2026-12-23, and replaced before it was merged. Residents would have one more password, and we would have to store it safely.

**Consequences:**

- We store no passwords. Google's client secret is not used.
- Every user needs a Google account.
- Somebody must approve each address with the `ra accounts` command.
- Both roles see the same page until the dashboard exists.
- When the login works on the live site, we remove the shared password from ADR-007.

## ADR-010: Our own session token in an HttpOnly cookie

- **Date:** 2026-12-26
- **Status:** Accepted. Merged on 2026-12-26 in #5. Deployed on 2026-12-26.

**Context:** After the Google login, the API must recognise the person on every request.

**Decision:** The API uses Google's token once, then signs its own token (a JWT) that lasts 8 hours. The token is in a cookie with `HttpOnly`, `Secure` and `SameSite=Strict`. The API reads the account and its role from the database on every request.

**Alternative not chosen:** `localStorage`. Any script on the page can read it, so an injected script could steal the token.

**Consequences:**

- JavaScript cannot read the token, and the browser sends it without extra code.
- Removing an account or changing its role works at once.
- Changing `AUTH_SECRET` logs everybody out.
- The page and the API must stay on the same address (see ADR-005 and ADR-006).

## ADR-011: SQLite on a Fly volume

- **Date:** 2026-12-23
- **Status:** Accepted. Merged on 2026-12-26 in #4 (usage) and #5 (accounts). Deployed on 2026-12-26. "Never the ticket text" is superseded by ADR-012.

**Context:** Token counts and approved addresses must survive a restart. The amount of data is very small.

**Decision:** Keep both in one SQLite file, on a Fly volume called `ra_data`. Save counts for each person and day, never the ticket text.

**Consequences:**

- There is no database server to manage.
- The API must run on **one machine**. A Fly volume belongs to one machine, and the daily limit also counts running tickets in memory. A second machine would need a new decision.
- The volume must be created once, before the first deploy.
- The file holds email addresses, which are personal data.

## ADR-012: Save tickets and replies in the same SQLite file

- **Date:** 2026-12-26
- **Status:** Accepted. Merged in #10 and deployed on 2026-12-26.

**Context:** The committee must see and answer tickets, and residents must follow them. Until now the app showed the answer and forgot the ticket.

**Decision:** Save each ticket after the model has sorted it, in the SQLite file from ADR-011: the text, the model's answer, the sender's email address and the status. Replies from people go in a second table, with the role the author had at that moment. Replies do not go through the model.

**Alternative not chosen:** a database server. At most 70 houses write tickets, so one file is enough and there is nothing more to manage.

**Consequences:**

- The file now holds what people wrote, which is personal data. The page tells the sender that the committee can read it. How long we keep it is [not decided yet](#not-decided-yet).
- If the model fails, nothing is saved and the person must send the ticket again.
- Replies cost no model tokens.
- Tickets belong to the approved email address. If an address is removed and later approved for somebody else, that person sees the old tickets.
- The list loads every ticket at once. That is fine for hundreds. For thousands it needs pages.

## ADR-013: Named committee roles with the same rights

- **Date:** 2026-12-26
- **Status:** Accepted. Merged in #10 and deployed on 2026-12-26. "The same rights" and the table are superseded by ADR-016.

**Context:** The committee has three posts: chairperson, treasurer and secretary. ADR-009 had only `resident` and `committee`.

**Decision:** The roles are `resident`, `chair_person`, `treasurer` and `secretary`. The last three are the committee, and they have the same rights. There is no general `committee` role any more, so everybody on the committee has a named post. The names match the `responsible` values that the model picks.

| | Resident | Committee roles |
| --- | --- | --- |
| Send a ticket | Yes | Yes |
| See tickets | Only their own | All |
| Reply | On their own tickets | On all tickets |
| Change the status | No | Yes |

**Consequences:**

- Old `committee` accounts become `resident` when the new version starts, because we cannot know their post. They can still log in. An admin gives them their role on the Members page.
- A new kind of committee member needs a change in the API and the SPA.
- The rules are in one place, `app/application/tickets.py`. The SPA only hides what a person cannot use.
- A resident who asks for somebody else's ticket gets "not found", so nobody can find out which tickets exist.
- A resident sees the role of a committee member who replies, not their email address.
- The app does not check that there is only one chairperson.

## ADR-014: Ticket statuses, and who can change them

- **Date:** 2026-12-26
- **Status:** Accepted. Merged in #10 and deployed on 2026-12-26. "The committee can choose" is superseded by ADR-016: only the people who handle the ticket can. "Not who changed it" is superseded by ADR-017.

**Context:** Residents want to follow a ticket, so it needs a status with clear words.

**Decision:** A ticket starts as `new`. The committee can then choose `under_review`, `acting`, `postponed`, `rejected` or `closed`, in any order. Nobody can set it back to `new`. `rejected` and `closed` count as finished.

**Consequences:**

- A closed ticket can be opened again, and people can still reply on it. A reply does not change the status.
- We save the current status and the time of the last change, not who changed it or the older statuses.
- Nobody gets an email. People see a change when they open the page.

## ADR-015: An admin permission and a Members page

- **Date:** 2026-12-26
- **Status:** Accepted. Merged in #10 and deployed on 2026-12-26. "No access to tickets" is superseded by ADR-016.

**Context:** Until now, only somebody with access to the server could approve people. Adding a committee member must be possible in the app, but not for everybody on the committee.

**Decision:** An account can have an admin permission, separate from its role. An admin sees the Members page, and there adds people, picks one of the four roles, and removes people. Only the command `ra accounts admin EMAIL` makes somebody an admin or takes it away.

**Alternative not chosen:** give a role, for example the chairperson, the right to manage members. Then the right moves with the post by accident, and a treasurer or secretary could give access to others.

**Consequences:**

- The admin permission gives no access to tickets. That still depends on the role. An admin can give themselves a committee role, so make only trusted people admin.
- An admin cannot be removed on the page, so nobody can lock all the admins out.
- After a person is removed, their session ends at once and their tickets stay.
- We do not save who changed which role.

## ADR-016: Each role handles its own tickets, and an admin handles all

- **Date:** 2026-12-27
- **Status:** Accepted, not merged yet. Replaces "the same rights" in ADR-013 and "no access to tickets" in ADR-015.

**Context:** With ADR-013, every committee member saw every ticket, so nobody knew which ones were theirs. An admin with the resident role saw only their own.

**Decision:** A ticket belongs to the role in its `responsible` field. The people with that role handle it, and an admin handles every ticket.

| | Resident | Committee member | Admin |
| --- | --- | --- | --- |
| Send a ticket | Yes | Yes | Yes |
| See tickets | Their own | Sent to their role, plus their own | All |
| Reply | On their own | On the tickets they can see | On all |
| Change the status | No | Only on tickets sent to their role | On all |
| Send a ticket to another role | No | Only tickets sent to their role | All |

All of this is in one file, `app/domain/access.py`. It answers "may this user do this action on this ticket?". Each ticket in an API answer says what the reader may do (`can_change_status`, `can_forward`), so the page does not repeat the rules.

An admin with the resident role signs their work as "Admin". "Resident" would look like the person who sent the ticket. On their own ticket their replies are still from a resident.

**Alternative not chosen:** show all tickets to the whole committee, and filter only on the page. Then everybody can still read everything through the API.

**Consequences:**

- The model picks the first role. If it picks the wrong one, that role or an admin must send the ticket on.
- After sending a ticket on, a committee member does not see it any more, unless it is their own. The API then answers `204` without a ticket.
- Tickets from before this change keep the role that the model chose. Some committee members see fewer tickets than before.
- If nobody has a role, only an admin and the sender see its tickets. The app does not warn about it.
- Make only trusted people admin: they can read every ticket.
- The API checks the right just before it saves. If somebody sends the ticket to another role at the same moment, a last change from the old role can still be saved. We accept that, and the history shows it.
- A new committee role needs a value in both `Role` and `Responsible`, with the same name.

## ADR-017: A history of status changes and forwards

- **Date:** 2026-12-27
- **Status:** Accepted, not merged yet. Replaces "not who changed it or the older statuses" in ADR-014.

**Context:** Tickets now move between roles. The committee needs to know who did what, and residents want to follow the progress.

**Decision:** A new table, `history`, gets one row for each new status and each time a ticket is sent to another role: who, their role at that time, the old value, the new value and the time. The change and its row are saved in one transaction. Nothing is written when the value stays the same.

The people who handle the ticket see everything. The sender sees only the status changes, without a name or a role, and never that the ticket was sent to another role.

**Alternative not chosen:** put these entries in the `messages` table. They have other fields, and one missing filter would show a forward to a resident.

**Consequences:**

- Tickets from before this change have an empty history. We do not know who changed them.
- Sending a ticket to another role does not change `updated_at`. The sender sees that time, and it would give the forward away.
- The ticket itself still shows the sender its current role, as before. The next change removes that from the answer.
- The table holds email addresses, so it belongs to the open question about [how long to keep tickets](#not-decided-yet).

---

## Not decided yet

**How long to keep tickets.** They hold personal data, and today nothing deletes them. We need to decide how long a finished ticket stays, and who can delete one earlier.

## Template

```markdown
## ADR-NNN: Short title

- **Date:** YYYY-MM-DD
- **Status:** Proposed

**Context:** What problem do we have, and what limits our choice?

**Decision:** What do we do?

**Alternatives not chosen:** What else did we consider, and why not?

**Consequences:** What gets easier, and what gets harder?
```
