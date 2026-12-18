"""Screenshot hook for the Admin Portal Guide. NOT a test.

Put this directory on PYTHONPATH and run any _test/*_test.py suite: every
page the suite closes or navigates away from is saved as a PNG into
$SHOT_OUT. The pictures therefore show only the suites' own invented
fixtures - never the live site. See ../README.md.
"""
import os, re, hashlib
OUT = os.environ.get("SHOT_OUT")
if OUT:
    try:
        from playwright.sync_api._generated import Page, Browser, BrowserContext
        _seen = {}
        _hashes = set()
        def snap(pg):
            try:
                url = pg.url
                if not (url.startswith("http://127.0.0.1") or url.startswith("http://localhost")):
                    return
                path = re.sub(r"^https?://[^/]+/", "", url).split("?")[0]
                slug = re.sub(r"[^a-zA-Z0-9]+", "_", path).strip("_") or "root"
                w = (pg.viewport_size or {}).get("width", 0)
                slug += "__w%d" % w
                n = _seen.get(slug, 0)
                if n >= 10:
                    return
                red = os.environ.get("SHOT_REDACT")
                if red:
                    #  SHOT_REDACT="pattern=>replacement;;pattern=>replacement". Some
                    #  fixtures carry a real person's name, email and initials; they are
                    #  replaced before the picture is taken. Passed in at run time and
                    #  never written in this file. Look at every picture afterwards.
                    pairs = [x.split("=>", 1) for x in red.split(";;") if "=>" in x]
                    pg.evaluate("""(pairs) => {
                      function fix(v) { pairs.forEach(function (p) { v = v.replace(new RegExp(p[0], 'ig'), p[1]); }); return v; }
                      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), t;
                      while ((t = w.nextNode())) { var v = fix(t.nodeValue); if (v !== t.nodeValue) t.nodeValue = v; }
                      document.querySelectorAll('input,textarea').forEach(function (i) { i.value = fix(i.value); });
                      document.querySelectorAll('[title]').forEach(function (e) { e.title = fix(e.title); }); }""", pairs)
                data = pg.screenshot(full_page=True, timeout=5000)
                h = hashlib.md5(data).hexdigest()[:8]
                if h in _hashes:
                    return
                _hashes.add(h)
                _seen[slug] = n + 1
                with open(os.path.join(OUT, "%s__%s__%02d.png" % (os.environ.get("SHOT_TEST","t"), slug, n)), "wb") as f:
                    f.write(data)
            except Exception:
                pass
        _pc = Page.close
        def _close(self, *a, **k):
            snap(self); return _pc(self, *a, **k)
        Page.close = _close
        _pg = Page.goto
        def _goto(self, *a, **k):
            snap(self); return _pg(self, *a, **k)
        Page.goto = _goto
        _pr = Page.reload
        def _reload(self, *a, **k):
            snap(self); return _pr(self, *a, **k)
        Page.reload = _reload
        _cc = BrowserContext.close
        def _cclose(self, *a, **k):
            for p in list(self.pages): snap(p)
            return _cc(self, *a, **k)
        BrowserContext.close = _cclose
        _bc = Browser.close
        def _bclose(self, *a, **k):
            for c in list(self.contexts):
                for p in list(c.pages): snap(p)
            return _bc(self, *a, **k)
        Browser.close = _bclose

        #  SHOT_SCALE=2 takes every picture at twice the pixel density, so it
        #  prints sharp. Layout is unchanged: a CSS pixel is still a CSS pixel,
        #  only the screenshot has more dots in it.
        scale = os.environ.get("SHOT_SCALE")
        if scale:
            _np = Browser.new_page
            def _new_page(self, *a, **k):
                k.setdefault("device_scale_factor", float(scale)); return _np(self, *a, **k)
            Browser.new_page = _new_page
            _nc = Browser.new_context
            def _new_context(self, *a, **k):
                k.setdefault("device_scale_factor", float(scale)); return _nc(self, *a, **k)
            Browser.new_context = _new_context
    except Exception:
        pass
