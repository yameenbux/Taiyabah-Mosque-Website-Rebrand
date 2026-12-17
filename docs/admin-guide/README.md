# The Admin Portal Guide

`Taiyabah-Admin-Portal-Guide.pdf` is the printed manual for the office, the
committee, the imams and the madrasah. It is built from `guide.html` +
`guide.css`; edit those, never the PDF.

`docs/` is excluded from GitHub Pages, so none of this is served as a page —
but the repository is public, so the same rules apply as everywhere else:

* **No real person's name, email or phone in `guide.html`.** Contacts are
  blank lines (`<span class="fill">`) filled in by hand on the printed copy.
* **No screenshot of the live site, ever.** The live screens show real
  families and children.

## Rebuild the PDF

```bash
python3 docs/admin-guide/build_guide.py
```

It refuses to write the PDF if any image fails to load.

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
