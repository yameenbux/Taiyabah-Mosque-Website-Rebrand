<div align="center">

# Taiyabah Masjid

**The masjid's website, and the desk the committee runs it from.**

Prayer times, the new build appeal, donations with Gift Aid, community
information, madrasah admissions, adult courses, hall hire with online payment,
nikāḥ requests, food bank volunteering, the imam's advice,
and **eighteen staff areas behind one sign-in**.

Bolton Central Islamic Society · Registered charity 1041569
31a Draycott Street, Bolton BL1 8HD

![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-static%20site-3C0B2A?style=flat-square&labelColor=3C0B2A&color=5E1844)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%2017%2C%20London-3C0B2A?style=flat-square&labelColor=3C0B2A&color=5E1844)
![Row Level Security](https://img.shields.io/badge/access%20control-row%20level%20security-3C0B2A?style=flat-square&labelColor=3C0B2A&color=5E1844)
![Two step](https://img.shields.io/badge/staff%20sign--in-authenticator%20required-3C0B2A?style=flat-square&labelColor=3C0B2A&color=5E1844)
![Browser JS](https://img.shields.io/badge/browser%20JS-ES5%20only-C6A24C?style=flat-square&labelColor=3C0B2A)
![Tests](https://img.shields.io/badge/tests-25%20SQL%20·%2041%20browser-C6A24C?style=flat-square&labelColor=3C0B2A)
![Licence](https://img.shields.io/badge/licence-all%20rights%20reserved-7A5D14?style=flat-square&labelColor=3C0B2A)

</div>

![The Taiyabah Masjid website home page](docs/screenshot-home.jpg)

<br/>

> [!NOTE]
> **Reading this without a technical background?** Start at *The problem*, *What
> is in here* and *Who may do what*. Those three explain what this repository is
> and what it does for the masjid. Everything from *How the pieces fit* onwards
> is for whoever maintains it.

> [!WARNING]
> **Not live yet.** `robots.txt` blocks every search engine. See
> [Launch day](#launch-day) before that changes.

### How to read the diagrams

Every picture in this file uses the same four colours, and they always mean the
same thing. The connectors animate, so you can see which way the information
actually travels.

| | Means |
| :--- | :--- |
| ⬛ **Deep plum, gold border** | This repository, or the database it owns |
| 🟩 **Pale green** | Live, working, in use today |
| 🟨 **Sand, dashed border** | A warning, or something not built — never described as built |
| ⬜ **Stone** | A person, or something outside this repository |

---

## The problem, in one picture

Maghrib moves. The hall rate goes up. There is a janāzah tonight. None of those
are development work, and none of them should need a developer.

<img src="docs/diagrams/01-the-problem.svg" alt="Before: ring the developer, edit a template, run two Python scripts, push to GitHub, and wait days. Now: the committee signs in to the Admin Centre, saves a draft, publishes it, and it is live in a minute with a record of who changed what" width="100%">

**The committee runs this site day to day, not a developer.** When choosing
between a clever thing and an obvious thing, choose the one a volunteer can
still operate in a year.

---

## Start here

Three commands cover almost everything.

```bash
# 1. Change the site
#    Edit index_template.html — NEVER index.html, which is generated.
python3 verify_structure.py && python3 build.py

# 2. Change the database
#    Paste the migration into the Supabase SQL editor, then ALWAYS:
#    paste 011_require_two_step.sql again.

# 3. Prove it still works
cd db/harness && ./run-all.sh
```

> [!IMPORTANT]
> If you only remember three things about this repository:
>
> 1. **`index.html` is generated.** Editing it works until the next build wipes
>    it — and the diff looks exactly like an edit that worked.
> 2. **Re-run `011_require_two_step.sql` after every migration.** It only
>    protects the policies that exist at the moment it runs, so a new table
>    arrives unprotected until you do.
> 3. **Pushing to GitHub *is* deploying.** Pages serves this repository's root.
>    `_config.yml` is the only thing standing between a file and the public web.

---

## What is in here

Three surfaces, one sign-in, one database.

<img src="docs/diagrams/02-what-is-in-here.svg" alt="The repository holds the public website, the Admin Centre and the madrasah portal; the Admin Centre's rail is grouped as What people have asked for, Change what the website says, Money, Settings and The madrasah; the phone app is a separate repository writing into the same Supabase project" width="100%">

| | |
|---|---|
| **The public website** | One document, one template. Prayer times, the appeal, services, madrasah, hall hire, contact. |
| **`account/`** | Where a visitor registers, confirms their email and signs in. |
| **`auth/`** | Where every link in an email from the masjid lands — invitations, password resets, email confirmations. Sets a password, asks for a display name, and enrols the authenticator **before** letting anyone through. |
| **`portals/`** | **The Admin Centre** — where staff land. A rail of the areas this account can open, and a working column: what needs you, four figures, the daily log, and what the site did to itself overnight. One database call, not eight. |
| **`venue/`** | **Hall hire & nikāḥ** — the office's working screen. |
| **`courses/`** | **Adult classes** — everything about a class in one place: create one, remove one, open or close sign-ups, rename, change how many places there are, and **every word on its page of the website**. Plus the register: who signed up, places left, who is waiting. |
| **`rates/`** | **Hall hire charges** — the rate card on the hall hire page. The £100 deposit is not editable here and cannot be: it is a fixed Stripe payment link. |
| **`members/`** | **Membership** — the masjid's register: who is a member, which years they owe, what has been paid and what has been waived. Sits in the Admin Centre's Money group beside Donations and Hall hire. |
| **`ramadan-date/`** | **Ramadan date** — the date Ramadan is expected to begin, and the moon-sighting note under it, shown on the public countdown page. |
| **`screens/`** | **In-mosque displays** — what the foyer TVs show (the new build appeal, the donate link, the progress bar) and the Ramadan/Eid greeting, which also shows on the prayer-hall and downstairs TVs, since they share one Ramadan/Eid toggle. A live preview of all four screens, running the `taiyabah-mosque-interactive-screens` repo's own code in an iframe, redraws as the form is edited, over a `postMessage` handshake that repo's shared frame script answers. Saving calls the `update-foyer-content` Edge Function, which writes to `foyer-content.json` in that repository — this screen holds no GitHub token of its own. |
| **`giftaid/`** | **Donations** — one-off and recurring gifts by fund, by day and by source (online/in person/cash), a list of standing gifts, a form to log a cash donation by hand, then the Gift Aid section: the rows to send HMRC, and marking them claimed. |
| **`take-payment/`** | **Take a payment** — connects the masjid's own Stripe Terminal card reader (via `terminal-worker/`) and takes an in-person donation, branded as Taiyabah Masjid rather than a third party's software. |
| **`volunteers/`** | **Food bank volunteers** — who offered, who has been rung. |
| **`vacancy-applications/`** | **Vacancy applications** — who has applied through the Vacancies page under Services, before any role is actually open. Admin only, not `hall_office` — recruitment is the committee's own decision, unlike the food bank rota just above. |
| **`child-classes/`** | **Children's classes** — who has registered a child for the Deeni Children's Programme: the group, age and address, the health flags in full, and the emergency contact. Admin only, never `hall_office` — this is a child's health data. A separate row from Adult classes, run and registered differently. |
| **`collections/`** | **Charity collections** — chanda requests from outside charities. Flags a paid collector and two charities booked for one day. |
| **`collection/`** | A four-line redirect, nothing else. `taiyabahmasjid.com/collection` → `/#collection`, because this link is read out on the phone and the hash is the part people drop. |
| **`advice/`** | **The imam's advice** — the inbox for questions put to the imams from the phone app. The only screen behind `verified_imam()`, which does **not** fall back to `is_admin()`: holding `admin` does not open it. |
| **`access/`** | **User access** — every staff account, what each may do, and whether two-step is on. Invitations are sent from here; **no password is ever typed here, for anybody**. |
| **`health/`** | **System health** — the same fourteen checks `health_watch()` already runs every fifteen minutes (db/122), read on demand instead of waiting for the email a change in them sends. Writes nothing; `health_check()` itself is the only gate. |
| **`newbuild/`** | **The new build page editor** — the appeal figure, what it pays for and the timeline of phases, so the masjid can keep its own page current. |
| **`notices/`** | **Notices** — what the masjid is telling people this week. Write it, attach a poster, publish it. It appears on the front page; nothing is visible to anybody until somebody presses Publish. |
| **`times/`** | **Prayer timetable** — paste a year in, check it, save it as a draft, publish it when it is complete. The masjid changes its own prayer times here; nobody needs a developer and nobody needs to push to GitHub. |
| **`app/`** | **Notifications & notices** — one form, two destinations: a push notification to every phone with the masjid's app on it, and/or a notice published straight to the front page. Behind a confirmation step, because the push half is the one thing in this portal that cannot be undone; the website half can always be edited or taken down afterwards from Notices. Keeps a list of what has been sent and by whom, and a read-only view of what's currently live on the website. |
| **`portal/`** | **Madrasah portal** — for parents, teachers and administrators. |
| **`apply/`** | The madrasah application form, published as a **preview that cannot send**. |
| **`madrasah-privacy/`** | **The privacy notice the madrasah gives parents**, and the only page here nobody writes by hand. `tools/build_privacy_page.py` builds it from a list of what the database actually holds, and `madrasah_notice_matches_schema()` inside `health_check()` fails if the schema ever holds something the page does not describe. A promise that can be made false by an ordinary schema change belongs somewhere it can fail, not in prose somebody has to remember to update. Currently v1.7; the version it is signed at is tracked in `docs/GO-LIVE.md`. |

All sign-in areas share one Supabase project, one set of accounts and one
two-factor setup. A person sees only what their role allows.

---

## Who may do what

Six roles, and three gates in front of them. **Every one of these runs in
Postgres**, not in the page: the rail in the browser hides a row, and hiding a
row is not a lock.

<img src="docs/diagrams/04-the-six-roles.svg" alt="is_aal2 gates everything; verified_admin is is_aal2 and is_admin; verified_madrasah is is_aal2 and either is_admin or the madrasah role; verified_imam is is_aal2 and the imam role with no admin fallback; teacher, hall_office and parent sit beside them" width="100%">

`admin` sees everything. `teacher` reaches madrasah data and not hall bookings.
`hall_office` reaches hall bookings and provably nothing else. `imam` reaches the
advice inbox and nothing else. `parent` is granted by the madrasah portal, not
from `access/`.

> [!IMPORTANT]
> **`verified_imam()` does not fall back to `is_admin()`, and that omission is
> the feature.** `verified_madrasah()` does, because an administrator running the
> madrasah is the ordinary case. Somebody writing to the imam in confidence is
> not writing to the committee, so holding `admin` does not open that inbox. If
> a future screen needs an administrator to see advice, that is a decision to
> take deliberately and write down — not a convenience to add to the gate.

> [!NOTE]
> **These counts came from the database, not from this file.** On 2 October 2026:
> `admin` 3, `teacher` 40, `imam` 1, and `madrasah`, `hall_office` and `parent`
> none. This paragraph said for months that **`admin` was the only role ever
> granted, to three accounts** — which stopped being true when forty staff were
> imported and granted `teacher`. Zero rows means nobody has used it yet, not
> that it does not exist, and a document is not evidence either way. **Query the
> database.**

The three unused roles are not aspirational: every policy that honours them is
intact, so separating the duties is one `grant` from `access/`, with no SQL.

`admin` is the role to be sparing with: it is the only one that opens roughly
550 children's records — names, dates of birth, medical and SEND notes, which
are special-category data. **The question to revisit annually** is whether every
person holding `admin` is somebody the masjid would be content to name in an ICO
response as having lawful access to every child's file. If the answer is ever
"not quite", grant the narrower role instead.

---

## The imam's inbox

The newest thing here, and the clearest example of the shape the rest of this
repository is built in: a request a congregant can make, that only one person
can read, with nobody's mailbox published anywhere.

<img src="docs/diagrams/05-the-imams-inbox.svg" alt="A congregant writes from the phone app giving name, phone and email; request_imam_advice writes one row the app cannot read back; the office is told something is waiting without any address for the imam; the imam signs in with his authenticator under verified_imam, answers, and the answer is emailed to the person who asked" width="100%">

**There is deliberately no imam email address.** An address published on a
website is an address that gets harvested, and a mailbox is a thing somebody has
to maintain and hand over. The request goes into the database, the imam signs in
with an account and an authenticator like everybody else, and the reply is sent
by the server reading the answer back out of the row — rather than trusting
anything the original request said.

`advice_requests` has RLS enabled and **no policies at all**, with every grant
revoked. That is the denial, not an oversight: no policy means no row passes, and
the only way in is through functions that check `verified_imam()` themselves.
There are no CHECK constraints on the free text either — a failing CHECK prints
the whole row into Postgres's error DETAIL, which reaches the retained server
log, and the whole point of this table is that what somebody wrote is private.
The bounds live in the functions instead.

Nothing is read back into the app, because the congregant has no login: a reply
they cannot be shown has to be sent. A daily job chases a request nobody has
answered, and old ones are purged on a schedule.

---

## How the pieces fit

What gets edited, what it compiles to, where that runs, and the four outside
services it talks to.

<img src="docs/diagrams/03-architecture.svg" alt="index_template.html through verify_structure.py and build.py to a generated index.html; GitHub Pages serving the repository root; Supabase Postgres in London behind row level security and the GRANT in front of it; Stripe; the notify, invite-user, stripe-webhook and app-notify Edge Functions; one.com SMTP to the office; and app-notify reaching the phone app's Cloudflare Worker" width="100%">

### Repository layout

```
index_template.html     THE SOURCE of the website. Edit this.
404_template.html       the source of the 404 page
build.py                substitutes {{PLACEHOLDERS}} -> index.html, 404.html
verify_structure.py     static checks. Run BEFORE build.py, every time.
optimise-images.py      only when a photograph changed
index.html              GENERATED — do not edit
404.html                GENERATED — do not edit

_config.yml             what is in git but NOT on the web. Read it before
                        adding any file to the root.
robots.txt              live: open to crawlers, points at sitemap.xml
sitemap.xml
og-image.jpg            link preview picture — must sit in the web ROOT
favicon.ico             the girih star drawn at 16/32/48, not a shrunk logo
site.webmanifest        name, colours, home-screen icons

account/  auth/  portals/  venue/  courses/  giftaid/  volunteers/
access/   newbuild/  portal/  apply/  collections/  times/  notices/
rates/    health/   advice/  app/    members/  ramadan-date/
take-payment/  screens/
                        each: index.html, app.js, config.js. Standalone —
                        NOT built from a template, edit them directly.
                        times/, notices/, rates/ and courses/ are the
                        committee's editors — all four described below.

admin/   what those twenty-two pages SHARE.
         supabase.js  the vendored database client, once instead of eleven
                    times. Must load BEFORE each page's app.js.
         fonts.css  generated by tools/build_admin_fonts.py from the same
                    source build.py uses, so the staff screens and the public
                    site cannot drift onto different fonts.
         shell.css  the rail, the mobile drawer, and the rule that turns a
         shell.js   centred sign-in card into a working desk once you are
                    through. Mounted by each page from renderApp(identity),
                    which runs only AFTER sign-in.
tools/   scripts that generate committed files. Run them, commit the result.
         build_diagrams.mjs turns docs/diagrams/*.mmd into the SVGs this
         README embeds.

docs/diagrams/  those diagrams — .mmd source beside the .svg it builds to.

img/     photographs, fetched only when their page opens
fonts/   self-hosted woff2 — no Google Fonts, so no visitor IP leaves the UK
build-inputs/  base64 sources inlined at build time

db/            migrations, read-only check scripts, and the SQL test suites
db/harness/    builds a throwaway local Postgres and runs every suite
_test/         browser suites — Playwright against the built pages
supabase/      Edge Functions (notify, invite-user, stripe-webhook,
               app-notify, monitoring-status) — deployed, not served
docs/          setup guides and screenshots — not published
```

**`img/` and `fonts/` sit at the root on purpose.** The repository already
contains a folder committed as `Assets` with a capital A. Adding `assets`
alongside it collides on Windows and macOS, where the filesystem cannot tell
them apart, and GitHub Pages — which is case-sensitive — then 404s every
photograph.

### Finding your way around `index_template.html`

8 October 2026, from an external code review that rated this codebase's
architecture Amber. Not for being one template with no framework — that's a
defensible choice for one small team with no build pipeline to maintain — but
for a specific, fixable gap: nothing told a second person where anything
*inside* the file actually was. Every portal directory above is small enough
to just open and read. This one isn't: 8,931 lines, and until now, no map.

It breaks into three regions, in this order, always:

```
lines 1–2,489      <head>, meta tags, the nav bar, the mobile drawer
lines 2,490–5,691   the 30 pages themselves — see the table below
lines 5,692–8,931   one single <script> tag — every page's JS, back to back
```

**The pages.** Each is a `<div class="page" data-page="…">`, found by
`showPage('…')` at runtime and switching the browser's visible panel — not a
separate request, not a separate file. The id is also the URL hash
(`#prayer`, `#donate`) and what `_test/sweep_test.py` walks to check every one
of them loads clean.

| Line | `data-page` | What's there |
|---|---|---|
| 2490 | `home` | Landing page |
| 2687 | `newbuild` | The appeal — tiers, Gift Aid, the donate card |
| 2914 | `prayer` | Prayer times |
| 2975 | `about` | History |
| 3033 | `madrasah` | Madrasah overview |
| 3098 | `madrasah-admissions` | Admissions |
| 3199 | `madrasah-holidays` | Holiday Planner |
| 3277 | `getapp` | App download — live on the App Store and Google Play |
| 3313 | `shop` | Shop (coming soon) |
| 3386 | `articles` | Articles index |
| 3451 | `article-what-is-islam` | Article |
| 3544 | `article-five-pillars` | Article |
| 3614 | `article-ramadan` | Article |
| 3686 | `article-hajj` | Article |
| 3787 | `services` | Services index |
| 3843 | `svc-education` | Education |
| 3905 | `svc-edu-arabic` | Arabic classes |
| 3951 | `svc-edu-ghusl` | Ghusl workshop |
| 4027 | `collection` | Charity collection (Chanda) request form |
| 4265 | `svc-hallhire` | Hall / room hire |
| 4626 | `svc-bmd` | Birth, Marriage & Death index |
| 4672 | `svc-birth` | Birth guidance |
| 4718 | `svc-marriage` | Nikāḥ |
| 4839 | `donate` | General donate widget |
| 4968 | `svc-will` | Islamic Will |
| 5026 | `svc-funeral` | Funeral services |
| 5117 | `svc-advice` | Imams' Advice |
| 5169 | `media` | YouTube videos |
| 5260 | `volunteer` | Volunteer registration |
| 5387 | `privacy` | Privacy notice |
| 5574 | `contact` | Contact |

**The script.** One tag, no modules, every feature's logic in its own
commented block, mostly in the order its page appears above. Find a block by
searching for its banner comment, not by guessing a line number — the table
below is a starting point, not a promise the numbers won't drift as the file
grows.

| Line (approx.) | Section |
|---|---|
| 5937 | A newer timetable, if there is one (live refresh against the database) |
| 6016 | Gift Aid |
| 6080 | Page switching (`showPage`) |
| 6184 | Hall hire: real availability |
| 6531 | Hall booking request |
| 6711 | Madrasah holiday planner |
| 6859 | Course registration |
| 7363 | Food bank volunteer registration |
| 7526 | Paying the nikāḥ fee online |
| 7613 | Charity collection (Chanda) request form |
| 7931 | Donate widget |
| 8100 | Nikāḥ date request |
| 8601 | Header + burger menu |
| 8646 | Account/basket/login/register placeholders |
| 8655 | Shop account sign-in status |
| 8721 | New Build appeal figure, read from the database |
| 8883 | Copy to clipboard |
| 8902 | Imams' Advice contact form |

**Keeping this honest.** A line-number table in a file that changes daily
goes stale the way every such table does — quietly, and nobody notices until
it's wrong for someone. Treat a mismatch of a line or two as normal drift, not
a bug; treat the table pointing at the wrong *section* entirely as worth a
one-line fix in the same commit that moved it. This isn't enforced by a test,
on purpose — a check that fails on every refactor gets `--no-verify`'d, and a
false sense of freshness is worse than an honest "may have drifted."

### One rail, on every staff screen — and a desk under it

**The rail was only half of it, and a screenshot is what proved that.** Every
staff screen was built as a sign-in page that grows a working area once you are
through: `.shell` is a two-column grid, `1.03fr 1fr`, with a plum brand panel on
the left carrying a logo, the page title and a sentence of explanation.

Adding the rail narrowed that grid. It did not stop it splitting what was left
between the decorative panel and the actual work. On a 1440px screen the panel
was **forty-two per cent of the width**, repeating the logo, the page name and
the way back — all three of which the rail two inches to its left already
provided — and `/venue/`, the busiest screen in the building, was a small card
marooned in the top-left corner of a mostly empty page.

Every test passed. The rail was drawn on all ten screens at two widths, with
the right rows for each role, the logo in the corner, `aria-current` set,
nothing overflowing. **None of that asks whether the page is a good use of the
screen.**

So after sign-in the grid collapses, the brand panel is removed outright, and
`shell.js` draws the page's name at the top of the desk instead. Identity moved
with it: the avatar, name and email at the top of every card were the same fact
the rail's footer already carried, taking the first inch of the desk — where
the thing somebody came to do should be. The rail's sign-out **clicks the
page's own button** rather than reimplementing signing out, so whatever each
screen does on the way out still happens.

### A class with no rules behind it

`times/` shipped using `.fld`, `.lede` and `.row`, and defined none of them —
it was cloned from `giftaid/`, which has no form on it. **An unstyled `<label>`
is an inline label**, so "Year" and its box and "Paste the timetable" and its
box all sat on one line, three centimetres wide, on the screen the committee
uses to set the masjid's prayer times for a year.

The parser was tested. The save-gating was tested. The rail was checked at two
widths, nothing overflowed the viewport, every control had an accessible name
and a large enough tap target. **Not one of those asks whether a form is
readable**, and only a screenshot found it.

`admin_shell_test.py` now fails on any class that appears in a screen's markup
and in neither its stylesheet nor its script. The script matters: `access/` puts
`inv-r` on a checkbox purely so `app.js` can find it, and the styling comes from
`.inv-role input` on the parent — a check that ignored the JS would cry wolf
there, and a check that cries wolf gets deleted.

### The rail itself

The Admin Centre listed every area a person could open. The nine screens you
reached *from* it had nothing — no logo, no navigation, no way back but the
browser's back button — so the job was always "go to the Admin Centre, read
the rail, click through, do the thing, press back, read the rail again".

That matters because of who is about to be using these screens. The committee
will run this day to day; a volunteer treasurer who opens Gift Aid once a month
should not have to remember how they got there.

`admin/shell.js` puts the same rail on all of them: the masjid's wordmark in
the top-left corner linking back to the Admin Centre, every destination this
account can open, grouped, with the current one marked. Below 940px it becomes
a drawer behind a button in a slim top bar, and the logo stays in the corner.

**It does not join each page's layout.** The rail is `position:fixed` beside
the page and the only thing asked of the page is `padding-left`. Twelve
screens built at different times by different hands did not have to be
restructured for a navigation change, and any of them can be rewritten
tomorrow without the rail noticing.

**It is a convenience, not a permission.** It is JavaScript in the visitor's
browser; hiding a row hides a row. Every area behind these links asks for the
authenticator again, and every table behind those is guarded by row-level
security running in Postgres. The rail's own footer says so, so that nobody
mistakes it for a lock.

`_test/admin_shell_test.py` covers it: every screen links *and mounts* the
shell, the rows match the account's roles, no group is drawn with nothing
under it, every destination is a folder that exists, the current page is
marked, the logo loads and sits in the corner, and the closed drawer is
`visibility:hidden` so Tab cannot walk into a menu nobody can see.

#### Two menus, and then one

The rail above was added to twelve screens and **the Admin Centre was not one
of them** — it is the place the rail links *back* to, so it kept drawing its
own list of areas. Two lists, agreeing by nothing but care.

They stopped agreeing. Notices, Hall hire charges and Prayer timetable were
built in September, given rows in `admin/shell.js`, and never added to the
Admin Centre's copy. So the home page offered **eight** ways in and every
screen you reached offered **eleven**: click any tile and three rows appeared
that had not been on the page you came from. Reported from the masjid as *"when
i click on one, more tabs appear … not straight forward and a tad confusing"* —
which is an exact description of the bug, not a complaint about layout.

Two smaller ones came out of the same root. `volunteers/app.js` admits admin
**or** hall office, the Admin Centre drew the row for both, and the rail said
admin-only — the office could open the screen and could not find it. And
because the home page's list was built from the dashboard payload rather than
from roles, a failed database call left the page saying *"the areas below still
work — open one directly"* above three links out of eleven.

There is one list now, in `admin/shell.js`. `portals/index.html` loads it and
`portals/app.js` calls `AdminShell.visible(roles)`; the `where` links on
**Needs you** and the *See who* link on the housekeeping pane look their
folders up in it rather than repeating them. Roles decide, not the payload, so
a dashboard that will not load no longer removes doors.

Guarded three ways, each proved by deliberately breaking it: `dashboard_test`
compares the home page's rows against `AdminShell.visible()` as **ordered
(heading, row) pairs** — same contents in a different order is still a menu
that changes shape when you click it; `admin_shell_test` refuses a hard-coded
destination or group heading in `portals/app.js`; and `ADMITS` in that file
records, by hand, what roles each screen's own `app.js` lets in, so a row that
is narrower or wider than the door behind it fails.

#### What the headings say

Five groups, and the one the masjid asked for is **not** called Settings:

| Heading | Rows |
|---|---|
| What people have asked for | Hall Hire & Nikāḥ, Charity collections, Adult classes, Food Bank volunteers |
| Money | Donations, Take a payment |
| The madrasah | Madrasah portal |
| Change what the website says | Notices, Hall hire charges, Prayer timetable, The new build page |
| Settings | User access |

The request was for a Settings section at the bottom holding the screens that
amend pages. The grouping is right and the word is not: *settings* means
configuration — who may sign in, where mail goes — and a volunteer looking for
the hall hire prices will search for the word *website*, not the word
*settings*. The label it replaced, "The masjid's own pages", was vague in the
same way, which is how User access and the Madrasah portal ended up filed in
with the page editors. Those two now sit where they belong: one under Settings,
where the twice-a-year jobs are, and one under its own heading, because a
teacher account sees that row and nothing else.

### The phone app, and the seam nobody was watching

The masjid runs two things against **one** Supabase project: this website, and
the phone app (`yameenbux/Taiyabah-Mosque-App`), a PWA whose notifications are
sent by a Cloudflare Worker holding the OneSignal key. They share
`public.notices` — the app's own first migration says so and names this
project by id.

Neither repository's tests can see the other. So on the morning of 15 September,
`040` dropped `publish_notice()` — correctly, it had no admin check in it at
all — and the Worker went on calling it. Because the Worker sends the push
*after* writing the notice row, **the app's send button failed and no
notification went out either**. Every test in both repositories passed
throughout. A janāzah announcement would have gone nowhere, and the only sign
was an error the trustee had no way to interpret.

`_test/app_bridge_test.py` is the check that would have caught it. It reads the
Worker's own source, pulls out every `supaRpc(env, "…")` call by regex, and
fails if this project does not define that function. Not a list kept by hand
here — a list would have been exactly as out of date as the migration was. It
needs a checkout of the app repository and **skips loudly** without one, saying
in full what it did not check, because a cross-repository test that reports
success when it could not see the other repository is the kind of reassurance
that caused this.

It also holds the two vocabularies apart. Notice topics and push topics
*overlap* and are not the same set: `jamaah` is a push audience with no notice
behind it, `ramadan` and `madrasah` are notice topics the app has no switch
for. The test asserts the **difference**, not either list, so it fails if
somebody tidies them into one — which is the tempting and wrong fix the first
time one of them is edited.

#### Sending from the Admin Centre

The Worker authenticates with **one shared password**, and its bearer token's
entire payload is `{"exp": …}` — no subject, no name. Fine for one screen used
by two trustees on a phone. Wrong for the Admin Centre, where a committee
member has already signed in with an account *and* an authenticator, and where
asking for a second shared password would undo the point of both.

So `/app/` calls the `app-notify` Edge Function, which holds the password as a
secret nobody on the committee sees. The order is the design:

1. `app_notification_start()` **with the caller's own token** — which runs
   `verified_admin()` and writes a row whose actor is `auth.uid()`. The Edge
   Function is never told who the sender is and cannot say. A bug there can
   fail to send; it cannot write the wrong person's name against an
   announcement of a death.
2. Send.
3. `app_notification_finish()` with the service key, saying only how it went.

**Nothing in Cloudflare or the app repository changes.** This is server to
server, so there is no `Origin` header and nothing for the Worker's CORS to
reject — `ALLOWED_ORIGIN` does not need the website adding to it.

**`ok` means received, not saved.** The Worker answers HTTP 200 with
`sent: {sent:false, error:…}` when the notice was stored and the push refused.
`app-notify` reads success from `sent.sent` and the bridge test enforces that,
because a screen saying "sent" about something nobody received is worse than
one that says nothing.

The app's own trustee screen stays. A janāzah notice usually needs sending from
a phone, at the masjid, in a hurry — the worst possible moment to be asked for
a desktop sign-in and a six-digit code. That is the fast path; this is the
considered one, and it is the one that leaves a record.

**Setup, once:** `APP_SENDER_URL` and `APP_SENDER_PASSWORD` in *Project
settings → Edge Functions → Secrets*. Until both are set the screen says so
plainly and records nothing — a log entry saying somebody tried to send, when
the site was never configured to send, is a misleading entry in a log that has
to be trustworthy.

### The prayer timetable

<img src="docs/diagrams/06-the-prayer-timetable.svg" alt="The committee drops the office spreadsheet into times/, it is checked for at least 300 days and 14 fields a row with the file's own dates winning over the Year box, saved as a draft and published only when complete; the public page paints the built-in year first, asks prayer_year for a better one, swaps only if it is complete and sane, and on any failure keeps what is on screen and says nothing" width="100%">

**This was a deadline, not a feature request.** The timetable was
`const FULL_2026 = [...]`, 365 rows compiled into the page by `build.py`, and
the page compared `y === 2026` in eleven places. On 1 January 2027 every one
of those goes false: the live countdown reads "Timetable not loaded" and the
year view empties — on the page that is the most common reason anybody opens
this website, at exactly the point Yameen is meant to have stepped back.

It also meant the masjid could not change its own prayer times. Editing one
jamāʿah time meant editing JSON, running two Python scripts and pushing to
GitHub.

Now the year comes from the database, where the committee can edit it, and
**the built-in year is kept as the floor rather than the ceiling**:

1. the page paints from the year compiled into it, immediately
2. it asks `prayer_year(<this year>)` for a better one, in the background
3. it swaps only if what comes back is complete and sane
4. on any failure — offline, slow, malformed, blocked — it keeps what is
   already on the screen and says nothing

Rule 4 is why there is no spinner and no error message. Somebody who wanted
Maghrib does not care that a background request failed; they care that the
number in front of them is right, and it already is.

**A wrong timetable that loads is far worse than a right one that does not
update**, because the visitor cannot tell and will pray at the wrong time. So
an incoming year has to be an array of at least 300 days, every row 14 fields,
every time `HH:MM`, no day listed twice, and it must contain today.
`_test/prayer_times_test.py` feeds it one good year and **seven bad ones** —
truncated, wrong shape, a time that is not a time, a day twice, today missing,
nonsense, and no network at all — and checks the built-in times are still on
screen after each.

`BUILT_IN_YEAR` is derived by `build.py` from the data file's own name, so the
page cannot believe it holds 2027 while carrying 2026's rows.

#### The screen the committee uses — `times/`

`db/039_prayer_times.sql` adds `prayer_times` and `prayer_years`, and four
functions: `prayer_year(int)` (the only one anonymous visitors may call, and
it returns published years only), `prayer_years_list()`, `save_prayer_year()`
and `set_prayer_year_published()`. The table carries three CHECK constraints —
`prayer_times_are_hh_mm`, `prayer_times_in_order`, `prayer_jummah_shape` — so
the database refuses a broken row even if every layer above it is wrong.

`times/` is where a year gets pasted in. **Saving and publishing are two
separate acts**: a save lands as a draft that nobody outside the portal can
see, and it stays a draft until somebody presses Publish, which the screen
will not offer at all unless the year is complete (365 days, 366 in a leap
year). That separation exists because the alternative is a committee member
pasting half a spreadsheet at nine in the evening and the whole masjid getting
the wrong Fajr.

The parser is the part worth testing, because it decides what reaches the
database and what reaches the database is what several hundred people set
their day by. Two faults in it were real and both were found by writing the
wrong spreadsheet on purpose:

- **The Jumuʿah column contains the delimiter.** It is two times with a comma
  between them. A spreadsheet exports that quoted, a person pasting by hand
  does not, and the first parser accepted only the quoted form — so it
  rejected *every Friday and nothing else*. That is the sort of fault that
  gets diagnosed as "the upload is broken" a month later.
- **`01/02/2027` is the first of February.** Reading it the American way
  shifts the whole year by up to eleven months with every individual row still
  looking perfectly valid.

#### The office's spreadsheet, dropped straight in

The timetable lives in a spreadsheet in the masjid office. Getting it onto the
website meant opening it, Save As, choosing CSV, finding the file again and
pasting it — **five chances to do the wrong thing with the one document several
hundred people set their day by**. So the `.xlsx` goes in whole.

**No library, deliberately.** SheetJS is about 900 KB to read a file this
screen opens a few times a year, and this project vendors rather than reaching
for a CDN on principle. An `.xlsx` is a ZIP of XML, and the browser inflates a
stream on its own through `DecompressionStream`, so the whole reader is about
200 lines. Entries are found through the ZIP's central directory rather than by
scanning for local headers, because a local header records a length of zero
when the writer streamed the file — and half the spreadsheet software in the
world streams.

**It is not a shortcut past anything.** The file becomes exactly the CSV
somebody would have pasted, lands in the paste box, and the ordinary Check
runs. Every rule still applies, and a spreadsheet with two columns transposed
is refused by the same order rule that refuses a paste.

Excel stores a time as a fraction of a day and a date as a count of days from
1899-12-30, and converting those wrongly is the one failure that would put a
**plausible-looking wrong time** on the website. So the fixtures are built from
`build-inputs/full2026.json` — the masjid's actual year — written out three
ways (real date and time cells, everything as text, and the year on a second
sheet behind a cover page) and **every one of the 365 days is compared cell by
cell**, not counted. A reader returning 365 rows of the wrong times passes a
count.

#### The Year box used to beat the file

`var year = wantYear || found[0]` meant the number in the Year box won
outright. The box defaults to next year, so uploading or pasting the current
timetable while it still said 2027 filed **365 days of 2026 times as 2027** —
silently. Every row looked right, the day count was right, and the report said
2027 and meant it. The rows carry a month and a day and **no year at all**, so
nothing downstream could have caught it.

The dates in the file are the truth now, and a box that disagrees is a
complaint rather than an override. Found by writing a test that checked which
year came back, rather than only how many rows did.

`_test/timetable_editor_test.py` round-trips the masjid's real 2026 file
through the parser — all 365 days, no complaints — and then feeds it twelve
wrong pastes: a time written `6.36`, two columns transposed, a day listed
twice, two years at once, four columns, a heading row, an empty box and
outright nonsense.

### Notices

**Both ends were built at once, on purpose.** `notices` was a table with one
row in it, nothing on the website read it, and the only way to write to it was
`publish_notice()` — `SECURITY DEFINER`, granted to `service_role`, and **with
no permission check inside it at all**. It was safe only because of the grant.
Nothing called it, so it is dropped rather than guarded: the honest fix for an
unused function with a hole in it is to remove it.

A table the committee can write to that no visitor can read is exactly as
useless as the reverse, and this project has already shipped the reverse —
course sign-ups landed correctly in a table no administrator could see.

`db/040` adds four functions, every one behind `verified_admin()`:
`notices_list`, `save_notice`, `set_notice_published`, `delete_notice`. As with
the timetable, **saving and publishing are two acts**. The column defaults to
`published = true`, which is the wrong default for a screen a committee uses:
somebody half-types a janāzah notice, the phone rings, and a half-written death
notice is on the front page of the masjid's website.

`db/042` adds four storage policies so a verified admin can attach a poster.
`storage.objects` had RLS on and **not one policy**, so the picture field would
have been a box asking a volunteer for an `https://` address with no way on
earth to produce one. Every policy tests `bucket_id = 'notices'` — without that
they would apply to every bucket the project ever gains, including one somebody
creates later for something private.

**A live notice's poster now reaches the public website, as of 10 November
2026 — the third design tried, not the first.** A text band above the hero and
a full-width section of its own under the at-a-glance row were both built,
shown on the live page, and rejected; see the measurements below for why.
What shipped instead is poster-only, nothing else, as one more card appended
into the **same** `#glanceGrid` that Prayer Times, Announcements, Food Bank
and Donate already sit in — not a section of its own. It reads
`notices_live(p_masjid)` (db/140, a function — the **view** of the same name
from db/040 broke the day `sole_masjid()` started refusing to guess, which a
live check while building this found had already happened), skips any notice
with no poster, and never grows the row past five cards: five minus however
many static cards are already there, so newest-first and poster-only means a
new notice silently replaces the oldest one shown, with no separate
replacement logic needed. No fallback for a visitor without JavaScript — a
notice is "something changed today," and a built copy would be exactly as
stale as the thing it exists to announce.

`_test/notices_test.py` checks three things that must all keep being true: the
**rejected** placements (the band, the standalone section) stay fully gone —
a half-removed feature that leaves a fetch running, an empty section in the
markup, or a stylesheet full of rules for nothing is the sort of thing
rediscovered a year later by somebody who cannot tell whether it is
load-bearing; the row's four static cards are never resized or reordered by
whatever gets appended after them; and the **accepted** design actually
works — poster-only, skipping any notice with no `image_url`, calling the
function and never the broken view, and failing silently rather than showing
a broken card.

**What the attempts cost, and what they bought.** The band above the hero
measured **CLS 0.5397 on a phone**, against a "good" threshold of 0.1 —
anything revealed above the fold after the page has painted pushes the whole
page down. Starting the request in the `<head>` instead of at the bottom of a
630 KB document took it to **0.0000**, and remembering the band's height in the
browser kept repeat visits at 0.0000 even on a slow reply. Neither is in the
site now, but the measurement is the reason to be careful about ever putting
anything above that hero.

Three other faults came out of the same work, each invisible at a glance:
`[hidden]` does nothing against `.glance-card{display:flex}`, because an author
rule beats the browser's own; `loading="lazy"` on an image inside a
`display:none` element **never loads at all**; and `object-fit:cover` on a
poster slices the sides off a picture whose whole job is to be read.

### Classes the masjid can open and close

`courses` held the name, the capacity and the `is_open` switch that
`register_for_course()` reads, and **nothing could write to it** — no function,
no policy, no screen. The two rows in it were put there by `004` and had never
changed.

**The switch could not be added on its own.** `register_for_course()` raises
when a course is closed, and the website's course list was a hard-coded object
with its own idea of what was open. A volunteer closing the Arabic class in the
portal would have changed nothing a visitor could see; the next person would
have filled in eleven fields and been handed a raw 400 by Postgres. **This is
the third time on this project that half a feature was the whole bug.**

So the website reads `courses_public()` now, and **the upgrade only ever takes
away**. The built-in state is "open", so the worst a failed or slow request can
do is leave up a form the database will decline politely.

`044` exists because `043`'s capacity check read its count outside any lock,
while the comment above it explained at length why holding sixteen names for
fifteen seats matters. **A comment that claims more than the code delivers** is
what this project keeps being bitten by, so the code was changed rather than
the comment softened. What is still open — an administrator saving while a
visitor registers — is written into `044`'s header rather than left to be
discovered.

There is **no delete**, deliberately: `course_registrations` has a foreign key
to `courses`, so deleting a class somebody signed up for either fails or erases
the record of the people who registered.

### Hall hire charges

`045`. The rate card was hard-coded, so £350 becoming £375 meant editing a
template, running two Python scripts and pushing — which in practice meant
ringing Yameen, and in the meantime the website quoted a price the office had
stopped charging. **A figure on screen that turns out to be wrong is worse than
no figure**, because somebody books on the strength of it and then argues
about it.

Prices are stored as TEXT and that is a decision, not laziness: the card says
"£350" on one line and "45p per person" on another, and a numeric column cannot
hold the second. The rule is that a price must contain a digit — enough to stop
a blank or an "ask in the office", loose enough for every shape the masjid
charges in.

`046` is a one-line follow-up found by a subagent reading the grant table:
`check_newbuild()` was executable by `anon` while every other validator on the
project is executable by nobody. Not a hole — it is `immutable`, reads no table
and returns an English sentence about a shape — but **an inconsistent grant is
a question somebody has to answer again at every audit**.

**The £100 deposit is not editable and cannot be.** It is a Stripe Payment Link
with the amount fixed at Stripe; change the number on the page and the button
underneath still takes £100, so the site would be lying about money in the one
place where being wrong costs a dispute rather than an apology. The deposit
paragraph sits OUTSIDE the element the JavaScript replaces, `check_hallhire()`
**refuses a body that so much as mentions a deposit**, and the editor says why.
A boundary that lives only in the user interface lasts until somebody calls the
function directly.

### What a class says

`047`. `043` let the committee open, close, rename and re-size a class but not
add one, and the screen said so: the website held more about a course than the
table did — which sessions it runs, what the experience question asks, the
wording shown when sign-ups are shut — and none of it was anywhere but a
hard-coded object.

**The one thing they still cannot invent is a cohort.** `course_registrations`
has carried `check (cohort = any (array['mens','womens','all']))` since `004`.
A screen that let somebody type a fourth would save happily and then refuse
every sign-up against it with a raw constraint error. The labels are theirs —
"Men's class", "Brothers", "Men's session"; the three keys underneath are not.
Widening that vocabulary is a real option and a bigger change than it looks:
cohort is what `venue/` and `courses/` group by, what the confirmation email
says, and what the waiting list is counted within.

**The two existing class pages are not regenerated from the database**, and
that is deliberate. The tempting design is one path — every page drawn from
the database, the existing two seeded so nothing changes. They are not the same
shape as each other: Arabic's fact strip is Time and Places, the Ghusl
workshop's is Format and Places, with different markup around the value. One
template cannot reproduce both without flattening prose somebody wrote
carefully. So the copy is applied to them **in place**, and a class with no page
in the markup gets a generated one. Two paths, chosen on purpose.

A class is only published **once its copy is complete** — tagline, opening
paragraph, at least one what-to-know row, session labels, the experience
question with at least two answers, and both blurbs. A masthead over an empty
body is worse than no page, so a half-written class is skipped entirely rather
than drawn badly.

#### One screen, after I made it two

I built the class's settings and the class's website copy as two screens —
`courses/` and `classpages/` — because the second form is large. The masjid's
answer: *"two separate tabs for the classes seems overkill when users should be
able to change all info, create and remove classes etc from one place."*

They are right, and the reasoning is worth keeping: **a class is one thing to a
volunteer.** Splitting it by which table the fields happen to live in is an
engineer's boundary, not theirs. It is one screen and one rail row now.

`048` added the delete that `043` had argued against. `043` was right about a
class people have signed up for and wrong about the case that actually comes
up: a class created with a typo five minutes ago, stuck in the list for ever
because "close it" is the only verb. So a class **may** be removed, and only
while nothing references it — not a cascade, because a cascade is how the
record of forty people who signed up disappears during a tidy-up. Withdrawn
registrations count too: a withdrawn registration is still a record that
somebody asked, and the retention policy decides when that goes.

`049` exists because the refusal read **"1 people have signed up for it."** A
subagent reading the migration asked whether that was accepted. It was not — it
was written and not read back. The person reading it is a volunteer who opens
this screen twice a year, and a system that cannot count to one is one they
will not quite trust about anything else either.

#### Two static NodeLists, and what they cost

Adding a page at runtime exposed a pair of bugs that had been latent since the
site was written:

```js
const pages    = document.querySelectorAll('.page');
const navLinks = document.querySelectorAll('[data-nav]');
```

Both are **static** — a snapshot of the document as it was when those lines
ran. A page added afterwards was invisible to `showPage()`, and a link added
afterwards had no click handler at all. Together that meant a class the
committee created would have had a card that did nothing and a page that could
never be shown, **while nothing threw and nothing 404'd**. `pages` is a
function now and navigation is delegated from the document — one listener that
cannot go stale, instead of eighty that can.

#### And the ten minutes the forms did not exist

Lifting the per-course renderer out of the `forEach` that called it left
**nothing calling it on load**. Every registration form on the site then
existed only if the database answered — so with no network, a slow reply or a
500, the Arabic and Ghusl pages had no form on them at all. The site is meant
to work without the database and merely be *better* with it; that had been
quietly inverted, and the only thing that caught it was a test asserting that a
failed request takes nothing away.

### Speed

Measured on 15 September 2026 with a throttled phone profile — 390px viewport,
4x CPU slowdown, cold cache — against a server that gzips like GitHub Pages
does.

| | before | after |
|---|---|---|
| `index.html`, gzipped | 291 KB | **168 KB** — **196 KB today, budget 200 KB** |
| `404.html`, gzipped | 96 KB | **1.3 KB** |
| First paint, slow 4G | 1096 ms | **668 ms** |
| First paint, 3G | 3996 ms | **2380 ms** |
| Largest paint, 3G | 12444 ms | **2704 ms** |
| Layout shift (CLS) | 0.001 | 0.001 |
| The twelve staff screens, combined | 2368 KB | **218 KB** |
| The heaviest single staff screen | 200 KB | **23 KB** |

**The 168 KB `index.html` row was this table's day-one measurement, not a
cap.** Everything shipped since — membership, the Ramadan countdown, the Food
Bank card's logo — has added weight back. `_test/weight_test.py` enforces a
200 KB gzipped budget; the current build measures **196 KB**, 4 KB of
headroom, not the ~32 KB this table might suggest. Run the test for today's
true number rather than trusting either figure here.

**The change was to stop inlining the fonts.** They were base64'd into the
document, which inflates already-compressed woff2 by a third, puts 123 KB on
the one resource that blocks the first paint, and silently defeats
`unicode-range` — so every visitor to an English and Arabic site was
downloading Central European glyphs nothing here can use. They are files now,
with `preload` on the two that set the first screen.

That introduced a layout shift, which is worth recording because the cause was
not the obvious one. CLS went to 0.0235: the hero dropped 14px two seconds in.
It was not the body font. It was **Amiri**, whose ascent is 112.4% of the em
against about 100% for an ordinary serif, so the Arabic greeting grew when the
real font arrived and pushed the page down under the reader. Fixed with
metric-matched fallback faces — `local()` only, so they download nothing — and
CLS is back to 0.0013.

**The staff screens had two copies of everything.** Each vendored the whole
Supabase client — 207 KB raw, 53 KB gzipped, byte-identical in eleven of them —
*inside the page*, so a committee member opening three screens downloaded the
same library three times. It is `admin/supabase.js` now. Vendoring it at all is
deliberate and stays: no third party gets to see who signs in to the masjid's
portal, and the pages keep working if a CDN is blocked.

**And the same problem again with the fonts.** They are standalone pages, not
built from a template, so each carried its own base64 copy of the same four
faces — 162 KB each, 2 MB across the folder. They share `admin/fonts.css` now,
so the browser fetches each face once for the session.

Between them: **the average staff screen went from about 200 KB gzipped to
about 18 KB**, and everything it does still need is cached after the first
one.

`_test/weight_test.py` holds the line: a gzipped budget for both pages, no
inlined fonts, preloads present and `crossorigin`, every `url()` resolving to a
real file, `font-display` on every face, and a metric-matched fallback for
every family.

**Not done, deliberately.** Amiri can be subset from 74 KB to 35 KB, but the
subset sets the Arabic about 2% tighter — kerning is lost — and that is
Qur'anic and hadith text. It is a decision for the masjid, not a build script.
The command is in the commit that added this section.

### Building

`verify_structure.py` exists because one missing `</div>` once nested seven
pages inside another. Navigation highlighted correctly, the URL changed, and
nothing rendered. It checks div balance, dead `data-nav` targets, unresolved
anchors, duplicate ids and undefined placeholders. **Exit 0 is clean.**

It also shouts about two things that would otherwise ship silently and cost the
masjid money: a donate link still pointing at the old WordPress site, and a
Stripe link containing `test_`. A test-mode link is a complete, convincing
checkout that takes nothing at all, and nothing on screen tells you.

Fonts and a few always-needed graphics are inlined as data URIs from
`build-inputs/`. **Photographs are not** — they are files under `img/`, marked
`loading="lazy"`, so a browser fetches one only when its page is opened. That
took the home page from 10.3 MB to about 615 KB on first load.

To check a fresh clone can still rebuild the site, make it fail:

```bash
rm index.html 404.html && python3 verify_structure.py && python3 build.py
```

Both should come back byte-identical.

### The diagrams

Seven SVGs, and the connectors animate — GitHub renders mermaid but cannot
animate it, so these are built rather than inlined. The sources stay in the
repository as text, so a diagram is still something you can edit and diff rather
than a picture nobody can change:

```bash
docs/diagrams/*.mmd               # the source, one file per diagram
node tools/build_diagrams.mjs     # regenerates the SVGs
```

They live under `docs/` rather than `assets/` for the reason given above: a
lowercase `assets` beside the committed `Assets` collides on Windows and macOS,
after which Pages 404s every photograph. `docs/` is already excluded from Pages,
and GitHub renders the README from the repository rather than from the built
site, so the pictures still appear.

The build script holds the palette and the animation in one place, declares the
colours light-first and redefines them under `prefers-color-scheme` so they
follow GitHub's theme, and keeps a `prefers-reduced-motion` guard.

> [!NOTE]
> **Do not add a `font-family` override to that stylesheet.** Mermaid measures
> every label and sizes each box *before* the stylesheet is appended, so changing
> the face afterwards reflows text inside boxes built for a different font and
> silently clips the last line. Mermaid embeds the face it measured with. The
> `wrappingWidth` in the mermaid config *is* safe to change, because that is
> applied during measurement.
>
> Rendering needs a Chromium: `PUPPETEER_EXECUTABLE_PATH=/path/to/chrome node
> tools/build_diagrams.mjs`. **Look at what comes out.** Three of these were
> rewritten after being rendered and read — one laid itself out bottom-to-top
> because a back edge made a cycle, and two came out a thousand pixels taller
> than they were wide.

---

## Deploying

<img src="docs/diagrams/07-pushing-is-deploying.svg" alt="A committed file is either named in _config.yml's exclude list, in which case it is in git but not on the web, or it is a public web page within a minute of the push; and either way it is still readable in the public repository, so a confidential document does not belong here at all" width="100%">

> [!CAUTION]
> **`_config.yml`'s `exclude:` list is the entire boundary between "committed"
> and "on the internet".** Its comments are a list of things that were briefly
> published by accident, including the build scripts, the screen generators, the
> database migrations, and — caught the day before a push — a confidential DPIA.
> **Read it before adding any file to the root**, including a stray note, which
> is why it carries patterns like `READ-ME*.txt` as well as named files.
>
> Excluded is not private. **A confidential document does not belong in this
> repository at all.** The DPIA and the breach procedure are deliberately absent.

**GitHub Pages serves the repository root, so pushing is deploying.** There is
no build step on the server and no staging environment. `_config.yml`'s
`exclude:` list is the entire boundary between "committed" and "on the
internet" — `db/`, `supabase/`, `docs/`, the templates and the build inputs are
all in git and none of them are pages.

Anything not excluded is live the moment it is pushed. That includes stray
notes dropped in the root, which is why `_config.yml` carries patterns like
`READ-ME*.txt` and `DO-THIS*.txt` as well as named files.

---

## The database

Supabase — Postgres in **London**, so booking data never leaves the UK.
Migrations are pasted into the SQL editor in order.

| Migration | What it does |
|---|---|
| `001`–`007` | Foundation: roles, profiles, RLS, audit, hall bookings, the `hall_office` role, retention. In the sister repo. |
| `004_courses` | **Superseded and never applied.** Still in `db/` and replaced by `009_courses`. Do not run it — it is kept only because its header records why courses became data rather than schema. |
| `008_admissions` | Madrasah applications. Applied; the form is still a preview. |
| `009_courses` | Adult courses and sign-ups. Live. |
| `010_nikah_requests` | Nikāḥ date requests. Live. |
| `011_require_two_step` | Makes the database refuse staff data to a session that has not entered its authenticator code. **Re-run after every later migration.** |
| `012_remove_ethnicity` | Drops the ethnicity column. Refuses to run if any value is present. |
| `013_course_admin` | `promote_from_waiting()` — give a waiting person a place without being able to overfill the session. |
| `014_whole_day_hire` | Hall hire by the **day** and by the **number of halls**, not by session and room. Moves every insert-time rule out of CHECK constraints into a trigger. |
| `015_retention` | Purges everything past twelve months, adds `dry_run`, puts both purges on weekly `pg_cron` jobs. |
| `016_deposit_holds_the_date` | Paying the £100 deposit reserves the date. Booking references, a 30-minute hold during checkout, a submit function that refuses a date somebody is already paying for, and `mark_deposit_paid()` for the webhook. |
| `017_paid_is_booked` | **A paid deposit is the confirmation.** Nobody in the office agrees to a date the masjid has already sold. Stores the rate on the booking at the price in force that day, lets the office add extras, tracks the balance. Undoing a paid booking is `cancel_paid_booking()`, which demands a written reason and audits it. |
| `018_nikah_fee_online` | The nikāḥ fee can be paid online — and deliberately **books nothing**. See [Money](#money). |
| `019_weekly_digest` | The Monday summary. `outstanding_summary()` counts what still needs a human; `send_weekly_digest()` posts it on a weekly `pg_cron` job. **Sends nothing when nothing is outstanding.** Adds `app_settings`, readable by nobody but the owner. |
| `020_digest_auth_header` | Fixes the digest: `019` sent no `Authorization` header, so Supabase's gateway refused every send with `401` before the function ever ran. |
| `021_unpaid_is_not_booked` | Refuses the UPDATE that confirms a hall booking nobody has paid for. The portal had a Confirm button that sold a date with no money behind it. |
| `022_donations_and_gift_aid` | Donations and Gift Aid declarations. **RECONSTRUCTED 15 September 2026** from the live schema, having been applied to the database and never committed — the file says so in its own header. RLS is on with *no policies at all*, which is the strongest setting there is: donations are reachable only through the `SECURITY DEFINER` functions, each of which checks `verified_admin()` itself. A donor who did not claim Gift Aid is anonymous by CHECK constraint, not by convention. |
| `023_foodbank_volunteers` | Food bank volunteer registrations, and the office screen's states: rung, helping, withdrawn. |
| `024_admin_dashboard` | One `admin_dashboard()` returning needs / estate / areas / log / housekeeping. The role check is at the top, so what comes back is decided in the database, not by the browser choosing what to ask for. |
| `025_access_control` | Managing staff accounts without SQL: `staff_list()`, `record_invite()`, `set_person_roles()`, `set_person_active()`, and a `keep_two_admins` **trigger** — so it refuses from the SQL editor too, not just from the screen. |
| `026_invite_contact_details` | A name and a contact number are required on every invitation. Uses the *same* phone rule as `hall_bookings`, deliberately: two ideas of a valid UK number in one database is how you get one that passes on one screen and fails on another. |
| `027_password_reset` | An administrator can **send** a reset. An administrator can never **set** a password — one they chose is one they know, and every later sign-in by that person is then deniable. |
| `028_site_content` | `site_content`, so the new build page's figures and timeline have one source the masjid can edit. Validates strictly about money and leniently about words. Oversubscribed appeals are allowed on purpose. |
| `029_nikah_people` | The particulars of the five people at a nikāḥ. Cascades off the request, so the twelve-month purge already covers it. **Bride and groom are refused under 18** — see [Nikāḥ](#nikāḥ). |
| `030_charity_collections` | The chanda collection booking — the online replacement for a paper CHARITY DATA FORM. Stores **which version of the rules** was on screen when it was signed, so changing the rules cannot rewrite what somebody agreed to. The wage/commission answer is `not null` on purpose: *blank* and *no* must never be the same row. |
| `031_dashboard_charity` | Puts collection requests into the Admin Centre's **Needs you** and gives them a tile. 024's three functions, read back out of the catalogue and patched rather than retyped. |
| `032_donate_page_donations` | **Written after the masjid's first real card payment did not appear anywhere.** The donate page sends the purpose as `client_reference_id`; the webhook was already routing on the first three characters of that field, so `sadaqah` matched nothing and no donation was recorded. And the safety net that should have made that visible could not write either — `service_role` had no INSERT on `admin_audit` and no USAGE on its sequence. Adds `donations.purpose`, `record_public_donation()` which mints its own `DN-` reference, and both grants. |
| `033_notify_charity_collections` | **Written after the first charity collection request emailed nobody.** The form, the table, the portal tile and the email text all worked; the database webhook connecting a row appearing to a message being sent had never been created. Creates it by **copying the `notify-nikah` trigger inside the database** — a Supabase webhook stores a `service_role` JWT and the `NOTIFY_SECRET` in plain text in its own definition, so one written out by hand would put both in this repository. |
| `034_views_must_not_bypass_rls` | **Any signed-in account could delete the masjid's screen notices.** `notices` had RLS on with no policies — correct — but `notices_live`, the view in front of it, runs as its owner (`security_invoker` is off by default) and so bypasses that RLS entirely, and it had been given away with `grant all`. A simple view is auto-updatable, so the DELETE went straight through. **A view is a hole in RLS unless you say otherwise; never `grant all` on one.** Takes every privilege except `SELECT` off both views. |
| `036_charity_collection_rate_limit` | **The collection form accepted 8 submissions from one phone and email in a single go.** Harmless yesterday; since `033` every accepted row sends two emails through the same `noreply@` mailbox that carries nikāḥ requests, hall confirmations and donation receipts — so a flood would get that mailbox throttled and stop *all* the masjid's email at once. Three per contact per 24 hours, refused **before** insert so the webhook never fires. |
| `039_prayer_times` | **The masjid's own prayer times, editable by the masjid.** They were a constant compiled into the page — changing a jamāʿah time meant editing JSON, running two scripts and pushing to GitHub — and the file held 2026 and nothing else, so **on 1 January 2027 the countdown and the whole timetable would have stopped**, on the page that is the most common reason anybody opens this site. Adds the table, a public `prayer_year()` the website reads, and admin-only save/publish. A year is published or it is not, and it cannot be published unless it has every day of that year. Times must be `HH:MM` and must run Fajr → sunrise → Zuhr → Asr → Maghrib → Isha on every row, by CHECK — a transposed spreadsheet column is the mistake somebody will actually make and it is invisible in a wall of 365 rows. |
| `038_retention_actually_runs` | **The two most sensitive tables were the two nothing ever purged.** Eight cron jobs ran the retention policy; `purge_old_admission_applications` and `purge_old_charity_collections` existed and were never scheduled — so children's dates of birth, SEND status, allergies and medical conditions, and charity trustees who never contacted the masjid at all, were kept indefinitely while everything else was purged on time. They could not have been scheduled either: both opened with `if not is_admin()`, and pg_cron has no JWT, so a schedule would have failed silently every night. The guard now allows an internal caller and requires `verified_admin()` of a signed-in one — which also matters because one administrator still has no authenticator. Both now run nightly at twelve months. |
| `037_rate_limit_every_public_form` | **Four more forms with no limit at all.** A first pass searching each function for "rate" or "limit" said they were protected; the word that matched was `limit` in unrelated SQL. Searching source for a reassuring word is not a test. Looking for `now() - interval` gave the real answer: nikāḥ, admissions, courses and volunteers had nothing. One generic `rate_limit_by_contact()` trigger, parameterised by column names, applied to all four. It does **not** stop somebody varying both phone and email — nothing in Postgres can, since it cannot see an IP — and if that ever happens the answer is Cloudflare in front of the site, not a lower number here. |
| `035_notify_the_other_three_forms` | **Three more forms that wrote a row and told nobody**, found by asking of every anon-callable function "and then who is told?" Madrasah admissions, course registrations and foodbank volunteers all collected an email address and never used it. Adds their webhooks the same way `033` does, plus `grant select on courses to service_role` so a course key becomes its real name. The madrasah email deliberately carries **nothing at all about a child** — no name, date of birth, school, SEND, EHCP, allergy or medical detail. |
| `132_the_imam_has_his_own_inbox` | **The imam's advice, end to end.** The masjid asked for a form so somebody can put a question to the imams, "private and confidential to the imam". **The first design was a mailbox, `imam@…`, and it was dropped on purpose**: a published address is an address that gets harvested, and a mailbox is a thing somebody has to maintain and hand over. `advice_requests` and `advice_answers` have RLS on with **no policies at all** and every grant revoked, reached only through functions behind `verified_imam()`. There are **no CHECK constraints on the free text**, deliberately — a failing CHECK prints the whole row into Postgres's error DETAIL, which reaches the retained server log, and privacy is the entire point of this table. The bounds live in the functions. A daily job chases what nobody has answered; another purges the old. |
| `131_the_imam_is_a_role` | **One statement, in its own file, for a reason Postgres imposes.** `alter type … add value` may run inside a transaction, but the new label may not be *used* by anything else in that same transaction — and `check_function_bodies` validates a SQL-language body at CREATE time, so every function mentioning `'imam'::app_role` would fail if it shared the file. Same shape as `055`. |
| `130_the_log_knows_a_machine_when_it_sees_one` | **The Daily Log promised that automatic jobs are counted at the bottom rather than listed, and then listed them.** On the real database 120 of 130 audit rows were one job clearing holds, which is a log nobody can read. The database decides what is a machine now, rather than the browser guessing from a string. |
| `129_the_sweep_only_complains_when_there_is_work` | **An hourly job that writes an audit row every hour saying it is not configured fills the log with its own silence.** `sweep_bmcc_certificates()` now complains only when it has work it cannot do. The deliberate part of `060` — nothing is deleted when storage cannot be reached — is unchanged. |
| `128_notice_v1_7_progress_and_messages_are_described` | **The privacy notice is a promise, and `127` and `125` were about to make it false in two ways at once.** Both were applied to production empty, so the guard stayed green until the first teacher saved a progress entry. The notice describes the progress record and the messages before anybody can write one. |
| `127_progress_teacher_writes_parent_reads` | **A teacher records how a child is getting on, and the parent reads what the teacher chose to share.** The sharing is the gate: what is written and what is published are different acts. |
| `126_messages_carry_their_masjid` | **`125` built the messages table exactly as the design drew it, and the design had no `masjid_id`** — it reached its masjid through its thread. `health_check()`'s `every_table_has_a_masjid` found it. Reading the health check after a migration is how this was caught, not a test. |
| `125_parents_write_to_the_office` | **A parent can write to the office, and the office can write back.** The piece the masjid asked for by name. Two tables, reached only through functions. |
| `122_the_health_functions_are_the_administrators` | **`health_check()`, `madrasah_notice_matches_schema()` and `madrasah_list_minimisation()` were executable by any signed-in account and checked nothing themselves.** Harmless while every account was staff. With parent logins that is 330 households able to read the madrasah's internal health. Found by building the parents' portal, not by an audit. |
| `119_parent_identity_and_the_gates` | **A parent gets an identity and three gates, and no screen.** It shows no child. **The gates are the whole job** — a parent who can reach another family's record is the failure this file exists to prevent, so they were built and proved before anything was built on top of them. |
| `118_the_landing_page_knows_handed_in` | **A teacher who marks all twelve children and presses nothing had a screen telling her she was finished.** `madrasah_my_classes()` never looked at `madrasah_registers`, so the browser decided a class was done with `marked >= on_roll`. Fully marked and handed in are different states and the screen can tell them apart now. |
| `117_the_register_has_an_opening_day` | **Nothing is reported missing before the register opens.** Three separate surfaces each stopped reporting while marking is forbidden — by testing the gate *as it is now*. None of them floored the window, so the day the office finishes setting the year up, every date before it becomes a missed register. |
| `116_a_parents_word_is_scoped_and_gated` | **`record_parent_absence()` had three holes, and each was proved reachable on production before this file was written** — inside a block ending in `raise exception`, so nothing it wrote survived. A parent's word is now scoped, gated and dated like every other mark. |
| `115_count_only_companions` | **`registers_missing()`, `register_history()`, `madrasah_registers_list()` and `madrasah_roll()` each gained a `_count()` sibling with the same arguments, the same gates and no names in the body at all.** The rule against putting children's names in a transcript had been broken twice in one day *after* being written down and quoted. **Telling people to be careful is the weakest control there is**, so the control is now a function that cannot return a name. |
| `114_the_audit_could_not_write_from_stable` | **`113` spliced an INSERT into a function left declared `STABLE`, which cannot write.** Found immediately by calling the function rather than only reading the diff. |
| `113_history_is_audited_and_the_grid_says_so` | The office's own view of what was never taken and what a mark used to say: the history is audited, the grid says who is done, and Sunday is spelled right. |
| `111_today_counts_registers` | **`registers_missing()` could already answer "which registers were never taken" — and only somebody who opened the right screen and picked a class and a date ever asked it.** Today is the screen the office opens first, so the answer is on it. Only when the office is free to act on it. |
| `110_a_submitted_register_says_so` | **A register had two states and the teacher was shown neither.** `madrasah_register_list()` is the only call the Register screen makes when it opens a class, and it returned nothing about draft or submitted. |
| `108_the_digest_counts_registers` | **On-screen is not told.** `registers_missing()` and `my_registers_outstanding()` tell the office and the teacher on a screen; nobody who does not open that screen on that evening is told at all, and a class could go three weeks unmarked. The Monday email counts registers now. |
| `107_the_sibling_decision_is_housekeeping` | **All 56 sibling-suggestion rows had a null decision, so `105`'s discovery and `106`'s description left the guard green.** That is a landmine, not a clean state: the guard would have gone red the first time the office used the screen it is told to use. |
| `106_notice_v1_6_the_attendance_history_is_described` | **`105` made the guard find its own tables, and the correct, deliberate result was red** — five columns nobody had ever added to the privacy notice, holding real facts about real children. This is the notice catching up. |
| `105_the_guard_finds_its_own_tables` | **`madrasah_notice_matches_schema()` checked a hard-coded list of five table names.** A guard that is told what to watch stops watching the moment somebody adds a table and forgets to tell it. It discovers them now. |
| `103_what_was_missed_and_what_it_said` | **A register taken has always been visible; a register NOT taken was visible nowhere** — which is the half that matters, because a class can go three weeks unmarked and every screen look normal. |
| `102_a_register_that_is_no_longer_complete` | Fix round 1 of 5 on `097`. **That file is applied and is the record; it is not edited** — this corrects on top of it, the way `094` corrected `093`. Four fixes, and one new guard the reviewer asked for instead of a fix. |
| `050_the_app_can_publish_a_notice_again` | **A production outage this project caused, and did not notice.** `040` dropped `publish_notice()` — rightly; it had no admin check at all and was safe only by its grant. What nobody asked was who else was calling it. The phone app's Cloudflare Worker was, and it sends the push *after* writing the row, so from that morning **pressing "Send notification" on the app's trustee screen failed and no notification went out either**. Restores it with the same name, argument and return shape the Worker expects, service_role only, and validating through `check_notice()` — so the app and the website have one definition of a valid notice and two doors to it. |
| `097_draft_then_submit` | **A register is not taken until every child on the roll carries a mark — but marks save as they are made, so a teacher interrupted mid-class does not lose the ones they already gave.** `save_register_draft()` writes marks one at a time; `submit_register()` is the thing that demands a full register and counts against the roll **as it is at that moment**, never against a stored `expected_count` — a child who joins the class between the draft and the submit must not make a genuinely complete register read as short. Also `mark_register()` and `record_parent_absence()`. |
| `093_teacher_logins` | **Thirty-nine teachers, each with a login scoped to their own classes**, created inside the database rather than by anyone typing a password. The sheet of slips is the only copy and the table that held them has been dropped. |
| `094_the_logins_could_never_have_worked` | **Every one of the thirty-nine was dead, and the figure that should have shown it could not.** `create_teacher_login()` left four columns NULL in `auth.users` that Supabase's Go auth service scans as text, so sign-in failed on the row before it ever checked the password — *"Database error querying schema"*, for all of them. Found by a person typing a real password into the real box, which is the one test nothing here could stand in for: all 39 showed `must_change_password = true`, which is exactly what you would expect whether the accounts worked perfectly or not at all, so **the number could not tell the two apart.** Backfills the rows, patches the function, and adds `auth_rows_readable()` to `health_check()` so the next one is caught by the system rather than by a teacher standing at a screen. |
| `095_when_a_register_is_due` | **"Was a register missed" had no answer, because nothing knew which evenings a class runs.** One setting, `register_days()`, for which weekdays the whole madrasah runs — not seventy copies of it on seventy classes that would drift apart within a term. `register_due(p_class, p_date)` combines that with the academic year and the eight closures and **fails closed**: no setting means no register is due, never every day, because a missing row that chased every class every Sunday would teach everybody to ignore it within a week. |
| `092_the_notice_covers_teachers_and_concerns` | **The guard refused to let the privacy notice be published until this existed — the second time in one day the notice and the database stopped each other moving alone.** `091` created `madrasah_concerns`, which the notice had listed under "what we do not hold about your child"; behaviour and merit marks stay on that list because they genuinely are not held, and only the concern record moves off it. The concerns table is now watched column by column, which matters more here than anywhere: a safeguarding record is the one thing a parent may be refused sight of, and a notice that is silent about a record it may refuse to show is the worst combination available. The notice also now says teachers have accounts — v1.2 had promised that if that ever changed, a teacher would see only the children in their own classes and a new version would be issued first. v1.4 is that version, and it went up **before the first teacher login existed**. |
| `091_the_register_for_teachers_and_concerns` | **`084` built the register for madrasah office staff, so a teacher was refused it — and the fix had to live in Postgres, not in the screens.** The three register functions now ask `may_take_register(p_class)` — administrator, office, or the teacher **of that class** — instead of "is this person madrasah staff", so a teacher who types another class's id into the address bar is refused by the database rather than by a page that chose not to draw a button. Only the gate changed; the bodies are `084`'s, restated whole because a partial migration of a function this central is harder to read than a complete one. Also adds `raise_concern()` for safeguarding, and it is **write-only for everybody who is not an administrator**: a teacher can raise a concern and can never read one back — not a colleague's, and not their own once sent. That looks unhelpful and is deliberate: a concern may be about a colleague, and a screen that lets the person who raised it watch what happens next turns a report into a conversation, and lets a teacher who is the subject of one find it. They get a reference and are told a designated person has it. Reading them takes an administrator with two-step. The form says first, and largest, that if a child is in danger now this is the wrong tool. |
| `090_a_teacher_sees_their_own_classes` | **The `teacher` role had existed since the beginning and granted nothing — and the obvious way to make it useful was the breach.** `verified_madrasah()` refused every teacher outright, and the quick fix, granting teachers the `madrasah` role, hands each of them all 552 children, every family's address and telephone number, every medical mark, the fees and the applications. **The role that looks like the answer is the breach.** So it is built instead of granted, in the database: `teaches_class()` is one predicate (main teacher of the class, or listed against it in `madrasah_staff_classes` — both, because 45 classes have a main teacher and there are 72 rows in that table, so a teacher who helps in a class they do not lead is real), and everything hangs off it. A teacher sees their own classes, the children in them, and medical, allergy and SEND for those children — that is *why* the madrasah holds it, and a teacher who does not know about an epipen cannot act — plus one number to ring, and every opening is recorded against a name. They cannot see any other class, the whole roll, families, fees, applications, exports, staff, the archive or the parent-notice list; proved as a real teacher account in rolled-back transactions, every one of those refused. `madrasah_pupil_for_teacher()` is a separate function from the office record, because a "but not if you are a teacher" branch inside the function whose job is to return everything is harder to keep honest than two functions that return different things; and "no such child" and "not your child" read identically, so the refusal is not a way to ask who is on the roll. **No second factor, on purpose**: forty teachers with no email addresses cannot each enrol an authenticator, and the failure mode of trying is teachers sharing one colleague's login, which destroys the audit trail and the scoping together. The trade is weaker sign-in for very much less data behind it; administrators keep two-step. |
| `089_who_looked_at_what` | **The privacy notice said "who looked at what, and when, is recorded", and for the most important action it did not record who.** Seven functions a person must be signed in to call wrote their audit row with no actor — the worst being `madrasah_pupil_one()`, somebody opening a child's record, which recorded that a record with a medical note had been opened and could not say by whom. **It was missed because the figure was the wrong question.** A count said 2,468 of 2,485 audit rows had no actor, and was carried for days as a worry. It was not a fault: 2,288 were hall holds purged by a cron job at ten past three in the morning, and most of the rest anonymous form submissions and webhooks — nobody did those, so there is nobody to record. The right question was never "how many rows have no actor" but "is there an action a *person* performs that does not record them", and asked that way the answer was seven, hidden because none was inconsistent: they had never recorded an actor at all, so no action in the table was ever mixed. The alarming part of that number was its denominator. Spliced into the live functions rather than restated, and a patch that changes nothing raises instead of reporting success. Proved afterwards against a child who really has a medical note, in a rolled-back transaction. |
| `086_what_needs_doing_today` | **The portal already had a landing page, and the first pass built a second one beside it.** `portal/index.html` was drawing three jobs of its own from `madrasah_overview()` — DBS, classes with no main teacher, children in no class — so a new screen would have been two pages answering the same question and disagreeing within a fortnight. It was applied in three passes the same evening (`086`, `087`, `088`) and this file is the end state, which is why `087` and `088` have no files of their own: the duplicate was deleted, one function now decides what is waiting and one page shows it, and the third pass **put back something the rewrite had quietly dropped**. The old DBS line read "21 of 40 members of staff", not "21 members of staff"; the denominator is not decoration, because 21 is a number somebody files away and 21 of 40 is half the people who teach here. The portal suite caught it because it asserted the *wording* and not just the count. Every line on the page is a number, a sentence and a place to go, and exists only when the number is not nought — an empty list is the correct list on a good evening. Ordered by when it matters, not by size: tonight's registers first, because they are the only thing with a deadline of this evening, and 56 sibling pairs last, since nothing happens if that waits another week. **Not one child is named**: "nine children have no date of birth" is a job, and their names on a screen left open on a desk all evening is not. One call rather than eight, for a page opened forty times a week on the masjid's wifi. |
| `085_the_notice_now_covers_attendance` | **The guard worked, and it worked the right way round.** Creating an empty `madrasah_attendance` in `084` failed nothing — correctly, because `081` checks for data and an empty table holds nothing about anybody; the first mark would have failed it. The other half then caught the update from its side: `tools/build_privacy_page.py` **refused to publish the v1.3 wording** until this migration existed, because the page and the guard no longer covered the same columns. And one more thing broke usefully: the page builder read the guard's list out of `081` *by name*, so the moment a later migration redefined the guard the page would have gone on being checked against a list several migrations out of date — the same fault the whole mechanism exists to prevent, one level further up and completely invisible. It now reads the last migration that defines the guard, which is what Postgres does with `create or replace`. Attendance leaves the "not held" list, joins the "described" one, and the guard starts watching its columns. |
| `084_the_register` | **The register itself — one row per child per evening, and it will not open until the masjid has told every family.** Not one row per class with a list inside, because a child moves class mid-year, is marked late and then present, and a parent will one day report an absence for a child whose class they do not know. Four marks and no more; **"excused" means a reason is recorded, not that the reason was good enough**, because a madrasah deciding which reasons count is keeping an opinion about a family. The `source` column (register, parent, office) is why the table is shaped this way: a mother who rings in an hour before the register must not be silently overwritten by a teacher ticking a whole class present. Proved in production in rolled-back transactions — her *excused* and her reason survive a blanket "absent", and are replaced only when the teacher says the child turned up after all, which is new information rather than a default. The published notice promised parents it would be reissued and they would be told "before the first mark is made, not afterwards", so `attendance_permitted()` refuses to allow any mark until every family with a child on the roll has an `attendance_notice` in `082`'s evidence table, and returns the number still outstanding — because "refused" with no number is a wall and a count of families still to tell is a job. A register more than a fortnight old is refused: correcting one is the office's job, recorded as such rather than as taken live. The child must be in the class being marked, and the list carries `has_medical` as a mark and never the note. |
| `083_not_yet_told_is_a_real_outcome` | **`082` was correct, its guard was correct, and the table disagreed with both.** `madrasah_fee_reminders` has a CHECK listing the outcomes it accepts and `not_yet_told` was not on it, so the new branch would have thrown a constraint violation instead of recording a refusal — and because the send is one statement, **one untold family would have aborted the whole batch**: nothing sent to anybody, and the office handed a constraint error. Found by running it against a real family with a real balance, as a real administrator, in a rolled-back transaction; reading the code back showed nothing wrong. The fifth time on this system that the check that mattered exercised the path rather than inspected it. Widens the constraint, and its comment says why it must always be widened with the function: adding a branch without adding its outcome aborts the batch, not just that family. |
| `082_telling_parents_the_notice_exists` | **Publishing the notice is not the same as telling parents it exists, and the record of telling them is the evidence the duty was discharged.** Articles 13 and 14 require the masjid to *inform* people, and the ICO expects an active step; a page on a website informs nobody, and the masjid's own notice says so. `madrasah_parent_notices` holds one row per family per telling — letter, email or in person — with the version and the date, and no policy at all, so it is reachable only through functions that check who is asking. It also **enforces DPIA action A11 per family rather than as one switch**: `send_madrasah_fee_reminders()` now refuses a family that has not been told and records why, since a single flag would let the masjid tell 300 families and then write to all 330. Until then A11 was a sentence in a document, and this project had spent a fortnight learning what those are worth. The email itself is left out on purpose: it needs a new message kind in the `notify` function that sends every email on the site, which is a deploy for the start of a session with room to test it, not the end of one. The letter printed from the Notices screen and recorded here discharges the duty on its own. The reminder change is spliced into the live function rather than retyped, and fails rather than guess if the code it anchors on has moved. |
| `081_the_notice_is_checked_against_the_schema` | **Three times a data protection document had been made false by a later migration, and every time somebody found out by happening to look.** v1.0 of the privacy notice said the masjid held no parent's name and no fee history; the fees work made both untrue the next day. v1.1 said it kept a child's name, class and dates and "nothing else" — no date of birth, address, telephone or medical information — and then the register import brought in 552 dates of birth, 551 addresses, 416 telephone numbers, 38 medical notes, 24 allergies and 11 SEND records, and the document did not change, because documents do not. A policy, a retention period and a privacy notice are all claims, and a claim nothing enforces is a sentence. `madrasah_notice_matches_schema()` writes the notice's two lists into the database — what it describes, and what it says is not held — and fails when the schema stops matching either, and it is part of `health_check()` so it runs whenever health is read. **It checks for data, not for the column**: an empty nullable column tells a parent nothing, and failing on one would teach whoever runs it to add lines to shut it up. Proved to fail both ways with throwaway columns and tables, never the live thing — `079` had learned that the hard way — then dropped. The wording lives in `tools/build_privacy_page.py`; change one half and the other fails until you change it too, which is the point. |
| `080_families_screen_and_a_wider_guard` | **The guard that stops a list learning a child's medical note was watching two lists out of five.** `079` gave `madrasah_list_minimisation()` a default of exactly the two lists that existed the day it was written, and `health_check()` calls it with no arguments, so that default *was* the coverage: the family list, the family export and the pupils-for-a-family picker were all outside it, and would have stayed there, because nothing about adding a list reminds anybody to widen an argument three migrations back. It now discovers every function whose name says it is a list or an export from the catalogue, so a list added next month is covered on the day it is created by nobody. The rest is the families export, built in the same two levels as the roll export so the office learns one dialog: **no child is named at either level**, because a spreadsheet putting a child's name beside a home address and a mother's mobile number is the worst file this system could produce, and the detailed level gives the *first* guardian only — a family with four guardians has four numbers, and all four in somebody's Downloads folder is four times the breach for no extra use. Every export is audited with the filter it was taken with, and an unknown filter is refused rather than ignored, so nobody is handed 330 families when they asked for the six with nobody to ring. |
| `076_somebody_has_to_be_able_to_read_an_application` | **The admissions form had been live and nobody at the masjid could open what it wrote.** 008 built the whole pipeline and stopped one function short: a parent applies, the office is emailed, the row is purged three years later, and in between there is no list, no record and no decision — `admission_applications` is FORCE RLS with no grant, so the table is sealed. It had never shown up because nobody had applied yet. Adds the overview, the list, the record and the decision. The **list carries flags and never detail** — a check fails if it ever learns `send_detail`, `allergy_detail` or `medical_conditions` — and **opening one child's record writes an audit row**, because "who has read this" is a question a subject access request asks. Also revokes the direct `SELECT` 008 gave `authenticated`: the policy behind it required `verified_admin()` so nothing was ever exposed, but an administrator could read every application through PostgREST without ever calling the function that writes down who looked, and an audit trail with a documented bypass is worse than none. |
| `079_status_export_and_a_guard_that_runs` | **A pupil can be on hold, an administrator can take a file out, and the rule that stops a list learning a child's medical note now actually runs.** Three things. **Status**: the madrasah could record two states, left or not, so a child who had stopped for a term had nowhere to be except *on roll*. Four states, with a constraint tying `left` to a leaving date so the two can never disagree, and a check that tries three wrong combinations before trusting it. The old system's eleven statuses are **not** copied - four of them are *application* states and Admissions owns those here, so nine would sit permanently at zero and a filter that is always empty teaches people to stop reading the filters. **Export**: the highest-risk feature in the portal, because everything else keeps children inside a screen and this puts 552 of them in a file that gets emailed. Two levels - a four-column register list for any staff member, a thirteen-column list for administrators - **and an audit row every time** naming who, when, which columns, how many rows and the filter in force, so *exported the whole roll* and *exported one class of twelve* are different entries. Neither carries medical, allergies or SEND. Proved end to end against the live register in a rolled-back transaction. **The guard**: 077 asserted that `madrasah_roll()` does not return a detail column and the note afterwards claimed the split *"cannot be undone by somebody adding just one field"*. **That was false** - the assertion ran once, at migration time, in a block long since finished; nothing re-ran it. It now lives in `health_check()`. Its first version **failed correct code**, flagging the four legitimate `p.medical is not null` marks, so the rule became *every mention must be immediately followed by IS NULL* - test it freely, return it and this fails. And the check that proved the guard originally did so by replacing the live export with a stub returning everyone's medical notes and relying on rollback; it now points at its own throwaway. Reading health for the first time also revealed the four `import_` landing tables had been failing it since this morning - exempted from the tenancy check and given one of their own that says out loud they are still holding a second copy of the register. |
| `078_what_the_register_got_wrong` | **The numbers reconciled and the register was still wrong about nine children.** 077 proved 552 pupils, 554 class places and 330 families all tallied; three sanity checks afterwards asked the harder question. Two spaces did the first damage: the register spells three class names with a double space where the September load used one, so the import did not recognise them and made a SECOND copy of each - the roll went to the new copy and the old sat empty beside it. Nothing was lost and the counts stayed right, which is precisely why it survived 077; a staff list showing *Boys Hafiz Class - C* twice, one of them empty, is how somebody marks a register against the wrong one. Merged, spacing normalised so the next import matches, and the four classes the register never mentions made inactive rather than deleted. Then nine dates of birth that cannot be right: a 51 year old in Boys Year 6, three 3 year olds in Ladies Naazirah, a four year old in Boys Year 8. **The obvious detectors are all wrong and each looked right until it was run** - "far from the class median" fires 41 times, 37 of them adult learners where a 21-to-64 spread is correct; "anyone under five" fires 55 times, 53 of them on Play and Pray and Reception, which EXIST for three and four year olds; "outside the class's own range" cannot catch three 3 year olds who together widen the range being measured. Three plain tests in three directions do it, and a check fails if the rule ever flags a correct infant enrolment. Nothing corrects a date - only a parent can settle one - the screen finds them. Also: **a pupil's own e-mail now counts as a contact**, because three adult students in the Ladies classes have no guardian (they ARE the adult) and the roll was calling them unreachable while holding their address. "No way to ring" fell from 10 to 3. |
| `077_the_register_552_pupils` | **The madrasah's real roll: 552 children, 330 families, 44 classes, 37 teachers.** The pupil record held a first name, a last name, two dates, a family and a fee rate, so there was nowhere for a date of birth, an address, a school, a medical note or an allergy — which is most of what the register holds. Fifteen columns, a unique pupil reference so the import is repeatable, and the same split Applications uses: `madrasah_roll()` returns marks and never detail (a check reads the function's own source and fails if it learns a detail column), while `madrasah_pupil_one()` returns the detail and **writes down who read it** — deliberately not `stable`, because the planner may elide a stable call and the audit row would vanish. **Ethnicity is deliberately absent**: blank in the sound export, unreadable in the damaged one, and Article 9 data besides — a column sitting empty is an invitation to fill it. An earlier load on 18 September had put 543 pupils in with no reference number, which the import could not have matched: **every child would have appeared twice**. So the import clears what it cannot match and then checks its own result, raising — and rolling back — if the numbers disagree. The first version of that guard compared the file against the madrasah *after* clearing, which can never fail; its own check caught it. The register's 552 children are uploaded through the Supabase dashboard and never pass through the assistant. |
| `075_the_reconciler_could_never_have_run` | **It threw every time it had work to do.** 072's reconciler wrote an audit row with `masjid_id` null into a NOT NULL column, after the loop — so the first reminder it resolved raised 23502 and rolled back every outcome it had just written. Reminders would have sat at `queued` for ever, holding the seven-day lock, and the six-hour rule that turns silence into an honest failure is inside the same aborted loop. Green every five minutes since 20 September purely because nothing was ever queued for it. Its check now RUNS the function against all three answers a mail server can give. |
| `074_a_200_is_not_a_message` | **notify answers 200 for a kind it does not know, on purpose**, so Supabase does not retry — and 072 read only the status code. A reminder that reached the mail server and produced no message would have been written down as sent. Edge functions deploy separately from migrations, so that window exists every time a new message kind is added; the fix is in the reconciler, which is the only place that can be taught the general rule. |
| `073_the_fees_functions_are_shut_to_anon` | **Every fees function was callable by a signed-out stranger.** Postgres grants EXECUTE to PUBLIC by default; forty earlier files here revoke it and 068–071 wrote only the grant. Nothing leaked — all of them call `verified_admin()` first — but the second lock was missing while every madrasah function written before them was properly shut. Found by Supabase's advisor after a test had reported the gate held: that test counted the exception from `verified_admin()` as though it were a permission denial, and both carry SQLSTATE 42501. |
| `072_a_reminder_is_sent_or_it_is_not` | **"Sent" meant "put in an envelope and not posted".** 071 queued each reminder with `net.http_post` and wrote `sent` on the next line; that function is fire-and-forget and returns an id for a request that has not been made. Nothing read the answer, and the mail provider reports no bounces either — two layers of not-knowing stacked on each other, with a screen saying "Sent" through both. The consequence is not academic, because `sent` is also what starts the seven-day lock: a family whose message failed at the mail server was recorded as chased, could not be chased again for a week, and had never been written to. **071's own footer admitted the shape of this and left it** — a known defect written down in a comment is still a defect, just one somebody chose. Now: recorded `queued` with the request id, reconciled to `sent` or `failed` with the reason by a function that runs every five minutes *and* on the Outstanding screen's load. A failure releases the lock at once and the screen offers to retry those in one press. pg_net sweeps its own responses within hours, so anything unresolved after six is written off as "no answer was ever read — it may have gone; there is no way to tell": for a system that chases people for money, not knowing has to look like failure, and the cost of being wrong that way is one duplicate email. `madrasah_fee_balances()` had to learn the same vocabulary in the same commit, or the screen would again have offered the office a family the database would refuse. |
| `071_fee_reminders_and_the_annual_report` | **The first email this system sends to somebody who did not just fill a form in.** Every other message it sends is a receipt; a fee reminder is unsolicited, about money, and goes to a list because somebody pressed a button. So: one per family per seven days, nothing to a family that owes nothing (checked at the moment of sending, not against what the screen showed five minutes ago), at most 120 in one press — an email cannot be unsent — and **it never names a child**. A madrasah roll reveals a child's religion, email is not a secure channel, and a line like "Yusuf — Autumn term" in a message forwarded round a family group is a disclosure the masjid never had to make. A check reads the part of the function that builds the payload and fails if a pupil name, a class or a charge description ever reaches it. The log records the family, the time and the balance — **not the email address**, which is on the guardian record and on the retention clock; copying it into a log that outlives that record would quietly defeat the retention period. Also holds the annual report, which counts charges on the day they were raised and payments on the day the money arrived, says so, and labels outstanding as *today* rather than as at the end of the range, because the data for a point-in-time balance is not kept and a figure labelled as something it is not is worse than an absent one. |
| `070_charges_payments_and_what_a_family_owes` | **The ledger, with no allocation table — a decision, not an omission.** The textbook design joins payments to charges so the system can say which term a particular £40 paid off. It answers a question nobody at a masjid asks and asks one nobody can answer: a father transfers £100 for three children across two terms with a balance from last year, and there is no true answer about which charge it paid. Force the office to pick and guesses get recorded as facts; then a discount is applied retrospectively, the charge shrinks, and a term shows as paid that isn't. So a family has a **balance** — everything charged minus everything received — and a refund is a payment with a minus sign, so one subtraction covers it and there is no second code path to disagree with the first. `net_p` is a **generated** column, so a screen that forgets to subtract a waiver cannot produce a different total from the report. The cost is stated rather than hidden: this cannot tell you the Autumn term specifically is unpaid. Card payments are **not** auto-posted from the Stripe webhook — a madrasah reference is typed by a parent from memory, monthly, for a year, and crediting the wrong family on a mistyped one is a silent failure that keeps chasing the family who actually paid. |
| `069_what_the_madrasah_charges` | **The rate card, the terms, and the sibling discount — out of a template and into a screen.** £10 a week lived in three lines of `index_template.html`; changing it meant two Python scripts and a push, which is 045's complaint word for word. It is seeded **unconfirmed**, because the masjid has never confirmed those figures — "Are the fees still £10 / £14 / £20?" has been open since the admissions work — and seeding them as settled would turn an unanswered question into a number that bills five hundred families. Money is **integer pence**, which departs from 045's text prices deliberately: a balance is arithmetic, and 0.1 + 0.2 in floating point is how a family comes to owe a penny forever. A term is a name, two dates and a **number of chargeable weeks a person types in** — no formula can answer it, because madrasah terms break for Ramadan and Eid and the masjid decides each year whether the half-term week is charged. A billed term's dates and week count are then frozen, or every bill would disagree with the term it was worked out from and a parent checking their own arithmetic would find it first. The setting validation lives in its own `IMMUTABLE` function so it can be **tested**: inside the setter, a check that feeds it a look-alike payment link is refused by `verified_admin()` first, the handler swallows it, and the check reports a pass it never earned. |
| `068_families_and_who_to_email` | **The fees section cannot be built until the madrasah knows what a family is.** Everything the office does with money is done per family: one bill covers three children, one transfer arrives for all of them, the sibling discount is a statement about a family, a refund goes back to whoever paid. Build it on the pupil and you get three bills to one house and three reminders to one father. Adds `madrasah_households` with the `MF-0001` reference the family quotes on every transfer — generated and **not editable**, because a reference somebody can change stops matching the transfers already on the bank statement — and `madrasah_guardians`, exactly one of whom is primary (a partial unique index, so a form listing the mother first and ticking the father cannot hold two and die on "duplicate key"). Deleting a family is `ON DELETE SET NULL` to the pupil and `RESTRICT` from the money tables, with checks that fail if either ever changes: the three-year pupil purge must never take the charity's six-year financial records with it. **This extends what the masjid holds and the DPIA as written does not cover it** — a guardian is a new category of data subject — so the obligation was put on the compliance list on `/portal/` in the same commit, not left in this header. A note in a migration is not a control. |
| `067_the_madrasah_retention_actually_runs` | **The retention policy for 543 children's records was written and never ran.** `purge_madrasah_pupils()` (058) and `purge_madrasah_archive()` (064) both carried the agreed three-year interval, both were tested, and neither was ever in `cron.job` — `select count(*) from cron.job where jobname like '%madrasah%'` returned **0**. Twelve purges ran nightly and not one touched a child's record. Found while gathering facts for the DPIA, because a DPIA has to state how long records are kept **and by what mechanism**, and the honest answer was “three years, enforced by nothing”. This is `038` repeating itself on the two most sensitive tables: the lesson was written down and then not applied to the tables added afterwards, because writing the purge *feels* like finishing the job and the tests test the function, not the schedule. Both now run weekly. The counts were taken first — 0 pupils and 0 archive rows due — so it is a no-op rather than something that deletes live records on the first Monday. **A check now fails if any deletion function in the schema is not attached to a scheduled job**, which is the general form of the fault rather than the two instances of it. |
| `066_what_actually_needs_doing` | **The landing page could answer one question and stated the opposite of the truth about the rest.** It showed “539 Students — in the madrasah's current system, not imported” over a panel reading “it holds no pupil records at all”, with 543 children in `madrasah_pupils` since the 18th: three false statements and a figure wrong by four, on the screen whose numbers reach the committee. `madrasah_overview()` now returns twelve counts — pupils, classes with no main teacher, pupils in no class, staff with no side or no days, admissions waiting, and archive rows inside 30 days of being purged. **No child is named by it**: `dbs_needs_attention` returns names because they are staff and an administrator has to know who to ring, and a check fails if anything about a pupil ever returns one. The landing page gets counts; names stay one deliberate press away. |
| `065_the_list_says_what_is_on_file_without_carrying_it` | **The staff list says what is on file without carrying it.** The masjid asked for “little icons on the teachers to show what the teacher has available of them”. The obvious build returns the address, the date of birth and the working hours on every row and lets the browser decide whether to draw a tick — which means forty home addresses leave the database, cross the network and sit in the browser's memory, the page source, the cache and any screenshot, to draw forty 24-pixel squares that display none of it. So the list returns six computed flags (`has_address`, `has_dob`, `has_phone`, `has_email`, `has_hours`, `days_a_week`) and the values stay in `madrasah_staff_one()`, called when somebody opens **one** person. The check that guards it is worth reading: `'s.address' not in the function` **cannot fail**, because the flag is built out of the column — so it looks for the column standing alone on its own line of the select list instead, and was proved by adding one. The whole function body is printed, which is the 053 lesson. |
| `064_reading_restoring_and_emptying_the_archive` | **Look, put back, delete for good.** Restore only re-links what still exists — a class archived after the teacher who taught it would fail the foreign key and take the whole restore down with it. `delete_archived_record()` is the one that answers an erasure request, and its audit row carries the kind and the date and **not the name**: recording the name there would leave behind the very thing somebody asked to have erased. `purge_madrasah_archive()` empties it three years on. |
| `063_nothing_is_deleted_it_is_archived` | **Removing something from the madrasah puts it in the archive.** Staff, pupils and classes. The whole row *and its links* go in as jsonb, so a class comes back with its register and a teacher with their timetable rather than an approximation. **An archive is still a record** — “archived” is not “deleted” to a regulator, which is why 064 adds a separate delete-for-good; without it “archive everything” quietly becomes “we never delete anything”. Same three-year clock as a pupil record. Proved by a round trip: class out, **child not deleted**, class and register both back, archive row gone so it cannot be restored twice. |
| `062_what_the_madrasah_holds_about_a_teacher` | **The Staff screen stops saying “Nothing on file” about people it has a file on.** From the masjid's own teacher sheet: 20 real DBS issue dates, addresses, dates of birth, telephone numbers and working hours. The DBS picture goes from 40 nothing-on-file to **19 valid, 1 overdue, 20 nothing on file**. **Four fields on that sheet are deliberately not here**, decided with the masjid: the DBS certificate number (052 already ruled on it — it does not prove a check happened, and is only useful to somebody impersonating the teacher), the National Insurance number (a lifelong identifier, the most useful field there is for identity fraud, and 3 of 40 populated), bank details, and gender. A check in the migration fails if any of them ever appears. Also caught on the way in: the PDF's two columns collapse into single lines, so a naive capture stored the word “Start” from the next column as a telephone number — every number is now validated for 10–13 digits before it is written. |
| `061_moving_a_child_in_and_out_of_a_class` | **Add and remove children, inside “Amend this class”.** Behind the same door as renaming the class, because taking a child off a register is a change to what the madrasah holds and should not be one press from simply reading it. An empty search returns nothing rather than everybody; each result shows the classes that child is already in, because twelve pairs of children in this madrasah share a name; and removing returns how many classes they have **left**, so the screen can say in words when it was their last one — a record in no class is reachable from no register. |
| `060_a_class_has_one_main_teacher` | **“Why does it show multiple teachers per class? That's wrong.” It was.** The class list PDF names the whole Apa team against the girls' progression classes — Girls OOLA carries six — and 052's import wrote every one into `madrasah_staff_classes`, so the card printed all six. A card answers *whose class is this*, and six names answer nothing. The system being replaced gets this right with a single Main Teacher field and this project missed it. 35 of 45 set automatically where exactly one member of staff was assigned; **10 left blank on purpose** — picking one of six Apas here would be inventing an answer the masjid has not given. |
| `059_bmcc_certificate` | **A charity cannot request a collection without showing its BMCC certificate.** Bolton Masjid Chanda Committee clears a charity to collect in Bolton's masjids; the masjid asked to see that certificate before approving, and it must be no more than three months old. That used to happen on paper, after the form — it is now part of the form. **The `bmcc` bucket is private, unlike `notices`.** 042 created a public bucket and said plainly that anything in it is on the internet to anybody with the address, which was right for posters and is wrong for this: a certificate carries an organisation's name, its registration, a committee signature and a date, handed over to satisfy one masjid rather than to be published. `anon` may INSERT into that one bucket and do nothing else — no select, no list, no update, no delete; it cannot read back even the file it just wrote. **The honest risk, stated in the migration:** anybody who finds the anon key (it is in the page source of every page, by design) can push files into the bucket until somebody notices. What they cannot do is read anything out of it. |
| `058_the_madrasah_has_pupils` | **The table this project refused to create for a week.** 052's own header says why it did not build it: *"A madrasah roll reveals a child's religion, which is Article 9 data before anybody adds a note ... So this could be built and the pupil tables could not."* It is built because the masjid has confirmed the DPIA is complete and the charity is ICO-registered. **"The site is not live yet" was offered as the reason and is not one** — the UK GDPR bites at PROCESSING, and writing five hundred children into a database in eu-west-2 is processing whether or not a parent can see it. Two decisions from the masjid are built in. **Who may see a child:** administrators see everyone; a madrasah account sees only the children in classes it is assigned to, joined through `auth.uid()` in Postgres — 40 teachers against 543 children is 21,720 possible pairings, and scoping to real assignments cuts it to about 543, which is the whole of the difference if an account is ever taken. **How long a record is kept:** three years after the child leaves, then deleted by `purge_madrasah_pupils()` — a delete, not a reminder. A safeguarding record is on a far longer clock and there is a check in the migration that fails if anything ever cascade-deletes from this table, because that would silently turn the three-year purge into a safeguarding purge. The table holds a name, a class and two dates. **No date of birth, address, parent's number, medical note or photograph** — the import has none and an empty column is an invitation. Also adds `delete_madrasah_class()`, which 052 never wrote. |
| `057_reading_and_writing_the_calendar_the_profile_and_the_brand` | **The functions for the calendar, the profile and the brand images, and the `brand` bucket.** Two of the fifteen are executable by **anon** and that is the whole design: `madrasah_calendar()`, because the public Holiday Planner is going to read the madrasah's dates from here instead of from an array typed into `index_template.html`; and `masjid_brand()`, because an email banner has to be fetchable by a mail client that is signed in to nothing. Everything else asks `verified_admin()`. `madrasah_people()` answers *who can open this portal and why* and is **read only with no matching writer anywhere in this file** — granting stays on one screen, because two screens that both grant access is how somebody is removed from one and quietly left on the other. `delete_masjid_image()` refuses to delete the one in use: every letter already sent points at it. |
| `056_the_madrasah_year_the_calendar_and_the_masjids_own_brand` | **The madrasah's year, its closures, its Islamic dates, and the masjid's own particulars and images.** Seeded with the **eight closures and ten Islamic dates copied exactly from the live Holiday Planner** — if a date here differs from the website, that is a bug in the migration and not a correction. Two kinds of date and they are not equally certain: a closure is the madrasah's own decision and a fact; an Islamic date is calculated and settled by moon sighting, so `is_estimated` **defaults to true** and only an explicit answer from the screen turns it off. Wrongly calling a confirmed date an estimate costs nothing; presenting a calculation as settled is how a family turns up for Eid on the wrong morning. A closure longer than 366 days is refused, because that is somebody typing 2037 for 2027 and it would paint the whole calendar shut without complaint. One current year and one current image per kind, enforced by partial unique indexes rather than by hope. |
| `055_the_madrasah_is_a_role` | **One line in a file of its own, and that is not an accident.** `user_roles.role` is an enum, and Postgres will not let a value be added and used in the same transaction — so the value lands here and everything that reads it is in 056. Written the other way round it would apply cleanly on a database where somebody had already added the value by hand and fail on a fresh one, which is the worst kind of migration. **Why a role at all:** access to the madrasah was *are you an administrator*, and an administrator can do everything the masjid does — hall bookings, donations, Gift Aid, a notification to every phone in the congregation. Handing the madrasah lead all of that to get at the register is how a system ends up with four administrators who are administrators because it was the only box to tick. The role reaches the **teaching side only**; staff, DBS, fees and admissions still ask `verified_admin()`. |
| `054_the_staff_screen_can_actually_write` | **Nobody had ever been able to save anybody on the staff screen, and this project broke it.** Every table in this database carries `masjid_id not null` with no default and every write function fills it from `current_masjid()`. 053 rebuilt `save_madrasah_staff()` and `madrasah_staff_list()` from 052's text, which predates those columns, and silently dropped the masjid out of both — so the insert failed with a not-null violation on **amendments as well as additions**, because the constraint is checked before `ON CONFLICT` looks for a conflict. Exactly the two functions 053 rewrote are exactly the two that lost their scoping; `save_madrasah_class()`, untouched, kept it. **The cause of the silence is that 053's file says “see the migration history for the full text” instead of carrying the functions, so no diff could show a column going missing. A migration that rebuilds a function prints the function.** Also moves what the previous system recorded about DBS out of the free-text `note` field, which belongs to whoever is using this system, into `prior_dbs` — the masjid asked for the old vendor's name to come off the records, and deleting the notes outright would have thrown away the only thing separating the twenty-two waiting on a certificate date from the sixteen with nothing on file, who are the actual safeguarding question. The column clears itself the moment a real date is entered. |
| `053_the_madrasah_teaches_two_sides` | **The staff list shows a sisters' side and a brothers' side, and which one a person is on could not be worked out.** Not from the honorific: Aisha Omarji is the one imported name with none, and a new member of staff need not have one. Not from their classes either: Apa Shamim Nasir teaches Boys Reception, which is ordinary — the youngest boys are taught by women — so deriving it would have put her name in the brothers' column of a safeguarding screen. So it is stored, seeded from the honorific only where that settles it, and left null where it does not. 23 sisters, 16 brothers, 1 not set. The screen shows the unset in their own labelled group: two columns that between them show 39 of 40 people is the failure this exists to avoid, because nobody notices the missing one. |
| `052_the_madrasah_knows_its_staff` | **The first tables of the Madrasah Portal — staff and classes, no pupil record.** A madrasah roll reveals a child's religion, which is Article 9 data before anybody adds a note; an employment record for an adult who works there is ordinary personal data of the kind `profiles` already holds. So this could be built and the pupil tables could not. Three departures from the system it replaces: **DBS status is derived from dates, never stored** (a stored green "Valid" badge is wrong from the morning after the check lapses and stays green until somebody edits the record); **a DBS certificate has no expiry date** — it holds the issue date, whether they are on the Update Service and when the masjid last looked, and derives "due" from a 36-month renewal period, which is what gives *due in 90 days* rather than *already expired*; and **the certificate number is not stored at all**, being the one field that would hurt to leak and the one no screen needs. The honorific is its own column so the list sorts by surname instead of filing nineteen people under A. |
| `051_a_push_has_a_sender` | **The one irreversible action in the whole system had no record of who took it.** Every hall booking, Gift Aid claim and role change leaves an `admin_audit` row naming a person; a notification reaching every phone in the congregation left nothing, and its history lived in one browser's `localStorage` — so two trustees could not see each other's sends. Adds `app_notifications` and **two** functions rather than one: `app_notification_start()` runs under the caller's own JWT so `auth.uid()` decides who the sender is, and `app_notification_finish()` is service_role only and may change nothing but how it went. The row is written **before** the send, because a record written afterwards is missing exactly the sends somebody will be trying to reconstruct. |

**`132` and earlier, not yet catalogued here.** This table stopped being kept in
step somewhere after `058`; the migrations between it and `133` exist in `db/`
and run against the live database, but aren't individually described in this
table yet. Added 8 October 2026 by a code review's `readme_test.py` finding —
flagged rather than silently backfilled, because writing an accurate one-line
summary of 70-odd migrations this session didn't author is a worse kind of
wrong than an honest gap. If you're looking for one of them, read its header
comment in `db/` directly; they carry the same why-not-just-what narration as
everything else in this table.

**`133` onward: MasjidOne.** The point this repository stopped being
single-masjid software and became a platform one masjid (Taiyabah) is the
first customer of. Plans, billing, platform administrators separate from
masjid roles, a payment safety net that now has to be told *which* masjid —
all genuinely new surface area, not a renumbering of what came before.

| Migration | What it does |
|---|---|
| `133_the_payment_safety_net_knows_which_masjid` | `record_unmatched_payment()` — the only way money that can't be matched to a booking, a nikāḥ or a donation is ever seen by a human — resolves the masjid with `sole_masjid()`, which now **raises** the moment a second masjid exists rather than guessing. |
| `134_plans_and_entitlements` | Which pricing **band** a masjid is on. Deliberately holds no prices — those stay in `PRICING_BANDS` in the website code, kept out of this public repository on purpose. Moved here from MasjidOne's own gitignored `founder/` folder, which held margins and commercial workings that must never reach a public repo; this file holds none of those. |
| `135_onboarding_a_masjid` | The other half of `134` — bringing a new masjid onto the platform. Same provenance, same reason it lives here and not in `founder/`. |
| `136_billing_a_masjid` | An actual invoice ledger: raise, record payment, answer "who owes us money" — which didn't exist before this. `134` recorded the plan and band; nothing billed anybody until this. |
| `137_one_hat_each` | A platform administrator holds no role at a masjid. Written after noticing the founder's own login held `platform_admins`, `admin` and `imam` on one account at once — three hats that quietly defeat the control meant to make supplier access accountable. |
| `138_masjid_attention_counts_attendance` | Fixes the support console's "what needs attention" panel, which was failing outright on `column a.register_id does not exist` and showing none of its twenty figures. |
| `139_who_runs_masjidone` | Adding and retiring platform administrators safely — a handover done as three ordered statements against a live database rather than by hand, so getting the order wrong can't lock the owner out of his own company. |
| `140_every_function_has_a_source` | Thirty-five functions were running in the live database with no `CREATE` statement for any of them in this repository — reconstructed and committed so every function this database runs now has a source a person can read and a diff can show changing. |
| `141_stripe_bills_the_masjid` | Stripe charges each masjid on its plan automatically, so nobody has to be chased for payment every month by hand. |
| `142_a_reversed_direct_debit_is_not_paid` | Closes a hole where a Bacs Direct Debit payment can be reversed by the payer *after* it has already been recorded as paid, with no time limit on the reversal. |
| `143_stripe_moved_the_invoice_fields` | Stripe's 2025-03-31.basil API release (and everything after it, including what a new account defaults to) removed fields this project's webhook read from an Invoice object and replaced one of them with a different shape — found and fixed before it reached production data, by reading both the old and new shapes rather than assuming one. |
| `148_a_shared_stripe_account_is_not_one_payment` | iBeams, which still runs the madrasah's fees, shares this masjid's Stripe account — so every iBeams payment also reaches `stripe-webhook`, which correctly can't match it and was logging it under the same category as someone genuinely misusing one of this codebase's own payment links. Teaches `audit_kind()` to file an iBeams-shaped payment (no Payment Link, no reference — this codebase's own flows are always Payment-Link-based) as `'auto'` instead, counted rather than raised as a problem. |
| `149_health_watch_also_says_when_it_recovers` | `health_watch()` had only ever emailed on a transition **into** failure — a fix landing was recorded in `admin_audit` and nothing else, so the only way to learn something had been fixed was to remember it had broken and go and check. The guard narrowing it to one direction is removed; `v_changed` above it was already the correct, two-directional gate. |
| `150_ramadan_countdown` | Adds `check_ramadan()` so `set_site_content()` can accept `key='ramadan'` — the date Ramadan is expected to begin, plus a moon-sighting note under it — and seeds an initial astronomical estimate for the office to confirm or update from the new `ramadan-date/` screen once the sighting is announced. |
| `151_donations_belong_to_a_masjid` | **A no-op, and that is the entire point — same shape as `140`.** `donations` and the five functions that touch it — `record_public_donation()`, `record_donation_paid()` (both overloads of each), `gift_aid_to_claim()`, `mark_gift_aid_claimed()` and `purge_old_donations()` — had drifted from this folder since multi-tenancy was retrofitted onto them: `masjid_id` was added live and never committed. Two of the five (`record_donation_paid()`, `purge_old_donations()`) were missed on the first pass of this same reconciliation and only found by a second, more thorough sweep — see the file's own header for the sweep worth repeating. Recorded here verbatim so a rebuild from this folder no longer needs the live database read first. |
| `152_recurring_donations_and_a_dashboard` | "Monthly" and "Friday Pay" on the donate page are Stripe subscriptions, which fire `checkout.session.completed` once, at sign-up, and `invoice.paid` for every charge after that — an event `stripe-webhook` had never subscribed to, so every renewal on a standing gift left no trace anywhere, not even in the unmatched-payment safety net. Adds `frequency`, `stripe_subscription_id` and `stripe_invoice_id` to `donations`; `record_subscription_frequency()` and `record_subscription_charge()` to record what `invoice.paid` now reports (inheriting purpose, Gift Aid and the donor's declaration from the sign-up row, never re-asked); and four read functions behind the Donations dashboard on `/giftaid/`. See `docs/DO-THIS-recurring-donations.md` for the one Stripe Dashboard setting this still needs. |
| `153_card_machine_donations` | The masjid's own card reader was recording nowhere in this database at all — it was running MasjidBox's software, on MasjidBox's own Stripe setup. Adds `source` (`online`/`in_person`) and `stripe_payment_intent_id` to `donations`, and `record_card_machine_donation()` for `stripe-webhook`'s new `payment_intent.succeeded` handler (filtered to `payment_method_types` containing `card_present`, to avoid double-recording every online Checkout payment, which fires the same event for its own underlying PaymentIntent). `donations_summary()` and `donations_recent()` needed a new OUT-parameter shape and Postgres refuses `CREATE OR REPLACE` across that — the `DROP FUNCTION` it asks for instead got stuck waiting on a confirmation that never reached anyone able to answer it, three times, so `donations_summary_v2()` and `donations_recent_v2()` exist instead and the two originals are left running, superseded and unused, rather than keep spending timeouts on a DROP this file could not get applied. `terminal-worker/` (a Cloudflare Worker, deliberately kept apart from Supabase — see its own README for why) and `take-payment/` (the branded till screen replacing MasjidBox's) are the other two pieces of this; neither has been tested against the real reader yet. |
| `154_cash_donations_and_recurring_donor_list` | Not every donation touches Stripe — cash in the box, a cheque, a gift handed to the office — and until this file one had nowhere to go, so it never reached a total or a fund breakdown. Widens `source` to a third value, `'cash'`, adds `recorded_by` to `donations`, and `record_cash_donation()` — called directly by a signed-in administrator from `/giftaid/`'s new "Log a cash donation" form, the same `current_masjid()` + `verified_admin()` pattern as `mark_gift_aid_claimed()`, not the service-role path the Stripe-driven rows use. Unlike the card machine, a cash gift CAN carry Gift Aid, because a human fills in the form instead of a card being tapped blind. Also adds `donations_recurring_donors()` — one row per standing gift, not per donor, no name or address, same rule as the rest of the dashboard — for the new "Recurring gifts" table, which reports when each one was last actually charged rather than claiming "active", for the same reason `donations_summary()` already can't. |
| `155_health_check_scoped_to_the_masjid_asking` | `health/app.js` says the screen is "Taiyabah Masjid — system health, read by a person on demand", and the function behind it was never that: `notify_configured`, `two_admins_each`, `prayer_times_published`, `public_surface` and `compatibility_shims` each looped over every row in `public.masjids` and reported a platform-wide aggregate. A masjid reading its own health screen was shown somebody else's. Scopes all five to `current_masjid()`. |
| `156_the_daily_log_says_what_changed` | Every "Site Content Changed", "Course Edited", "Notice Unpublished" line in the daily log already had the specific thing it changed sitting in `admin_audit.detail` — the page key, the course key — and the log threw it away, so an administrator reading back a day's work saw that *something* changed and had to go looking for what. Surfaces the detail each entry already carries. |
| `157_masjid_membership` | The masjid's membership register: `membership_rates`, `masjid_members`, `membership_years` (with `net_p` generated as `fee_p - waived_p`), `membership_payments`, `membership_claims` and `membership_lookup_log`. A year carries no `status` column on purpose — what is owed is arithmetic over what was charged, waived and paid, and a status field is a second answer that can disagree with the first. |
| `158_membership_lookup_and_what_came_in` | How a member finds themselves from the app without an account: `membership_reference()`, `membership_state()`, `membership_name_matches()`, `membership_claim()` and `membership_quote()`. Lookups are rate-limited through `membership_lookup_log` — past a ceiling the function answers `{matched:false, busy:true}` rather than confirming or denying anything, so the register cannot be walked by guessing names. |
| `159_membership_payments_in_and_the_office_screens` | `mark_membership_fee_paid()` for the `MF-` webhook route, and the office's read functions: `membership_overview()`, `membership_owing_count()`, `membership_owing_list()`, `membership_one()`. The count reads the overview rather than counting again — they said 4 and 5 for the same register while a waived year fell into neither bucket, so the buckets are now asserted to sum to it. |
| `160_membership_the_office_writes` | What the office can change: `membership_set_rate()`, `membership_raise_year()`, `membership_record_payment()`, `membership_waive_year()`, `membership_upsert_member()`, `membership_import_payment()`, `membership_mark_left()`. The upsert is wrapped so only `sqlstate` escapes — a CHECK violation on `masjid_members` otherwise prints the whole row, name, address and phone, into Postgres's error DETAIL and the retained server log, which is the hazard this repository has already recorded twice for `madrasah_pupils`. |
| `161_nikah_specific_time` | The nikāḥ form asks for a clock time instead of a prayer, because the form takes two dates and a jamāʿah time belongs to only one of them. Widens the `slot` CHECK to accept `'specific'` while keeping every historical value legal — old requests must still read back, and the build in both app stores goes on sending `after_zuhr` until every phone has updated. The window and the quarter-hour step are enforced in `request_nikah_date()`; the table only insists a `'specific'` row HAS a well-formed `preferred_time`. |
| `162_events_need_a_date` | The app's Notices tab became an Events page — a calendar keyed on `notices.event_at`. The column has existed since the table was made by hand and nobody has ever filled it in, so a post the office believed it had advertised would simply not be on the calendar with nothing to say so. `NOT VALID`, so the dateless posters already there are grandfathered while every insert and every update that touches one is checked. |
| `163_import_the_2027_timetable` | Taiyabah's 2027 printed Salah timetable, transcribed and committed as data — the first year's timetable ever to leave a trace in this repository; every earlier year went in solely through the admin screen at `/times/`. Idempotent: deletes any existing 2027 rows for Taiyabah first, then re-inserts the same 365, so it doubles as a restore. Two corrections to the source noted in its own header: the printed sheet's 1st–6th June rows give Zil Hajj as `1447 AH`, which runs backward from `1448 AH` in May and is corrected to match; and 31st December's 2nd-Jumma time, missing from the source sheet, was confirmed with the office rather than guessed. |
| `164_membership_export_and_delete` | Two office actions the register needed: `membership_export()`, a full backup of every member's details and arrears, and `membership_delete_member()`, a true delete for an entry added by mistake. The delete refuses the moment any payment exists against the member — those are the charity's accounting records, and a real member who leaves is removed with `membership_mark_left`, which keeps them. Both are `verified_admin`-gated and audited. |
| `165_membership_email_norm_and_login_grants` | The email-OTP login matches a member by the email on their record, so adds `email_norm`, a generated, indexed column that is lower-cased and trimmed — an exact match, not a `LIKE` that treats a stray `_` in an address as a wildcard. Also grants `membership_state()` and `membership_current_year()` to `service_role`, which the login edge function needs and which had been revoked from every API role. |
| `166_drop_the_old_flat_members_table` | Drops the retired `public.members` table. The first membership lock-down (db/157–160) replaced it with `masjid_members`, where a balance is computed by `membership_state()` from charges and payments rather than stored by hand; the login was re-pointed at `masjid_members` in db/165 and nothing has read the old table since. An empty shell that once held a second, disagreeing balance is a trap for the next person, so it is removed rather than left. |
| `167_fix_record_public_donation_overload` | Unbreaks online donations. `record_public_donation` had an 8-arg and a 9-arg overload; the Stripe webhook calls it by name with 8 arguments, and PostgREST saw both as candidates and refused to choose (`PGRST203`), so the webhook returned HTTP 500 and the donation was never recorded — even though Stripe had already taken the money. This had broken every online donation since the 9-arg overload was added. Drops the superseded 8-arg implementation; the 9-arg version serves a one-off donation identically. |
| `168_membership_legacy_ledger` | Imports the masjid's QuickBooks ledger — every invoice and payment of every kind, membership included — as a read-only historical record in `membership_legacy_ledger`, so the office can see a member's past transactions without it being mistaken for membership fees owed. Membership balances stay computed by `membership_state()` from `membership_years`/payments alone; this table is never read by that calculation, reference only, deny-all RLS to every API role. |
| `169_membership_online_quote` | Prices an in-app card payment for membership server-side, because a client that could name its own amount would settle a real fee for a penny. `membership_quote()` takes the member's session token (hashed, never raw) and returns what they owe, the `MF-YY-NNNN` reference the existing `stripe-webhook` already parses back to a `ref_no`, and the years it is allocated across — the Worker never sees or sets a figure, and nothing new was needed on the webhook. |
| `170_create_teacher_login_is_scoped_to_its_own_masjid` | `create_teacher_login()` resolved which masjid a new teacher login belonged to by reading it off the **target** `madrasah_staff` row, with no check that the row was the caller's own — an administrator verified at one masjid could pass another masjid's staff id and create a live login there. `create_parent_login()` already gets this right (`v_masjid := current_masjid()`, then constrains the lookup); this migration brings `create_teacher_login()` in line with it. Not exploitable while a single masjid runs on the platform; closed before a second one onboards. Originally numbered `155`, then `164`; renumbered to `170` here because `155`–`169` each merged to `main` under their own numbers while this PR sat open. |
| `171_sole_masjid_counts_only_live` | `sole_masjid()` refused when the `masjids` table held more than one row, so a caller that did not name its masjid failed loudly rather than guessing. Correct in principle, but two dormant audit/test rows (`is_live = false`) pushed the count past one, so **every** form that resolves its masjid through `masjid_or_sole(null)` — hall booking, nikah, imam advice, charity collection, iʿtikāf place, on every older app build that predates the app naming its masjid — failed with a bare "That didn't send". Counting only `is_live` rows resolves a missing slug to the single live masjid and still refuses the moment a second **live** masjid is added. Deleting the test rows was the alternative and was rejected: they own ~8,930 `admin_audit` rows and a `madrasah_staff` row. Applied to production on 2026-11-20. |
| `172_request_nikah_date_sets_masjid_id` | `request_nikah_date()` was the one `request_*` function never updated when `masjid_id` became `NOT NULL` on `nikah_requests`, `nikah_people` and `admin_audit`: it resolved no masjid and set the column on none of its three inserts, so **every** nikah date request failed on the first insert and the app showed a bare "That didn't send" — broken for all users, on every build, since the column became `NOT NULL`. Now resolves `v_masjid` at the top like the hall/charity functions and sets it on each insert; the duplicate-request check is scoped to the masjid too. Applied to production on 2026-11-20. |
| `173_notify_member_paid` | A member who paid their fee — by card in the app, or at the counter where the office enters it — was told nothing by email. The hall deposit and the nikah fee both send a receipt through `notify()`; membership was the one payment that did not, because the Stripe webhook deliberately skips it (its shape never fitted notify's booking events). A trigger on `membership_payments` now posts a `membership_paid` event to the office-notify webhook for **every** real payment method, which `notify()` renders as the member's own receipt: name, year, this payment's amount, whether the year is now paid in full, and the `MF-YY-NNNN` reference. `method = 'legacy'` backfill rows and members with no email on record are skipped; no office copy (the office sees every payment in the members screen). Applied to production on 2026-11-20; the `notify` edge function must be redeployed with the matching `messages.ts` template. |
| `174_correct_the_madrasah_2026_27_closures` | Three of the madrasah closures seeded in `056` no longer matched the office's printed "Key Dates 2026/27" sheet: Ramadhan Holidays now ends 14 March 2027 (was 12), End of Year now ends 6 September 2027 (was 3), and a Staff Training closure is added on 4 January 2027. Keeps the office's own `madrasah_closures` copy — read through `portal/calendar` — in step with the same three corrections made to the public Holiday Planner's arrays in `index_template.html`. Scoped by `masjids.slug`, not a hardcoded id, and idempotent. |
| `175_membership_raise_one_member` | A member who walks in outside Ramadan wanting to pay could not — `membership_record_payment()` refuses a payment against a year nobody has charged, and the only way to raise one was `membership_raise_year()`, the whole-register action. It now takes an optional `p_member`: left null it is unchanged, given a member it charges that one person alone at the year's already-set rate, refusing the same way if nobody has set one yet or if the member has left. Drops the one-argument overload first — `167`'s PostgREST lesson, adding a parameter without dropping the old signature leaves two candidate functions and a call PostgREST can no longer choose between. |
| `176_vacancy_applications` | People applying through the Vacancies page under Services, before any role is actually open — `vacancy_applications`, `apply_for_vacancy()`, the office's `vacancy_application_summary()`/`set_vacancy_application_status()`, and a twelve-month purge. Written against the **current** shape of `foodbank_volunteers`, not `023`'s original: `masjid_id`, `masjid_or_sole()`, the reference sequence and `notify_the_office()` have all been added to that table since, and writing against the migration file instead of the live schema would have shipped a table already a generation out of date. Admin only, not `hall_office` — recruitment is the committee's own decision, not a rota the hall office already runs. The `notify` edge function needs its `vacancy_applied` branch deployed for the office and applicant emails to go out; see `supabase/functions/notify/messages.ts`. |
| `177_change_one_prayer_time` | The office needs to move a single salah time — one jamāʿah ten minutes later from a given date — without re-uploading the whole year. `save_prayer_year()` is the right shape for publishing next year and the wrong shape for changing one cell: re-pasting 365 rows to move Isha is how a wrong time reaches several hundred people. `change_prayer_time(p_from, p_to, p_field, p_time, p_apply, p_note)` does one column over a date range, in place, behind the same `verified_admin()` gate and `admin_audit` trail as the full-year upload. `p_apply = false` is a dry run reporting the affected days and their current value; `p_apply = true` is one guarded `UPDATE`. The field is mapped through a fixed whitelist to a column — caller text is never used as an SQL identifier — and `jummah_first`/`jummah_second` touch only the matching half of the comma pair, only on rows that already carry a jummah time. Drives the "Change one time" panel on the `/times/` editor. |
| `178_the_safeguarding_lead_is_a_role` | Adds `safeguarding_lead` to `app_role`, in its own migration because Postgres will not let a function commit a reference to an enum label added in the same transaction. Not a confidentiality fence like `imam` — every administrator can already read a concern through `verified_admin()` — it only decides who gets the immediate email alert when one is raised. |
| `179_safeguarding_concerns_notified_and_actionable` | Raising a safeguarding concern has worked since `091`; reading one back did not exist, and a report nobody reads is worse than no button. Adds `concern_alert_addresses()`, `concern_for_notify()` (returns only `{reference, masjid_id}`, never `what_happened` or a child's name), the `notify_a_concern` trigger that posts to `notify` on insert, and `update_concern_status()` for moving a concern through new/acknowledged/actioned/closed with an outcome note, each transition written to `admin_audit`. A missing `safeguarding_lead` is audited, not a hard refusal — a teacher raising a concern must never be blocked by a staffing gap elsewhere. Built the `Concerns & incidents` screen on top. |
| `180_mark_a_refund_as_sent` | `cancel_paid_booking()` and the clash paths in `mark_deposit_paid()`/`mark_nikah_fee_paid()` have always set `deposit_status`/`fee_status` to `refund_due` and said, in their own comments, that a person sends the money back in Stripe — but nothing was ever built to say "I've sent it", so the REFUND DUE badge in Hall Hire & Nikāḥ could only ever grow. `mark_hall_refund_sent()`/`mark_nikah_refund_sent()` clear it once an administrator confirms the money has actually gone; neither function moves money itself. |
| `181_a_fee_payment_gets_a_receipt` | `record_madrasah_payment()` (070) is the one place a madrasah fee payment is ever entered and never told the family. Restates it whole, adding an inline receipt send for `kind = 'payment'` (not refunds) that resolves the primary guardian's email fresh at send time and posts to `notify` — mirrors `send_madrasah_fee_reminders()` (071) rather than the trigger-and-lookup pattern of `179`/`180`, since the caller here is already a verified administrator with nobody else's authority to defer to. The new `madrasah_fee_receipt` message carries an amount, a date and a reference — no child, no sign-in link; a receipt is reassurance, not a document worth making somebody sign in for. |
| `182_a_pupil_can_be_on_hold_or_suspended` | `079` gave every pupil a `status` of `on_roll`/`on_hold`/`suspended`/`left`, paired by a check constraint to `left_on`, and every register/progress/roll function already filters on it — but nothing had ever been built to WRITE it, so a child who stopped attending for a term had nowhere honest to be recorded. Teaches `save_madrasah_pupil_details()` the pairing (whichever of `status`/`left_on` the caller actually asked for drives the other, so one sensible instruction never comes back as a bare constraint violation) and adds `status` to `madrasah_pupil_one()`'s return so a screen has something to show. Also fixed, found while touching the same function: the "Amend these details" save on a pupil's own page was calling `save_madrasah_pupil_details(p jsonb)` with two named arguments, `p_id` and `p_patch` — a shape PostgREST cannot resolve to any function — so it had never once saved against the real database. |
| `183_create_a_login_from_the_staff_screen` | `create_teacher_login()` (093/170) has worked for a long time with no screen ever calling it. Adds `has_login` to `madrasah_staff_one()`'s return, computed from the same `user_id` column the function itself checks, so a staff record's own page knows which state — "Create a login" or "already has one" — to show. |
| `184_a_login_from_the_family_screen` | The guardian half of `183`: adds `has_login` to each guardian in `madrasah_household_one()`'s return, computed from `madrasah_parent_logins`, so a family's page can offer `create_parent_login()` (119) the same way the staff screen now offers `create_teacher_login()`. |
| `185_app_install_tracking` | A live count of app installs that have actually been opened, which the stores cannot give in real time. Adds the deny-all `app_installs` table (one row per device: a random anonymous id, platform, two-letter country, app version, first/last seen, opens — no name, account, IP or device id) and two `SECURITY DEFINER` functions: `app_seen()`, which the app calls once a day with the publishable key to upsert its own row, and `app_install_stats()`, a count-only readback gated to `verified_admin()`. The id is generated on the phone and identifies nobody, which is why an anonymous count is safe where the rest of this database is not. |
| `186_installs_for_office` | Replaces `185`'s `app_install_stats()` with `installs_for_office()` — the same count-only readback (total, iOS/Android, active 7/30-day, new this week, country split) but following the usage pattern: granted to `service_role` only, no second gate, so the trustee admin panel can read it through the sender Worker the same way it reads `usage_for_office()`. The admin-gated function from `185` had no caller and is dropped. |
| `187_itikaf_bookings_rate_limit` | Found during a post-go-live sanity check: `request_itikaf_place()` was the one public submission RPC with no rate-limit trigger (its only guard was a same-email duplicate check, which a varied email address walks straight past). Adds `rate_limit_by_contact()` (037), 3 per contact per 24h, matching every other public form. `itikaf_bookings` itself has no CREATE migration anywhere in this repository — this migration adds the missing trigger to the live schema as found, and does not attempt to reconstruct its origin. |
| `188_a_preview_in_the_imams_list` | `imam_advice_list()` now returns a `preview` — the question trimmed to roughly one line — alongside the reference, subject and state it already gave. Requested so an imam can triage which question is urgent without opening each one. Still not the person's name, number, address or the rest of the text; those still arrive only from `imam_advice_read()`, which is still the only call that writes an audit row. |
| `189_imam_alerts_to_a_shared_inbox` | `advice_alert_addresses()` now checks `app_settings.advice_alert_email` first, falling back to every active imam's own sign-in email when it is unset. Taiyabah's is set to the masjid's own `noreply@taiyabahmosque.co.uk`, so "a question has arrived" no longer depends on one person's personal inbox (and its spam folder). Deliberately not a change to `profiles.email`/`auth.users.email` — that is still the sign-in identity, untouched. |
| `190_imam_alert_address_is_admin` | Taiyabah asked for the alert at `admin@taiyabahmasjid.com` instead of the one.com sending mailbox `189` used. Same `app_settings` row, new value — no code changed. |
| `191_vacancy_cv_sweep_only_complains_when_there_is_work` | `177`'s `sweep_vacancy_cvs()` copied `060`'s original not-configured block rather than `129`'s fixed one, so the same noise `129` removed from the BMCC sweep shipped again here: `storage_key` still isn't set, and the sweep wrote `vacancy_cv_sweep_not_configured` to `admin_audit` every hour whether or not a CV was actually queued. Applies `129`'s guard — silent on an empty queue, speaks again the moment one is. `storage_key` itself is still a job for a person; see `060`'s header. |
| `192_deposit_paid_email_knows_the_date` | `mark_deposit_paid()` read the full `hall_bookings` row to check for a date clash but returned only `reference`/`deposit_status`/`status`/`already_recorded` — so `stripe-webhook`'s `notify()` had no `booking_date`, `hire_type` or `halls_count` to pass on, and both the office's and the hirer's own "booked and paid" email showed "(no date)" and a generic "Whole day" for every hall deposit, confirmed and otherwise. Now returns `booking_date`, `hire_type`, `halls_count` and `phone` too (plus the name, for a refund); `stripe-webhook` forwards them. Caught checking HH-26-0034, which had a real date (26 March 2027) the whole time — the bug was in the email, not the booking. |

**Read-only scripts, safe in the SQL editor:**
`CHECK_retention.sql` answers what is about to be deleted and whether the jobs
are running. `CHECK_course_registrations.sql` shows what has actually arrived
from the website — it exists because "the sign-up never reached the database"
and "it arrived and nothing read it back" look identical from outside, and that
ambiguity cost an evening. Granting somebody a role used to mean running a
STAFF_give_someone_a_role script; **that script is gone and `access/` does it
now**, with an audit row and without anybody opening the SQL editor.

**Files beginning `_test_` are LOCAL ONLY.** They create roles, reassign
ownership, insert fixtures and delete rows. Never run one against Supabase.

---

## Sign-in and two-step

```
email link  ->  auth/  ->  set password  ->  give a display name  ->
enrol authenticator  ->  portals/  ->  the area you have a role for
```

`auth/` completes every kind of email link, then **enrols the authenticator
before handing over a session**. It used to happen the other way round: staff
reached the portal first and were only challenged when they clicked something,
which reads as a locked door behind an open one.

Two policies are deliberately left at `aal1`: `profiles: read own` and
`user_roles: read own`. The signpost has to know which buttons to show before it
can ask for anything sensitive. Everything with real data behind it is `aal2`.

`011_require_two_step.sql` **refuses to run** while any account holding `admin`,
`hall_office` or `teacher` has no verified authenticator. That is intentional:
it stops you locking a colleague out by tightening the policies before they have
set their phone up.

### Staff accounts and invitations

Everything here used to need somebody running SQL.

**An invitation records the role INTENDED. The role is not granted until the
person has signed in and enrolled their authenticator.** Granting on invite
would mean one slow volunteer blocking every later migration, because `011`
refuses to run while a role-holder has no authenticator.

- **A name, an email and a contact number are required.** An account nobody can
  put a name to and nobody can ring is no use at handover — and this masjid had
  three of them.
- **The number is so somebody can be RUNG.** The sign-in link is **never** sent
  by text. A text from an unrecognised number containing a link asking you to
  sign in is indistinguishable from a phishing message, and sending them teaches
  masjid staff that such a text is normal.
- **The invitation is emailed from the masjid's own address and names the
  administrator who sent it** — the one detail an attacker without the database
  cannot supply. The link is shown on screen whether or not the email went, and
  the page says which happened.
- **`notify` cannot be used as a phishing relay.** The fence is on the LINK, not
  the recipient: it must be a sign-in URL on this project's own Supabase domain.
  The worst a leaked `NOTIFY_SECRET` can send from the masjid's address is a
  genuine Supabase link for this project, and minting one already needs the
  service key.
- **Granting `admin` or `teacher` makes you type the address again.** A tick box
  is too easy to press by accident for something that reaches every payment, or
  children's records.
- **Suspend, never delete**, and never fewer than two administrators — enforced
  by a trigger, so it refuses from the SQL editor too.

---

## Money

Two payment flows share one Stripe webhook, which routes on the reference
prefix — `HH-` to `mark_deposit_paid()`, `NK-` to `mark_nikah_fee_paid()`.
**Madrasah fees deliberately do not use it** — see below.

### Hall hire

1. The hirer picks a whole day and how many halls, and agrees the terms.
2. `request_hall_booking()` takes an advisory lock, refuses a date already held
   or taken, and **holds the date for thirty minutes** while they are in Stripe.
   The public calendar closes it immediately.
3. Paying the £100 deposit **confirms the booking**. No office step.
4. The office adds extras (utensils, catering) in `venue/`; the line reads
   `£500 base + £154 extras − £100 deposit = £554 outstanding`.

The base rate is computed and **stored on the booking**, so one taken in March
keeps March's price. An unpaid hold releases itself. A repeated webhook delivery
changes nothing. A payment for a date somebody else took is marked
`refund_due` and logged.

**What is deliberately not stored:** the form no longer asks whether the hirer
is a member. It existed only to choose between two prices, there is now one
rate for everybody, and asking somebody whether they belong to a mosque is
asking about their religion — Article 9 data under UK GDPR. **Do not put the
question back without a second rate to justify it.**

**The website does not work out a total.** Two charges depend on what happens on
the day. Any figure the page produced would be incomplete and argued about at
the door. The rate card is printed as the masjid prints it; the office quotes.

### Nikāḥ

**Nobody under 18.** Since 27 February 2023 it is a criminal offence in England
and Wales to cause a child under 18 to enter a marriage, and the offence
expressly covers a religious ceremony **whether or not it is legally binding** —
a nikāḥ counts, it carries up to seven years, and no force or coercion is
needed. The form refuses a bride or groom under 18 saying why, and
`request_nikah_date` refuses it again. A witness may be any age: the rule is
about the couple, and a test asserts a 17-year-old witness **is** accepted —
without it, a function that refused every age would pass.

**The form asks for five people.** Bridegroom, bride, the bride's
representative and two witnesses: a name, an age, a home address and an
optional occupation, plus which proof-of-address and identity document the
couple can bring. **No document is ever uploaded** — only the name of the one
they say they can bring; the office sees the original in person. An age is
asked for rather than a date of birth, because what the masjid needs to know is
that both parties are adults.

Migration `010` said in its own header that none of this should be collected on
a public form. The masjid was shown that argument on 14 September 2026 and
chose otherwise; `029`'s header records the argument, and what was done to make
the decision survivable. **Four of those five people never filled anything in**,
which is why the declaration says the sender has told them, and the privacy
notice tells anyone named that they can ring the office to be removed.

Paying the fee records money and **does not touch `status`**. This is not an
inconsistency — it is the difference between a diary the site can see and one it
cannot. `hall_availability` is computed from real bookings; the masjid does not
publish its nikāḥ diary, so every day on that calendar looks identical because
as far as the website knows it is. Making nikāḥ behave "consistently" would mean
selling dates the imam may not be free for.

`_test_nikah_fee.sql` section 03 fails the moment `status` moves. **If a future
change makes that section fail, the change is wrong, not the assertion.**

### Madrasah fees

Eight screens under `/portal/fees/`, all administrators only. Migrations
**068–072**; behaviour proved by `db/_test_fees.sql` (62 assertions) and
`_test/fees_test.py` (202 checks).

**A family is the unit, not a child.** `madrasah_households` + a payment
reference (`MF-0001`) the family quotes on every transfer, and
`madrasah_guardians` for the one adult who gets the reminders. Everything the
office actually does with money — one bill, one transfer, the sibling
discount, a refund — is done per family. Build it on the pupil and you get
three bills to one house and three reminders to one father.

**There is no allocation table, and that is a decision.** A family has a
BALANCE: everything charged minus everything received. A father who transfers
£100 for three children across two terms has not paid a particular charge — he
has paid £100 off what he owes, and forcing the office to pick one records a
guess as a fact. A refund is a payment with a minus sign, so the same
subtraction covers it. The cost, stated plainly: this system cannot tell you
that the Autumn term specifically is unpaid.

**A term is a number of chargeable weeks typed in by a person.** Not derived —
madrasah terms do not match school terms, they break for Ramadan and Eid, and
the masjid decides each year whether the half-term week is charged. A bill is
weeks × rate, minus the sibling discount. The same schema bills monthly if the
masjid ever switches.

**Card payments are recorded by hand, not by the webhook.** `HH-` and `NK-`
references are generated here and shown to one person for one payment. A
madrasah reference is typed by a parent from memory, monthly, for a year — it
*will* be typed wrong, and auto-posting on a wrong reference credits the wrong
family while the one who actually paid keeps getting chased. Every receipt,
whichever route it came by, is entered on **Bank transfers** by somebody who
looked at it.

**"Sent" means sent — migration 072.** 071 queued each message with
`net.http_post` and wrote `sent` on the next line. That function is
fire-and-forget: it returns an id for a request that has not been made yet.
Nothing read the answer, and one.com reports no bounces either, so the masjid
had two layers of not-knowing stacked on each other and a screen that said
"Sent" through both. Worse, `sent` is what starts the seven-day lock — a
family whose message failed was recorded as chased, could not be chased again
for a week, and had never been written to. Now a reminder is recorded
**queued** with the request id; `reconcile_madrasah_fee_reminders()` reads
pg_net's response table and moves it to **sent** or **failed** with the
reason. It runs every five minutes on pg_cron *and* when the Outstanding
screen loads. A failed reminder releases the lock immediately and the screen
offers to try those again in one press; a queued one holds it. pg_net sweeps
its own responses within hours, so anything unresolved after six is written
off as *"no answer was ever read — it may have gone; there is no way to
tell"*, which is the honest reading: for a system that chases people for
money, not knowing has to look like failure.

**A fee reminder never names a child.** It is the only unsolicited message
this system sends. A madrasah roll reveals a child's religion — Article 9 data
— and email is not a secure channel. The message carries the family, the
reference and the amount. Migration 071 has a check that fails if a pupil
name, class or charge description ever reaches the payload, and
`messages_test.ts` asserts the same thing at the template end. One reminder
per family per seven days, at most 120 at a time, nothing to a family that
owes nothing — all enforced in Postgres, not in the screen.

**The rate card is seeded unconfirmed.** £10/£14/£20 came off the admissions
page and the office has never confirmed them — the question has been open
since September. Every screen that uses them says so until an administrator
presses the button, which records who did it.

**Bank details are editable, which departs from 045.** That migration put hall
hire's out of scope because "a sort code and account number on a *public* web
page are what a fraudster edits if they ever get in". These sit behind sign-in
and two-step. Hard-coding them means that on the day the masjid changes bank,
somebody pastes an account number into a template under time pressure with no
record of who did it. What defeats mandate fraud is not immutability but
noise: every change is audited, the screen permanently shows who last made
one, and the account number has to be typed twice.

**Gift Aid cannot be claimed on madrasah fees.** A fee buys a place in a
class, which makes it payment for a service and not a gift. There is no Gift
Aid tick box on this side and that is not an oversight — the reason is written
beside the menu in `nav.js`.

**What an adversarial review of this section found, after it was green.**
Nine defects survived thirty-plus checks and a full SQL suite. The worst was
arithmetic: a "£ off" sibling rule was stored in pence and re-rendered into a
box labelled in pounds, so every save multiplied it by a hundred — two saves
and the clamp in Postgres would have made every sibling free, silently, at the
next "Raise charges". A percentage round-tripped unharmed, which is why
nothing caught it. Also found: an open refund confirmation naming one family
while a press on another row had already changed which family it would post
to; a ticked family that a filter hid but the Send button still emailed; a
billed term that could not be saved at all and therefore never closed; bank
details written field-by-field so a bad sort code committed the first two and
reported "Nothing was saved"; a discount function any signed-in account could
use as an oracle; and every write-off silently wiping the discount's own
reason. Each now has a test that was watched failing. **Build the review in:
a suite that passes is evidence the things you thought of are right.**

**A hole that all the tests passed through.** 068 created the household
tables and the functions to write them; six screens were then built, each with
a family picker, each searching that table, each correct. Nothing could put a
row into it — there was no Families screen — so the entire section was
unusable and every suite was green, because each screen was right about its
own job and nothing asked whether the sequence a person has to follow existed
end to end. A missing screen does not throw; it makes a search box that always
comes back empty, which reads as "no families yet" rather than as a hole.
Fixed by building it, and `fees_test.py` now walks the whole path: create a
family from the backlog list, put a child in it, open it, and read it back.

**The assessment covered parents as of v1.1** (20 September), along with the
privacy notice at that version. Three risks and five measures in the DPIA
exist only because of the reminder, and the DPIA's own action A11 says
reminders must not be switched on until the privacy notice has reached
parents — writing to somebody about money using details they were never told
you held is the wrong order. **This paragraph is now six versions behind:**
the privacy notice has since moved to v1.7 (see "What is in here" above), and
`docs/GO-LIVE.md`'s **B1** is the current, maintained tracker for what needs
(re-)signing at that version — read that rather than trusting a version
number fixed here in September.

**Resolved.** The notify edge function has been redeployed repeatedly since
this was written — `db/074` (25 September) closed the specific reconciliation
gap described above, and the live function is now on version 27. Reminders
reconciling to FAILED for this reason should no longer happen; check
`admin_audit` or the reminder log directly if current proof is needed rather
than this note's word for it.

---

## Email

```
stripe-webhook   ─┐
database webhook ─┤
weekly pg_cron   ─┼─► notify ──(SMTP)──► send.one.com:465 ──► the office
invite-user      ─┘                                          or a new member
                                                             of staff
```

`supabase/functions/notify/` sends through **one.com SMTP** — the masjid's own
mail, no third-party sending service. Port 465, implicit TLS, a fresh
connection per message. `messages.ts` holds pure message builders and is tested
with no network at all.

**Subjects must be plain ASCII.** The first live alert arrived showing
`=?utf-8?Q?Nik=c4=81...` because RFC 2047 caps a MIME encoded-word at 75
characters and three non-ASCII characters pushed it to 78. Fixed at the root:
every subject goes through `ascii()`, and a test fails if any character above
U+007E appears in one. Bodies are unaffected — they are HTML with a charset, so
`nikāḥ` renders properly where the masjid's own words matter.

**"ATTENTION REQUIRED" appears only where a human must act** — ring the family,
issue a refund. A paid deposit does not carry it: the payment already did the
work. If everything shouts, nothing does.

**The hirer's home address is never in an email.** Most sensitive thing on the
form, least useful for ringing somebody back. A test fails if it appears.

**The Monday digest** lists only what is still outstanding, and sends nothing
when there is nothing. A weekly email that always arrives becomes furniture
within a month; one that only arrives when something needs doing is still being
read a year later.

**`invite-user` is the only caller that emails an address somebody typed in.**
Everything else emails the office. That is why the fence described under
[Staff accounts and invitations](#staff-accounts-and-invitations) is on the link rather than the
recipient.

The shared notify secret lives in **three places** — the function's
`NOTIFY_SECRET`, the nikāḥ webhook's header, and `app_settings.notify_secret` —
and nothing keeps them in step. **After ever changing it, run
`select public.send_weekly_digest(force => true);` and check
`net._http_response` for a `200`.** That one test exercises all three.

---

## Testing

```bash
cd db/harness && ./run-all.sh          # the 25 suites in db/_test_*.sql
deno test supabase/functions/notify/messages_test.ts    # 76 assertions
python3 _test/<name>.py                # 41 browser suites in _test/*_test.py
python3 _test/readme_test.py           # this file, held to the repository
python3 tools/build_admin_fonts.py     # after changing the site's fonts
```

`db/harness/` builds a throwaway Postgres, stubs `pg_net` and `pg_cron`
(`net.http_post` records into `net._sent` instead of sending), applies the right
migrations for each suite, and reports one line per suite. It needs the sister
repo `taiyabah-madrasah-db` beside this one for migrations 001–007; override
with `MADRASAH_DB=/path/to/it`.

> [!IMPORTANT]
> **Every harness reassigns table ownership to a `NOSUPERUSER NOBYPASSRLS` role
> before asserting anything.** Skip that and the tests run as a superuser, which
> ignores RLS entirely — and a broken policy set passes, silently, for ever.

**One exception, and it is not laziness: `_test_fees.sql`.** The fee tables use
`FORCE ROW LEVEL SECURITY` with *no policies at all*, which under FORCE makes
even the owner subject to RLS — so an owner without `BYPASSRLS` cannot read its
own table and every `SECURITY DEFINER` function in 068–071 fails. In Supabase
the `postgres` role that owns these objects *has* `rolbypassrls`, which is
exactly why the pattern works there; reassigning here would not be a stricter
test, it would be a different system. What protects those tables is the
privilege gate in front of RLS — `revoke all … from anon, authenticated`, which
is checked before RLS is ever consulted, so a wrong policy cannot leak a row.
Test 12 asserts that, and it is the one that matters.

> [!CAUTION]
> **`_test/readme_test.py` globbed `db/0*.sql`, so it stopped covering the
> migrations the day they reached 100 — and it stopped silently**, because a
> glob that matches fewer files does not complain. Twenty-four applied
> migrations had accumulated behind it by 2 October 2026, every one of them
> `1xx`, and the suite said ALL PASS throughout. Its image check had the
> opposite fault: it asserted that a shields.io URL exists as a path on disk,
> which is not a stricter test but a wrong one.
>
> Both are fixed, and the migration check now carries a **floor** — if it ever
> matches fewer than a hundred files it fails saying it is not looking at the
> repository it thinks it is. **A check that silently narrows its own scope is
> the hardest kind to notice**, because nothing about it ever turns red.

Three browser-test habits, each bought with a bug:

- **Attach `page.on("pageerror")`.** Console listeners do not catch uncaught
  exceptions. A null reference once killed the whole script block, including
  the navigation binding, and the tests passed.
- **Navigate by clicking real links**, never by calling `showPage()`. That
  function is hoisted, so it works even when the click handler is broken.
- **Assert what is visible**, not what is in the DOM. `text_content` reads
  hidden nodes.

---

## Security

> [!CAUTION]
> **The `service_role` key must never appear in this repository, in any file,
> ever.** It bypasses Row Level Security entirely. **If GitHub secret scanning
> blocks a push, do not click "Allow secret"** — cancel, remove the key, and
> rotate it in Supabase.
>
> The anon (publishable) key is the one that reaches a browser, and it is safe
> to commit. RLS is the real boundary.

> [!IMPORTANT]
> **Keep two administrators.** Deleting the only admin destroys its roles and
> profile by cascade, and nobody can grant the role back. One locked-out
> administrator must not be able to strand the masjid.

- **Roles live in their own table**, never as a column on `profiles`, so nobody
  can promote themselves by updating their own row.
- **Secrets live in Supabase**, never in `config.js` or this repository.
  Edge Function secrets are **project-wide**, not per-function.
- **`STRIPE_SECRET_KEY` is not in Supabase.** The webhook needs only
  `STRIPE_WEBHOOK_SECRET`.
- **The SMTP credential is the `noreply@` mailbox only.** It holds no mail, so a
  leak exposes nothing to read.

See [Who may do what](#who-may-do-what) for which role opens what, and for why
`admin` is the one to be sparing with.

---

## Content the masjid edits itself

`newbuild/` writes the new build page's appeal figure, what it pays for and the
timeline of phases into `site_content`. The public page **reads it and falls
back to what was built in** — progressive enhancement, so a failed fetch shows
the last published figures rather than an empty bar.

The percentage is computed in exactly one place. The note under the bar says
"kept up to date by the masjid office" and a real *Last updated* date, rather
than a hard-coded month that quietly goes stale.

`set_site_content()` validates strictly about money (a target of zero, a
negative amount, a non-numeric figure and an empty timeline are all refused) and
leniently about words. **An oversubscribed appeal is allowed on purpose** —
raising more than the target is not an error.

This exists for handover. The alternative is the masjid ringing somebody every
time a figure moves.

---

## Things behind a switch

| Feature | Where | Switch | State |
|---|---|---|---|
| Nikāḥ date requests | Marriage page | `REQUESTS_OPEN` | **live** |
| Course sign-ups | Education pages | `REGISTRATION_OPEN` | **live** |
| Pay the nikāḥ fee online | Marriage page | `NIKAH_LINKS` | **live** — both Stripe Payment Links are set |
| Madrasah application form | `apply/` | `PREVIEW_ONLY` | **preview only** |

**Apply the migration before flipping the switch, never the other way round.**
With the switch on and the table missing, a visitor fills in a form and is
handed an error — worse than an honest "ring the office".

`008` holds children's medical conditions, SEND and EHCP status — Article 9 data
— so the form is published but **cannot send**: `PREVIEW_ONLY` disables the
button and removes the network call. It stays that way until the DPIA is signed.

**Turning a form on is only half the job.** Course sign-ups went live and landed
correctly in `course_registrations` — where no administrator could see them,
because nothing in the site read that table. Whenever a switch is flipped, check
there is somewhere for the data to arrive *and* somewhere for a human to read it
back.

---

## Launch day

In this order:

1. **Decide what happens to the madrasah preview link.** Fine on a staging
   address where crawlers are blocked. Not fine on the public domain. Either
   finish the `008` pre-flight and make it a real Apply button, or remove the
   link. Most likely item to be forgotten.
2. **Transfer the GitHub repository to a masjid-owned organisation** — before
   pointing DNS, not after.
3. Point `taiyabahmasjid.com` at the Pages site. The canonical tag and sitemap
   already name that domain.
4. **Done, 24 December 2026.** `robots.txt` now allows crawlers and the
   domain was pointed first, in the right order.
5. Move `PORTAL_URL` in the Edge Function settings to the live address.
   **Still outstanding as of 24 December 2026** — flagged in a post-go-live
   check; nobody has updated it yet.
6. **Transfer the Supabase project** — transfer, not migrate. **Still
   outstanding as of 24 December 2026**, along with step 2.

Stripe and the domain are already in the masjid's name. GitHub and Supabase are
not, which is what steps 2 and 6 fix. Step 2 should have happened before step
3 (DNS was pointed 24 December 2026, without it) — noted here rather than
silently left for the next person to notice.

---

## Rules learned the hard way

**Two bare-class rules setting `display` is a tie, and the later one wins.**
This has now bitten the same stylesheet three times, and every time it looked
like a design choice rather than a rule that failed: `.cc-yn input` stretched a
checkbox across its row, `.glance-notice` put a white border round a poster,
and `.fb-vol` — declared `inline-flex` early and `inline-block` by a later
tap-target rule — wrapped the food bank arrow onto a line of its own, which the
masjid noticed before any test did. `sweep_test.py` now reads the stylesheet
and fails on any class given two different **layout** displays at the top
level. `none` against anything is left alone: that is the ordinary
hide-by-default, show-in-a-media-query idiom, and the first draft of the check
reported six of those as faults, which is how a check gets deleted.

**A CHECK constraint nobody wrote down is still a CHECK constraint, and CHECKs
are AND.** A table made in the dashboard carries rules that exist only in
`pg_constraint` — no file, nothing to read, nothing to review. Reconstructing
one from a column listing reconstructs half of it, and the half you miss does
not conflict loudly: it silently narrows the table to the intersection of
everything anybody ever added. That is how three of the six notice topics came
to be unreachable while the migration and the validator each looked correct on
their own, and how volunteers were told the heading limit was 120 against a
table that refused 71. **Nullability is part of that truth and is not in
`pg_constraint` at all** — it is in `information_schema.columns` — and `create
table if not exists` will not tell you it did nothing.

> [!CAUTION]
> **A check that cannot fail is worse than no check**, because it is a claim of
> safety that has never once been tested — and it is believed. **Every check
> added here is proved by deliberately breaking the code it guards.**

`_test/timetable_editor_test.py` had a block asserting the Save button is
disabled until the paste has been checked. It passed. It would have passed with
the rule deleted, for two reasons at once: the listeners were attached inside
`mount()`, which runs only after a real sign-in, so in a test they were never
attached at all — and the button is `disabled` in the markup as well, so reading
it showed "disabled" either way. The only thing that found this was deleting the
line and watching the suite still say ALL PASS. Where a control fails to bite,
the fix is usually to make the code reachable — `times/app.js` now splits
`wireEditor()` out of `mount()` — and then to start from the WRONG state, so a
pass can only come from the code under test.

**GRANT and RLS are different things and you need both.** Postgres checks table
privileges *before* it evaluates any policy. Migration 002 shipped with policies
and no grants; every signed-in query failed with `permission denied`.

**A grant is the control; a comment is not.** Migration 003 granted UPDATE on
the whole of `hall_bookings`. This README claimed for months that the office
"may only change status, notes and handled_at", and the code said the same in a
comment. Neither was true — the portal simply never wrote anything else.
Migration 016 made the documentation true. **If you find yourself writing down a
restriction, check that something enforces it.**

**A CHECK constraint must be true forever, not just today.** Three booking rules
were written as CHECK constraints. Postgres re-evaluates every constraint on
UPDATE, so each froze a booking the moment it stopped satisfying it — the office
could not add a note to a booking after the event, and nobody had noticed
because nobody had tried. `NOT VALID` does not help. **If a rule contains
`now()`, or describes what somebody is allowed to do, it is not a constraint.**

**Gold is a background colour, not a text colour.** `--gold` (#C6A24C) reads at
2.3:1 on the cream cards — below the 4.5:1 minimum, and the real reason people
said the site "makes you squint" in September 2026: the small print was not just
small, it was pale. Three text variants exist for exactly this, and every light
surface must use them:

| colouring a background or a border | colouring text on anything light |
|---|---|
| `--gold` | `--gold-ink` (#7A5D14) |
| `--success` | `--success-ink` (#2F5E36) |
| `--danger` | `--danger-ink` (#A0451F) |

Gold on the dark plum is 5.2:1 and stays `--gold`. **Never hand-pick a darker
gold inline** — that had already been done four separate times in four files,
each a slightly different hex, and two of them still failed.

**Type is in `rem`, spacing is in `px`, and that is deliberate.** `body` sets no
`font-size`, so the root is the browser's own 16px and every size on the site is
a fraction of it — a reader who turns their browser text size up actually gets
bigger text. Because no spacing value is in `rem`, changing type sizes moves
words without moving boxes. That makes a scale change safe to do wholesale and
means it must be re-checked for overflow afterwards, since the boxes did not
grow to match. **Nothing on the site may be set below 12px.**

**A grid child will not shrink below its own content.** `min-width:auto` is the
default, so a column whose text got longer or larger pushes past the screen
edge — and since `body` has `overflow-x:hidden`, the page does not scroll to
reveal it. The right-hand edge is simply cut off, and no error appears anywhere.
Put `min-width:0` on grid children.

**A check that only exists in JavaScript does not exist.** The staff portals
asked for an authenticator code for months, and it was checked in the browser
and nowhere else. Anybody with a staff password could have read hall bookings
and admission applications straight from the API. `011` moved the check into the
policies. **If a control is not in the database, assume it is decoration.**

**A count inside a `SECURITY DEFINER` function returns nothing under FORCE.** No
error at all. The fifteen-place cap on adult courses silently counted zero and
handed out unlimited places. `009` and `010` therefore enable RLS but do not
force it, with the reasoning written above the line so nobody "tidies" it.

**Two payment flows that look alike and must not behave alike.** Paying the hall
deposit books the date. Paying the nikāḥ fee books nothing. The difference is
whether the site can see what is free — see [Money](#money).

**Access control for scheduled jobs is by GRANT, not `is_admin()`.** pg_cron
holds no JWT, so `auth.uid()` is null and such a check fails silently every
week.

**`pg_net` is asynchronous.** `net.http_post` queues the request and returns, so
a function calling it cannot know what happened. The digest reported
`{"sent": true}` while every send was being refused at the door. **The truth is
in `net._http_response`** — and the shape of the error body says which layer
rejected it: JSON with a `code` field is Supabase's gateway, a plain string is
our own function.

**A test that cannot fail is worse than no test.** One browser suite installed
its fake Supabase client by intercepting a file that no longer existed, so every
scenario silently began asserting against a sign-in screen — and still printed
PASS. Separately, four SQL suites had stopped running altogether: one had been
dead for a fortnight because a migration made a column NOT NULL and its fixture
did not supply one. The folder still had eleven test files in it the whole time.

The root cause was that the scripts building the test databases lived in a
scratch directory on one machine. **They are in `db/harness/` now.** And the
general rule this bought: **deliberately break the code and check the suite
notices.** Every suite here has been negative-controlled that way.

**Vacuous passes are the failure mode to watch for.** An `eok()` on an UPDATE
that matched zero rows "passes". An `expect_fail()` on an `INSERT … SELECT` that
matched no rows "passes", because inserting nothing raises nothing. And until
September 2026 a `NULL` assertion printed as FAIL but was counted as neither
passed nor failed — a suite could have reported "0 failed" while proving
nothing. **After an `eok` on a write, read the row back.**

---

## Known limitations

> [!WARNING]
> **Four items in this list had gone stale before 2 October 2026**, every one in
> the same direction: something had been fixed and the file still said it was
> broken. The counts of children, classes and staff had all moved; the
> administrator without an authenticator had scanned the square; the three
> without a phone number had added one; and teachers had been linked to staff
> records, so the line saying no teacher could see any child was wrong about the
> one thing on this page that matters most.
>
> **Query the database rather than trusting this list, including where it says
> something is resolved.** Zero rows means nobody has used it yet, not that it
> does not exist — and a document is not evidence either way.

- **`notices` AND `notices_live` had no migration in this repository — now
  fixed, like `022` before it.** Both are reconstructed from the live schema:
  read the headers of `db/022_donations_and_gift_aid.sql` and
  `db/040_notices_the_committee_can_change.sql`, each honest about being a
  transcription of the end state rather than the original migration. This is
  the fifth time an item in this list has gone stale in exactly the direction
  the banner above describes — fixed, with the file still saying broken — so
  check `db/` directly before trusting this bullet either.

  This was not a filing problem while it stood. Everything built in a dashboard rather than in
  a migration is invisible to this folder, and it has now cost four separate
  things: the missing `022` crashed `_test/giftaid_test.py` before it could
  print its failures, so a broken Gift Aid test fixture sat green for days;
  the missing charity-collection webhook meant a live request emailed nobody
  (`033`); three more forms turned out to have the same gap (`035`); and
  `notices_live` was granted away with what was plainly `grant all`, which let
  any signed-in account delete the masjid's screen notices (`034`).
- **Two Supabase advisor findings are deliberate and must not be "fixed".**
  `notices_live` and `hall_availability` are reported at ERROR level as
  SECURITY DEFINER views. That is exactly what they are for: both sit in front
  of tables whose RLS denies everybody, and running as the owner is how the
  website and the prayer-hall screens can read a narrow, published slice.
  Setting `security_invoker = on` would blank the notices and the hall
  calendar. The danger was never the view — it was the `grant all` on it, and
  `034` took that off. Read `034` before touching either.

  `donations`, `notices` and `app_settings` are reported as "RLS enabled, no
  policy". Also deliberate: no policy means no row passes, which is the
  strongest setting available, and each is reached only through
  `SECURITY DEFINER` functions that check `verified_admin()` themselves.
- **Leaked-password protection is off.** Supabase can check new passwords
  against HaveIBeenPwned. It is a switch in Auth settings, it costs nothing,
  and for a charity whose volunteers will reuse passwords it is worth more
  than most of what is in this file. Nobody can turn it on from code — an
  owner has to click it.
- **TWO ABANDONED EDGE FUNCTIONS ARE STILL LIVE AND NOBODY KNOWS THEY EXIST.**
  `quick-processor` and `hyper-service` are both `ACTIVE` on public URLs on the
  Supabase project. They are the same code as each other — the pre-`notify`
  generation of the hall booking email, last touched 27 August 2026 — and they
  have no directory in `supabase/functions/`, no mention anywhere in this
  repository, and nothing calls them: all five database webhooks point at
  `notify`, and nothing in the site's JavaScript names them. They are gated
  only by a shared secret.

  They were found on 15 September by listing the deployed functions and
  comparing against this folder, which is not something anybody had done. A
  public endpoint that still runs, still holds a secret, and appears in no
  document is exactly the thing that is still there in three years. **They
  should almost certainly be deleted** — but deleting production endpoints is
  not something to do on a hunch at one in the morning, so they are written
  down here instead. Check nothing calls them, then remove them.
- **The repository has been caught FOUR times holding an Edge Function that
  did not match production** — twice on `stripe-webhook`, once on `notify`,
  once on `invite-user`. Every time, production was the newer one, so
  deploying from the repo would have silently deleted live behaviour. Once it
  nearly deleted a whole email that donors receive.

  **Read what is deployed before you deploy over it**, with
  `mcp__Supabase__get_edge_function` or `supabase functions download`. Do not
  trust a comment that claims a file is current: one in `stripe-webhook`
  claimed to match "version 16" while production ran 18, and that line has
  been removed for exactly that reason.
- **Every database webhook exists only in the database.** A Supabase webhook
  stores a `service_role` JWT and the `NOTIFY_SECRET` in plain text inside its
  own trigger definition, so none of them can be committed. `033` and `035`
  create them by *copying* the working one inside Postgres, which is the
  closest thing to a reviewable record that is safe to keep. **If you add a
  table that should email somebody, the webhook is a separate job and nothing
  will remind you.**
- ~~**One administrator has no authenticator**, so `011_require_two_step.sql`
  cannot be re-run.~~ **Resolved.** All three administrators now hold a verified
  factor, so the migration can be re-run after every later one — which it must
  be. Checked against `auth.mfa_factors` on 2 October 2026, not assumed.
- ~~**All three administrators have no phone number on file.**~~ **Resolved** —
  all three have one.
- **The nikāḥ form now holds five people's details, and the DPIA is not done.**
  It was on the list for the madrasah; the nikāḥ form has moved into the same
  territory. The ICO entry and the lawful-basis note should be checked against
  what is actually held.
- **The proof-of-address and ID lists on the nikāḥ form are placeholders** —
  the ordinary UK lists, in one place in `index_template.html`. The masjid
  should replace them with what it actually accepts.
- **The Stripe payment path has never recorded a real payment.** Everything is
  proved against fixtures and a local signature check. One test-mode card
  through the booking form proves the webhook, the database, the office alert
  and the hirer's confirmation together. Until then the masjid is taking
  deposits on trust.
- **Prayer times end 31 December 2026, and 2027 does not exist in the database.**
  2026 is the only published year. This is the one item here with a date on it:
  on 1 January the public page falls back to a built-in year that has run out,
  and so does the phone app. See *The prayer timetable*.
- **Adult class fees** are still "ring the office".
- **`MAIL_TO` has one address.** One inbox is a single point of failure the
  first time somebody is on holiday.
- **The madrasah portal is no longer a shell, and this line used to say it
  was.** As of 2 October 2026 it holds **553 children, 49 classes and 41 members
  of staff**, loaded from the masjid's own export on 18 September 2026. That
  changes what this repository is: a bug on a madrasah screen is a bug about
  children's records, not about a demo. The DPIA is done and the ICO
  registration is in hand — both were confirmed before the import, not after.

  ~~No teacher account is tied to a staff record yet, so no teacher can see any
  child.~~ **No longer true, and this file said it for a fortnight after it
  stopped being true.** 40 of the 41 staff rows are linked to an account and 40
  accounts hold `teacher`, so teachers reach their own classes and registers. One
  staff row is still unlinked.
- **Three of the forty-nine classes have no main teacher**, and **twenty of the
  forty-one staff have no DBS date** on file. Both are visible on their screens
  by design rather than hidden behind a green tick — see the DBS figures at the
  top of `/portal/staff/` — but visible is not the same as answered.
- **The public Holiday Planner still reads a hard-coded array.** The calendar
  screen writes to `madrasah_events`, and `index_template.html` does not read
  it yet, so a date amended in the portal does not reach the website. Anybody
  amending one now has to amend it twice.
- **`site_content` has no version history.** A bad edit to the new build page
  is fixed by editing it again, not by rolling back.
- **No content/editor role.** Anything a non-admin should be able to edit needs
  one entry in `GRANTABLE` and one line in the role list.
- **No shop, no mobile app, no in-mosque screens yet.** All separate work; none
  of it blocks the website.

---

## For the committee

1. **Cancelling a paid booking refunds in full**, while the published terms call
   the deposit non-refundable. The asymmetry is right — it only applies when the
   *masjid* cancels — but it should be minuted.
2. **Retention versus accounting records.** Bookings are deleted six months
   after the date, nikāḥ requests twelve months after they are sent; both now
   carry Stripe payments, and charities are generally expected to keep
   transaction records for six years. Likely answer: keep a minimal financial
   record for six years, delete the personal data on the published schedule.

---

## Credits and licence

Built for Bolton Central Islamic Society by **Yameen Bux**. Fraunces, Hanken
Grotesk and Amiri are self-hosted under their own open licences. Photographs by
the masjid.

Ownership is split, and the distinction matters:

**Owned by Bolton Central Islamic Society (Taiyabah Masjid)** — the Taiyabah
Masjid name and logo, the prayer timetable and all prayer times, and all masjid
content: history, photography, announcements, service details, contact and
campaign information. **Every record in the database belongs to the charity**,
and the madrasah's records are the charity's responsibility under the UK GDPR,
not the developer's.

**Owned by Yameen Bux** — © 2026, all rights reserved — the source code in full,
the interface and visual design, the build and verification pipeline, the
migration set, and all original written content authored for this site.

The charity holds a **perpetual, irrevocable, royalty-free licence** to use, host
and operate this website and its portals for the purposes of the masjid and its
community, including engaging others to maintain it on the charity's behalf. That
licence covers use of this site; it does not transfer ownership of the code or
design, and it grants no right to reuse either elsewhere.

All rights reserved. Not open source.
