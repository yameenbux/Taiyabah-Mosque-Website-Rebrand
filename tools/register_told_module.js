  /* =========================================================================
     TELL FAMILIES: THE REGISTER

     WHAT THIS SCREEN IS FOR. mark_register() (084) refuses every mark until
     every family with a child on the roll has been recorded as told the
     register is starting — the published privacy notice promises exactly
     that ("The register is now in use... The database will not accept a
     single mark until every family... has been recorded as having been
     told"), and this is the only place that record gets written.

     This is the screen the Register page's own lock sends the office to
     (register_module.js's "Go and tell them" button). Before this screen
     existed that button pointed at the privacy-notice telling instead —
     the wrong kind, recorded under 'privacy_notice' and never satisfying
     attendance_permitted()'s own check for 'attendance_notice' — so the
     register stayed locked no matter how many families the office told.

     SAME MECHANISM AS NOTICES TO PARENTS (082/notices_module.js), same
     table, a different `kind`: record_parents_told() and
     madrasah_parent_notice_list() were already generic over p_kind when
     this was built. Only the screen was missing.

     AND IT BLOCKS SOMETHING, DELIBERATELY. The register will not open for
     a family that has not been told — enforced in the database
     (attendance_permitted(), 084), not here, so it cannot be got round
     from another screen.
     ======================================================================= */
  var registerTold = (function () {

    var ROWS = [];
    var ROLES = [];
    var NEED = "";            // "", "untold", "told", "noemail"
    var PAGE = 1;
    var PER = 50;
    var PICKED = {};          // household id -> true
    var busy = false;
    var VERSION = "1.7";

    function el(id) { return document.getElementById(id); }
    function esc(s) {
      return String(s === null || s === undefined ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
    function show(id, on) { var n = el(id); if (n) n.hidden = !on; }
    function fail(msg) {
      var n = el("rt-error");
      if (!n) return;
      n.textContent = msg; n.hidden = false;
    }
    function clearFail() { show("rt-error", false); }

    function pickedIds() {
      var out = [], k;
      for (k in PICKED) { if (PICKED.hasOwnProperty(k) && PICKED[k]) out.push(k); }
      return out;
    }

    // --- the job -----------------------------------------------------------
    function counts() {
      var c = { all: ROWS.length, told: 0, untold: 0, noemail: 0, untold_noemail: 0 };
      for (var i = 0; i < ROWS.length; i++) {
        var r = ROWS[i];
        if (r.told_on) { c.told++; } else { c.untold++; }
        if (!r.has_email) {
          c.noemail++;
          if (!r.told_on) c.untold_noemail++;
        }
      }
      return c;
    }

    function drawJob() {
      var host = el("rt-job");
      if (!host) return;
      var c = counts();
      var done = (c.all > 0 && c.untold === 0);
      var pct = c.all ? Math.round((c.told / c.all) * 100) : 0;

      //  SAID AS A JOB, NOT AS A DASHBOARD. "0 of 330" with what it is
      //  blocking underneath, because a percentage on its own does not tell
      //  anybody what to do next.
      host.className = "rt-job" + (done ? " is-done" : "");
      host.innerHTML =
        "<h3>" + (done
          ? "Every family has been told the register is starting"
          : "Telling parents the register is starting") + "</h3>"
        + '<div class="rt-bar"><span style="width:' + pct + '%"></span></div>'
        + '<p class="rt-bignum"><b>' + esc(c.told) + "</b> of "
        + esc(c.all) + (c.all === 1 ? " family" : " families")
        + " told</p>"
        + (done
            ? '<p class="rt-sub">Recorded against the person who did it and '
              + "the date. The register is open — teachers can mark "
              + "attendance from this evening.</p>"
            : '<p class="rt-sub">The privacy notice promises every family '
              + "will be told before the first mark is made, not "
              + "afterwards. <strong>The register will not open for "
              + "anybody</strong> until every family here has been "
              + "recorded as told — the database refuses it, so it is "
              + "not a matter of remembering.</p>"
              + (c.untold_noemail
                  ? '<p class="rt-sub"><strong>' + esc(c.untold_noemail)
                    + "</strong> of those still to be told have no email "
                    + "address, so they need a letter or a word at the door. "
                    + "Both count, and both are recorded.</p>"
                  : ""));
    }

    function drawFigures() {
      var host = el("rt-figs");
      if (!host) return;
      var c = counts();
      function fig(key, n, label, sub, tone) {
        var on = NEED === key;
        return '<button type="button" class="rt-fig' + (tone ? " " + tone : "")
             + (on ? " is-on" : "") + '" data-need="' + esc(key) + '"'
             + (n ? "" : " disabled") + '><b>' + esc(n) + "</b><span>"
             + esc(label) + "</span>"
             + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</button>";
      }
      host.innerHTML =
          fig("", c.all, "Families", "with a child on the roll")
        + fig("untold", c.untold, "Still to tell",
              "register stays locked", c.untold ? "bad" : "")
        + fig("told", c.told, "Told", "date recorded", "")
        + fig("noemail", c.noemail, "No email address",
              "letter or in person", c.noemail ? "warn" : "");
    }

    // --- the list ----------------------------------------------------------
    function matches(r) {
      var q = (el("rt-q") ? el("rt-q").value : "").trim().toLowerCase();
      if (NEED === "untold"  && r.told_on) return false;
      if (NEED === "told"    && !r.told_on) return false;
      if (NEED === "noemail" && r.has_email) return false;
      if (!q) return true;
      return (r.family + " " + (r.reference || "")).toLowerCase().indexOf(q) !== -1;
    }

    function filtered() {
      var out = [];
      for (var i = 0; i < ROWS.length; i++) {
        if (matches(ROWS[i])) out.push(ROWS[i]);
      }
      return out;
    }
    function resetPage() { PAGE = 1; }

    function said(r) {
      if (!r.told_on) return '<span class="rt-no">Not yet</span>';
      var how = r.told_how === "letter" ? "by letter"
              : r.told_how === "email" ? "by email" : "in person";
      return '<span class="rt-yes">' + esc(r.told_on) + "</span>"
           + '<span class="rt-q">' + esc(how) + "</span>";
    }

    function drawRows() {
      var body = el("rt-rows");
      if (!body) return;
      var rows = filtered();
      var pages = Math.max(1, Math.ceil(rows.length / PER));
      if (PAGE > pages) PAGE = pages;
      if (PAGE < 1) PAGE = 1;
      var from = (PAGE - 1) * PER;
      var page = rows.slice(from, from + PER);
      var out = [];
      for (var i = 0; i < page.length; i++) {
        var r = page[i];
        out.push('<tr class="rt-row" data-id="' + esc(r.id) + '">'
          + '<td class="rt-pick"><input type="checkbox" class="rt-cb"'
          + ' data-id="' + esc(r.id) + '"' + (PICKED[r.id] ? " checked" : "")
          + ' aria-label="Choose ' + esc(r.family) + '"></td>'
          + '<td class="rt-ref" data-label="Reference">'
          + esc(r.reference || "—") + "</td>"
          + '<td class="rt-who" data-label="Family">' + esc(r.family) + "</td>"
          + '<td data-label="Children">' + esc(r.children) + "</td>"
          + '<td data-label="How we can reach them">'
          + (r.has_email ? "Email"
             : (r.has_phone ? '<span class="rt-warn-t">Telephone only</span>'
                            : '<span class="rt-bad">Nobody to ring</span>'))
          + "</td>"
          + '<td data-label="Told">' + said(r) + "</td></tr>");
      }
      body.innerHTML = out.join("");

      var empty = el("rt-empty");
      if (empty) {
        empty.hidden = rows.length > 0;
        empty.textContent = ROWS.length
          ? "No family matches that."
          : "There are no families on the register yet.";
      }
      var c = el("rt-count");
      if (c) {
        c.textContent = rows.length === 0 ? "no families"
          : rows.length <= PER
            ? rows.length + (rows.length === 1 ? " family" : " families")
            : "Showing " + (from + 1) + "–"
              + Math.min(from + PER, rows.length) + " of " + rows.length;
      }
      drawPager(pages);
      drawChosen();
      var all = el("rt-all");
      if (all) {
        var n = 0;
        for (var j = 0; j < page.length; j++) { if (PICKED[page[j].id]) n++; }
        all.checked = (page.length > 0 && n === page.length);
        all.indeterminate = (n > 0 && n < page.length);
      }
    }

    function drawPager(pages) {
      var hosts = document.querySelectorAll(".rt-pager");
      if (!hosts.length) return;
      var h = "", p, i;
      if (pages > 1) {
        h += '<div class="rt-pages">'
           + '<button type="button" class="rt-page" data-page="' + (PAGE - 1)
           + '"' + (PAGE === 1 ? " disabled" : "") + ">Back</button>";
        var shown = [];
        for (p = 1; p <= pages; p++) {
          if (p === 1 || p === pages || Math.abs(p - PAGE) <= 1) shown.push(p);
        }
        var last = 0;
        for (i = 0; i < shown.length; i++) {
          p = shown[i];
          if (last && p - last > 1) h += '<span class="rt-gap">…</span>';
          h += '<button type="button" class="rt-page'
             + (p === PAGE ? " is-on" : "") + '" data-page="' + p + '"'
             + (p === PAGE ? ' aria-current="page"' : "")
             + ' aria-label="Page ' + p + '">' + p + "</button>";
          last = p;
        }
        h += '<button type="button" class="rt-page" data-page="' + (PAGE + 1)
           + '"' + (PAGE === pages ? " disabled" : "") + ">Next</button></div>";
      }
      hosts[0].innerHTML = h;
      for (i = 1; i < hosts.length; i++) hosts[i].innerHTML = hosts[0].innerHTML;
    }

    /* -----------------------------------------------------------------------
       WHAT HAPPENS TO THE FAMILIES YOU HAVE CHOSEN.

       The bar only appears when something is chosen, and it says the number
       every time. "Record 47 families as told" is a sentence somebody can
       check before they press it; "Mark as told" is not, and this writes a
       row against their name for each one.
       --------------------------------------------------------------------- */
    function drawChosen() {
      var bar = el("rt-chosen");
      if (!bar) return;
      var ids = pickedIds();
      if (!ids.length) { bar.hidden = true; bar.innerHTML = ""; return; }
      var isAdmin = ROLES.indexOf("admin") !== -1;
      bar.hidden = false;
      var n = ids.length;
      var word = n === 1 ? "family" : "families";
      bar.innerHTML =
        '<span class="rt-chosen-n"><strong>' + esc(n) + "</strong> " + word
        + " chosen</span>"
        + '<div class="rt-chosen-acts">'
        + '<button type="button" class="btn btn-ghost" data-do="print">'
        + "Print " + esc(n) + " letter" + (n === 1 ? "" : "s") + "</button>"
        + (isAdmin
            ? '<button type="button" class="btn btn-gold" data-do="told">'
              + "Record " + esc(n) + " as told…</button>"
            : '<span class="rt-q">Recording that a family has been told is '
              + "an administrator’s job.</span>")
        + '<button type="button" class="rt-linkish" data-do="none">Clear</button>'
        + "</div>";
    }

    //  ASKED BEFORE IT IS DONE, and asked in a way that requires reading.
    //  A row per family is written against the name of whoever pressed this,
    //  and it is the thing the masjid would produce if the regulator asked.
    function askTold() {
      var box = el("rt-confirm");
      if (!box) return;
      var n = pickedIds().length;
      box.hidden = false;
      box.innerHTML =
        "<h4>Record " + esc(n) + (n === 1 ? " family" : " families")
        + " as told?</h4>"
        + '<p class="rt-sub">This writes the date against your name for each '
        + "one, and it is the evidence the masjid has told them. The register "
        + "opens for everybody only once every family on the roll has been "
        + "recorded here — not just the ones you pick now. "
        + "Only record families you have actually told.</p>"
        + '<div class="rt-how">'
        + '<button type="button" class="rt-ex-opt" data-told="letter">'
        + "<strong>By letter</strong><span>You printed the letters and they "
        + "have gone out with the children, or been posted.</span></button>"
        + '<button type="button" class="rt-ex-opt" data-told="in_person">'
        + "<strong>In person</strong><span>You handed them a printed copy or "
        + "told them at the door.</span></button>"
        + "</div>"
        //  'email' IS NOT OFFERED, because this screen cannot send one yet and
        //  offering it would invite somebody to record a send that never
        //  happened. The database accepts it for when the email goes in.
        + '<p class="rt-ex-note">Emailing parents from here is not built yet, '
        + "so there is no “by email” to choose. Recording one would "
        + "mean writing down something that did not happen.</p>"
        + '<button type="button" class="rt-linkish" data-told="cancel">'
        + "Cancel</button>";
    }

    function doTold(how) {
      var ids = pickedIds();
      if (!ids.length || busy) return;
      busy = true; clearFail();
      sb.rpc("record_parents_told",
             { p_households: ids, p_how: how, p_version: VERSION,
               p_kind: "attendance_notice" })
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          var d = res.data || {};
          PICKED = {};
          show("rt-confirm", false);
          var ok = el("rt-ok");
          if (ok) {
            ok.hidden = false;
            ok.textContent = (d.recorded || 0)
              + ((d.recorded === 1) ? " family is" : " families are")
              + " recorded as told, dated today, against your name."
              + (d.skipped ? " " + d.skipped + " was not on the register and "
                             + "was left alone." : "");
          }
          return load();
        })["catch"](function (e) {
          fail("That could not be recorded. " + (e && e.message ? e.message : ""));
        })["finally"](function () { busy = false; });
    }

    /* -----------------------------------------------------------------------
       THE LETTERS.

       One per family, each on its own page, addressed to the family by name.
       Printed from the browser so the office needs no mail merge and no Word
       document that drifts from the notice.
       --------------------------------------------------------------------- */
    function printLetters() {
      var ids = pickedIds();
      if (!ids.length) return;
      var host = el("rt-print");
      if (!host) return;
      var by = {}, i;
      for (i = 0; i < ROWS.length; i++) by[ROWS[i].id] = ROWS[i];

      var when = new Date();
      var MM = ["January","February","March","April","May","June","July",
                "August","September","October","November","December"];
      var dated = when.getDate() + " " + MM[when.getMonth()] + " "
                + when.getFullYear();

      var out = [];
      for (i = 0; i < ids.length; i++) {
        var r = by[ids[i]];
        if (!r) continue;
        out.push('<section class="lt">'
          + '<div class="lt-head"><img class="lt-logo" src="../../img/masjid-logo.png" alt="">'
          + "<div><h1>Taiyabah Masjid</h1><p>Madrasah</p></div>"
          + '<div class="lt-from"><p>Bolton Central Islamic Society</p>'
          + "<p>Registered charity 1041569</p><p>01204 535 997</p></div></div>"
          + '<p class="lt-to">' + esc(r.family) + "</p>"
          + '<p class="lt-date">' + esc(dated) + "</p>"
          + '<p class="lt-re"><strong>The madrasah has started keeping a '
          + "register</strong></p>"
          + '<div class="lt-body">'
          + "<p>Assalamu alaikum,</p>"
          + "<p>We are writing to tell you that the madrasah has started "
          + "keeping an attendance register, and that teachers now have "
          + "their own logins to mark it. We said in our privacy notice "
          + "that we would tell you before the first register mark was "
          + "made and before any teacher had an account, rather than "
          + "afterwards — this is us doing both.</p>"
          + "<p>Each evening, your child's attendance is recorded as "
          + "present, late, or away — with a reason, if you have given us "
          + "one. A teacher sees only the classes they teach: not another "
          + "class, not your address, not the fees.</p>"
          + "<p>You can read the full privacy notice at "
          + "<strong>taiyabahmasjid.com/madrasah-privacy</strong>. If you "
          + "would rather have it on paper, ask at the office and we will "
          + "give you a printed copy.</p>"
          + "<p>If anything in it concerns you, please come and speak to "
          + "us. We would rather hear from you than not.</p>"
          + "<p>Jazakumullahu khairan,</p>"
          + "<p>Taiyabah Masjid Madrasah</p>"
          + "</div></section>");
      }
      host.innerHTML = out.join("");

      //  MOVED OUT TO body BEFORE PRINTING, and restored in finally.
      //  admin/shell.css carries `body.has-ashell .shell{display:block
      //  !important}` and when two !important declarations collide,
      //  SPECIFICITY decides - (0,2,0) beats `body > *` at (0,0,1). The rail
      //  wins from inside the shell, so the sheet has to leave it.
      var back = host.parentNode;
      document.body.appendChild(host);
      document.body.className += " printing-letters";
      try { window.print(); }
      finally {
        document.body.className =
          document.body.className.replace(/\s*printing-letters/, "");
        if (back) back.appendChild(host);
      }
    }

    // --- loading -----------------------------------------------------------
    function load() {
      return sb.rpc("madrasah_parent_notice_list",
                    { p_kind: "attendance_notice" }).then(function (res) {
        if (res.error) throw new Error(res.error.message);
        var d = res.data || {};
        if (d.allowed === false) {
          ROWS = [];
          fail("This area is for madrasah staff.");
          return;
        }
        ROWS = d.rows || [];
        drawJob(); drawFigures(); drawRows();
      })["catch"](function (e) {
        fail("The families would not load. " + (e && e.message ? e.message : ""));
      });
    }

    function wire() {
      var q = el("rt-q");
      if (q) q.addEventListener("input", function () { resetPage(); drawRows(); });

      var figs = el("rt-figs");
      if (figs) figs.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("[data-need]") : null;
        if (!b) return;
        NEED = (NEED === b.getAttribute("data-need"))
          ? "" : b.getAttribute("data-need");
        resetPage(); drawFigures(); drawRows();
      });

      var pagers = document.querySelectorAll(".rt-pager");
      for (var pi = 0; pi < pagers.length; pi++) {
        pagers[pi].addEventListener("click", function (e) {
          var pb = e.target.closest ? e.target.closest(".rt-page") : null;
          if (pb && !pb.disabled) {
            PAGE = parseInt(pb.getAttribute("data-page"), 10) || 1;
            drawRows();
            var top = el("rt-roll");
            if (top && top.scrollIntoView) top.scrollIntoView(true);
          }
        });
      }

      var body = el("rt-rows");
      if (body) body.addEventListener("change", function (e) {
        var cb = e.target;
        if (!cb || !cb.classList || !cb.classList.contains("rt-cb")) return;
        var id = cb.getAttribute("data-id");
        if (cb.checked) { PICKED[id] = true; } else { delete PICKED[id]; }
        drawChosen();
        var all = el("rt-all");
        if (all) {
          var page = filtered().slice((PAGE - 1) * PER, PAGE * PER), n = 0;
          for (var i = 0; i < page.length; i++) { if (PICKED[page[i].id]) n++; }
          all.checked = (page.length > 0 && n === page.length);
          all.indeterminate = (n > 0 && n < page.length);
        }
      });

      //  "CHOOSE ALL" MEANS ALL ON THIS PAGE, and the label says so.
      //  A tick box that silently chooses 330 families when fifty are on
      //  screen is how somebody records three hundred people as told by
      //  accident.
      var all = el("rt-all");
      if (all) all.addEventListener("change", function () {
        var page = filtered().slice((PAGE - 1) * PER, PAGE * PER);
        for (var i = 0; i < page.length; i++) {
          if (all.checked) { PICKED[page[i].id] = true; }
          else { delete PICKED[page[i].id]; }
        }
        drawRows();
      });

      var everyone = el("rt-everyone");
      if (everyone) everyone.addEventListener("click", function () {
        var rows = filtered();
        for (var i = 0; i < rows.length; i++) PICKED[rows[i].id] = true;
        drawRows();
      });

      var bar = el("rt-chosen");
      if (bar) bar.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("[data-do]") : null;
        if (!b) return;
        var what = b.getAttribute("data-do");
        if (what === "none")       { PICKED = {}; show("rt-confirm", false); drawRows(); }
        else if (what === "print") { printLetters(); }
        else if (what === "told")  { askTold(); }
      });

      var conf = el("rt-confirm");
      if (conf) conf.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("[data-told]") : null;
        if (!b) return;
        var how = b.getAttribute("data-told");
        if (how === "cancel") { show("rt-confirm", false); return; }
        doTold(how);
      });
    }

    function mount(identity) {
      var roles = (identity && identity.roles) || [];
      if (roles.indexOf("admin") === -1 && roles.indexOf("madrasah") === -1) {
        var na = el("app-noaccess");
        if (na) {
          na.textContent = "This area is for madrasah staff. If you should be "
            + "able to see this, ask the office to add you.";
          na.hidden = false;
        }
        return;
      }
      ROLES = roles;
      if (window.innerWidth && window.innerWidth < 720) PER = 25;
      show("rt-panel", true);
      wire();
      return load();
    }

    return { mount: mount };
  })();
