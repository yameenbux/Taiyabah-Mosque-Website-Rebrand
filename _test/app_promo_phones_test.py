"""The app-promo phones' screenshots must never be lazy-loaded.

31 December 2026. Found live, on an actual iPhone: the two phones under
"Get the App" rendered as solid black, torn shapes, with the console
showing repeated "texImage2D: invalid image" warnings.

WHAT WENT WRONG

The WebGL script that builds these phones (search index_template.html for
startPhones3D) runs the moment the page's own script block executes, not
when #appPromoPhones scrolls into view — and immediately reads the two
screenshot <img>s' pixel data to build textures from them. Those <img>s
used to carry loading="lazy", which defers the browser's own fetch of an
image this far down the page until it nears the viewport — directly
contradicting the script's assumption that the image is already there to
read. On WebKit, reading an undecoded/not-yet-fetched image this way
apparently does not raise the way the existing retry logic (uploadChecked,
built for a narrower, genuine decode-vs-GPU-upload timing gap) expects, so
the same unusable result gets re-uploaded a few times and given up on.

Not reproducible here: this project's test suite only has Chromium
(executable_path="/opt/pw-browsers/chromium" everywhere, including this
file), not the WebKit engine real iPhones use, and deliberately delaying
the image response here — tried up to 8s — never reproduced the failure in
Chromium. Its createImageBitmap()/decode() handles a lazy, not-yet-fetched
image cleanly where WebKit's apparently does not. A dynamic test here would
therefore be a false guarantee: it would pass whether or not the real fix
(below) was in place, having never actually exercised the failing path.

WHAT THIS GUARDS, THEN

The one thing provably within reach from Chromium alone: that these two
specific <img>s never carry loading="lazy" again. That is the condition
that let the bug happen regardless of which engine mishandles it, so
keeping it off is the fix a static check can actually hold the line on.
Alongside it, a looser dynamic check that the phones still render cleanly
under an artificial delay — worth keeping for the unrelated, genuine race
uploadChecked's retry loop was always for, even though it cannot stand in
for the WebKit-specific path above.

Run:  python3 _test/app_promo_phones_test.py
"""
from playwright.sync_api import sync_playwright
import sys, os, re, socketserver, threading, functools, http.server, time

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


def check(cond, msg):
    if not cond:
        fails.append(msg)


# The static check. Read from the BUILT file, not the template: a stray
# {{PLACEHOLDER}} substitution or a second copy of this markup elsewhere
# should fail this exactly as a literal loading="lazy" would.
html = open("index.html", encoding="utf-8").read()
for shot_id in ("appShotBack", "appShotFront"):
    m = re.search(r'<img id="%s"[^>]*>' % shot_id, html)
    check(m is not None, "%s: <img> not found in index.html at all" % shot_id)
    if m:
        check('loading="lazy"' not in m.group(0),
              "%s carries loading=\"lazy\" again — see this file's own "
              "docstring for why that breaks the app-promo phones on "
              "WebKit: %s" % (shot_id, m.group(0)))

# The dynamic check: a looser sanity pass, not a stand-in for the above.
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/opt/pw-browsers/chromium")
    pg = b.new_page(viewport={"width": 420, "height": 900})

    def slow_screenshot(route):
        time.sleep(1.5)
        route.continue_()

    pg.route("**/img/app-shot-*.webp", slow_screenshot)

    warnings = []
    errs = []
    pg.on("console", lambda m: warnings.append(m.text) if m.type in ("warning", "error") else None)
    pg.on("pageerror", lambda e: errs.append(str(e)[:160]))

    pg.goto(BASE, wait_until="load")
    pg.get_by_text("Taiyabah Masjid, in your pocket.").scroll_into_view_if_needed()
    pg.wait_for_timeout(4000)

    has_webgl = pg.eval_on_selector(
        "#appPromoPhones", "el => el.classList.contains('has-webgl')")
    check(has_webgl,
          "#appPromoPhones never got .has-webgl — no WebGL frame painted "
          "within 4s of a 1.5s-delayed screenshot load")

    gl_warnings = [w for w in warnings if "texImage2D" in w
                   or "INVALID_VALUE" in w or "mipmap" in w.lower()]
    check(gl_warnings == [],
          "texture-upload warnings on a slow-network load: %s" % gl_warnings[:5])

    check(errs == [], "uncaught exceptions: %s" % errs)
    b.close()
httpd.shutdown()

print("\n" + ("ALL PASS — no loading=\"lazy\" on the app-promo screenshots, "
              "phones render clean under a 1.5s delay"
              if not fails
              else "FAILURES (%d):\n  " % len(fails) + "\n  ".join(fails)))
sys.exit(1 if fails else 0)
