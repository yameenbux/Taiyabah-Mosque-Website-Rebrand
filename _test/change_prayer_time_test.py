"""The "Change one time" panel on the prayer-timetable screen.

The whole-year paste box has its own test. This is the other way the office
changes the times — one prayer, from a date — and the rule that matters is the
same one the paste box has: NOTHING IS APPLIED UNTIL IT HAS BEEN CHECKED, and
touching the form after a check disables the apply button again. The real guard
is in the database (change_prayer_time refuses anyone who is not a verified
admin); this proves the screen in front of it behaves.

The Supabase SDK is swapped for a stub, so nothing here signs in or writes. The
stub records every rpc() call, which is how we check the screen sends the
database exactly what the person typed — and, on a dry run, p_apply=false.

Run:  python3 _test/change_prayer_time_test.py
"""
from playwright.sync_api import sync_playwright
import functools
import http.server
import os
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

# A stub Supabase client: no session (so the page settles on sign-in), and an
# rpc() that records the call and answers with whatever the test pre-loaded.
FAKE_SB = """
window.supabase = {
  createClient: function () {
    return {
      auth: {
        getSession: function () { return Promise.resolve({ data: { session: null } }); },
        signInWithPassword: function () { return Promise.resolve({ data: {}, error: { message: 'stub' } }); },
        signOut: function () { return Promise.resolve({}); },
        mfa: {}
      },
      from: function () {
        return { select: function () { return { eq: function () {
          return { maybeSingle: function () { return Promise.resolve({ data: {} }); } };
        } }; } };
      },
      rpc: function (name, args) {
        window.__rpc = window.__rpc || [];
        window.__rpc.push({ name: name, args: args });
        if (name === 'prayer_years_list') return Promise.resolve({ data: [] });
        if (name === 'change_prayer_time') {
          return Promise.resolve({ data: args && args.p_apply ? window.__applyResp : window.__previewResp });
        }
        return Promise.resolve({ data: null });
      }
    };
  }
};
"""

fails = []
def check(ok, why):
    if not ok:
        fails.append(why)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/opt/pw-browsers/chromium")
    pg = b.new_page(viewport={"width": 1280, "height": 900})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    # swap the real SDK for the stub
    pg.route("**/admin/supabase.js", lambda route: route.fulfill(
        status=200, content_type="application/javascript", body=FAKE_SB))
    pg.goto(BASE + "times/", wait_until="load", timeout=45000)
    pg.wait_for_timeout(800)

    check(pg.evaluate("() => !!(window.__TIMETABLE_PARSER && window.__TIMETABLE_PARSER.wireQuick)"),
          "the quick-edit wiring is not exposed, so none of this can be tested")

    # the dry-run answer the stubbed database will give
    pg.evaluate("""() => {
      window.__previewResp = { apply:false, field:'asr_jamaah', new_time:'17:15',
        from:'2027-03-01', to:'2027-03-05', days:5, currently:['17:00'], live:true, years:[2027] };
      window.__applyResp = { apply:true, field:'asr_jamaah', new_time:'17:15',
        from:'2027-03-01', to:'2027-03-05', days:5, live:true };
      window.__rpc = [];
      window.confirm = function () { return true; };
      window.__TIMETABLE_PARSER.wireQuick();
      document.getElementById('ct-field').value = 'asr_jamaah';
      document.getElementById('ct-time').value  = '17:15';
      document.getElementById('ct-from').value  = '2027-03-01';
      document.getElementById('ct-to').value    = '2027-03-05';
    }""")

    check(pg.eval_on_selector("#ct-apply", "n => n.disabled"),
          "the apply button was enabled before anything had been checked")

    # CHECK — a dry run
    pg.eval_on_selector("#ct-check", "n => n.click()")
    pg.wait_for_timeout(300)

    last = pg.evaluate("() => window.__rpc[window.__rpc.length - 1]")
    check(last and last["name"] == "change_prayer_time",
          "Check did not call change_prayer_time (called %r)" % (last and last.get("name")))
    a = (last or {}).get("args", {})
    check(a.get("p_apply") is False, "the dry run did not send p_apply=false: %r" % a)
    check(a.get("p_field") == "asr_jamaah" and a.get("p_time") == "17:15"
          and a.get("p_from") == "2027-03-01" and a.get("p_to") == "2027-03-05",
          "the dry run sent the wrong fields: %r" % a)

    rpt = pg.eval_on_selector("#ct-report", "n => n.hidden ? '' : n.textContent")
    check("5 days" in rpt and "17:15" in rpt,
          "the preview did not say what would change: %r" % rpt)
    check(not pg.eval_on_selector("#ct-apply", "n => n.disabled"),
          "the apply button was still disabled after a clean check")

    # TOUCHING THE FORM AFTER A CHECK must disable apply again
    pg.evaluate("""() => {
      var n = document.getElementById('ct-time');
      n.value = '17:20';
      n.dispatchEvent(new Event('input', { bubbles: true }));
    }""")
    check(pg.eval_on_selector("#ct-apply", "n => n.disabled"),
          "editing the time after a check left the apply button enabled")

    # re-check, then APPLY
    pg.evaluate("() => { document.getElementById('ct-time').value = '17:15'; }")
    pg.eval_on_selector("#ct-check", "n => n.click()")
    pg.wait_for_timeout(300)
    pg.eval_on_selector("#ct-apply", "n => n.click()")
    pg.wait_for_timeout(300)

    # the apply call, then loadYears() runs after it — so look for it, not "last"
    applied = pg.evaluate(
        "() => window.__rpc.filter(c => c.name === 'change_prayer_time' && c.args && c.args.p_apply === true)")
    check(len(applied) == 1,
          "Apply did not call change_prayer_time with p_apply=true exactly once: %r" % applied)
    if applied:
        a2 = applied[0]["args"]
        check(a2.get("p_field") == "asr_jamaah" and a2.get("p_time") == "17:15",
              "the apply sent the wrong fields: %r" % a2)
    ok = pg.eval_on_selector("#ct-ok", "n => n.hidden ? '' : n.textContent")
    check("17:15" in ok, "the confirmation did not report the change: %r" % ok)

    check(not errs, "the page threw: %r" % errs)
    b.close()

httpd.shutdown()
if fails:
    print("FAIL — change_prayer_time")
    for f in fails:
        print("  •", f)
    sys.exit(1)
print("ok — change_prayer_time: check-before-apply, right rpc args, apply gated")
