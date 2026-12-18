"""Build the Admin Portal guide PDF from guide.html.

    python3 docs/admin-guide/build_guide.py

Writes docs/admin-guide/Taiyabah-Admin-Portal-Guide.pdf.

The screenshots in img/ were taken from the _test/ suites' own invented
fixtures (see shots.md). Never replace one with a screenshot of the live
site: the live screens carry real families' and children's details, and this
folder is in a public repository.
"""
import os
import re
import subprocess
import sys
import tempfile
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "guide.html")
OUT = os.path.join(HERE, "Taiyabah-Admin-Portal-Guide.pdf")


def print_pdf(pg, path):
    # Margins and page numbers come from guide.css's @page rules, so the
    # cover can have neither (see the comment there).
    pg.pdf(path=path, format="A4", print_background=True,
           prefer_css_page_size=True, display_header_footer=False)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        pg.goto("file://" + SRC)
        pg.wait_for_load_state("networkidle")
        pg.evaluate("document.fonts.ready")
        missing = pg.evaluate(
            "Array.prototype.filter.call(document.images,"
            "function(i){return !i.complete || i.naturalWidth===0})"
            ".map(function(i){return i.getAttribute('src')})")
        if missing:
            print("MISSING IMAGES:", missing)
            return 1
        # THE CONTENTS PAGE NUMBERS. Chromium has no target-counter(), so the
        # numbers are measured: drop an invisible, out-of-flow marker into
        # every heading the contents points at, print, read back which page
        # each marker is on, write the numbers in, and print again until
        # nothing moves. The final print is made without the markers - they
        # are out of flow, so removing them cannot move anything.
        ids = pg.evaluate(
            "Array.prototype.map.call(document.querySelectorAll('[data-for]'),"
            "function(e){return e.getAttribute('data-for')})")
        missing_ids = pg.evaluate(
            "(function(ids){return ids.filter(function(i){"
            "return !document.getElementById(i)})})", ids)
        if missing_ids:
            print("CONTENTS POINTS AT HEADINGS THAT DO NOT EXIST:", missing_ids)
            return 1
        pg.evaluate("""(function(ids){ ids.forEach(function(i){
            var s = document.createElement('span'); s.className = 'pgmark';
            s.textContent = '@@' + i + '@@';
            var h = document.getElementById(i); h.insertBefore(s, h.firstChild); }); })""", ids)

        tmp = os.path.join(tempfile.mkdtemp(), "measure.pdf")
        found = None
        for attempt in range(5):
            print_pdf(pg, tmp)
            text = subprocess.run(["pdftotext", "-layout", tmp, "-"],
                                  capture_output=True, text=True, check=True).stdout
            now = {}
            for n, page_text in enumerate(text.split("\f"), start=1):
                for m in re.finditer(r"@@([\w-]+)@@", page_text):
                    now.setdefault(m.group(1), n)
            lost = [i for i in ids if i not in now]
            if lost:
                print("COULD NOT FIND WHERE THESE LANDED:", lost)
                return 1
            if now == found:
                break
            found = now
            pg.evaluate("""(function(map){
                Array.prototype.forEach.call(document.querySelectorAll('[data-for]'),
                  function(e){ e.textContent = map[e.getAttribute('data-for')]; }); })""", found)
        else:
            print("CONTENTS PAGE NUMBERS NEVER SETTLED")
            return 1

        pg.evaluate("Array.prototype.forEach.call(document.querySelectorAll('.pgmark'),"
                    "function(e){e.parentNode.removeChild(e)})")
        print_pdf(pg, OUT)

        # Check the finished file, not the measurement: every heading must be
        # on the page the contents gives for it. Seen to catch all 52 entries
        # when every number was shifted by one.
        heads = pg.evaluate("""(function(ids){ return ids.map(function(i){
            return document.getElementById(i).textContent.replace(/\\s+/g,' ').trim(); }); })""", ids)
        final = subprocess.run(["pdftotext", "-layout", OUT, "-"],
                               capture_output=True, text=True, check=True).stdout.split("\f")
        wrong = []
        for i, h in zip(ids, heads):
            on = [n for n, t in enumerate(final, start=1)
                  if any(line.strip() == h for line in t.splitlines())]
            if found[i] not in on:
                wrong.append("%s: contents says %s, heading is on %s" % (h, found[i], on))
        if wrong:
            print("CONTENTS PAGE NUMBERS ARE WRONG:\n  " + "\n  ".join(wrong))
            return 1
        print("contents checked:", len(ids), "entries, each on the page it says")
        b.close()
    print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
