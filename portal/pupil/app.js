/* ===========================================================================
   APPLICATIONS — what parents have sent through the form on the website.

   Taiyabah Masjid · Bolton Central Islamic Society · Charity 1041569
   25 September 2026

   THE FORM HAS BEEN LIVE AND NOBODY COULD OPEN WHAT IT WROTE.

   008 built the whole admissions pipeline and stopped one function short of
   being usable: a parent could apply, the office was emailed that something
   had arrived, and the row was purged on schedule three years later. Between
   those two events there was no way for any human being to read it. The
   Applications row in the rail said SOON, and the tables were sealed.

   db/076 is the missing half and this is the screen on top of it.

   THE SIGN-IN, TWO-STEP AND RAIL BELOW THIS PANEL ARE NOT WRITTEN HERE.

   They are lifted verbatim from portal/classes/app.js by
   tools/build_admissions_screen.py — the same shell, the same enrolment flow,
   the same fallbacks. Eleven screens sharing one implementation is why the
   drawer, the escape key and the focus handling behave identically on all of
   them; a twelfth hand-typed copy would be a twelfth chance to get one wrong.
   Only the panel in the middle belongs to this screen.
   =========================================================================== */
(function () {
  "use strict";

  var cfg = window.TAIYABAH_CONFIG || {};
  var el  = function (id) { return document.getElementById(id); };

  // --- view switching -------------------------------------------------------
  var VIEWS = ["view-loading", "view-signin", "view-mfa", "view-enrol", "view-app"];
  function show(view) {
    VIEWS.forEach(function (v) {
      var node = el(v);
      if (node) node.hidden = v !== view;
    });
  }

  function setError(id, message) {
    var box = el(id);
    if (!box) return;
    if (!message) { box.hidden = true; box.textContent = ""; return; }
    box.textContent = message;
    box.hidden = false;
  }

  function busy(button, isBusy, idleLabel) {
    if (!button) return;
    button.disabled = isBusy;
    button.textContent = isBusy ? "Please wait…" : idleLabel;
  }

  // --- config guard ---------------------------------------------------------
  if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.indexOf("PASTE_") === 0) {
    show("view-signin");
    setError("signin-error",
      "This area isn't connected yet — config.js still has placeholder values in it.");
    var f = el("signin-form");
    if (f) Array.prototype.forEach.call(f.elements, function (i) { i.disabled = true; });
    return;
  }

  // The Supabase dashboard shows the project URL with /rest/v1/ on the end.
  // Pasting it verbatim has broken this twice, so normalise to the bare origin.
  var apiUrl = String(cfg.SUPABASE_URL || "")
                 .trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");

  var sb = window.supabase.createClient(apiUrl, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  function loadIdentity() {
    return sb.auth.getUser().then(function (res) {
      var user = res.data && res.data.user;
      if (!user) throw new Error("No active session.");
      return Promise.all([
        sb.from("profiles").select("full_name, email, must_change_password")
          .eq("id", user.id).maybeSingle(),
        sb.from("user_roles").select("role").eq("user_id", user.id)
      ]).then(function (out) {
        var errs = [];
        if (out[0].error) errs.push("profiles — " + out[0].error.message);
        if (out[1].error) errs.push("user_roles — " + out[1].error.message);
        return {
          user: user,
          profile: out[0].data || {},
          roles: (out[1].data || []).map(function (r) { return r.role; }),
          //  SET WHEN SOMEBODY ELSE CHOSE THIS ACCOUNT'S PASSWORD.
          //  Teacher logins are created with an initial password handed over
          //  on paper, which means it exists in a drawer and in whatever
          //  printed it. mustChange gates every screen until they have
          //  chosen their own - see mustChangeGate() and db/093.
          mustChange: !!(out[0].data && out[0].data.must_change_password),
          errors: errs
        };
      });
    });
  }


  /*  THE PASSWORD GATE.

      Deliberately plain and deliberately final: one field, one rule, and no
      way past it. There is no "remind me later", because later is the same
      drawer with the same slip in it.

      NO EMAIL RESET EXISTS for these accounts - not one member of staff has
      an email address, which is why the initial password was on paper in the
      first place - so the screen says who to ask rather than offering a link
      that goes nowhere.                                                     */
  /*  THE PASSWORD GATE IS AN OVERLAY, AND IT CARRIES ITS OWN STYLES.
   *
   *  The first version of this appended a styled <section> into the page and
   *  set `hidden` on everything else. On the generated screens that looked
   *  right, and on the one page a teacher actually lands on after signing in
   *  - portal/index.html - it produced a mess: the card spread the full width
   *  of the window with its left third underneath the rail, the portal drew
   *  itself underneath, and the rail sat there offering Admin Centre.
   *
   *  Three separate reasons, all the same shape:
   *
   *    1. .pw-gate's layout rules live in admin/screen.css. The portal landing
   *       page loads fonts.css and shell.css only, so the card had no width,
   *       no padding and no max-width.
   *    2. Hiding things with the `hidden` attribute depends on
   *       [hidden]{display:none !important}, which is declared in each
   *       SCREEN stylesheet. The landing page loads none of them.
   *    3. It hid .bk, .ashell and .ashell-bar. It never hid the rail on a
   *       page whose rail is .shell, and it never stopped a request already
   *       in flight from un-hiding a panel when it came back.
   *
   *  So this version assumes nothing about the page it is on. It injects the
   *  handful of rules it needs, and it covers the viewport rather than asking
   *  the rest of the document to please get out of the way. A gate that works
   *  only where the right stylesheet happens to be loaded is not a gate.
   */
  function mustChangeGate(identity) {
    //  OWN STYLES, INJECTED ONCE. Everything the overlay needs, so that it
    //  does not matter which stylesheets this particular page loaded.
    if (!document.getElementById("pw-gate-css")) {
      var st = document.createElement("style");
      st.id = "pw-gate-css";
      st.textContent =
        "#pw-shade{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483000;"
        + "background:#f7f3ec;overflow:auto;-webkit-overflow-scrolling:touch;"
        + "display:block;padding:24px 16px 64px;}"
        + "#pw-shade *{box-sizing:border-box;}"
        + "#pw-gate{max-width:520px;margin:6vh auto 0;background:#fffdf8;"
        + "border:1px solid #e7ddcc;border-radius:14px;padding:28px 30px;"
        + "box-shadow:0 10px 30px rgba(60,35,20,.10);"
        + "font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;"
        + "color:#2b2118;}"
        + "#pw-gate h2{margin:0 0 10px;font-size:1.5rem;line-height:1.25;"
        + "font-family:Georgia,'Times New Roman',serif;color:#5b1226;}"
        + "#pw-gate p{margin:0 0 16px;line-height:1.6;font-size:1rem;}"
        + "#pw-gate .pw-fld{display:block;margin:0 0 14px;}"
        + "#pw-gate .pw-fld span{display:block;margin-bottom:6px;font-size:.9rem;"
        + "font-weight:600;letter-spacing:.01em;}"
        + "#pw-gate .pw-fld input{display:block;width:100%;padding:11px 12px;"
        + "font-size:1rem;border:1px solid #cdbfa8;border-radius:8px;"
        + "background:#fff;color:inherit;}"
        + "#pw-gate .pw-fld input:focus{outline:3px solid #b9903f;outline-offset:1px;}"
        + "#pw-gate .pw-hint{font-size:.9rem;color:#6d6155;}"
        + "#pw-gate .pw-err{margin:0 0 14px;padding:10px 12px;border-radius:8px;"
        + "background:#fdecec;border:1px solid #e4b4b4;color:#8a1c1c;font-size:.95rem;}"
        + "#pw-gate button{display:block;width:100%;margin:4px 0 16px;padding:13px 16px;"
        + "font-size:1.02rem;font-weight:700;cursor:pointer;border:0;border-radius:9px;"
        + "background:#c8a34a;color:#2b2118;font-family:inherit;}"
        + "#pw-gate button:disabled{opacity:.6;cursor:default;}"
        //  Declared here too, because the page underneath may not declare it.
        + "#pw-shade [hidden]{display:none !important;}";
      document.head.appendChild(st);
    }

    var who = (identity.profile && identity.profile.full_name) || "";
    /*  ITS OWN ESCAPE, AND THE REASON IT NEEDS ONE.
        This overlay is deliberately self-contained — its own styles, its own
        markup, nothing borrowed from the page it lands on — because it has to
        work on whichever screen a person happens to open first. The greeting
        was the one line that broke that rule: it called the module's esc(),
        which is a LOCAL of another function in every one of these files, so
        it threw "esc is not defined" the moment it tried to greet anybody by
        name. Every teacher login carries a name, and every one of them is
        created with must_change_password set, so this was the first thing
        all 39 would have met. The second time this project has had a fault
        that made every teacher login unusable; the first was four NULL
        columns in auth.users (db/094). Found 29 September by the parent
        portal's own test suite, which met it because a parent meets this
        screen before any other. */
    function pwEsc(v) {
      return String(v == null ? "" : v)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    var shade = document.createElement("div");
    shade.id = "pw-shade";
    shade.setAttribute("role", "dialog");
    shade.setAttribute("aria-modal", "true");
    shade.setAttribute("aria-labelledby", "pw-gate-h");
    shade.innerHTML =
      '<section id="pw-gate">'
      + '<h2 id="pw-gate-h">Choose your own password</h2>'
      + "<p>Assalamu alaikum" + (who ? ", " + pwEsc(who) : "")
      + ". The password you were given was written on a slip of paper, so it "
      + "is not private. Choose one only you know before going any further.</p>"
      + '<div class="pw-err" id="pw-err" hidden></div>'
      //  THE CURRENT PASSWORD, ASKED FOR ON PURPOSE.
      //
      //  Supabase is set to require it, and that setting is worth keeping.
      //  These screens get opened on a shared machine in the masjid office.
      //  Without it, anybody who finds a session somebody left signed in can
      //  change the password and own the account outright; with it they
      //  cannot, because the slip is in the teacher's pocket.
      //
      //  It is the password they typed a moment ago, so this is one line of
      //  friction, once, ever. Asking is also more robust than carrying what
      //  they typed on the sign-in screen: this gate has to work on a page
      //  opened fresh days later with the session still valid.
      + '<label class="pw-fld"><span>The password from your slip</span>'
      + '<input type="password" id="pw-now" autocomplete="current-password"></label>'
      + '<label class="pw-fld"><span>Your new password</span>'
      + '<input type="password" id="pw-one" autocomplete="new-password"></label>'
      + '<label class="pw-fld"><span>Type it again</span>'
      + '<input type="password" id="pw-two" autocomplete="new-password"></label>'
      + '<p class="pw-hint">At least ten characters. Something you can '
      + "remember and nobody could guess &mdash; three unrelated words is "
      + "better than one word with numbers after it.</p>"
      + '<button type="button" id="pw-go">Save it and carry on</button>'
      + '<p class="pw-hint">There is no email reset on a madrasah login, '
      + "because the madrasah does not hold your email address. If you forget "
      + "this one, the office has to set you a new one.</p>"
      + "</section>";

    //  LAST CHILD OF BODY, so it paints above anything that mounts later -
    //  the rail mounts itself into the document and would otherwise arrive
    //  after us.
    document.body.appendChild(shade);

    //  Belt and braces, not the mechanism. The overlay is what stops the page
    //  being READ; this stops it being TABBED INTO behind the overlay, which
    //  a sighted person never notices and a keyboard or screen-reader user
    //  hits immediately.
    //
    //  EVERY SIBLING, not a list of class names. The first version named
    //  ".bk, .ashell, .ashell-bar" and missed .md-lead and .tc-classes on the
    //  one page this actually runs on, because a list of selectors is a guess
    //  about a page you are not looking at. "Everything except me" needs no
    //  such guess and cannot go stale when a screen adds a container.
    var sib = document.body.children;
    for (var i = sib.length - 1; i >= 0; i--) {
      var n = sib[i];
      if (n === shade || n.tagName === "SCRIPT" || n.tagName === "STYLE") continue;
      n.setAttribute("hidden", "hidden");
      n.setAttribute("aria-hidden", "true");
      //  setProperty WITH "important", not style.display = "none".
      //  admin/shell.css carries  body.has-ashell .shell{display:block
      //  !important}  and an inline declaration without !important loses to
      //  an !important one in a stylesheet. The rail stayed on screen behind
      //  the gate until this line said important too. Same collision this
      //  project hit with the print stylesheets.
      n.style.setProperty("display", "none", "important");
    }
    //  And stop the document scrolling underneath on a phone.
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    var one = document.getElementById("pw-now");
    if (one && one.focus) { try { one.focus(); } catch (e) {} }

    function fail(m) {
      var e = document.getElementById("pw-err");
      if (e) { e.textContent = m; e.removeAttribute("hidden"); }
    }

    document.getElementById("pw-go").addEventListener("click", function () {
      var now = document.getElementById("pw-now").value;
      var a = document.getElementById("pw-one").value;
      var b = document.getElementById("pw-two").value;
      if (!now) { fail("Put in the password from your slip first."); return; }
      if (a.length < 10) { fail("That is too short. Ten characters or more."); return; }
      if (a !== b) { fail("The two do not match."); return; }
      if (a === now) { fail("That is the same password. Choose a different one."); return; }
      var go = document.getElementById("pw-go");
      go.disabled = true; go.textContent = "Saving…";
      //  current_password, IN SNAKE CASE, AND THE CASE IS THE WHOLE POINT.
      //
      //  The API is Go, and its struct field is
      //      CurrentPassword *string `json:"current_password,omitempty"`
      //  so current_password is the only spelling it reads.
      //
      //  One Supabase docs page shows updateUser({ currentPassword }) in
      //  JavaScript, and a newer client maps that to the snake_case field
      //  before sending. THE VENDORED CLIENT DOES NO SUCH MAPPING - its
      //  updateUser builds the body as Object.assign({}, attributes) with no
      //  whitelist and no transform. So camelCase went out as camelCase, the
      //  server saw no current_password at all, and said so.
      //
      //  Sending the snake_case name works either way: a client that maps
      //  camelCase still passes an unrecognised key straight through, and Go
      //  ignores JSON fields it does not know.
      sb.auth.updateUser({ password: a, current_password: now }).then(function (res) {
        if (res.error) throw new Error(res.error.message);
        return sb.rpc("clear_must_change_password");
      }).then(function () {
        //  Straight back in, rather than asking them to sign in again with
        //  the password they have just this second chosen.
        document.documentElement.style.overflow = "";
        document.body.style.overflow = "";
        window.location.reload();
      })["catch"](function (e) {
        go.disabled = false; go.textContent = "Save it and carry on";
        var m = (e && e.message) ? e.message : "";
        //  SAY THE USEFUL THING. The API's own wording for a wrong current
        //  password is about fields and parameters, which tells a teacher
        //  nothing about what to do next.
        //  DO NOT CLAIM TO KNOW WHICH. The API returns the SAME words when
        //  the current password is missing as when it is wrong, so "that is
        //  not the password on your slip" was a guess dressed as a fact - and
        //  it was the wrong guess: the password was right and the field name
        //  was not. Say what to check, not what went wrong.
        if (/current password|invalid.*credential|not correct/i.test(m)) {
          fail("That was not accepted. Check the password from your slip is "
               + "exactly as printed, capital letters and dashes included. If "
               + "it still will not take it, the office can set you a new one.");
        } else if (/weak|pwned|compromis|breach/i.test(m)) {
          fail("That password has appeared in a known data breach. Please "
               + "choose a different one.");
        } else {
          fail("That could not be saved. " + m);
        }
      });
    });
  }


  /* =========================================================================
     ONE PUPIL

     A PAGE, NOT A PANEL. The roll used to open a child in a drawer below the
     list. The masjid asked for the thing their old system does: clicking a
     child opens that child's page. So this is a real screen at
     portal/pupil/?id=<uuid> — the back button works, a refresh keeps you on
     the child, and two members of staff who are both signed in can pass the
     address between them.

     THE URL IS NOT THE ACCESS CONTROL. The id in the query string is an
     opaque UUID, but that is not why this is safe. madrasah_pupil_one() is:
     it requires verified_madrasah(), it requires two-step, and it writes an
     audit row. Paste the address without a session and you get the sign-in
     panel and nothing else. Worth saying plainly, because the temptation
     with a deep link is to treat a hard-to-guess id as the protection.

     THE PAGE TITLE CARRIES NO NAME. Browser history on a shared office
     computer is a real and cheap leak, and a list of visited pages reading
     "Aaliyah Patel — Pupil" is a list of who was looked at. The name is in
     the <h1>, which history does not keep.

     ONE AUDIT ROW PER PUPIL OPENED, written on load — not one per tab. The
     auditable act is opening the child; the tabs are a way of arranging what
     was already fetched. madrasah_pupil_one() is deliberately NOT `stable`,
     because the planner may elide a stable call and take the audit row with
     it.

     THE MEDICAL BOX IS NOT BEHIND A TAB. An allergy and a medical note are
     safety information, and a teacher needs them the moment the page opens,
     not two clicks in. They sit above the tabs and stay there whichever tab
     is chosen. The old system puts Medical in a red box near the top and it
     is right to.
     ======================================================================= */
  var pupil = (function () {

    var P = null;             // the pupil, as loaded
    var TAB = "details";      // which tab is showing
    var EDIT = false;         // is the amend form open
    var busy = false;

    function el(id) { return document.getElementById(id); }
    function esc(s) {
      return String(s === null || s === undefined ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
    function show(id, on) { var n = el(id); if (n) n.hidden = !on; }
    function fail(msg) {
      var n = el("pp-error");
      if (!n) return;
      n.textContent = msg;
      n.hidden = false;
    }

    //  A date the office would write, not an ISO one.
    function longDate(iso) {
      if (!iso) return "";
      var d = new Date(String(iso) + "T00:00:00");
      if (isNaN(d)) return String(iso);
      var M = ["January","February","March","April","May","June","July",
               "August","September","October","November","December"];
      return d.getDate() + " " + M[d.getMonth()] + " " + d.getFullYear();
    }
    function years(iso) {
      if (!iso) return null;
      var d = new Date(String(iso) + "T00:00:00");
      if (isNaN(d)) return null;
      var t = new Date(), a = t.getFullYear() - d.getFullYear();
      var m = t.getMonth() - d.getMonth();
      if (m < 0 || (m === 0 && t.getDate() < d.getDate())) a--;
      return a;
    }

    //  WHICH CHILD. Read once, and never trusted as anything but a string
    //  handed straight to the function that checks it.
    function wantedId() {
      var q = String(window.location.search || "");
      var m = q.match(/[?&]id=([^&]+)/);
      return m ? decodeURIComponent(m[1]) : "";
    }

    function row(label, value, quiet) {
      if (value === null || value === undefined || value === "") {
        if (!quiet) return "";
        value = "not recorded";
      }
      return "<dt>" + esc(label) + "</dt><dd>" + esc(value) + "</dd>";
    }

    // --- the tabs -----------------------------------------------------------
    var TABS = [
      ["details",  "Details"],
      ["family",   "Contacts &amp; family"],
      ["classes",  "Classes"],
      ["fees",     "Fees"],
      ["notes",    "Notes"]
    ];

    function drawTabs() {
      var host = el("pp-tabs");
      if (!host) return;
      var h = "";
      for (var i = 0; i < TABS.length; i++) {
        var on = TAB === TABS[i][0];
        h += '<button type="button" class="pp-tab' + (on ? " is-on" : "") + '"'
           + ' role="tab" aria-selected="' + (on ? "true" : "false") + '"'
           + ' data-tab="' + TABS[i][0] + '">' + TABS[i][1] + "</button>";
      }
      host.innerHTML = h;
    }

    function tabDetails(p) {
      var a = p.age !== null && p.age !== undefined ? p.age : years(p.date_of_birth);
      return "<dl class=\"pp-grid\">"
        + row("Reference", p.legacy_ref, true)
        + row("Date of birth", longDate(p.date_of_birth), true)
        + row("Age", a === null ? "" : a + " years old", true)
        + row("Boy or girl", p.gender === "male" ? "Boy"
              : p.gender === "female" ? "Girl" : "", true)
        + row("School", p.school)
        + row("School year", p.school_year)
        + row("Previous madrasah", p.prev_madrasah)
        + row("Address", [p.address, p.postcode].filter(Boolean).join(", "))
        + row("Email address", p.email)
        + row("Joined", longDate(p.joined_on))
        + row("Left", longDate(p.left_on))
        + row("Walks home alone", p.walk_home_consent === true ? "Yes, consented"
              : p.walk_home_consent === false ? "No" : "")
        + "</dl>";
    }

    function tabFamily(p) {
      var hh = p.household;
      if (!hh) {
        return '<p class="pp-warn">This child is in no family, so there is '
             + "nobody recorded to ring. If something happened this afternoon "
             + "there is no one to call.</p>";
      }
      var g = hh.guardians && hh.guardians.length
        ? hh.guardians.map(function (x) {
            return '<div class="pp-guardian"><strong>' + esc(x.name) + "</strong>"
              + (x.is_primary ? ' <span class="pp-pill">first call</span>' : "")
              + '<div class="pp-q">'
              + (x.phone ? '<a href="tel:' + esc(x.phone) + '">' + esc(x.phone) + "</a>" : "")
              + (x.phone && x.email ? " · " : "")
              + (x.email ? '<a href="mailto:' + esc(x.email) + '">' + esc(x.email) + "</a>" : "")
              + (!x.phone && !x.email ? "no telephone and no email address" : "")
              + "</div></div>";
          }).join("")
        : '<p class="pp-warn">Nobody is recorded for this child. If something '
          + "happened this afternoon there is no one to ring.</p>";

      var sibs = hh.siblings && hh.siblings.length
        ? hh.siblings.map(function (s) {
            //  A LINK, NOT A BUTTON. A brother or sister is another page, and
            //  a middle-click or a long press should open it in a tab like
            //  any other link on the internet.
            return '<a class="pp-mini" href="?id=' + encodeURIComponent(s.id) + '">'
                 + esc(s.name) + "</a>";
          }).join(" ")
        : "<p class=\"pp-q\">No brothers or sisters are recorded here.</p>";

      return "<h4>" + esc(hh.name || "Family") + "</h4>"
        + '<p class="pp-q">' + esc(hh.reference || "") + "</p>"
        + g
        + "<h4>Brothers and sisters</h4>" + sibs;
    }

    function tabClasses(p) {
      var cls = (p.classes || []);
      if (!cls.length) {
        return '<p class="pp-warn">This child is in no class.</p>';
      }
      return "<ul class=\"pp-list\">" + cls.map(function (c) {
        return "<li><strong>" + esc(c.name) + "</strong>"
          + (c.teacher ? '<span class="pp-q"> · ' + esc(c.teacher) + "</span>"
                       : '<span class="pp-warn"> · no teacher</span>')
          + "</li>";
      }).join("") + "</ul>";
    }

    function tabFees(p) {
      return "<dl class=\"pp-grid\">"
        + row("Fee rate", p.fee_rate ? p.fee_rate.name
              : "None set — this child cannot be charged", true)
        + "</dl>"
        + '<p class="pp-q">Charges, payments and what a family owes are kept '
        + "with the family rather than the child, because a bill goes to a "
        + "household.</p>"
        + '<a class="btn btn-ghost" href="../fees/families/">Families &amp; fees</a>';
    }

    function tabNotes(p) {
      return p.notes
        ? "<p>" + esc(p.notes) + "</p>"
        : '<p class="pp-q">No office note has been written for this child.</p>';
    }

    function drawPanel() {
      var host = el("pp-panel");
      if (!host || !P) return;
      var h = TAB === "family"  ? tabFamily(P)
            : TAB === "classes" ? tabClasses(P)
            : TAB === "fees"    ? tabFees(P)
            : TAB === "notes"   ? tabNotes(P)
            :                     tabDetails(P);
      host.innerHTML = h;
    }

    // --- the whole page -----------------------------------------------------
    function draw() {
      var p = P;
      if (!p) return;
      var a = p.age !== null && p.age !== undefined ? p.age : years(p.date_of_birth);

      var head = el("pp-head");
      if (head) {
        head.innerHTML =
          "<h2>" + esc(p.name) + "</h2>"
          + '<p class="pp-sub">' + esc(p.legacy_ref || "no reference")
          + (a === null ? "" : " · " + esc(a) + " years old")
          + (p.gender ? " · " + esc(p.gender === "male" ? "boy" : "girl") : "")
          + ((p.classes || []).length
              ? " · " + esc(p.classes[0].name) : "")
          + "</p>";
      }

      //  ABOVE THE TABS AND OUTSIDE THEM. See the note at the top of this
      //  file: safety information is not something to put two clicks away.
      var med = el("pp-med");
      if (med) {
        if (p.allergies || p.medical || p.send_detail || p.ehcp_detail) {
          med.hidden = false;
          med.innerHTML = "<h5>Read before this child is left with anybody</h5>"
            + (p.allergies   ? "<p><b>Allergies.</b> " + esc(p.allergies) + "</p>" : "")
            + (p.medical     ? "<p><b>Medical.</b> " + esc(p.medical) + "</p>" : "")
            + (p.send_detail ? "<p><b>SEND.</b> " + esc(p.send_detail) + "</p>" : "")
            + (p.ehcp_detail ? "<p><b>EHA or EHCP.</b> " + esc(p.ehcp_detail) + "</p>" : "");
        } else {
          med.hidden = true;
          med.innerHTML = "";
        }
      }

      drawStatus();
      drawTabs();
      drawPanel();
      show("pp-body", true);
    }

    //  ON THE ROLL, ON HOLD, SUSPENDED OR LEFT (079). The column and every
    //  register/progress check against it (084, 090, 091, 095, 097, 102,
    //  104, 108, 110, 112, 115, 116, 124, 127) have existed since 079;
    //  nothing could ever set it before 182. On hold and suspended both keep
    //  a child off the register without starting the three-year deletion
    //  clock that "Left" does — the distinction this exists to make.
    var STATUS_ORDER = ["on_roll", "on_hold", "suspended", "left"];
    var STATUS_WORDS = {
      on_roll: "On the roll", on_hold: "On hold",
      suspended: "Suspended", left: "Left"
    };
    function drawStatus() {
      var host = el("pp-status");
      if (!host || !P) return;
      var s = P.status || "on_roll";
      host.innerHTML =
        '<span class="pp-status-pill pp-status-' + esc(s) + '">'
          + esc(STATUS_WORDS[s] || s) + "</span>"
        + '<button type="button" class="btn btn-ghost" id="pp-status-change">'
          + "Change status</button>"
        + '<div class="pp-status-panel" id="pp-status-panel" hidden>'
          + '<p class="pp-sub">On hold or suspended keeps this child off the '
          + "register and out of class and progress lists until it is "
          + "changed back. It does not remove them, and — unlike &ldquo;"
          + "Left&rdquo; — does not start the three-year deletion clock.</p>"
          + '<select id="pp-status-pick">'
          + STATUS_ORDER.map(function (k) {
              return '<option value="' + k + '"' + (k === s ? " selected" : "")
                   + ">" + esc(STATUS_WORDS[k]) + "</option>";
            }).join("")
          + "</select>"
          + '<div class="pp-form-acts">'
          + '<button type="button" class="btn btn-gold" id="pp-status-save">Save</button>'
          + '<button type="button" class="btn btn-ghost" id="pp-status-cancel">Cancel</button>'
          + "</div></div>";
    }

    function saveStatus() {
      var sel = el("pp-status-pick");
      if (!sel || !P || busy) return;
      var ns = sel.value;
      var was = P.status || "on_roll";
      if (ns === was) { show("pp-status-panel", false); return; }
      //  LEAVING STARTS A CLOCK THAT CANNOT BE TAKEN BACK BY PRESSING THE
      //  SAME BUTTON AGAIN — a child's record is deleted three years after
      //  left_on, and the quiet undo a hold or a suspension always has is
      //  not something "Left" gets, so asking before it is the one status
      //  this screen confirms rather than just saves.
      if (ns === "left" && !window.confirm(
            "Mark " + P.name + " as left the madrasah?\n\nThis is different "
          + "from on hold or suspended: it starts the three-year clock after "
          + "which this record is deleted for good.")) {
        return;
      }
      busy = true;
      sb.rpc("save_madrasah_pupil_details", { p: { id: P.id, status: ns } })
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          P = res.data;
          draw();
        })["catch"](function (e) {
          fail("That status could not be changed. " + (e && e.message ? e.message : ""));
        })["finally"](function () { busy = false; });
    }

    // --- amending -----------------------------------------------------------
    var FIELDS = [
      ["first_name", "First name", "text"], ["last_name", "Last name", "text"],
      ["date_of_birth", "Date of birth", "date"], ["gender", "Boy or girl", "gender"],
      ["school", "School", "text"], ["school_year", "School year", "text"],
      ["prev_madrasah", "Previous madrasah", "text"],
      ["address", "Address", "text"], ["postcode", "Postcode", "text"],
      ["email", "Email address", "email"],
      ["joined_on", "Joined on", "date"], ["left_on", "Left on", "date"],
      ["allergies", "Allergies", "area"], ["medical", "Medical", "area"],
      ["send_detail", "SEND", "area"], ["ehcp_detail", "EHA or EHCP", "area"],
      ["notes", "Office note", "area"]
    ];

    function openEditor() {
      var host = el("pp-editor");
      if (!host || !P) return;
      var h = "<h4>Amend these details</h4>"
        + '<p class="pp-sub">Everything you change is written down against your '
        + "name. Clearing a box removes what was there.</p>";
      for (var i = 0; i < FIELDS.length; i++) {
        var f = FIELDS[i], v = P[f[0]];
        v = (v === null || v === undefined) ? "" : String(v);
        h += '<div class="pp-fld"><label for="pf-' + f[0] + '">' + esc(f[1]) + "</label>";
        if (f[2] === "area") {
          h += '<textarea id="pf-' + f[0] + '" maxlength="600">' + esc(v) + "</textarea>";
        } else if (f[2] === "gender") {
          h += '<select id="pf-' + f[0] + '">'
            + '<option value="">Not recorded</option>'
            + '<option value="male"' + (v === "male" ? " selected" : "") + ">Boy</option>"
            + '<option value="female"' + (v === "female" ? " selected" : "") + ">Girl</option>"
            + "</select>";
        } else {
          h += '<input id="pf-' + f[0] + '" type="' + f[2] + '" value="' + esc(v) + '">';
        }
        h += "</div>";
      }
      h += '<div class="pp-form-acts">'
        + '<button class="btn btn-gold" id="pp-save" type="button">Save these changes</button>'
        + '<button class="btn btn-ghost" id="pp-cancel" type="button">Cancel</button></div>';
      host.innerHTML = h;
      host.hidden = false;
      EDIT = true;
      var first = host.querySelector("input, textarea, select");
      if (first) first.focus();
    }

    function save() {
      if (busy || !P) return;
      busy = true;
      var patch = {};
      for (var i = 0; i < FIELDS.length; i++) {
        var k = FIELDS[i][0], n = el("pf-" + k);
        if (!n) continue;
        var v = n.value;
        //  AN EMPTY BOX MEANS "REMOVE THIS", not "leave it alone". Saying so
        //  on the form matters: a blank medical note that quietly kept the
        //  old one would be the worst possible failure here.
        patch[k] = (v === "" ? null : v);
      }
      //  ONE jsonb ARGUMENT, NAMED p — save_madrasah_pupil_details(p jsonb)
      //  reads the id back out of it (v_id := (p->>'id')::uuid). Calling it
      //  with two named arguments, p_id and p_patch, matches no function
      //  PostgREST can find and this save has never once succeeded against
      //  the real database — only against nothing, because nothing in the
      //  test suite calls this RPC by name to notice.
      patch.id = P.id;
      sb.rpc("save_madrasah_pupil_details", { p: patch })
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          P = res.data;
          EDIT = false;
          show("pp-editor", false);
          draw();
        })["catch"](function (e) {
          fail("That did not save. " + (e && e.message ? e.message : ""));
        })["finally"](function () { busy = false; });
    }

    // --- loading ------------------------------------------------------------
    function load() {
      var id = wantedId();
      if (!id) {
        fail("No pupil was named in the address. Go back to the roll and "
           + "choose a child.");
        return Promise.resolve();
      }
      //  ONE CALL, ONE AUDIT ROW. Everything the tabs show comes from here.
      return sb.rpc("madrasah_pupil_one", { p_id: id }).then(function (res) {
        if (res.error) throw new Error(res.error.message);
        if (!res.data) {
          fail("That pupil could not be found. They may have been archived.");
          return;
        }
        P = res.data;
        draw();
      })["catch"](function (e) {
        fail("That pupil would not open. " + (e && e.message ? e.message : ""));
      });
    }

    function wire() {
      var tabs = el("pp-tabs");
      if (tabs) tabs.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest(".pp-tab") : null;
        if (!b) return;
        TAB = b.getAttribute("data-tab");
        drawTabs(); drawPanel();
      });

      var acts = el("pp-acts");
      if (acts) acts.addEventListener("click", function (e) {
        if (e.target.id === "pp-edit") openEditor();
      });

      var status = el("pp-status");
      if (status) status.addEventListener("click", function (e) {
        if (e.target.id === "pp-status-change") show("pp-status-panel", true);
        if (e.target.id === "pp-status-cancel")  show("pp-status-panel", false);
        if (e.target.id === "pp-status-save")    saveStatus();
      });

      var ed = el("pp-editor");
      if (ed) ed.addEventListener("click", function (e) {
        if (e.target.id === "pp-save") save();
        if (e.target.id === "pp-cancel") {
          EDIT = false; show("pp-editor", false);
        }
      });
    }

    function mount(identity) {
      var roles = (identity && identity.roles) || [];
      //  Teachers as well as administrators, the same as the roll: a teacher
      //  needs to know who is in front of them and who to ring. The refusal
      //  goes in the SHELL's strip, not inside the panel being withheld —
      //  putting it inside the panel means it can never be seen, which the
      //  roll's suite caught the first time that was tried.
      if (roles.indexOf("admin") === -1 && roles.indexOf("madrasah") === -1) {
        var na = el("app-noaccess");
        if (na) {
          na.textContent = "This area is for madrasah staff. If you should be "
            + "able to see a pupil's record, ask the office to add you.";
          na.hidden = false;
        }
        return;
      }
      show("pp-panel-bk", true);
      wire();
      return load();
    }

    return { mount: mount };
  })();

  function renderApp(identity) {
    //  Wait for the two deferred scripts, but only while the page is still
    //  being read. See the long note below the mount.
    if (document.readyState === "loading" &&
        !(window.AdminShell && window.MadrasahNav)) {
      document.addEventListener("DOMContentLoaded", function () {
        renderApp(identity);
      }, { once: true });
      return;
    }

    /*  A PASSWORD SOMEBODY ELSE CHOSE IS A TICKET, NOT A PASSWORD.
        -------------------------------------------------------------------
        Teacher logins are created with an initial password printed on a slip
        and handed over. That slip lives in a drawer, in a message, and in
        whatever printed it. So the account owes us one of its own, and until
        it pays, NOTHING else on this page is drawn - not the rail, not the
        panel, not the data.

        Gated here rather than on each screen because there are six screens
        and there will be more, and a gate somebody has to remember to add is
        a gate that is missing from the seventh.                            */
    if (identity.mustChange) {
      mustChangeGate(identity);
      return;
    }

    //  THE RAIL. Mounted here and nowhere else: this function runs only once
    //  the page knows who is signed in, so the list of areas can never be
    //  drawn for somebody who is not. It is a convenience, not a permission —
    //  see admin/shell.js.
    if (window.AdminShell) {
      AdminShell.mount({
        //  Two folders below the web root, so the rail's links and the logo
        //  need '../../'. shell.js does the arithmetic; this is the only
        //  thing the page has to say about it.
        depth:    2,
        current:  'md-pupils',
        title:    'Pupil',
        area:     'Madrasah',
        sections: (window.MadrasahNav || {}).SECTIONS,
        roles:    identity.roles || [],
        name:     (identity.profile && identity.profile.full_name) || "",
        email:    (identity.user && identity.user.email) || ""
      });
    }

    /*  WHY THE WAIT AT THE TOP OF THIS FUNCTION.

        `sections` is what swaps the site-wide rail for the madrasah's own list
        with a way back out at the top. It is the SAME rail, not a second one:
        two left-hand columns is unusable, and a second implementation is a
        second place for the drawer, the escape key and the focus handling to
        be wrong.

        Both shell.js and nav.js are deferred, so they run after the page has
        been read — which is normally long before this function, because this
        function waits on a round trip to Supabase first. Normally. If the
        answer ever came back faster than the two files (a warm cache, a local
        run, a test with the network stubbed out), MadrasahNav would not exist
        yet and shell.js would quietly fall back to the SITE list — putting
        Gift Aid and Hall Hire in the rail of a madrasah screen, with no error
        anywhere. A missing rail is obvious; the wrong rail is not, so this
        waits for both files rather than risking it.

        Only while the document is still loading, though. If either file is
        genuinely missing, DOMContentLoaded has already gone and waiting for it
        again would hang the whole screen on a navigation problem. */

    el("app-name").textContent  = identity.profile.full_name || identity.user.email;
    el("app-email").textContent = identity.user.email;

    var roles = identity.roles.length ? identity.roles : ["no role assigned"];
    var wrap = el("app-roles");
    wrap.innerHTML = "";
    roles.forEach(function (r) {
      var chip = document.createElement("span");
      chip.className = "role-chip role-" + r;
      chip.textContent = r.replace(/_/g, " ");
      wrap.appendChild(chip);
    });

    if (identity.errors && identity.errors.length) {
      var box = el("app-error");
      box.textContent = "Couldn't read your account details. " + identity.errors.join(" · ");
      box.hidden = false;
    } else {
      el("app-error").hidden = true;
    }

    show("view-app");

    // A panel that fails to load must never take the sign-in shell with it.
    try { pupil.mount(identity); } catch (e) {
      if (window.console) console.warn("pupil page unavailable:", e);
    }
  }

  //  TEACHERS DELIBERATELY HAVE NO SECOND FACTOR (migration 090): forty of
  //  them have no email address and cannot each enrol an authenticator, and
  //  the failure mode of trying is teachers sharing one colleague's login,
  //  which destroys the audit trail and the scoping together. The database
  //  never asks a teacher for aal2 — teaches_class() and may_take_register()
  //  have no such clause — but this shell, used by every generated screen,
  //  asked anyway. A teacher who went straight to this screen rather than
  //  through portal/index.html first was forced to set up an authenticator
  //  regardless. Resolves to false on any doubt, which only ever means an
  //  account that did need two-step still gets asked for it.
  var TEACHER_CHECK_MS = 3000;
  function isTeacherOnly() {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v) { if (!done) { done = true; clearTimeout(timer); resolve(v); } }
      var timer = setTimeout(function () { finish(false); }, TEACHER_CHECK_MS);
      try {
        sb.auth.getSession().then(function (s) {
          var u = s && s.data && s.data.session && s.data.session.user;
          if (!u) { finish(false); return; }
          sb.from("user_roles").select("role").eq("user_id", u.id).then(function (r) {
            if (!r || r.error || !r.data || !r.data.length) { finish(false); return; }
            var held = r.data.map(function (x) { return x.role; });
            var onlyTeacherOrParent = held.every(function (role) {
              return role === "teacher" || role === "parent";
            });
            finish(onlyTeacherOrParent && held.indexOf("teacher") !== -1);
          }, function () { finish(false); });
        }, function () { finish(false); });
      } catch (e) { finish(false); }
    });
  }

  // Decides where to send someone once their password has been accepted.
  function routeAfterPassword() {
    return isTeacherOnly().then(function (teacherOnly) {
      if (teacherOnly === true) return loadIdentity().then(renderApp);
      return sb.auth.mfa.getAuthenticatorAssuranceLevel().then(function (res) {
        if (res.error) throw new Error("Couldn't check two-step status: " + res.error.message);
        var data = res.data || {};
        if (data.nextLevel === "aal2" && data.nextLevel !== data.currentLevel) {
          return startChallenge();
        }
        return sb.auth.mfa.listFactors().then(function (list) {
          if (list.error) throw new Error("Couldn't list authenticators: " + list.error.message);
          var verified = ((list.data || {}).totp) || [];
          if (verified.length === 0) return startEnrolment();
          return loadIdentity().then(renderApp);
        });
      });
    });
  }

  var pending = { factorId: null, challengeId: null };

  function startChallenge() {
    return sb.auth.mfa.listFactors().then(function (res) {
      var totp = ((res.data || {}).totp) || [];
      if (!totp.length) return startEnrolment();
      pending.factorId = totp[0].id;
      return sb.auth.mfa.challenge({ factorId: pending.factorId }).then(function (c) {
        if (c.error) throw c.error;
        pending.challengeId = c.data.id;
        setError("mfa-error", "");
        el("mfa-code").value = "";
        show("view-mfa");
        el("mfa-code").focus();
      });
    });
  }

  function startEnrolment() {
    return sb.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Authenticator " + new Date().toISOString().slice(0, 10)
    }).then(function (res) {
      if (res.error) throw res.error;
      pending.factorId = res.data.id;
      el("enrol-qr").src = res.data.totp.qr_code;
      el("enrol-secret").textContent = res.data.totp.secret;
      setError("enrol-error", "");
      el("enrol-code").value = "";
      show("view-enrol");
      el("enrol-code").focus();
    });
  }

  // --- sign in --------------------------------------------------------------
  el("signin-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = el("signin-submit");
    setError("signin-error", "");
    busy(btn, true);

    sb.auth.signInWithPassword({
      email: el("signin-email").value.trim(),
      password: el("signin-password").value
    }).then(function (res) {
      if (res.error) throw res.error;
      return routeAfterPassword();
    }).catch(function (err) {
      // Deliberately vague: confirming which half was wrong helps an attacker
      // enumerate valid masjid email addresses.
      var msg = /invalid login/i.test(err.message || "")
        ? "That email address and password don't match. Please try again."
        : (err.message || "Sign in failed. Please try again.");
      setError("signin-error", msg);
    }).finally(function () {
      busy(btn, false, "Sign in");
      el("signin-password").value = "";
    });
  });

  el("mfa-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = el("mfa-submit");
    setError("mfa-error", "");
    busy(btn, true);

    sb.auth.mfa.verify({
      factorId: pending.factorId,
      challengeId: pending.challengeId,
      code: el("mfa-code").value.trim()
    }).then(function (res) {
      if (res.error) throw res.error;
      return loadIdentity().then(renderApp);
    }).catch(function (err) {
      setError("mfa-error", err.message || "That code wasn't accepted. Codes expire after 30 seconds.");
      sb.auth.mfa.challenge({ factorId: pending.factorId }).then(function (c) {
        if (c.data) pending.challengeId = c.data.id;
      });
    }).finally(function () {
      busy(btn, false, "Verify");
      el("mfa-code").value = "";
    });
  });

  el("enrol-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = el("enrol-submit");
    setError("enrol-error", "");
    busy(btn, true);

    sb.auth.mfa.challenge({ factorId: pending.factorId }).then(function (c) {
      if (c.error) throw c.error;
      return sb.auth.mfa.verify({
        factorId: pending.factorId,
        challengeId: c.data.id,
        code: el("enrol-code").value.trim()
      });
    }).then(function (res) {
      if (res.error) throw res.error;
      return loadIdentity().then(renderApp);
    }).catch(function (err) {
      setError("enrol-error", err.message || "That code wasn't accepted. Please try the next one.");
    }).finally(function () {
      busy(btn, false, "Confirm and finish setup");
      el("enrol-code").value = "";
    });
  });

  el("app-signout").addEventListener("click", function () {
    sb.auth.signOut().then(function () {
      el("signin-email").value = "";
      el("signin-password").value = "";
      setError("signin-error", "");
      show("view-signin");
    });
  });

  // --- restore an existing session on load ----------------------------------
  sb.auth.getSession().then(function (res) {
    if (res.data && res.data.session) {
      return routeAfterPassword().catch(function () { show("view-signin"); });
    }
    show("view-signin");
  }).catch(function () { show("view-signin"); });

  ["mfa-code", "enrol-code"].forEach(function (id) {
    el(id).addEventListener("input", function (e) {
      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6);
    });
  });
})();
