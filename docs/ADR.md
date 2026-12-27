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
| [002](#adr-002-langchain-with-structured-output) | LangChain with structured output | Accepted, the reply and the `502` are superseded by 018 |
| [003](#adr-003-the-model-picks-a-card-type-the-spa-owns-the-cards) | The model picks a card type, the SPA owns the cards | Accepted, only for the committee since 019 |
| [004](#adr-004-react-and-typescript-for-the-spa) | React and TypeScript for the SPA | Accepted |
| [005](#adr-005-docker-compose-for-local-runs) | Docker Compose for local runs | Accepted |
| [006](#adr-006-two-apps-on-flyio-with-a-private-api) | Two apps on Fly.io, with a private API | Accepted |
| [007](#adr-007-shared-password-and-rate-limit-in-nginx) | Shared password and rate limit in nginx | Rate limit accepted, password superseded by 009 |
| [008](#adr-008-limits-on-model-cost) | Limits on model cost | Accepted, "come back tomorrow" is superseded by 018 |
| [009](#adr-009-google-login-for-approved-addresses-with-two-roles) | Google login for approved addresses, with two roles | Accepted, the two roles are superseded by 013 |
| [010](#adr-010-our-own-session-token-in-an-httponly-cookie) | Our own session token in an HttpOnly cookie | Accepted |
| [011](#adr-011-sqlite-on-a-fly-volume) | SQLite on a Fly volume | Accepted, "never the ticket text" is superseded by 012 |
| [012](#adr-012-save-tickets-and-replies-in-the-same-sqlite-file) | Save tickets and replies in the same SQLite file | Accepted, "after the model has sorted it" is superseded by 018 |
| [013](#adr-013-named-committee-roles-with-the-same-rights) | Named committee roles with the same rights | Accepted, "the same rights" is superseded by 016, "sees the role" by 019 |
| [014](#adr-014-ticket-statuses-and-who-can-change-them) | Ticket statuses, and who can change them | Accepted, "the committee can choose" is superseded by 016, "not who changed it" by 017 |
| [015](#adr-015-an-admin-permission-and-a-members-page) | An admin permission and a Members page | Accepted, "no access to tickets" is superseded by 016 |
| [016](#adr-016-each-role-handles-its-own-tickets-and-an-admin-handles-all) | Each role handles its own tickets, and an admin handles all | Accepted |
| [017](#adr-017-a-history-of-status-changes-and-forwards) | A history of status changes and forwards | Accepted |
| [018](#adr-018-save-a-ticket-first-sort-it-after-the-answer) | Save a ticket first, sort it after the answer | Accepted |
| [019](#adr-019-the-sender-gets-a-different-answer-than-the-committee) | The sender gets a different answer than the committee | Accepted |
| [020](#adr-020-real-addresses-and-the-api-under-api) | Real addresses, and the API under /api | Accepted |
| [021](#adr-021-filter-the-list-in-the-browser-and-keep-the-filters-in-the-address) | Filter the list in the browser, and keep the filters in the address | Accepted, not merged yet |
| [022](#adr-022-one-call-changes-the-status-and-the-role) | One call changes the status and the role | Accepted, not merged yet |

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
- **Status:** Accepted. The reply of the model and the `502` are superseded by ADR-018.

**Context:** The app needs fixed fields (priority, summary, responsible, sentiment, reply), not free text. Learning LangChain is also a goal of the project.

**Decision:** Use a LangChain chain, `prompt | llm.with_structured_output(...)`, with Claude as the model. The model name is a setting (`ANTHROPIC_MODEL`). The domain checks the result again, for example the text lengths.

**Consequences:**

- The rest of the code gets typed data and never parses model text.
- An answer that breaks a rule becomes a `502`, not a broken card.
- LangChain is one more dependency for a single model call. We accept that because learning it is a goal.

## ADR-003: The model picks a card type, the SPA owns the cards

- **Date:** 2026-12-20
- **Status:** Accepted. Since ADR-019, only the committee sees the cards.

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
- **Status:** Accepted. Merged on 2026-12-26 in #4, and the limit per person in #5. Deployed on 2026-12-26. A ticket works on the live site with the real model. "Come back tomorrow" is superseded by ADR-018: a ticket is always saved, and there is a limit of tickets per person.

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
- **Status:** Accepted. Merged in #10 and deployed on 2026-12-26. "After the model has sorted it" and "nothing is saved" are superseded by ADR-018.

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
- **Status:** Accepted. Merged in #10 and deployed on 2026-12-26. "The same rights" and the table are superseded by ADR-016. "A resident sees the role" is superseded by ADR-019.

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
- **Status:** Accepted. Merged in #10 and deployed on 2026-12-26. "No access to tickets" is superseded by ADR-016. The page is now called People.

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
- **Status:** Accepted. Merged on 2026-12-27 in #12. Replaces "the same rights" in ADR-013 and "no access to tickets" in ADR-015.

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
- **Status:** Accepted. Merged on 2026-12-27 in #12. Replaces "not who changed it or the older statuses" in ADR-014.

**Context:** Tickets now move between roles. The committee needs to know who did what, and residents want to follow the progress.

**Decision:** A new table, `history`, gets one row for each new status and each time a ticket is sent to another role: who, their role at that time, the old value, the new value and the time. The change and its row are saved in one transaction. Nothing is written when the value stays the same.

The people who handle the ticket see everything. The sender sees only the status changes, without a name or a role, and never that the ticket was sent to another role.

**Alternative not chosen:** put these entries in the `messages` table. They have other fields, and one missing filter would show a forward to a resident.

**Consequences:**

- Tickets from before this change have an empty history. We do not know who changed them.
- Sending a ticket to another role does not change `updated_at`. The sender sees that time, and it would give the forward away.
- The ticket itself still shows the sender its current role, as before. ADR-019 removes that from the answer.
- The table holds email addresses, so it belongs to the open question about [how long to keep tickets](#not-decided-yet).

## ADR-018: Save a ticket first, sort it after the answer

- **Date:** 2026-12-27
- **Status:** Accepted. Merged on 2026-12-27 in #13. Replaces "save each ticket after the model has sorted it" in ADR-012, the reply of the model in ADR-002, and "come back tomorrow" in ADR-008.

**Context:** The sender waited for the model, and lost the ticket when the model failed or the daily tokens were used up. The answer of the model also looked like a decision of the committee.

**Decision:** `POST /ticket` saves the ticket and answers at once with a fixed text and the ticket number. After the answer, the same process asks the model for the priority, summary, tone, card type and responsible role (FastAPI `BackgroundTasks`). The model writes no reply any more.

- **Failure or no tokens left:** the ticket stays "Not sorted". Only an admin and the sender see it, and an admin picks the role. The app does not try again.
- **The app stops during the work:** the ticket still waits. The next start sorts it, one ticket after the other. An attempt counts when it starts, and after three the ticket is left to the admin. So one bad ticket cannot spend tokens forever.
- **An admin is faster than the model:** the role of the admin stays, and the model fills in the rest.
- **Limit for one person:** 20 tickets a day (`DAILY_TICKET_LIMIT_PER_USER`), with a clear message. The token limit no longer stops anybody from sending, so something else must protect the disk.

**Alternative not chosen:** a job queue such as Celery with Redis. It is one more server for a few tickets a day. The API runs on one machine (ADR-011), and the table itself remembers what is still to do.

**Consequences:**

- No ticket is lost, and the answer takes milliseconds.
- Work after the answer needs a machine that keeps running. `api/fly.toml` has no public service and so no automatic stop. Keep it that way. A deploy can cut the work off, and the next start repeats it.
- If the model is down for an hour, an admin must sort the tickets of that hour by hand.
- When the app stops after the model has answered but before we save it, the same ticket is paid for twice.
- The columns of the model can now be empty. SQLite cannot change that on a table, so the first start copies the tickets to a new table, in one transaction. The old `reply` column stays, unused.
- **There is no way back to an older version** with the same file: it cannot save tickets in the new table, and it cannot read a ticket without a reply from the model. Make a snapshot of the volume before the deploy.
- Replies have no daily limit yet.

## ADR-019: The sender gets a different answer than the committee

- **Date:** 2026-12-27
- **Status:** Accepted. Merged on 2026-12-27 in #13. Replaces "a resident sees the role of a committee member" in ADR-013, and "the resident sees" in the context of ADR-003.

**Context:** Residents must not see what the model wrote, or who a ticket was sent to. Hiding it only on the page is not enough: everybody can open the network tab of the browser.

**Decision:** The API has two kinds of answers, and `view` says which one it is. `sender` has the number, status, own text and times. `handler` has everything. The rule in ADR-016 decides: who handles the ticket gets `handler`, everybody else who may see it gets `sender`. In a `sender` answer, messages and status changes are from "you" or "committee", with no role, name or address.

The two kinds are separate classes without a shared base class.

**Alternative not chosen:** one class with empty fields for the sender. Then one forgotten `if` shows a new field to everybody.

**Consequences:**

- A new field for the committee cannot reach the sender by accident. A test also looks for the hidden values in the raw text of the answers.
- The cards of ADR-003 are now only for the committee.
- A committee member who sent a ticket to another role gets the `sender` answer for it, like a resident.
- The page of the version before does not understand these answers. The API and the SPA must be deployed together, once.

## ADR-020: Real addresses, and the API under /api

- **Date:** 2026-12-27
- **Status:** Accepted. Merged on 2026-12-27 in #13.

**Context:** A resident gets a link to a ticket, so `/tickets/12` must open that ticket, also after a reload. But the API used the same paths. Until now nginx looked at the `Accept` header, and sent typed addresses to the start page.

**Decision:** The pages are `/`, `/tickets`, `/tickets/12` and `/people`. In the browser, every API call starts with `/api`. nginx and the Vite dev server take the prefix away, so the API does not know about it. The router is our own small file, `spa/src/lib/router.ts`, on top of the browser's history.

**Alternatives not chosen:**

- **Same paths, and the `Accept` header decides:** one address with two contents. A browser or a cache can show raw data in place of the page, and it is hard to see why.
- **react-router:** a good library, but we have four pages and no nested ones. Our file is shorter than its setup, and there is nothing to update. Look at it again when pages need their own sub-pages.

**Consequences:**

- A link that somebody opens while logged out opens after the login, because the login page does not change the address.
- An API address typed in the browser still goes to the start page. That only keeps raw data off the screen.
- nginx forwards only the paths on its list. A new API path must be added there.
- For the committee, a typed `/` goes to their tickets. The link "New ticket" opens the form.
- A tab that was open during the deploy must be loaded again.

## ADR-021: Filter the list in the browser, and keep the filters in the address

- **Date:** 2026-12-27
- **Status:** Accepted, not merged yet

**Context:** The committee needs to search, filter, sort and page through its tickets. There are at most 70 houses, but the number of tickets grows, because nothing deletes them. The API answers with the whole list today.

**Decision:** The API still sends every ticket the person may see, and the page does the rest. The filters, the order and the page number are in the address, such as `/tickets?status=acting&priority=high`. So "Back" from a ticket and a reload keep them.

**The search text is never in the address.** It can be an email address, and addresses end up in the logs of nginx and in the browser history. The page keeps it in memory. It is still there after a look at a ticket, and gone after a reload or a log out.

We measured 5,000 made-up tickets of about 390 characters, with a fake API answer in Chromium on a server:

| What | Result |
| --- | --- |
| Size of the answer | 4.1 MB, about 1.1 MB after nginx compresses it |
| Time in the API | 0.1 s |
| From the answer to the table | below 0.1 s, and 0.3 s with a processor 4 times slower |
| Sorting, or one letter in the search | about 15 ms, and 65 ms with the slower processor |

**Alternative not chosen:** filter in the API. It needs a query for each filter, a second one for the counts, and a call for each letter in the search. That is a lot of code for a list that a browser filters in 15 ms.

**Consequences:**

- **The limit is about 5,000 tickets.** The download is the slow part: 1.1 MB takes some seconds on a slow phone, for each visit of the list. When an admin has more tickets than that, move the filters to the API, or delete old tickets first. The first step is to leave the long text out of the list.
- The search also finds words in the original text, with no search index.
- A link to a filtered list works for a colleague, but each person sees only their own tickets.

## ADR-022: One call changes the status and the role

- **Date:** 2026-12-27
- **Status:** Accepted, not merged yet

**Context:** The ticket page has one "Save changes" button for the status and the responsible role. The API had one call for each. If the second one fails, half of the change is saved. And after sending the ticket on, the person may not change the status any more.

**Decision:** `PATCH /tickets/{id}` takes `status`, `responsible`, or both. The API saves the new values and their history entries in one transaction. The page sends only the values that are different, so it never puts back a value that somebody else changed in the meantime.

**Alternative not chosen:** two calls, with a message when the second one fails. The person must then understand and repair a half change.

**Consequences:**

- Everything is saved, or nothing.
- The two old calls, `PUT .../status` and `PUT .../responsible`, stayed for one version, so that the API could be deployed before the SPA. They are gone since the People page.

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
