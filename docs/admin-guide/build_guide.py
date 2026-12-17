"""Build the Admin Portal guide PDF from guide.html.

    python3 docs/admin-guide/build_guide.py

Writes docs/admin-guide/Taiyabah-Admin-Portal-Guide.pdf.

The screenshots in img/ were taken from the _test/ suites' own invented
fixtures (see shots.md). Never replace one with a screenshot of the live
site: the live screens carry real families' and children's details, and this
folder is in a public repository.
"""
import os
import sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "guide.html")
OUT = os.path.join(HERE, "Taiyabah-Admin-Portal-Guide.pdf")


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
        pg.pdf(path=OUT, format="A4", print_background=True,
               display_header_footer=True,
               header_template="<span></span>",
               footer_template=(
                   "<div style='width:100%;font-size:8px;color:#6E616A;"
                   "font-family:Arial;padding:0 16mm;display:flex;"
                   "justify-content:space-between'>"
                   "<span>Taiyabah Masjid &middot; Admin Portal Guide</span>"
                   "<span><span class='pageNumber'></span></span></div>"),
               margin={"top": "14mm", "bottom": "16mm",
                       "left": "0", "right": "0"})
        b.close()
    print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
