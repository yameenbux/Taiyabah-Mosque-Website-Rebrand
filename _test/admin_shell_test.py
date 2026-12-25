"""The rail that appears on every staff screen.

15 September 2026. The Admin Centre had a list of every area a person could
open. The nine screens you reach FROM it had nothing — no logo, no navigation,
no way back but the browser's own back button — so the shape of the job was
"go to the Admin Centre, read the rail, click through, do the thing, press
back, read the rail again".

That matters because of who is about to be using these screens. The committee
will run this day to day and Yameen is meant to be a last resort, so a
volunteer treasurer who opens Gift Aid once a month cannot be expected to
remember how they got there.

WHAT THIS GUARDS

  *  1  EVERY STAFF SCREEN LOADS THE SHELL, and calls it. A page that links
        the stylesheet but never mounts looks exactly like a page that has no
        rail, and nothing else would notice.

  *  2  THE RAIL IS DRAWN FROM ROLES, and an account with no roles is offered
        nothing but the Admin Centre. This is a convenience and NOT a
        permission — it is JavaScript in the visitor's browser and anybody can
        change it — but a rail that offered a teacher the Gift Aid screen
        would still be wrong, and would still send them to a locked door.

  *  3  A GROUP WITH NO ROWS IS NOT DRAWN. An office account should get a
        shorter rail, not a rail full of empty headings, because empty
        headings read as a broken screen.

  *  4  EVERY DESTINATION EXISTS. A rail row pointing at a folder that was
        never built is a 404 with the masjid's logo on it.

  *  5  YOU CAN SEE WHERE YOU ARE. aria-current does the announcing and the
        gold edge does the showing. Without it the rail says where you can go
        and not where you are, which is half a map.

  *  6  THE LOGO IS IN THE TOP-LEFT CORNER AND ACTUALLY LOADS. It is the
        thing everybody clicks when they are lost, so a broken image there is
        worse than no image.

  *  7  THE DRAWER CANNOT SWALLOW THE KEYBOARD. Off-screen menus are the
        classic way a page becomes untabbable: the links are invisible but
        still focusable, so Tab walks into a menu nobody can see. A closed
        drawer here is visibility:hidden, which takes it out of the tab order
        as well as out of sight.

  *  8  ESCAPE CLOSES IT AND GIVES FOCUS BACK. Otherwise a keyboard user is
        left focused on something that is no longer on the screen.

Run:  python3 _test/admin_shell_test.py
"""
from playwright.sync_api import sync_playwright
import functools
import http.server
import os
import re
import socketserver
import sys
import threading

ROOT = os.environ.get("SITE_ROOT") or os.path.abspath(
    os.path.join(os.path.dirname(__file__), ".."))
os.chdir(ROOT)
socketserver.TCPServer.allow_reuse_address = True


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = "http://127.0.0.1:%d/" % httpd.server_address[1]

fails = []


def check(ok, why):
    if not ok:
        fails.append(why)


#  folder -> the key it should mark as "you are here"
SCREENS = {
    "venue": "venue", "courses": "courses", "giftaid": "giftaid",
    "take-payment": "takepayment", "members": "members",
    "volunteers": "volunteers", "collections": "collections",
    "access": "access", "newbuild": "newbuild", "portal": "madrasah",
    "times": "times", "notices": "notices", "rates": "rates",
    "health": "health", "screens": "screens",
    "app": "appsend",
    "advice": "advice",
    "vacancy-applications": "vacancies",
    "child-classes": "childclasses",
}

#  What each role should be offered. Deliberately written out rather than
#  computed from the same table the shell uses — a test that derives its
#  expectation from the code under test proves only that the code is
#  self-consistent.
EXPECTED = {
    "admin": ["Admin Centre", "Hall Hire & Nikāḥ", "Charity collections",
              "Adult classes", "Children’s classes", "Food Bank volunteers", "Vacancy applications",
              "Donations", "Take a payment",
              #  MEMBERSHIP, added 13 November 2026 with members/. It is in
              #  Money rather than the madrasah because the register is the
              #  masjid's own, and it is admin-only: members/app.js asks
              #  PortalGate for the admin panel and every membership_* write
              #  in Postgres is behind verified_admin().
              "Membership",
              "Madrasah portal", "Notifications & notices",
              "Notices", "Hall hire charges", "Prayer timetable",
              "The new build page", "Ramadan date", "In-mosque displays",
              "User access", "System health"],
    #  FOOD BANK VOLUNTEERS BELONGS HERE. volunteers/app.js admits admin OR
    #  hall_office and always has; the Admin Centre home drew it for the
    #  office; this rail said admin-only. The office could open the screen
    #  from one menu and not find it in the other.
    "hall_office": ["Admin Centre", "Hall Hire & Nikāḥ", "Charity collections",
                    "Food Bank volunteers"],
    #  ADMIN CENTRE DROPPED HERE ON PURPOSE, 28 September. portals/app.js
    #  admits admin and hall_office only; a teacher has never been on that
    #  list. The rail used to offer the row anyway — the small, specific
    #  unkindness of offering a door that only ever refuses, spelled out in
    #  admin/shell.js's own comment about the /portal/ header — and this is
    #  the same rule applied to the rest of the rail. A teacher's own
    #  destination, Madrasah portal, is unaffected.
    "teacher": ["Madrasah portal"],
    #  ADMIN CENTRE KEPT HERE ON PURPOSE, for the opposite reason. A no-role
    #  account has no destination of its own anywhere in this rail, so unlike
    #  the teacher above there is nothing this link competes with — and
    #  portals/ already turns this exact account away with a named
    #  "you have no access" screen instead of a blank one. That is worth
    #  reaching; an empty rail with nothing to click is not.
    "__none__": ["Admin Centre"],
    #  ...AND A PARENT IS NOT THAT ACCOUNT. 29 September. Parents have no
    #  user_roles row by design, so on /portal/ - which reads roles from that
    #  table - a parent arrives looking exactly like "__none__" above, and was
    #  offered the Admin Centre: a door that refuses them, from a rail with
    #  nothing else in it. The no-role exception above is for an account with
    #  nowhere else to go, and a parent has somewhere. So the caller says so
    #  (`parent: true` - that is the "__parent__" case, whose ROLES are still
    #  empty) and the exception does not apply. "parent" as a named role, which
    #  is what the parents' own screens pass, has never been offered it. What
    #  did NOT change: "__none__" above, the role-less STAFF account, keeps
    #  its row for exactly the reason its comment gives.
    "__parent__": [],
    "parent": [],
    #  THE IMAM (db/132). One row, and the way back, and nothing else.
    #
    #  "Questions for the imams" is deliberately ABSENT from the admin list
    #  above, and that absence is the test: it is the only row in this rail
    #  that `admin` does not reach. If somebody widens verified_imam() to
    #  include administrators - the obvious "fix" when an administrator asks
    #  why they cannot see it - the admin list here starts failing, which is
    #  the alarm this file exists to raise.
    #
    #  Admin Centre IS offered, unlike the teacher above, for the teacher's own
    #  reason in reverse: a teacher has a destination of its own in this rail
    #  (Madrasah portal) that the Admin Centre would compete with, and an imam
    #  does not - the inbox hangs off the Admin Centre, the alert email points
    #  at its front door, and portals/app.js draws the row rather than refusing
    #  them.
    "imam": ["Admin Centre", "Questions for the imams"],
}

#  The headings, in order, for an administrator. Written out for the same
#  reason the rows are: this is the thing somebody reads to decide which four
#  rows they can skip, so it is content, not layout.
#
#  "Change what the website says" is deliberately NOT "Settings". Settings
#  means configuration — who may sign in, where mail goes. These are pages you
#  EDIT, and a volunteer looking for the hall hire prices searches for the
#  word website, not the word settings. The label before it, "The masjid's own
#  pages", was vague in exactly that way, which is how User access and the
#  Madrasah portal came to be filed in with the page editors.
#  "The app" sits above the website-content group deliberately. Sending a
#  notification is not editing a page: it reaches every phone in the
#  congregation, at whatever hour it is sent, and cannot be recalled. Filing it
#  in with "change the hall hire prices" would file it by subject when the
#  thing that matters about it is the consequence.
EXPECTED_LABELS = ["What people have asked for", "Money", "The madrasah",
                   "The app", "Change what the website says", "Settings"]

#  WHAT EACH SCREEN ACTUALLY ADMITS, read out of its own app.js by hand.
#
#  Not parsed. A parser for this would have to understand that portal/ gates
#  its admin panel with canSee() and then shows a teacher a DIFFERENT panel
#  further down, and that access/ names hall_office and teacher all over the
#  place while admitting neither — which is two false alarms for one genuine
#  catch, and this file has already deleted one heuristic for doing that.
#
#  Hand-written means somebody changing a screen's gate has to come here. That
#  is the point: the rail offering a door that is locked, or hiding one that
#  is open, is not a cosmetic bug — it is the difference between a volunteer
#  finding their job and being told they have no access.
#
#  "db" means the screen has no role test of its own and relies on the
#  database refusing anybody who is not a verified admin. Those are the rows
#  where the rail is the ONLY thing keeping the wrong person out of a screen
#  full of error messages, so they must be admin-only here.
ADMITS = {
    "venue":       ["admin", "hall_office"],   # app.js:144
    "collections": ["admin", "hall_office"],   # app.js:147
    "courses":     ["admin"],                  # app.js:134
    "volunteers":  ["admin", "hall_office"],   # app.js:130
    "giftaid":     ["admin"],                  # app.js:117
    "takepayment": ["admin"],                  # take-payment/app.js canSee()
    #  members/app.js asks PortalGate for the admin panel, and every
    #  membership_* function that writes anything is behind verified_admin()
    #  in Postgres (db/159, db/160). The register is the masjid's own, so it
    #  is in Money rather than the madrasah, and no teacher sees it.
    "members":     ["admin"],                  # members/app.js PortalGate.start
    "madrasah":    ["admin", "teacher"],       # portal/app.js:212 and :357
    "newbuild":    ["admin"],                  # app.js:138
    "access":      ["admin"],                  # app.js:143
    "notices":     ["admin"],                  # db
    "rates":       ["admin"],                  # db
    "ramadan":     ["admin"],                  # db
    "times":       ["admin"],                  # db
    #  health_check() itself runs verified_admin() and raises 42501 for
    #  anybody else signed in (db/122) — the rail here is a convenience,
    #  same as notices/rates/times above.
    "health":      ["admin"],                  # db
    #  app/ has no role test of its own either. The Edge Function behind it
    #  calls app_notification_start(), which runs verified_admin() before
    #  anything is sent — so the rail is a convenience here and the refusal
    #  happens in Postgres. Admin only, like the other three.
    "appsend":     ["admin"],                  # db
    #  screens/app.js has no role test of its own either — the GitHub token
    #  that can actually write foyer-content.json lives only inside the
    #  update-foyer-content Edge Function, which checks the caller is an
    #  admin (the same staff_list RPC check invite-user uses) before it ever
    #  reads that token. The rail here is a convenience, same as the other
    #  "db" rows above.
    "screens":     ["admin"],                  # db
    #  THE ONLY ENTRY HERE WITHOUT "admin", and it is not a typo. advice/app.js
    #  canSee() tests for `imam` alone because verified_imam() in db/132 does,
    #  and that exclusion is what the masjid asked for when it said the
    #  questions were "private and confidential to the imam". Adding "admin" to
    #  either side would give an administrator a row that loads and then says
    #  no; adding it to both would quietly end the confidentiality.
    "advice":      ["imam"],                   # advice/app.js canSee()
    #  ADMIN ONLY, NOT hall_office. db/176's own header is explicit that
    #  recruitment is the committee's decision, not a rota the hall office
    #  already runs — unlike volunteers/ just above.
    "vacancies":   ["admin"],                  # vacancy-applications/app.js canSee()
    #  ADMIN ONLY, NOT hall_office. db/190 holds a child's special-category
    #  (health) data; its own header and the migration's RLS say administrators
    #  alone. child-classes/app.js's canSee() admits the same single role.
    "childclasses": ["admin"],                 # child-classes/app.js canSee()
}

# ---------------------------------------------------------------- 1. wiring
def screen_js(d, html):
    """Every script the page loads from this repo, its own app.js first.

    THE MOUNT DOES NOT HAVE TO BE IN app.js ANY MORE. For twelve screens it
    was, because each carried its own five-hundred-line copy of the sign-in
    flow. members/ is the first to SHARE one — portal/fees/gate.js, which the
    eight Fees screens already use and which mounts the rail itself — so
    looking only at app.js reported a screen with no rail when it has one.

    The check it feeds is unweakened: the mount must still exist, and must
    still sit inside renderApp(identity) so that no rail is drawn for
    somebody who has not signed in. It is simply allowed to be in the file
    that actually does the signing in."""
    out = [open(f"{d}/app.js", encoding="utf-8").read()]
    here = os.path.dirname(f"{d}/index.html")
    for src in re.findall(r'<script[^>]+src="([^"]+)"', html):
        f = os.path.normpath(os.path.join(here, src))
        if f.endswith("/app.js") or not os.path.exists(f):
            continue
        out.append(open(f, encoding="utf-8").read())
    return out


for d in SCREENS:
    html = open(f"{d}/index.html", encoding="utf-8").read()
    js = open(f"{d}/app.js", encoding="utf-8").read()
    wiring = screen_js(d, html)
    check("admin/shell.css" in html, "%s/ does not link admin/shell.css" % d)
    check("admin/shell.js" in html, "%s/ does not load admin/shell.js" % d)
    check(any("AdminShell.mount" in f for f in wiring),
          "%s/ never calls AdminShell.mount in its own app.js or in any gate it "
          "loads, so the stylesheet loads and no rail is ever drawn — which "
          "looks exactly like having no rail" % d)
    #  Mounted from renderApp, which runs only once identity is known. If it
    #  ever moves somewhere that runs earlier, the rail would be drawn for
    #  somebody who is not signed in.
    #  THE WHOLE FUNCTION BODY, matched by counting braces — not the first 900
    #  characters of it.
    #
    #  The 900-character window was a guess that held for twelve screens and
    #  then failed on the thirteenth, when portal/app.js gained a paragraph of
    #  comment above its mount explaining a race condition. The mount was still
    #  inside renderApp, exactly where it belongs; the test simply could not
    #  see that far. A test that fails when a comment is added is a test that
    #  gets "fixed" by deleting the comment.
    mounted_after_signin = False
    for f in wiring:
        m = re.search(r"function renderApp\(identity\)\s*\{", f)
        if not m:
            continue
        i, depth = m.end(), 1
        while i < len(f) and depth:
            if f[i] == "{":
                depth += 1
            elif f[i] == "}":
                depth -= 1
            i += 1
        if "AdminShell.mount" in f[m.end():i]:
            mounted_after_signin = True
            break
    check(mounted_after_signin,
          "%s/ calls AdminShell.mount from outside renderApp(identity), in its "
          "app.js or in the gate it loads. It must mount only after sign-in." % d)

# ------------------------------------------------------- 4. every link real
shell_js = open("admin/shell.js", encoding="utf-8").read()
for href in sorted(set(re.findall(r'href:\s*"([a-z/]+)"', shell_js))):
    folder = href.rstrip("/")
    check(os.path.isdir(folder) and os.path.exists(os.path.join(folder, "index.html")),
          "the rail offers %r and that folder has no index.html" % href)
check(os.path.exists("img/masjid-logo.png"),
      "img/masjid-logo.png is missing — the logo in the corner of every staff "
      "screen would be a broken image")

# --------------------------------------------- 10. THERE IS ONLY ONE LIST
#
#  The Admin Centre home (portals/) used to keep its own copy of the areas:
#  eleven `if (areas.x)` branches, eight duplicated icons and its own three
#  group headings. Nothing kept the two copies in step but care, and care ran
#  out — by September this rail listed eleven areas and that page listed
#  eight, so clicking any row on the home page made Notices, Hall hire
#  charges and Prayer timetable appear out of nowhere.
#
#  That is a navigation bug that no screenshot and no per-screen test can
#  find, because each page is perfectly correct on its own. It is only visible
#  when you compare two files, which is what this does.
portals_html = open("portals/index.html", encoding="utf-8").read()
portals_js = open("portals/app.js", encoding="utf-8").read()

check("admin/shell.js" in portals_html,
      "portals/index.html does not load admin/shell.js, so the Admin Centre "
      "cannot be reading the shared list of areas")
#  Guarded, because str.find returns -1 for a string that is not there, and
#  -1 is less than every real index — so with shell.js absent entirely this
#  comparison would PASS while the check above it failed. A check that reports
#  "in the right order" about a file that is not loaded is worse than no
#  check; it is one that only ever agrees with you.
if "admin/shell.js" in portals_html:
    check(portals_html.find("admin/shell.js") < portals_html.find('src="app.js"'),
          "portals/index.html loads app.js before admin/shell.js, so AdminShell "
          "is undefined when the areas are drawn")
check("AdminShell.visible" in portals_js,
      "portals/app.js does not call AdminShell.visible(), so it is deciding "
      "for itself which areas exist")

#  No second list. Both halves matter: a folder written into portals/app.js
#  is a hard-coded destination, and a group heading written there is a second
#  opinion about the shape of the menu.
#
#  Comments are stripped first. The comment above drawAreas explains the bug
#  by quoting it, which is the third time on this project that a comment
#  describing a banned pattern has been mistaken for the pattern.
code_only = re.sub(r"/\*.*?\*/", "", portals_js, flags=re.S)
code_only = re.sub(r"^\s*//.*$", "", code_only, flags=re.M)

for folder in sorted(SCREENS):
    check('"../%s/"' % folder not in code_only,
          "portals/app.js hard-codes a link to %s/. Destinations live in "
          "admin/shell.js — a second copy here is how the Admin Centre came "
          "to offer a different menu from the screens it links to." % folder)
#  The distinctive headings only. "Money" and "Settings" are one common word
#  each and cannot be told apart from prose — the first draft of this check
#  flagged the tile labelled "Money owed to the masjid", which is a false
#  alarm on a page that is mostly about money. A copied list would carry the
#  long headings with it, and those are unmistakable.
for label in ("What people have asked for", "The madrasah",
              "Change what the website says", "The masjid's own pages"):
    check(label not in code_only,
          "portals/app.js contains the group heading %r. The headings are part "
          "of the shared list — written here as well, they will disagree with "
          "the rail the first time one of them is edited." % label)

# ------------------------------------------- 9. the screen says what it is
#
#  Every staff screen is a COPY of another staff screen — that is how they are
#  made, they are standalone rather than templated. So the failure mode is not
#  a typo, it is a whole paragraph belonging to a different screen, and it
#  survives because the page works perfectly.
#
#  times/ shipped greeting people with "Gift Aid" over a paragraph about adult
#  classes, on the prayer-timetable page. Every other check passed: the rail
#  was right, the parser was right, the title tag was right, nothing threw.
#  The one person it would have confused is the volunteer it was built for.
for d in SCREENS:
    html = open(f"{d}/index.html", encoding="utf-8").read()
    title = re.search(r"<title>(.*?)\s*—", html, re.S)
    h1 = re.search(r"<h1>(.*?)</h1>", html, re.S)
    check(title and h1, "%s/ has no <title> or no <h1>" % d)
    if title and h1:
        t, h = title.group(1).strip(), h1.group(1).strip()
        check(t.lower() == h.lower(),
              "%s/ has <title> %r but greets people with <h1> %r. These pages "
              "are made by copying each other, so a heading from the screen it "
              "was copied from is the likeliest thing to be wrong here — and "
              "nothing else would ever notice." % (d, t, h))
        check(re.search(r"<h1>.*?</h1>\s*<p>(.*?)</p>", html, re.S) is not None,
              "%s/ has no paragraph under its heading" % d)

#  TWO SCREENS DESCRIBING THEMSELVES IDENTICALLY.
#
#  The first draft of this check looked for a word from the heading inside the
#  paragraph. It found the real bug and two false alarms — collections/ says
#  "Charities" where the heading says "Charity", and portal/ says "Pupils,
#  teachers, classes", which is unmistakably the madrasah without using the
#  word. A check that cries wolf twice for every genuine catch gets deleted,
#  and deleting it is the right response, so it is not worth having.
#
#  This is the sharp version of the same idea. When one of these pages is made
#  by copying another, the paragraph is carried over BYTE FOR BYTE — that is
#  what happened to times/, which described adult classes. Two identical
#  paragraphs on two different screens is not a heuristic. It cannot be a
#  coincidence, and one of the two is wrong.
seen_blurbs = {}
for d in SCREENS:
    html = open(f"{d}/index.html", encoding="utf-8").read()
    m = re.search(r"<h1>.*?</h1>\s*<p>(.*?)</p>", html, re.S)
    if not m:
        continue
    blurb = re.sub(r"\s+", " ", m.group(1)).strip()
    if blurb in seen_blurbs:
        check(False,
              "%s/ and %s/ introduce themselves with the SAME paragraph, word "
              "for word. These screens are made by copying each other, so one "
              "of the two is describing the wrong screen: %r"
              % (seen_blurbs[blurb], d, blurb[:110]))
    seen_blurbs[blurb] = d

#  A CLASS IN THE MARKUP THAT NOTHING STYLES AND NOTHING READS.
#
#  times/ shipped using .fld, .lede and .row — none of which it defined,
#  because it was cloned from giftaid/, which has no form on it. A
#  <label class="fld"> with no rules behind it is an inline label, so "Year"
#  and its box and "Paste the timetable" and ITS box all sat on one line,
#  three centimetres wide, on the screen the committee uses to set the
#  masjid's prayer times for a year.
#
#  EVERY TEST PASSED THE WHOLE TIME. The parser was exercised, the save
#  gating was exercised, the rail was checked at two widths, nothing
#  overflowed the viewport, every control had an accessible name and a big
#  enough tap target — and not one of those asks whether a form is READABLE.
#  A screenshot found it.
#
#  The JS is searched as well as the CSS, because some classes are selector
#  hooks rather than styles: access/ puts `inv-r` on a checkbox purely so
#  app.js can find it, and the visible styling comes from `.inv-role input`
#  on the parent. Those are correct and must not be reported.
def sheets_for(path, html):
    """The CSS a screen actually gets: every linked sheet, plus any inline."""
    css = "".join(re.findall(r"<style>(.*?)</style>", html, re.S))
    here = os.path.dirname(path)
    for href in re.findall(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"', html):
        f = os.path.normpath(os.path.join(here, href))
        if os.path.exists(f):
            css += open(f, encoding="utf-8").read()
        else:
            check(False, "%s links %s, which is not there"
                         % (os.path.relpath(path, ROOT), href))
    return css


SHARED = ""
for sheet in ("admin/shell.css", "admin/fonts.css"):
    if os.path.exists(sheet):
        SHARED += open(sheet, encoding="utf-8").read()

for d in SCREENS:
    html = open(f"{d}/index.html", encoding="utf-8").read()
    js = open(f"{d}/app.js", encoding="utf-8").read()
    #  THE SCREEN'S OWN SHEETS COUNT TOO. Until members/ no admin screen had
    #  one — everything came from shell.css or an inline <style> — so this
    #  read the shared pair and stopped. A page with its own stylesheet then
    #  had every class in it reported as having no rules behind it, which is
    #  the opposite of the truth and would have been "fixed" by deleting the
    #  stylesheet. sheets_for() was already here for exactly this and simply
    #  was not called.
    css = sheets_for(f"{d}/index.html", html) + SHARED
    body = html[html.find("<body>"):]

    styled = set(re.findall(r"\.([A-Za-z][A-Za-z0-9_-]*)", css))
    #  app.js both builds markup and queries it, so a class it mentions at all
    #  is one somebody is using on purpose.
    in_js = set(re.findall(r"[A-Za-z][A-Za-z0-9_-]*", js))

    orphans = sorted({c for attr in re.findall(r'class="([^"]+)"', body)
                        for c in attr.split()
                        if c not in styled and c not in in_js})
    check(not orphans,
          "%s/ uses %s in its markup, and no stylesheet defines %s and no "
          "script reads %s. A class with no rules behind it is not a small "
          "cosmetic miss: an unstyled <label> is an INLINE label, which is "
          "how times/ came to render a year's prayer times into a box three "
          "centimetres wide with every test passing."
          % (d, ", ".join(repr(o) for o in orphans),
             "them" if len(orphans) > 1 else "it",
             "them" if len(orphans) > 1 else "it"))

MOUNT = """a => {
  const [key, title, roles, parent] = a;
  AdminShell.mount({ current:key, title:title, roles:roles, parent:!!parent,
                     name:'Committee Member', email:'c@example.test' });
}"""

READ = """() => {
  const rail = document.querySelector('.ashell');
  if (!rail) return null;
  const logo = rail.querySelector('.ashell-top img');
  const cur  = rail.querySelector('[aria-current="page"]');
  const vw   = document.documentElement.clientWidth;
  let over = 0;
  const railHidden = getComputedStyle(rail).visibility === 'hidden';
  for (const el of document.body.querySelectorAll('*')) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 && b.height === 0) continue;
    if (getComputedStyle(el).visibility === 'hidden') continue;
    if (railHidden && el.closest('.ashell')) continue;
    if (b.right > vw + 1) over++;
  }
  return {
    rows:   [...rail.querySelectorAll('.area .n')].map(n => n.textContent),
    labels: [...rail.querySelectorAll('.ashell-lab')].map(n => n.textContent),
    current: cur ? cur.querySelector('.n').textContent : null,
    logoOk: !!logo && logo.complete && logo.naturalWidth > 0,
    logoLeft: logo ? Math.round(logo.getBoundingClientRect().left) : -1,
    over: over
  };
}"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/opt/pw-browsers/chromium")

    # ------------------------------------------- 2, 3, 5, 6 across the screens
    for d, key in SCREENS.items():
        for width in (1280, 360):
            pg = b.new_page(viewport={"width": width, "height": 880})
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
            pg.goto(BASE + d + "/", wait_until="load", timeout=30000)
            pg.wait_for_timeout(700)
            #  MOUNTED AS SOMEBODY WHO CAN ACTUALLY OPEN THIS SCREEN, not
            #  always as an administrator.
            #
            #  This said ["admin"] until 2 October, which was true of every
            #  screen until advice/ — the one screen an administrator cannot
            #  open (db/132). Mounting it as an admin drew a rail with no row
            #  for the page you were standing on, so check 5 failed on a page
            #  that was working perfectly. The fix is not to special-case
            #  advice/: it is that a rail should be tested as the person who
            #  uses that screen sees it, which is what ADMITS already records.
            as_role = ADMITS.get(key, ["admin"])
            pg.evaluate(MOUNT, [key, d, as_role])
            pg.wait_for_timeout(450)
            r = pg.evaluate(READ)
            where = "%s/ @%dpx" % (d, width)

            check(r is not None, "%s: no rail was drawn at all" % where)
            if r:
                #  Whichever of the screen's own roles was used to mount it,
                #  the rows must be exactly what EXPECTED says that role sees.
                #  The first entry in ADMITS is the role the rail is drawn for.
                want_rows = EXPECTED[as_role[0]]
                check(r["rows"] == want_rows,
                      "%s: rail rows are %r, expected %r for a %s account"
                      % (where, r["rows"], want_rows, as_role[0]))
                check(r["current"] is not None,
                      "%s: nothing is marked aria-current, so the rail does not "
                      "say where you are" % where)
                check(r["logoOk"], "%s: the logo did not load" % where)
                check(r["logoLeft"] < 80,
                      "%s: the logo is %dpx from the left edge, not in the corner"
                      % (where, r["logoLeft"]))
                check(r["over"] == 0,
                      "%s: %d element(s) run past the right edge with the rail up"
                      % (where, r["over"]))
            check(errs == [], "%s threw: %s" % (where, errs[:2]))
            pg.close()

    # --------------------------------------------- 2 and 3: the other roles
    pg = b.new_page(viewport={"width": 1280, "height": 880})
    pg.goto(BASE + "venue/", wait_until="load", timeout=30000)
    pg.wait_for_timeout(700)
    for role, want in EXPECTED.items():
        roles = [] if role.startswith("__") else [role]
        pg.evaluate("() => { const r = document.querySelector('.ashell'); if (r) r.remove(); "
                    "const b = document.querySelector('.ashell-bar'); if (b) b.remove(); "
                    "const s = document.querySelector('.ashell-scrim'); if (s) s.remove(); "
                    "document.body.classList.remove('has-ashell'); }")
        pg.evaluate(MOUNT, ["venue", "Hall Hire", roles, role == "__parent__"])
        pg.wait_for_timeout(200)
        r = pg.evaluate(READ)
        check(r["rows"] == want,
              "a %s account is offered %r, expected %r" % (role, r["rows"], want))
        #  The logo in the corner is a way out too, and says where it goes. A
        #  parent's goes to the website; the Admin Centre is not theirs.
        if role in ("__parent__", "parent", "teacher"):
            tip = pg.evaluate("() => document.querySelector('.ashell-top a').title")
            check(tip == "Back to the website",
                  "a %s account's corner link says %r, not 'Back to the website'" % (role, tip))
        #  No group may be drawn with nothing under it. "Admin Centre" is the
        #  one row that sits OUTSIDE every group — it is drawn directly, not
        #  under a <details> heading — so it does not count towards how many
        #  headings there is room for. A role offered only "Admin Centre"
        #  (none of ITS OWN rows are grouped either) still has zero headings
        #  to show, so the bound cannot go negative.
        bound = len(want) - (1 if "Admin Centre" in want else 0)
        check(len(r["labels"]) <= bound,
              "a %s account sees headings %r for only %d row(s) — an empty "
              "heading reads as a broken screen" % (role, r["labels"], bound))
        #  The weaker counting check above lets a heading with nothing under it
        #  through as long as SOME other group is long enough. This is the
        #  exact version: every heading must be followed by at least one row.
        empty = pg.evaluate("""() => [...document.querySelectorAll('.ashell-lab')]
            .filter(l => !l.nextElementSibling ||
                         !l.nextElementSibling.querySelector('.area'))
            .map(l => l.textContent)""")
        check(empty == [],
              "a %s account is shown the heading(s) %r with nothing under "
              "them" % (role, empty))

    #  THE HEADINGS THEMSELVES, for an administrator — the only account that
    #  sees all of them.
    pg.evaluate("() => { const r = document.querySelector('.ashell'); if (r) r.remove(); "
                "const b = document.querySelector('.ashell-bar'); if (b) b.remove(); "
                "const s = document.querySelector('.ashell-scrim'); if (s) s.remove(); "
                "document.body.classList.remove('has-ashell'); }")
    pg.evaluate(MOUNT, ["venue", "Hall Hire", ["admin"]])
    pg.wait_for_timeout(200)
    labels = pg.evaluate(READ)["labels"]
    check(labels == EXPECTED_LABELS,
          "the rail's headings are %r, expected %r" % (labels, EXPECTED_LABELS))

    # -------------------------------------- 11. NO DOOR THAT IS NOT THERE
    #
    #  A row whose `needs` is narrower than the screen behind it hides a job
    #  from the person whose job it is. A row whose `needs` is wider sends
    #  them to a locked door and tells them they have no access. Both happened
    #  here: volunteers/ admits the hall office and its row said admin-only.
    needs = pg.evaluate("""() => {
      const out = {};
      window.AdminShell.GROUPS.forEach(g =>
        g.areas.forEach(a => { out[a.key] = a.needs.slice().sort(); }));
      return out;
    }""")
    check(sorted(needs) == sorted(ADMITS),
          "the rail's areas are %r and the hand-read list of what each screen "
          "admits covers %r. A new area needs an entry in ADMITS, read out of "
          "its own app.js." % (sorted(needs), sorted(ADMITS)))
    for key, admits in sorted(ADMITS.items()):
        if key in needs:
            check(needs[key] == sorted(admits),
                  "the rail offers %s to %r, but %s/ admits %r. %s"
                  % (key, needs[key], key, sorted(admits),
                     "The rail is hiding a screen from somebody who can use it."
                     if set(needs[key]) < set(admits) else
                     "The rail is sending somebody to a door that will refuse them."))

    #  Every row says what you can do there, in words. It is the same sentence
    #  the Admin Centre home prints at the foot of its column, and it is the
    #  most useful text on the whole site at handover.
    missing = pg.evaluate("""() => {
      const out = [];
      window.AdminShell.GROUPS.forEach(g =>
        g.areas.forEach(a => { if (!a.what || a.what.length < 20) out.push(a.key); }));
      return out;
    }""")
    check(missing == [],
          "these rail rows carry no description of what you can do there: %r"
          % missing)
    pg.close()

    # ------------------------------------------------ 7 and 8: the drawer
    pg = b.new_page(viewport={"width": 390, "height": 844})
    pg.goto(BASE + "venue/", wait_until="load", timeout=30000)
    pg.wait_for_timeout(700)
    pg.evaluate(MOUNT, ["venue", "Hall Hire", ["admin"]])
    pg.wait_for_timeout(400)

    shut = pg.evaluate("""() => {
      const rail = document.querySelector('.ashell');
      const a = rail.querySelector('a');
      a.focus();
      return { vis: getComputedStyle(rail).visibility,
               focusable: document.activeElement === a,
               expanded: document.querySelector('.ashell-burger').getAttribute('aria-expanded') };
    }""")
    check(shut["vis"] == "hidden",
          "the closed drawer is not visibility:hidden, so Tab can walk into a "
          "menu that is not on the screen")
    check(shut["focusable"] is False,
          "a link inside the CLOSED drawer took focus — that is the bug where "
          "Tab disappears into an invisible menu")
    check(shut["expanded"] == "false", "the burger claims to be expanded while shut")

    pg.click(".ashell-burger")
    pg.wait_for_timeout(400)
    op = pg.evaluate("""() => ({
        open: document.body.classList.contains('ashell-open'),
        vis: getComputedStyle(document.querySelector('.ashell')).visibility,
        expanded: document.querySelector('.ashell-burger').getAttribute('aria-expanded'),
        focusInRail: !!document.activeElement.closest('.ashell') })""")
    check(op["open"] and op["vis"] == "visible", "the burger did not open the drawer")
    check(op["expanded"] == "true", "aria-expanded was not updated on opening")
    check(op["focusInRail"], "opening the drawer did not move focus into it")

    pg.keyboard.press("Escape")
    pg.wait_for_timeout(400)
    esc = pg.evaluate("""() => ({
        open: document.body.classList.contains('ashell-open'),
        onBurger: document.activeElement.classList.contains('ashell-burger') })""")
    check(not esc["open"], "Escape did not close the drawer")
    check(esc["onBurger"],
          "Escape closed the drawer but left focus on something no longer "
          "visible, instead of returning it to the button")
    pg.close()
    b.close()

#  ---------------------------------------------------------------------------
#  EVERY CLASS A STAFF SCREEN USES HAS TO BE DEFINED BY A SHEET IT LINKS.
#
#  WHY THIS EXISTS. The generators that write these screens cut the shared
#  shell out of portal/classes/index.html and deliberately drop its inline
#  <style> block, because seven copies of the same tokens is seven chances
#  for the plum to drift. What they have to do instead is link a sheet that
#  carries that furniture. The Applications screen did not: it linked
#  admin/shell.css, which is only the rail, and its own sheet, and used
#  twenty-three classes that nothing defined.
#
#  The part that mattered was invisible to every other test. The two buttons
#  anybody could see in a screenshot were the least of it - the unstyled
#  classes were the two-step sign-in panel, the QR block, the code box, the
#  spinner and the error strip, none of which a signed-in fixture ever
#  renders. Forty-eight browser checks and sixteen screenshots all passed
#  while an administrator would have met an unstyled sign-in page every
#  morning. A check that looks at the sheets rather than at the page catches
#  it in a second, on every screen at once, including the next one somebody
#  writes.
def defined_classes(css):
    return set(re.findall(r"\.(-?[A-Za-z_][\w-]*)", css))


#  A class may legitimately carry no styling if it is only ever a hook for
#  JavaScript or a test. Each one is named here with its reason, so that the
#  list stays short and an unexplained addition is visible in a diff.
HOOKS_ONLY = {
    #  access/index.html. Checkboxes the invite and permission forms read
    #  back with querySelectorAll. They mark WHICH boxes to read, never how
    #  anything looks - the label around each one carries the styling.
    "inv-r", "pp-r",
}

staff = []
for base, _, files in os.walk(ROOT):
    if any(x in base for x in (".git", "node_modules", "_test", "build-inputs")):
        continue
    for f in files:
        if f != "index.html":
            continue
        full = os.path.join(base, f)
        src = open(full, encoding="utf-8").read()
        if "admin/shell.css" in src:
            staff.append((full, src))

check(len(staff) >= 12, "found only %d staff screens to check" % len(staff))
for full, src in staff:
    rel_ = os.path.relpath(full, ROOT)
    have = defined_classes(sheets_for(full, src)) | HOOKS_ONLY
    used = set()
    for attr in re.findall(r'\sclass="([^"]*)"', src):
        used.update(t for t in attr.split() if t)
    orphans = sorted(c for c in used if c not in have)
    check(not orphans,
          "%s uses %d class(es) no sheet it links defines: %s"
          % (rel_, len(orphans), ", ".join(orphans[:8])))


print("\n" + ("ALL PASS — %d staff screens x 2 widths, %d role sets, drawer"
              % (len(SCREENS), len(EXPECTED))
              if not fails
              else "FAILURES (%d):\n  " % len(fails) + "\n  ".join(fails[:25])))
sys.exit(1 if fails else 0)
