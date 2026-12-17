  /* =========================================================================
     SAFEGUARDING CONCERNS & INCIDENTS

     091 built raise_concern() and let a teacher send one from the Register
     screen in confidence. 179 is the other half: this is the screen that
     reads them back, and the only thing on this whole site that can.

     madrasah_concerns_list() (092) already refuses anybody who is not a
     verified administrator at two-step, so the gate below is a kindness, not
     a lock — the database is the lock. What this screen must not do is
     invent a way to read one that the database has not already agreed to.

     WHAT_HAPPENED IS SHOWN, NEVER EDITED. A concern is an observation someone
     made, not a form a administrator fills in; the only things this screen
     writes are the status and an outcome note — see update_concern_status()
     (179). There is no "edit" on the observation itself anywhere here.

     NEW AND ACKNOWLEDGED ARE SHOWN FIRST, by default. A masjid this size may
     have one of these a term; the day one has thirty sitting as "closed"
     from last year, those should not be what greets the person who opens
     this screen looking for the one that just came in.
     ======================================================================= */
  var concerns = (function () {

    var ROWS = [];
    var STATUS = "open";      // "open" (new+acknowledged), "", or one status
    var OPEN_ID = null;       // which row's action panel is expanded
    var busy = false;

    function el(id) { return document.getElementById(id); }
    function esc(s) {
      return String(s === null || s === undefined ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
    function show(id, on) { var n = el(id); if (n) n.hidden = !on; }
    function fail(msg) {
      var n = el("cn-error");
      if (!n) return;
      n.textContent = msg; n.hidden = false;
    }
    function clearFail() { show("cn-error", false); }

    var STATUS_SAYS = {
      new: "New", acknowledged: "Acknowledged",
      actioned: "Actioned", closed: "Closed"
    };

    function when(iso) {
      if (!iso) return "\u2014";
      var d = new Date(iso);
      if (isNaN(d)) return "\u2014";
      var MM = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      var hh = d.getHours(), mm = d.getMinutes();
      return d.getDate() + " " + MM[d.getMonth()] + " " + d.getFullYear() + ", "
        + (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
    }

    // --- the list ------------------------------------------------------
    function matches(r) {
      if (STATUS === "open") return r.status === "new" || r.status === "acknowledged";
      if (STATUS === "") return true;
      return r.status === STATUS;
    }
    function filtered() {
      var out = [];
      for (var i = 0; i < ROWS.length; i++) if (matches(ROWS[i])) out.push(ROWS[i]);
      return out;
    }

    function counts() {
      var c = { all: ROWS.length, open: 0, new: 0, acknowledged: 0, actioned: 0, closed: 0 };
      for (var i = 0; i < ROWS.length; i++) {
        var s = ROWS[i].status;
        if (c[s] !== undefined) c[s]++;
        if (s === "new" || s === "acknowledged") c.open++;
      }
      return c;
    }

    function drawFigures() {
      var host = el("cn-figs");
      if (!host) return;
      var c = counts();
      function fig(key, n, label, tone) {
        var on = STATUS === key;
        return '<button type="button" class="cn-fig' + (tone ? " " + tone : "")
             + (on ? " is-on" : "") + '" data-status="' + esc(key) + '">'
             + "<b>" + esc(n) + "</b><span>" + esc(label) + "</span></button>";
      }
      host.innerHTML =
          fig("open", c.open, "Open", c.open ? "bad" : "")
        + fig("", c.all, "All", "")
        + fig("closed", c.closed, "Closed", "");
    }

    function childLine(r) {
      if (!r.child) {
        return '<span class="cn-q">Not about a named child</span>';
      }
      return esc(r.child) + (r.class ? " \u2014 " + esc(r.class) : "");
    }

    function actionBox(r) {
      var opts = ["new", "acknowledged", "actioned", "closed"].map(function (s) {
        return '<option value="' + s + '"' + (s === r.status ? " selected" : "")
          + ">" + STATUS_SAYS[s] + "</option>";
      }).join("");
      return '<div class="cn-action">'
        + '<label class="cn-fld"><span>Status</span>'
        + '<select class="cn-status-pick" data-id="' + esc(r.id) + '">' + opts + "</select></label>"
        + '<label class="cn-fld wide"><span>Outcome / what was done</span>'
        + '<textarea class="cn-outcome" data-id="' + esc(r.id) + '" maxlength="2000" '
        + 'placeholder="What was done about it, and by whom">' + esc(r.outcome_note || "")
        + "</textarea></label>"
        + '<div class="cn-acts">'
        + '<button type="button" class="btn btn-gold cn-save" data-id="' + esc(r.id) + '">Save</button>'
        + '<button type="button" class="btn btn-ghost cn-cancel" data-id="' + esc(r.id) + '">Cancel</button>'
        + "</div></div>";
    }

    function cardFor(r) {
      var isOpen = OPEN_ID === r.id;
      return '<article class="cn-card cn-is-' + esc(r.status) + '" data-id="' + esc(r.id) + '">'
        + '<div class="cn-top">'
        + '<span class="cn-ref">' + esc(r.reference) + "</span>"
        + '<span class="cn-status cn-status-' + esc(r.status) + '">' + STATUS_SAYS[r.status] + "</span>"
        + "</div>"
        + '<div class="cn-meta">' + when(r.raised_at) + " \u00b7 raised by "
        + esc(r.raised_by_name || "a member of staff") + "</div>"
        + '<div class="cn-child">' + childLine(r) + "</div>"
        + (r.when_it_happened
            ? '<div class="cn-meta">When it happened: ' + esc(r.when_it_happened) + "</div>" : "")
        + '<p class="cn-what">' + esc(r.what_happened) + "</p>"
        + (r.outcome_note && !isOpen
            ? '<p class="cn-outcome-said"><b>Outcome:</b> ' + esc(r.outcome_note) + "</p>" : "")
        + (isOpen
            ? actionBox(r)
            : '<div class="cn-acts"><button type="button" class="btn btn-ghost cn-open" '
              + 'data-id="' + esc(r.id) + '">Acknowledge / action this</button></div>')
        + "</article>";
    }

    function drawRows() {
      var host = el("cn-rows");
      if (!host) return;
      var rows = filtered();
      host.innerHTML = rows.map(cardFor).join("");
      var empty = el("cn-empty");
      if (empty) {
        empty.hidden = rows.length > 0;
        empty.textContent = ROWS.length
          ? "Nothing matches that."
          : "No safeguarding concerns have been raised.";
      }
    }

    // --- loading ---------------------------------------------------------
    function load() {
      return sb.rpc("madrasah_concerns_list", {}).then(function (res) {
        if (res.error) throw new Error(res.error.message);
        var d = res.data || {};
        if (d.allowed === false) {
          ROWS = [];
          fail("Safeguarding concerns are for administrators who have "
             + "completed two-step verification.");
          return;
        }
        clearFail();
        ROWS = d.rows || [];
        drawFigures(); drawRows();
      })["catch"](function (e) {
        fail("The concerns would not load. " + (e && e.message ? e.message : ""));
      });
    }

    function saveStatus(id) {
      if (busy) return;
      var sel = document.querySelector('.cn-status-pick[data-id="' + id + '"]');
      var txt = document.querySelector('.cn-outcome[data-id="' + id + '"]');
      var status = sel ? sel.value : "new";
      var note = txt ? txt.value : "";
      busy = true; clearFail();
      sb.rpc("update_concern_status",
             { p_id: id, p_status: status, p_outcome_note: note })
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          OPEN_ID = null;
          return load();
        })["catch"](function (e) {
          fail("That could not be saved. " + (e && e.message ? e.message : ""));
        })["finally"](function () { busy = false; });
    }

    function wire() {
      var figs = el("cn-figs");
      if (figs) figs.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("[data-status]") : null;
        if (!b) return;
        STATUS = b.getAttribute("data-status");
        drawFigures(); drawRows();
      });

      var host = el("cn-rows");
      if (host) host.addEventListener("click", function (e) {
        var open = e.target.closest ? e.target.closest(".cn-open") : null;
        if (open) { OPEN_ID = open.getAttribute("data-id"); drawRows(); return; }
        var cancel = e.target.closest ? e.target.closest(".cn-cancel") : null;
        if (cancel) { OPEN_ID = null; drawRows(); return; }
        var save = e.target.closest ? e.target.closest(".cn-save") : null;
        if (save) { saveStatus(save.getAttribute("data-id")); return; }
      });
    }

    function mount(identity) {
      var roles = (identity && identity.roles) || [];
      if (roles.indexOf("admin") === -1) {
        var na = el("app-noaccess");
        if (na) {
          na.textContent = "Safeguarding concerns are for administrators at "
            + "two-step verification. If you should be able to see this, ask "
            + "another administrator.";
          na.hidden = false;
        }
        return;
      }
      show("cn-panel", true);
      wire();
      return load();
    }

    return { mount: mount };
  })();
