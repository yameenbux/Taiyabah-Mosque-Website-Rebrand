# The Admin Portal Guide

`Taiyabah-Admin-Portal-Guide.pdf` is the printed manual for the office, the
committee, the imams and the madrasah. It is built from `guide.html` +
`guide.css`; edit those, never the PDF.

`docs/` is excluded from GitHub Pages, so none of this is served as a page —
but the repository is public, so the same rules apply as everywhere else:

* **No real person's name, email or phone in `guide.html`** — with one
  exception: "Who to ring" names the developer and the administrators, at the
  owner's instruction (see the root `CLAUDE.md`). Names only; every number is
  a blank line (`<span class="fill">`) filled in by hand on the printed copy.
* **No screenshot of the live site, ever.** The live screens show real
  families and children.

## Rebuild the PDF

```bash
python3 docs/admin-guide/build_guide.py
```

Needs Playwright's Chromium and `pdftotext` (poppler-utils). It refuses to
write the PDF if any image fails to load, or if the contents would be wrong.

**Page numbers are measured, never typed.** The build marks every heading the
contents points at, prints, reads back which page each landed on, writes the
numbers in, and repeats until nothing moves; then it checks the finished file.
So after any edit, just rebuild — the contents and the list on each Part's
opening page follow on their own.

**To add a chapter:** give its `<h3>` an `id`, and add a line for it to the
contents in `guide.html` (`<a class="tc" href="#id">…<span class="pg"
data-for="id">00</span></a>`). The Part's opening page copies it from there.

**To change a Part's running header** ("Part 2 · What people have asked
for" at the top of each page), edit its `@page pN` rule in `guide.css`:
Chromium cannot read the heading itself, so the text is written there once.

## Retake the screenshots

The pictures in `img/` come from the `_test/` suites' own invented fixtures,
never the live site. Two steps.

**1. Capture.** `shots/sitecustomize.py` is a hook: with that folder on
`PYTHONPATH`, any suite saves a PNG of every page it closes or leaves.
`SHOT_SCALE=2` takes them at twice the pixel density, for print.

```bash
mkdir -p /tmp/shots
export SHOT_OUT=/tmp/shots SHOT_SCALE=2 PYTHONPATH=docs/admin-guide/shots
export SHOT_REDACT='<real name>=>An Administrator;;<first name>=>admin;;<surname>=>;;^\s*<initials>\s*$=>AA'
for t in access dashboard venue collection courses_admin giftaid_portal members notices \
         timetable_editor newbuild screens portal pupils pupil_page families \
         classes_screen staff_screen register messages notices_parents progress \
         fees admissions archive madrasah_admin parent_portal admin_shell; do
  SHOT_TEST=${t}_test python3 _test/${t}_test.py
done
```

**2. Make the pictures.** This picks one capture per picture, crops it and
writes `img/*.jpg` at 2000 px wide (about 300 dpi in the guide). It writes
nothing if any picture has no capture.

```bash
python3 docs/admin-guide/shots/make_images.py /tmp/shots
python3 docs/admin-guide/build_guide.py
```

It takes the fullest capture of each screen, which is usually the right
one; where it is not, the capture is named in `EXACT` in that script. So
**look at every picture before committing it** — compare it with the old
one in `git diff` or side by side. A suite gaining a new test can change
which capture is fullest: that is how the Admin Centre picture once became
a "no access" card.

**Some fixtures still carry a real person's name, email and initials**
(`access_test`, `admin_shell_test`, `newbuild_test` and others —
`grep -ril` for it). `SHOT_REDACT` replaces them before each picture is
taken: the full name, the bare first name (it is in the email), the surname
and the initials in the avatar. The names go in the environment variable,
never in a file. Better still, fix those fixtures to use invented names.

## When it goes out of date

The cover carries the date the guide describes. When a screen changes,
update the chapter, retake its picture if it changed visibly, rebuild, and
change the date. Anything listed under "Known gaps" (Part 7) that gets fixed
should come out of both the chapter and the Part 7 table.
