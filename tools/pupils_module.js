  /* =========================================================================
     PUPILS

     THE ROLL IS THE WHOLE MADRASAH. 552 children, 44 classes, 37 teachers,
     330 families. It is the biggest thing in this system and the one a
     teacher opens most, so the list has to stay fast and quiet and the
     record has to hold everything.

     THE SAME SPLIT AS APPLICATIONS, FOR THE SAME REASON. A pupil carries a
     medical note, an allergy, a SEND note. The list shows small marks and no
     detail. The detail arrives only when somebody opens ONE pupil, and
     madrasah_pupil_one() writes down that they did. A list sits open on an
     office screen all morning; opening a record is a deliberate act.

     WHAT IS MISSING IS SHOWN, NOT HIDDEN. Loading a register from a
     spreadsheet leaves gaps: children with no contact details, no class, no
     date of birth. A screen that renders a gap as blank space hides it, and
     the gap that matters is the child nobody can telephone. The figures at
     the top count them and each one filters the list to exactly those
     children, so a gap is a job of work rather than a discovery.
     ======================================================================= */
  var pupils = (function () {

    var ROWS = [];            // the roll, as last loaded
    var HEALTH = null;        // the counts behind the figures
    var SUGG = [];            // sibling pairs waiting to be settled
    var SUGGOPEN = false;     // is the sibling list expanded
    var DOBQ = {};            // pupil id -> why the date of birth looks wrong
    var DOBN = 0;             // how many there are
    var NEED = "";            // which "needs attention" filter is on
    var PAGE = 1;             // which page of the filtered roll is shown
    var PER  = 50;            // how many rows a page holds
    var SORT = "";            // "" keeps the surname order the roll arrives in
    var SORTDIR = 1;          // 1 ascending, -1 descending
    var MENU = null;          // the row whose actions menu is open, or null
    var ROLES = [];           // what this person is allowed to do
    var CLASSES = [];         // every class, for the "Add a pupil" picker
    var ADDING = false;       // is the "Add a pupil" panel open
    var ASKING = false;       // is the detailed export waiting to be confirmed
    var busy = false;

    function el(id) { return document.getElementById(id); }
    function esc(s) {
      return String(s === null || s === undefined ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
    function show(id, on) { var n = el(id); if (n) n.hidden = !on; }
    function fail(msg) {
      var n = el("pu-error");
      if (!n) return;
      n.textContent = msg;
      n.hidden = false;
    }
    function clearFail() { show("pu-error", false); }

    //  A date the office would write, not an ISO one.
    function longDate(iso) {
      if (!iso) return "";
      var d = new Date(String(iso) + "T00:00:00");
      if (isNaN(d)) return String(iso);
      var M = ["January","February","March","April","May","June","July",
               "August","September","October","November","December"];
      return d.getDate() + " " + M[d.getMonth()] + " " + d.getFullYear();
    }
    function age(iso) {
      if (!iso) return null;
      var d = new Date(String(iso) + "T00:00:00");
      if (isNaN(d)) return null;
      var t = new Date(), a = t.getFullYear() - d.getFullYear();
      var m = t.getMonth() - d.getMonth();
      if (m < 0 || (m === 0 && t.getDate() < d.getDate())) a--;
      return a;
    }

    // --- the figures --------------------------------------------------------
    function drawHealth() {
      var host = el("pu-figs");
      if (!host || !HEALTH) return;
      function fig(key, n, label, sub, tone) {
        var on = NEED === key;
        return '<button type="button" class="pu-fig' + (tone ? " " + tone : "")
             + (on ? " is-on" : "") + '" data-need="' + esc(key) + '"'
             + (n ? "" : " disabled")
             + '><b>' + esc(n) + "</b><span>" + esc(label) + "</span>"
             + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</button>";
      }
      host.innerHTML =
          fig("", HEALTH.on_roll, "On roll", "children attending")
        + fig("no_contact", HEALTH.no_contact, "No way to ring",
              "nobody to telephone", HEALTH.no_contact ? "bad" : "")
        + fig("no_class", HEALTH.no_class, "In no class", "not placed",
              HEALTH.no_class ? "warn" : "")
        + fig("no_teacher", HEALTH.no_teacher, "No teacher", "class has none",
              HEALTH.no_teacher ? "warn" : "")
        + fig("no_dob", HEALTH.no_dob, "No date of birth", "age unknown",
              HEALTH.no_dob ? "warn" : "")
        //  NOT "no date of birth" but "a date of birth that cannot be right":
        //  a 51 year old in Year 6, a three year old in a ladies class. The
        //  register holds nine of them and only a parent can settle one, so
        //  the screen finds them rather than correcting them.
        + fig("dob_to_check", DOBN, "Date looks wrong", "check with the parent",
              DOBN ? "warn" : "")
        + fig("no_fee_rate", HEALTH.no_fee_rate, "No fee rate",
              "cannot be charged", "");
    }

    // --- the sibling pairs --------------------------------------------------
    //  ONE LINE, NOT FIFTY-SIX ROWS.
    //
    //  The test fixture holds one pair and the madrasah holds 56. Drawn as
    //  rows, that is roughly three screens of review work wedged between the
    //  figures and the roll — and no test could see it, because one pair is
    //  not three screens.
    //
    //  DELETING IT WAS ASKED FOR AND REFUSED, on the reasoning that admins
    //  can manage families from the Families screen. That screen does not
    //  exist: portal/families/ is not there and md-families is still
    //  `soon: true`. Removing the panel outright would leave 56 findings in
    //  the database with nothing in the interface showing them — and
    //  families drive sibling discounts, so wrong families are wrong money.
    //  One line keeps the finding and gets it off the roll, which was the
    //  legitimate half of the complaint. It points at Families when Families
    //  exists.
    function drawSuggestions() {
      var host = el("pu-sugg");
      if (!host) return;
      if (!SUGG.length) { host.hidden = true; host.innerHTML = ""; return; }
      host.hidden = false;
      var h = '<p class="pu-sugg-line">'
        + (SUGG.length === 1
            ? "One pair of children might be siblings. "
            : SUGG.length + " pairs of children might be siblings. ")
        + '<button type="button" class="pu-linkish">'
        + (SUGGOPEN ? "Hide" : "Review them") + "</button></p>";
      if (!SUGGOPEN) { host.innerHTML = h; return; }
      h += '<p class="pu-sub">They share a surname and an address, but no parent’s '
        + "telephone number or email address is on both records, so they have not "
        + "been put in one family. Somebody who knows them should say.</p>"
        + '<div class="pu-sugg-rows">';
      for (var i = 0; i < SUGG.length; i++) {
        var s = SUGG[i];
        h += '<div class="pu-sugg-row" data-sugg="' + esc(s.id) + '">'
           + "<div><strong>" + esc(s.a.name) + "</strong> <span class=\"pu-q\">"
           + esc(s.a.family || "no family") + "</span></div>"
           + '<div class="pu-amp">and</div>'
           + "<div><strong>" + esc(s.b.name) + "</strong> <span class=\"pu-q\">"
           + esc(s.b.family || "no family") + "</span></div>"
           + '<div class="pu-sugg-acts">'
           + '<button type="button" class="btn btn-ghost" data-join="1">One family</button>'
           + '<button type="button" class="btn btn-ghost" data-join="0">Not related</button>'
           + "</div></div>";
      }
      host.innerHTML = h + "</div>";
    }

    // --- the roll -----------------------------------------------------------
    function matches(r) {
      var q = (el("pu-q") ? el("pu-q").value : "").trim().toLowerCase();
      var cls = el("pu-class") ? el("pu-class").value : "";
      if (cls && (r.class_ids || []).indexOf(cls) === -1) return false;
      if (NEED === "no_contact" && r.has_contact)  return false;
      if (NEED === "no_class"   && (r.classes || []).length) return false;
      if (NEED === "no_teacher" && r.has_teacher)  return false;
      if (NEED === "no_dob"     && r.date_of_birth) return false;
      if (NEED === "dob_to_check" && !DOBQ[r.id])   return false;
      if (NEED === "no_fee_rate" && r.has_fee_rate) return false;
      //  THE CHILD'S OWN RECORD, not the class's side.
      //  One pupil on the real roll has no gender recorded, and 13 more sit
      //  in the mixed Play and Pray classes. Filtering on the class's side
      //  would put those 13 under both Boys and Girls and would still lose
      //  the one — so it filters on the child, "Everyone" is the default,
      //  and the count always says how many of how many.
      var side = el("pu-side") ? el("pu-side").value : "";
      if (side && r.gender !== side) return false;
      var tchr = el("pu-teacher") ? el("pu-teacher").value : "";
      if (tchr && r.teacher !== tchr) return false;
      //  DEFAULTS TO ON ROLL, and says so on the control. The roll now
      //  carries every pupil including those who have left, because a list
      //  that silently drops a suspended child is how somebody is forgotten
      //  rather than dealt with — but "who is here" is the question this
      //  screen answers, so that is what it opens on.
      var st = el("pu-status") ? el("pu-status").value : "on_roll";
      if (st && (r.status || "on_roll") !== st) return false;
      if (!q) return true;
      return (r.name + " " + (r.legacy_ref || "") + " " + (r.postcode || "")
            + " " + (r.family || "") + " " + (r.classes || []).join(" "))
             .toLowerCase().indexOf(q) !== -1;
    }

    //  THE FILTERED ROLL.
    //
    //  Pagination applies to what the filters LEAVE, not to the data. One
    //  call to madrasah_roll() brings all 552 children as marks, and the
    //  search and every filter see all of them; only the drawing is paged.
    //
    //  The system this replaces paginates server-side, so finding a child on
    //  page 4 costs a round trip. Here it costs nothing, and the count line
    //  can honestly say "Showing 1-50 of 137" because both numbers are known
    //  at the same moment.
    function filtered() {
      var out = [];
      for (var i = 0; i < ROWS.length; i++) {
        if (matches(ROWS[i])) out.push(ROWS[i]);
      }
      if (SORT) out.sort(cmp);
      return out;
    }

    //  UNKNOWN SORTS LAST, IN BOTH DIRECTIONS.
    //
    //  A child with no date of birth has no age, and null compares as less
    //  than every number. Sort ascending and they rise to the top looking
    //  like newborns; sort descending and they vanish off the bottom. Either
    //  way the children the office most needs to chase are the ones the
    //  ordering lies about. Missing is not small, and it is not large — it
    //  is missing, and it goes at the end whichever way the arrow points.
    function cmp(a, b) {
      var x, y;
      if (SORT === "age")        { x = age(a.date_of_birth); y = age(b.date_of_birth); }
      else if (SORT === "ref")   { x = a.legacy_ref;         y = b.legacy_ref; }
      else if (SORT === "class") { x = (a.classes || [])[0]; y = (b.classes || [])[0]; }
      else                       { x = a.name;               y = b.name; }
      var xm = (x === null || x === undefined || x === "");
      var ym = (y === null || y === undefined || y === "");
      if (xm && ym) return 0;
      if (xm) return 1;
      if (ym) return -1;
      if (typeof x === "string") return x.localeCompare(y) * SORTDIR;
      return (x < y ? -1 : x > y ? 1 : 0) * SORTDIR;
    }

    //  ONLY WHAT EXISTS.
    //
    //  The system this replaces offers nine actions per row. Four of them —
    //  Register, Incidents, Class History and Portal Login — are `soon: true`
    //  in the rail or do not exist at all. Greying them out would put four
    //  dead entries on every one of 552 rows, and a menu that is half dead
    //  teaches people not to open it. They arrive when their screens do,
    //  which is the rule nav.js already states for the rail itself.
    function menuFor(r) {
      return '<div class="pu-menu" role="menu">'
        + '<button type="button" class="pu-mi" role="menuitem" data-do="open">'
        + "Open record</button>"
        + '<button type="button" class="pu-mi" role="menuitem" data-do="edit">'
        + "Amend details</button>"
        + '<a class="pu-mi" role="menuitem" href="../fees/">Fees</a>'
        + (r.family
            ? '<a class="pu-mi" role="menuitem" href="../fees/families/">'
              + "Family &amp; fees</a>"
            : "")
        + "</div>";
    }

    function closeMenu() { MENU = null; }

    function markSort() {
      var bs = document.querySelectorAll(".pu-sortable");
      for (var i = 0; i < bs.length; i++) {
        var on = bs[i].getAttribute("data-sort") === SORT;
        bs[i].setAttribute("aria-sort",
          on ? (SORTDIR === 1 ? "ascending" : "descending") : "none");
        bs[i].className = "pu-sortable" + (on ? " is-on" : "");
      }
    }

    //  ANY NARROWING GOES BACK TO PAGE ONE.
    //  Filter to twelve results while sitting on page 4 and the slice starts
    //  past the end of the result: the table draws nothing and the screen
    //  says "No pupil matches that" while twelve of them do.
    function resetPage() { PAGE = 1; }

    function drawRows() {
      var body = el("pu-rows");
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
        var a = age(r.date_of_birth);
        var flags = "";
        //  MARKS, NEVER DETAIL. What the note says is in the record, which
        //  writes down who opened it. See db/076 and the migration that
        //  added madrasah_pupil_one.
        if (r.has_allergy) flags += '<span class="pu-flag">Allergy</span>';
        if (r.has_medical) flags += '<span class="pu-flag">Medical</span>';
        if (r.has_send)    flags += '<span class="pu-flag is-soft">SEND</span>';
        out.push('<tr class="pu-row" tabindex="0" data-id="' + esc(r.id) + '">'
          + '<td class="pu-ref">' + esc(r.legacy_ref || "—") + "</td>"
          + '<td class="pu-who">' + esc(r.name)
          + (r.gender ? '<span class="pu-g">' + esc(r.gender === "male" ? "boy" : "girl")
             + "</span>" : "") + "</td>"
          //  A questionable age carries its reason in the title, so hovering
          //  or a screen reader says why without the list growing a column
          //  that is blank for 543 children out of 552.
          + "<td>" + (a === null ? '<span class="pu-q">not known</span>'
              : (DOBQ[r.id]
                 ? '<span class="pu-age-q" title="' + esc(DOBQ[r.id]) + '">' + esc(a)
                   + '<b aria-hidden="true">?</b><span class="sr-only">'
                   + esc(DOBQ[r.id]) + "</span></span>"
                 : esc(a))) + "</td>"
          + '<td class="pu-cls">' + (( r.classes || []).length
              ? esc(r.classes.join(", "))
              : '<span class="pu-q">no class</span>') + "</td>"
          + '<td class="pu-cls">' + (r.teacher ? esc(r.teacher)
              : '<span class="pu-q">none</span>') + "</td>"
          + '<td class="pu-cls">' + (r.family ? esc(r.family)
              : '<span class="pu-q">no family</span>') + "</td>"
          + '<td><div class="pu-flags">' + flags + "</div></td>"
          + '<td class="pu-acts"><div class="pu-acts-wrap">'
          + '<button type="button" class="pu-act" aria-haspopup="true"'
          + ' aria-expanded="' + (MENU === r.id ? "true" : "false") + '"'
          + ' aria-label="Actions for ' + esc(r.name) + '">Actions</button>'
          + (MENU === r.id ? menuFor(r) : "") + "</div></td></tr>");
      }
      body.innerHTML = out.join("");
      var empty = el("pu-empty");
      if (empty) {
        //  The emptiness of the RESULT, not of the page. A page can be empty
        //  while the result is not, and saying so would be a lie.
        empty.hidden = rows.length > 0;
        empty.textContent = ROWS.length
          ? "No pupil matches that."
          : "There are no pupils on the roll yet.";
      }
      var c = el("pu-count");
      if (c) {
        //  SAY WHICH OF HOW MANY. "137 pupils" while fifty are on screen is
        //  a sum somebody has to do in their head to trust the page.
        //  ALWAYS "OF HOW MANY" WHEN SOMETHING IS FILTERED OUT — including
        //  when exactly one child matches. The first version attached the
        //  suffix only to the plural branch, so filtering 552 children down
        //  to one read "1 pupil", which is true of the page and false of the
        //  roll. That is precisely the shape of loss this screen is supposed
        //  to make visible.
        var all = (rows.length === ROWS.length);
        c.textContent = rows.length === 0 ? "no pupils"
          : rows.length <= PER
            ? (rows.length === 1 ? "1 pupil" : rows.length + " pupils")
              + (all ? "" : " of " + ROWS.length)
            : "Showing " + (from + 1) + "–" + Math.min(from + PER, rows.length)
              + " of " + rows.length + (all ? "" : " matching");
      }
      drawPager(pages);
      drawExport(); drawAsk();
      drawSummary();
    }

    //  THE PAGER, ABOVE AND BELOW THE TABLE.
    //  Somebody who has read to the bottom of fifty rows should not scroll
    //  back to the top to ask for the next fifty. First and last are always
    //  reachable and the middle elides, so 552 pupils is never twelve
    //  buttons.
    function drawPager(pages) {
      var hosts = document.querySelectorAll(".pu-pager");
      if (!hosts.length) return;
      var h = "", p, i;
      if (pages > 1) {
        h += '<div class="pu-pages">'
           + '<button type="button" class="pu-page" data-page="' + (PAGE - 1)
           + '"' + (PAGE === 1 ? " disabled" : "") + ">Back</button>";
        var shown = [];
        for (p = 1; p <= pages; p++) {
          if (p === 1 || p === pages || Math.abs(p - PAGE) <= 1) shown.push(p);
        }
        var last = 0;
        for (i = 0; i < shown.length; i++) {
          p = shown[i];
          if (last && p - last > 1) h += '<span class="pu-gap">…</span>';
          h += '<button type="button" class="pu-page'
             + (p === PAGE ? " is-on" : "") + '" data-page="' + p + '"'
             + (p === PAGE ? ' aria-current="page"' : "")
             + ' aria-label="Page ' + p + '">' + p + "</button>";
          last = p;
        }
        h += '<button type="button" class="pu-page" data-page="' + (PAGE + 1)
           + '"' + (PAGE === pages ? " disabled" : "") + ">Next</button></div>";
      }
      h += '<div class="pu-pers"><span>Per page</span>';
      var opts = [25, 50, 100];
      for (i = 0; i < opts.length; i++) {
        h += '<button type="button" class="pu-per'
           + (PER === opts[i] ? " is-on" : "") + '" data-per="' + opts[i]
           + '">' + opts[i] + "</button>";
      }
      hosts[0].innerHTML = h + "</div>";
      for (i = 1; i < hosts.length; i++) hosts[i].innerHTML = hosts[0].innerHTML;
    }

    //  OPENING A CHILD LEAVES THIS PAGE.
    //
    //  The masjid asked for what their old system does: clicking a pupil
    //  opens that pupil's page. So the roll no longer draws a record in a
    //  drawer underneath itself — it navigates to portal/pupil/?id=, where
    //  the back button works, a refresh keeps you on the child, and the
    //  address can be handed to a colleague who is also signed in.
    //
    //  The audit row is written there, by madrasah_pupil_one(), exactly as
    //  it was written here. Nothing about who-read-what changes; only where
    //  the reading happens — and this screen now never calls it at all,
    //  which its suite asserts.
    //  TAKING A FILE OF CHILDREN OUT OF THE SYSTEM.
    //
    //  The database writes an audit row for every export, naming who, when,
    //  which columns and how many rows — see madrasah_roll_export. This end
    //  only has to be honest about what is about to happen, which is why the
    //  detailed one asks first and says the number out loud.
    //
    //  The filter sent is the STRUCTURED one, never the search box. A file
    //  whose contents depend on a string nobody recorded cannot be
    //  reproduced from its own audit row.
    function exportFilter() {
      var f = {};
      var c = el("pu-class"), sd = el("pu-side"),
          tc = el("pu-teacher"), st = el("pu-status");
      if (c && c.value)  f.class_id = c.value;
      if (sd && sd.value) f.gender = sd.value;
      if (tc && tc.value) f.teacher = tc.value;
      if (st && st.value) f.status = st.value;
      return f;
    }

    function csv(rows, head) {
      if (!rows.length) return "";
      var cols = [], k;
      for (k in rows[0]) { if (rows[0].hasOwnProperty(k)) cols.push(k); }
      function cell(v) {
        if (v === null || v === undefined) return "";
        v = String(v);
        //  A NAME WITH A COMMA IN IT IS NOT TWO COLUMNS. Quote anything that
        //  could be read as a separator, and double the quotes inside.
        return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }
      var out = [];
      //  THE TITLE BLOCK, FROM THE DATABASE.
      //  Built there, not here, and from the same values that went into the
      //  audit row - so the file cannot claim "the whole roll" while the
      //  audit says "one class of twelve". The file is the more convincing
      //  of the two, because it is the one somebody is holding.
      //
      //  It does mean this is no longer a CSV a script can read back. That
      //  is deliberate and was agreed: nothing here re-imports these files,
      //  and the people opening them are a committee in Excel, for whom an
      //  unlabelled grid of 552 children is worse than useless.
      if (head) {
        out.push(cell(head.masjid));
        out.push(cell(head.what));
        out.push(cell(head.taken));
        out.push(cell(head.filter));
        out.push(cell(head.count));
        out.push(cell(head.note));
        out.push("");
      }
      out.push(cols.join(","));
      for (var i = 0; i < rows.length; i++) {
        var line = [];
        for (var j = 0; j < cols.length; j++) line.push(cell(rows[i][cols[j]]));
        out.push(line.join(","));
      }
      //  A BOM, so Excel opens names with accents in them correctly rather
      //  than as mojibake. Every one of these files goes into Excel.
      return "\ufeff" + out.join("\r\n");
    }

    function takeFile(detail) {
      if (busy) return;
      busy = true;
      clearFail();
      sb.rpc("madrasah_roll_export", { p_detail: !!detail, p_filter: exportFilter() })
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          var rows = (res.data && res.data.rows) || [];
          var blob = new Blob([csv(rows, res.data && res.data.heading)], { type: "text/csv;charset=utf-8" });
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "Taiyabah-Masjid-"
                     + (detail ? "pupil-details-" : "register-")
                     + new Date().toISOString().slice(0, 10) + ".csv";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
          ASKING = false; OPENEX = false;
          drawExport(); drawAsk();
        })["catch"](function (e) {
          fail("That file could not be made. " + (e && e.message ? e.message : ""));
        })["finally"](function () { busy = false; });
    }

    //  ONE BUTTON, THEN AN EXPLAINED CHOICE.
    //
    //  Two bare buttons reading "Register list" and "Full list..." sat under
    //  the filters saying nothing about what they were, what was in them or
    //  who was allowed to press them. Somebody who had not been told would
    //  not know they produced files at all.
    //
    //  So: one "Export" button, and a panel that says in a sentence what each
    //  one contains and who may take it. The detailed one still asks its own
    //  confirming question afterwards, so 552 children's addresses take two
    //  deliberate steps to leave the building.
    var OPENEX = false;

    function drawExport() {
      var host = el("pu-export");
      if (!host) return;
      var isAdmin = ROLES.indexOf("admin") !== -1;
      var n = filtered().length;

      host.innerHTML = '<button type="button" class="btn btn-ghost pu-exbtn"'
        + ' data-take="open" aria-expanded="' + (OPENEX ? "true" : "false")
        + '">Export\u2026</button>';

      var panel = el("pu-expanel");
      if (!panel) return;
      if (!OPENEX) { panel.hidden = true; panel.innerHTML = ""; return; }
      panel.hidden = false;

      var who = n === 1 ? "1 pupil" : n + " pupils";
      var h = '<p class="pu-ex-lead">Three ways to take the '
            + esc(who) + " currently listed out of the system.</p>"
        + '<div class="pu-ex-opts">'

        + '<button type="button" class="pu-ex-opt" data-take="register">'
        + "<strong>Register list</strong>"
        + "<span>Reference, name, class and teacher. A spreadsheet, for a "
        + "class list or a mail merge. Anyone on the madrasah staff may "
        + "take this.</span></button>"

        + '<button type="button" class="pu-ex-opt" data-take="print">'
        + "<strong>Printable register</strong>"
        + "<span>The same names on headed paper with the date and blank "
        + "columns to tick \u2014 the thing you carry to a classroom. Opens "
        + "your printer; choose \u201cSave as PDF\u201d to keep it.</span></button>";

      if (isAdmin) {
        h += '<button type="button" class="pu-ex-opt is-guarded" data-take="ask">'
          + "<strong>Full details</strong>"
          + "<span>Adds each child\u2019s date of birth, address and a "
          + "parent\u2019s telephone number. Administrators only, and your "
          + "name is recorded against the file.</span></button>";
      } else {
        h += '<p class="pu-ex-note">A list including addresses and telephone '
          + "numbers is available to administrators only.</p>";
      }
      panel.innerHTML = h + "</div>"
        + '<p class="pu-ex-note">Medical notes, allergies and SEND are never '
        + "included in any of these.</p>";
    }

    function drawAsk() {
      var ask = el("pu-ask");
      if (!ask) return;
      if (!ASKING) { ask.hidden = true; ask.innerHTML = ""; return; }
      var n = filtered().length;
      //  SAY THE NUMBER AND THE COLUMNS BEFORE IT HAPPENS. An inline step
      //  rather than a browser dialog: a dialog blocks the page, is read out
      //  of order by a screen reader, and cannot be tested.
      ask.hidden = false;
      ask.innerHTML = "<p><strong>This makes a file of "
        + esc(n) + " " + (n === 1 ? "child" : "children")
        + "\u2019s details</strong> \u2014 name, reference, class, teacher, date "
        + "of birth, address and a parent\u2019s telephone number \u2014 and it "
        + "leaves the system when you save it. Medical notes, allergies and "
        + "SEND are never included. Your name and the time are recorded "
        + "against it.</p>"
        + '<div class="pu-ask-acts">'
        + '<button type="button" class="btn btn-gold" data-take="full">'
        + "Yes, download it</button>"
        + '<button type="button" class="btn btn-ghost" data-take="no">Cancel</button>'
        + "</div>";
    }

    //  THE PRINTABLE REGISTER.
    //
    //  A spreadsheet printout is a poor register: you cannot mark attendance
    //  on a CSV, and it arrives with no indication of which madrasah, which
    //  class or which week it is. This builds the thing that is actually
    //  carried to a classroom - headed, dated, with ruled columns to tick -
    //  and hands it to the browser's own printer, so "Save as PDF" works
    //  without this system learning how to make a PDF.
    //
    //  No new page and no new route: a block on this screen that only the
    //  print stylesheet shows.
    function printRegister() {
      var host = el("pu-print");
      if (!host) return;
      var rows = filtered();
      var cls = el("pu-class");
      var clsName = cls && cls.selectedIndex > 0
        ? cls.options[cls.selectedIndex].text : "All classes";
      var teacher = rows.length && rows[0].teacher ? rows[0].teacher : "";
      //  Only claim one teacher when the list really is one class.
      var sameTeacher = true;
      for (var t = 1; t < rows.length; t++) {
        if (rows[t].teacher !== rows[0].teacher) { sameTeacher = false; break; }
      }
      var when = new Date();
      var MM = ["January","February","March","April","May","June","July",
                "August","September","October","November","December"];
      var dateSaid = when.getDate() + " " + MM[when.getMonth()] + " " + when.getFullYear();

      var h = '<div class="pr-head">'
        + '<img class="pr-logo" src="../../img/masjid-logo.png" alt="">'
        + "<div><h1>Taiyabah Masjid \u2014 Madrasah</h1>"
        + "<p>Register \u2014 " + esc(clsName) + "</p></div>"
        + '<div class="pr-meta">'
        + (sameTeacher && teacher ? "<p>" + esc(teacher) + "</p>" : "")
        + "<p>" + esc(dateSaid) + "</p>"
        + "<p>" + esc(rows.length) + (rows.length === 1 ? " pupil" : " pupils")
        + "</p></div></div>"
        + '<table class="pr-table"><thead><tr>'
        + "<th>#</th><th>Reference</th><th>Name</th>"
        + (clsName === "All classes" ? "<th>Class</th>" : "")
        //  SIX BLANK COLUMNS. A madrasah week is five or six evenings, and a
        //  register with nowhere to write is a list.
        + "<th></th><th></th><th></th><th></th><th></th><th></th>"
        + "</tr></thead><tbody>";
      for (var i = 0; i < rows.length; i++) {
        h += "<tr><td>" + (i + 1) + "</td><td>" + esc(rows[i].legacy_ref || "")
          + "</td><td>" + esc(rows[i].name) + "</td>"
          + (clsName === "All classes"
              ? "<td>" + esc((rows[i].classes || []).join(", ")) + "</td>" : "")
          + "<td></td><td></td><td></td><td></td><td></td><td></td></tr>";
      }
      host.innerHTML = h + "</tbody></table>"
        + '<p class="pr-foot">Printed ' + esc(dateSaid)
        + ". This sheet carries names only \u2014 no medical or contact "
        + "details \u2014 so it may be carried between rooms.</p>";
      //  MOVE IT OUT TO body BEFORE PRINTING.
      //
      //  The print stylesheet's first version said `body > * { display:none
      //  !important }` and the whole screen printed anyway - masthead,
      //  figures, filters, Export button - with the register underneath it.
      //  The media query was applying; the rule was simply losing. admin/
      //  shell.css carries
      //
      //      body.has-ashell .shell { display:block !important; }
      //
      //  and when two !important declarations collide, specificity decides:
      //  (0,2,0) beats (0,0,1). Out-specifying it from here would be a race
      //  with a file this screen does not own.
      //
      //  So the block is moved to be a direct child of body, where nothing
      //  is fighting over it, and put back afterwards so the DOM the rest of
      //  the screen expects is unchanged.
      var host2 = el("pu-print");
      var home = host2.parentNode, mark = document.createComment("pu-print");
      home.insertBefore(mark, host2);
      document.body.appendChild(host2);
      //  The class scopes the print rules to THIS action. Without it they
      //  applied to any printing at all, so Ctrl+P on the roll produced a
      //  blank sheet - worse than an untidy one.
      document.body.className += " printing-register";
      OPENEX = false;
      drawExport(); drawAsk();
      try { window.print(); }
      finally {
        document.body.className =
          document.body.className.replace(/\s*printing-register/, "");
        home.insertBefore(host2, mark);
        mark.parentNode.removeChild(mark);
      }
    }

    //  HOW MANY THINGS ARE NARROWING THE LIST.
    //  Status is only counted when it is NOT the default: the screen opens
    //  on "on roll", and calling that a filter would mean the clear-all link
    //  is on screen permanently, saying "clear 1" before anybody has touched
    //  anything.
    function activeFilters() {
      var n = 0;
      var q = el("pu-q"), c = el("pu-class"), sd = el("pu-side"),
          tc = el("pu-teacher"), st = el("pu-status");
      if (q && q.value.trim()) n++;
      if (c && c.value) n++;
      if (sd && sd.value) n++;
      if (tc && tc.value) n++;
      if (st && st.value !== "on_roll") n++;
      return n;
    }

    function clearAll() {
      var ids = ["pu-q", "pu-class", "pu-side", "pu-teacher"];
      for (var i = 0; i < ids.length; i++) {
        var n = el(ids[i]);
        if (n) n.value = "";
      }
      var st = el("pu-status");
      if (st) st.value = "on_roll";   // back to the default, not to blank
      SORT = ""; SORTDIR = 1;
      resetPage(); closeMenu(); drawRows(); markSort();
    }

    function drawSummary() {
      var n = activeFilters();
      var b = el("pu-clearall");
      if (b) {
        b.hidden = (n === 0);
        b.textContent = n === 1 ? "Clear 1 filter" : "Clear " + n + " filters";
      }
      var x = el("pu-clearq"), q = el("pu-q");
      if (x && q) x.hidden = !q.value;
    }

    function goTo(id, amend) {
      if (!id) return;
      window.location.href = "../pupil/?id=" + encodeURIComponent(id)
                           + (amend ? "&amend=1" : "");
    }

    //  THE RECORD USED TO LIVE HERE.
    //
    //  drawRecord(), the amend form, save() and their helpers were roughly
    //  270 lines of this file. They moved to portal/pupil/ when the masjid
    //  asked for a page per child, and they are deleted rather than left
    //  behind commented out or merely unreachable: two copies of a form that
    //  writes a child's medical note is one copy too many, and the one
    //  nobody runs is the one that quietly rots.
    //
    // --- loading ------------------------------------------------------------
    function load() {
      return Promise.all([
        sb.rpc("madrasah_roll_health"),
        sb.rpc("madrasah_roll"),
        sb.rpc("madrasah_sibling_suggestions_list"),
        sb.rpc("madrasah_classes_list"),
        sb.rpc("madrasah_dob_to_check")
      ]).then(function (res) {
        if (res[0].error) throw new Error(res[0].error.message);
        HEALTH = res[0].data && res[0].data.allowed ? res[0].data : null;
        ROWS = (res[1].data && res[1].data.rows) || [];
        if (!(ROWS instanceof Array)) ROWS = [];
        SUGG = (res[2].data && res[2].data.rows) || [];
        //  The questionable dates arrive as a list and are turned into a
        //  lookup, so a row can say WHY without the list carrying a reason
        //  for all 552 children.
        DOBQ = {}; DOBN = 0;
        var dq = (res[4] && res[4].data && res[4].data.rows) || [];
        for (var d = 0; d < dq.length; d++) {
          DOBQ[dq[d].id] = dq[d].why; DOBN++;
        }
        //  THE TEACHERS ARE WHOEVER IS ACTUALLY TEACHING SOMEBODY HERE.
        //  A hard-coded list goes stale the day a teacher leaves, and a list
        //  fetched separately can disagree with the roll it filters. Built
        //  from the roll, it cannot.
        var seen = {}, names = [], t;
        for (t = 0; t < ROWS.length; t++) {
          var nm = ROWS[t].teacher;
          if (nm && !seen[nm]) { seen[nm] = 1; names.push(nm); }
        }
        names.sort();
        var tsel = el("pu-teacher");
        if (tsel && tsel.options.length <= 1) {
          for (t = 0; t < names.length; t++) {
            var to = document.createElement("option");
            to.value = names[t]; to.textContent = names[t];
            tsel.appendChild(to);
          }
        }

        var classes = (res[3].data && (res[3].data.rows || res[3].data)) || [];
        CLASSES = classes instanceof Array ? classes : [];
        var sel = el("pu-class");
        if (sel && classes instanceof Array && sel.options.length <= 1) {
          for (var i = 0; i < classes.length; i++) {
            var o = document.createElement("option");
            o.value = classes[i].id; o.textContent = classes[i].name;
            sel.appendChild(o);
          }
        }
        drawHealth(); drawSuggestions(); drawRows();
      })["catch"](function (e) {
        fail("The roll would not load. " + (e && e.message ? e.message : ""));
      });
    }

    function wire() {
      var q = el("pu-q"), c = el("pu-class");
      //  A filter change closes an open record. Leaving one open under a list
      //  it is no longer part of is how somebody reads the wrong child's
      //  medical note.
      //  Every narrowing goes back to page one. See resetPage().
      function refilter() { closeMenu(); resetPage(); drawRows(); }
      if (q) q.addEventListener("input", refilter);
      if (c) c.addEventListener("change", refilter);
      var sd = el("pu-side"), tc = el("pu-teacher"), st = el("pu-status");
      if (sd) sd.addEventListener("change", refilter);
      if (tc) tc.addEventListener("change", refilter);
      if (st) st.addEventListener("change", refilter);

      var cq = el("pu-clearq");
      if (cq) cq.addEventListener("click", function () {
        var q = el("pu-q");
        if (q) { q.value = ""; q.focus(); }
        refilter();
      });
      var ca = el("pu-clearall");
      if (ca) ca.addEventListener("click", clearAll);

      var add = el("pu-add");
      if (add) add.addEventListener("click", openAddPupil);
      var addBk = el("pu-add-bk");
      if (addBk) addBk.addEventListener("click", function (e) {
        if (e.target.id === "pa-save")   saveAddPupil();
        if (e.target.id === "pa-cancel") closeAddPupil();
      });

      var ex = el("pu-export-bk");
      if (ex) ex.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("[data-take]") : null;
        if (!b) return;
        var what = b.getAttribute("data-take");
        if (what === "open")       { OPENEX = !OPENEX; ASKING = false;
                                     drawExport(); drawAsk(); }
        else if (what === "register") { takeFile(false); }
        else if (what === "print")    { printRegister(); }
        else if (what === "ask")   { ASKING = true;  drawAsk(); }
        else if (what === "no")    { ASKING = false; drawAsk(); }
        else if (what === "full")  { takeFile(true); }
      });

      var figs = el("pu-figs");
      if (figs) figs.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("[data-need]") : null;
        if (!b) return;
        NEED = (NEED === b.getAttribute("data-need")) ? "" : b.getAttribute("data-need");
        closeMenu(); resetPage(); drawHealth(); drawRows();
      });

      var head = document.querySelector("#pu-table thead");
      if (head) head.addEventListener("click", function (e) {
        var sb2 = e.target.closest ? e.target.closest(".pu-sortable") : null;
        if (!sb2) return;
        var k = sb2.getAttribute("data-sort");
        if (SORT === k) { SORTDIR = -SORTDIR; } else { SORT = k; SORTDIR = 1; }
        //  Sorting reorders the whole result, so whichever page you were on
        //  no longer refers to the same children.
        resetPage(); closeMenu(); drawRows(); markSort();
      });

      //  One delegate for both pagers, since they carry identical markup.
      var pagers = document.querySelectorAll(".pu-pager");
      for (var pi = 0; pi < pagers.length; pi++) {
        pagers[pi].addEventListener("click", function (e) {
          var pb = e.target.closest ? e.target.closest(".pu-page") : null;
          var pr = e.target.closest ? e.target.closest(".pu-per") : null;
          if (pb && !pb.disabled) {
            PAGE = parseInt(pb.getAttribute("data-page"), 10) || 1;
            closeMenu(); drawRows();
            //  Going to page 2 from the bottom pager should not leave you
            //  looking at the bottom of page 2.
            var top = el("pu-roll");
            if (top && top.scrollIntoView) top.scrollIntoView(true);
          } else if (pr) {
            PER = parseInt(pr.getAttribute("data-per"), 10) || 50;
            resetPage(); closeMenu(); drawRows();
          }
        });
      }

      var body = el("pu-rows");
      if (body) {
        body.addEventListener("click", function (e) {
          //  THE BUTTON IS INSIDE THE ROW, AND THE ROW OPENS A CHILD.
          //
          //  Fall through and every menu click also opens a record — and
          //  opening a record calls madrasah_pupil_one(), which writes an
          //  audit row. An audit trail full of opens nobody performed is
          //  worse than useless the day somebody asks who read what.
          //
          //  IT IS THE `return` THAT PREVENTS THAT, NOT THE stopPropagation.
          //  The row's open handler is further down this same delegated
          //  listener, so there is nothing for a click to bubble TO and
          //  stopping propagation changes nothing — removing it leaves every
          //  check green, while removing the return fails two of them and
          //  puts madrasah_pupil_one in the call log. The stopPropagation
          //  stays as cheap insurance against a future listener on an
          //  ancestor, but it is not what is holding this up, and a comment
          //  that credited it would read exactly like a guard that runs.
          var act = e.target.closest ? e.target.closest(".pu-act") : null;
          if (act) {
            e.stopPropagation(); e.preventDefault();
            var atr = act.closest("tr.pu-row");
            var aid = atr ? atr.getAttribute("data-id") : null;
            MENU = (MENU === aid) ? null : aid;
            drawRows();
            return;
          }
          var mi = e.target.closest ? e.target.closest(".pu-mi") : null;
          if (mi) {
            e.stopPropagation();
            var what = mi.getAttribute("data-do");
            var rid = MENU;
            if (!what) { MENU = null; return; }   // a real link; let it go
            e.preventDefault();
            MENU = null;
            if (what === "open") { goTo(rid); }
            else if (what === "edit") { goTo(rid, true); }
            return;
          }
          var tr = e.target.closest ? e.target.closest("tr.pu-row") : null;
          if (tr) { goTo(tr.getAttribute("data-id")); }
        });
        body.addEventListener("keydown", function (e) {
          if (e.key !== "Enter" && e.key !== " ") return;
          var tr = e.target.closest ? e.target.closest("tr.pu-row") : null;
          if (tr) { e.preventDefault(); goTo(tr.getAttribute("data-id")); }
        });
      }


      var sg = el("pu-sugg");
      if (sg) sg.addEventListener("click", function (e) {
        var lk = e.target.closest ? e.target.closest(".pu-linkish") : null;
        if (lk) { SUGGOPEN = !SUGGOPEN; drawSuggestions(); return; }
        var b = e.target.closest ? e.target.closest("[data-join]") : null;
        if (!b || busy) return;
        var rowEl = b.closest("[data-sugg]");
        if (!rowEl) return;
        busy = true;
        sb.rpc("settle_sibling_suggestion", {
          p_id: rowEl.getAttribute("data-sugg"),
          p_join: b.getAttribute("data-join") === "1"
        }).then(function (res) {
          if (res.error) throw new Error(res.error.message);
          return load();
        })["catch"](function (err) {
          fail("That did not save. " + (err && err.message ? err.message : ""));
        })["finally"](function () { busy = false; });
      });
    }

    //  "+ ADD A PUPIL". save_madrasah_pupil() has always taken a fresh child
    //  with no id and inserted one — the only thing missing was a screen
    //  that reached it. Administrators only, the same as the function's own
    //  gate ("WRITING A CHILD IS ADMINISTRATORS ONLY" — 058): office staff
    //  with the madrasah role may see the roll but not add to it.
    function drawAddClasses() {
      var host = el("pa-classes");
      if (!host) return;
      host.innerHTML = CLASSES.length
        ? CLASSES.map(function (c) {
            return '<label><input type="checkbox" value="' + esc(c.id) + '">'
                 + esc(c.name) + "</label>";
          }).join("")
        : '<span class="pp-q">No classes exist yet — add one on the Classes '
          + "screen first, or save this child with none and add them to a "
          + "class afterwards.</span>";
    }

    function openAddPupil() {
      if (ROLES.indexOf("admin") === -1) return;
      ADDING = true;
      el("pa-first").value = ""; el("pa-last").value = "";
      el("pa-joined").value = new Date().toISOString().slice(0, 10);
      drawAddClasses();
      setErr("pu-add-error", "");
      show("pu-add-bk", true);
      el("pa-first").focus();
      el("pu-add-bk").scrollIntoView({ block: "nearest" });
    }

    function closeAddPupil() {
      ADDING = false;
      show("pu-add-bk", false);
    }

    function setErr(id, msg) {
      var n = el(id);
      if (!n) return;
      if (!msg) { n.hidden = true; n.textContent = ""; return; }
      n.textContent = msg; n.hidden = false;
    }

    function saveAddPupil() {
      if (busy) return;
      var first = el("pa-first").value.trim();
      if (!first) {
        setErr("pu-add-error", "A pupil needs at least a first name.");
        return;
      }
      var classIds = [];
      var boxes = document.querySelectorAll("#pa-classes input:checked");
      for (var i = 0; i < boxes.length; i++) classIds.push(boxes[i].value);

      busy = true;
      var btn = el("pa-save");
      if (btn) { btn.disabled = true; btn.textContent = "Adding\u2026"; }
      setErr("pu-add-error", "");
      sb.rpc("save_madrasah_pupil", { p: {
        first_name: first,
        last_name: el("pa-last").value.trim() || null,
        joined_on: el("pa-joined").value || null,
        class_ids: classIds
      }}).then(function (res) {
        if (res.error) throw new Error(res.error.message);
        closeAddPupil();
        //  STRAIGHT TO THE NEW CHILD'S OWN PAGE. Everything past a name, a
        //  join date and a class — medical, address, family — belongs there,
        //  the same split the roll already keeps for every existing pupil.
        window.location.href = "../pupil/?id=" + encodeURIComponent(res.data.id);
      })["catch"](function (e) {
        setErr("pu-add-error", "That did not save. " + (e && e.message ? e.message : ""));
      })["finally"](function () {
        busy = false;
        if (btn) { btn.disabled = false; btn.textContent = "Add this pupil"; }
      });
    }

    function mount(identity) {
      var roles = (identity && identity.roles) || [];
      //  Teachers as well as administrators. A teacher needs the roll to know
      //  who is in front of them and who to ring; what a teacher cannot do is
      //  join two families, which settle_sibling_suggestion refuses in
      //  Postgres, not here.
      if (roles.indexOf("admin") === -1 && roles.indexOf("madrasah") === -1) {
        //  THE SHELL'S OWN STRIP, not one inside the panel. The first version
        //  of this put the refusal inside #pu-panel - the very thing being
        //  withheld - so it could never be seen, and a teacher without the
        //  role got a blank screen and no explanation. Caught by the suite.
        var na = el("app-noaccess");
        if (na) {
          na.textContent = "This area is for madrasah staff. If you should be "
            + "able to see the roll, ask the office to add you.";
          na.hidden = false;
        }
        return;
      }
      ROLES = roles;
      var add = el("pu-add");
      if (add) add.hidden = roles.indexOf("admin") === -1;
      show("pu-panel", true);
      wire();
      return load();
    }

    return { mount: mount };
  })();
