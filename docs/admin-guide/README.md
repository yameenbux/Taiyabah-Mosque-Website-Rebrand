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

The pictures in `img/` come from the `_test/` suites' own invented fixtures.
`shots/sitecustomize.py` is a hook: with that folder on `PYTHONPATH`, any
suite saves a PNG of every page it closes or navigates away from.

```bash
mkdir -p /tmp/shots
SHOT_OUT=/tmp/shots PYTHONPATH=docs/admin-guide/shots python3 _test/venue_test.py
```

Then crop the one you want into `img/<name>.jpg` (about 1300px wide, JPEG).

**Some fixtures still carry a real person's name, email and initials**
(`dashboard_test`, `newbuild_test`, `access_test`, and others — `grep -ril`
for it). For those, pass `SHOT_REDACT="pattern=>replacement;;pattern=>replacement"`
so the hook replaces them before the picture is taken — the name, the bare
first name (it appears in the email), and the initials in the avatar. Then
**look at every picture** before committing it: the first attempt at this
missed the initials. Better still, fix those fixtures to use invented names.

## When it goes out of date

The cover carries the date the guide describes. When a screen changes,
update the chapter, retake its picture if it changed visibly, rebuild, and
change the date. Anything listed under "Known gaps" (Part 7) that gets fixed
should come out of both the chapter and the Part 7 table.
