/* ===========================================================================
   Taiyabah Masjid — Children's class registrations
   Bolton Central Islamic Society · Registered charity 1041569

   WHY THIS EXISTS
   ---------------
   Migration 190 records a parent registering a child for the Deeni Children's
   Programme (boys' and girls' groups) through the app. Without this page the
   only way to read them back would be SQL in the Supabase editor — which
   nobody in the office is going to run, so the registrations would pile up
   unread and the form would be a way of collecting a child's details for
   nothing. That exact mistake has already been made twice on this site (see
   volunteers/app.js and vacancy-applications/app.js) — this is the form it
   must not happen to, because what it collects is a child's health data.

   WHAT NEVER REACHES AN EMAIL. db/190 deliberately has NO notify trigger — a
   child's allergies and address must not travel through the notify webhook
   into an email or a push. This screen, behind the admin login, is the ONLY
   place a registration is ever read.

   WHO CAN OPEN IT
   ---------------
   Administrators only, not hall office. db/190 is explicit: this is children's
   special-category data, the committee's administrators read it and no one
   else. The database says the same in the RLS policies on
   child_class_registrations; this only decides what to draw. admin_shell_test.py
   fails if this canSee() and the sidebar's needs ever stop agreeing.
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
        sb.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle(),
        sb.from("user_roles").select("role").eq("user_id", user.id)
      ]).then(function (out) {
        var errs = [];
        if (out[0].error) errs.push("profiles — " + out[0].error.message);
        if (out[1].error) errs.push("user_roles — " + out[1].error.message);
        return {
          user: user,
          profile: out[0].data || {},
          roles: (out[1].data || []).map(function (r) { return r.role; }),
          errors: errs
        };
      });
    });
  }

  /* =========================================================================
     THE REGISTER

     A list of children, so the page leads with the plain question a parent or
     the office actually has — how many are registered in each group — and then
     the register itself. Every field the parent gave is here, because this is
     the only place any of it is read. The health fields are drawn in full.
     ======================================================================= */
  var register = (function () {
    var rows = [];
    var summary = {};
    var filter = "all";
    var search = "";
    var mounted = false;

    // ADMIN ONLY. Not hall_office — see this file's header and db/190's own.
    function canSee(identity) {
      return identity.roles.indexOf("admin") !== -1;
    }

    function esc(v) {
      return String(v === null || v === undefined ? "" : v)
        .replace(/[&<>"']/g, function (c) {
          return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;",
                    '"': "&quot;", "'": "&#39;" })[c];
        });
    }

    function when(iso) {
      if (!iso) return "—";
      var d = new Date(iso);
      if (isNaN(d)) return "—";
      // Built from the parts rather than toLocaleDateString: the office reads
      // this in Bolton and the browser's locale is not a promise.
      var m = ["Jan","Feb","Mar","Apr","May","Jun",
               "Jul","Aug","Sep","Oct","Nov","Dec"];
      return d.getDate() + " " + m[d.getMonth()] + " " + d.getFullYear();
    }

    // Twelve months after they registered, to the day — db/190's own retention
    // period (purge_old_child_class_registrations). The office should see when
    // a record is about to drop off rather than discover it afterwards.
    function goesOn(iso) {
      if (!iso) return "—";
      var d = new Date(iso);
      if (isNaN(d)) return "—";
      d.setFullYear(d.getFullYear() + 1);
      return when(d.toISOString());
    }

    //  THE TWO GROUPS, db/190's own CHECK (cc_programme_known) as words a
    //  person reads. Matches native/src/childclass.js's PROGRAMMES.
    var GROUP = { "deeni-boys": "Boys\u2019 group", "deeni-girls": "Girls\u2019 group" };
    var STATE = { registered: "Registered", withdrawn: "Withdrawn" };

    function isReg(r)  { return r.status === "registered"; }

    function matches(r) {
      if (filter === "boys")      return r.programme === "deeni-boys"  && isReg(r);
      if (filter === "girls")     return r.programme === "deeni-girls" && isReg(r);
      if (filter === "withdrawn") return r.status === "withdrawn";
      if (filter === "all") {
        if (!search) return true;
      }
      if (!search) return true;
      var hay = [r.child_name, r.emergency_name, r.emergency_phone, r.emergency_email,
                 r.comments, GROUP[r.programme] || r.programme, r.reference]
                  .join(" ").toLowerCase();
      return hay.indexOf(search) !== -1;
    }

    function counts() {
      function n(id, v) { var e = el(id); if (e) e.textContent = v; }
      n("cc-n-all",       rows.length);
      n("cc-n-boys",      rows.filter(function (r) { return r.programme === "deeni-boys"  && isReg(r); }).length);
      n("cc-n-girls",     rows.filter(function (r) { return r.programme === "deeni-girls" && isReg(r); }).length);
      n("cc-n-withdrawn", rows.filter(function (r) { return r.status === "withdrawn"; }).length);
    }

    function renderSummary() {
      var s = summary || {};
      var box = el("cc-sum");
      if (box) box.innerHTML =
        '<div class="big"><span class="n">' + (s.total || 0) + '</span>' +
          '<span class="k">Registered</span></div>' +
        '<div><span class="n">' + (s.boys || 0) + '</span>' +
          '<span class="k">Boys\u2019 group</span></div>' +
        '<div><span class="n">' + (s.girls || 0) + '</span>' +
          '<span class="k">Girls\u2019 group</span></div>' +
        '<div><span class="n">' + (s.withdrawn || 0) + '</span>' +
          '<span class="k">Withdrawn</span></div>';

      var ret = el("cc-retain");
      if (ret) ret.textContent =
        "This is a child's health information. Only administrators can see it, " +
        "it is never emailed, and each record is deleted twelve months after " +
        "the child was registered, automatically. Each card shows the date its " +
        "record goes.";
    }

    //  A yes/no field drawn so it never reads as a contradiction: the detail
    //  only ever sits beside a "yes", because db/190 refuses the other shape.
    function health(label, yes, detail) {
      if (!yes) return '<span class="cc-ok">' + esc(label) + ": none</span>";
      return '<span class="cc-flag">' + esc(label) + ": " +
             (detail ? esc(detail) : "yes (no detail given)") + "</span>";
    }

    function render() {
      counts();
      var list = el("cc-list");
      if (!list) return;
      var shown = rows.filter(matches);

      if (!shown.length) {
        list.innerHTML = '<div class="vol-empty">' +
          (rows.length ? "Nobody matches that." :
           "No child has been registered yet. The form is in the app under More \u2192 Madrasah \u2192 Children\u2019s classes.") +
          "</div>";
        return;
      }

      list.innerHTML = shown.map(function (r) {
        var reach = esc(r.emergency_name) +
          (r.emergency_relationship ? " (" + esc(r.emergency_relationship) + ")" : "") +
          ' &middot; <a href="tel:' + esc(String(r.emergency_phone || "").replace(/\s/g, "")) + '">' +
            esc(r.emergency_phone) + "</a>" +
          (r.emergency_email
            ? ' &middot; <a href="mailto:' + esc(r.emergency_email) + '">' + esc(r.emergency_email) + "</a>"
            : "");

        return '<div class="vol-row" data-ref="' + esc(r.reference) + '">' +
          '<div class="vol-top"><span class="vol-name">' + esc(r.child_name) +
            ' <span class="cc-age">\u00b7 age ' + esc(r.child_age) + "</span></span>" +
            '<span class="vol-ref">' + esc(r.reference) + "</span></div>" +
          '<div class="vol-facts">' +
            '<span class="' + (isReg(r) ? "hi" : "") + '">' +
              esc(STATE[r.status] || r.status) + "</span>" +
            "<span>" + esc(GROUP[r.programme] || r.programme) + "</span>" +
          "</div>" +
          '<div class="cc-addr">' + esc(r.home_address) + "</div>" +
          '<div class="cc-health">' +
            health("Allergies", r.allergies, r.allergies_detail) +
            health("Disabilities / additional needs", r.disabilities, r.disabilities_detail) +
          "</div>" +
          '<div class="vol-contact">' + reach + "</div>" +
          (r.comments ? '<div class="vol-skills">' + esc(r.comments) + "</div>" : "") +
          (r.note ? '<div class="vol-note">' + esc(r.note) + "</div>" : "") +
          '<div class="vol-skills" style="margin-top:6px;">Registered ' + esc(when(r.created_at)) +
            " &middot; deleted " + esc(goesOn(r.created_at)) + "</div>" +
          '<div class="vol-acts">' +
            (isReg(r)
              ? '<button type="button" data-act="withdrawn">Mark withdrawn</button>'
              : '<button type="button" data-act="registered">Back to registered</button>') +
            '<button type="button" data-act="note">Add a note</button>' +
            // A parent's erasure request, actionable. Deletes the row outright
            // (db/190's erase_child_class_registration), audited by reference.
            '<button type="button" data-act="erase" class="cc-danger">Erase</button>' +
          "</div>" +
        "</div>";
      }).join("");
    }

    // CSV holds a child's address and health notes, so it is a deliberate act
    // with a dated filename, never something that happens on load. Cells are
    // guarded against spreadsheet formula injection: a value beginning = + - @
    // (or a control char) is prefixed with an apostrophe so Excel/Sheets treats
    // it as text, not a formula — the names and comments are free text.
    function csv() {
      var head = ["Reference", "Group", "Child name", "Age", "Home address",
                  "Allergies", "Allergy detail", "Disabilities", "Disability detail",
                  "Emergency name", "Relationship", "Phone", "Email",
                  "Comments", "Status", "Office note", "Registered", "Deleted on"];
      function cell(v) {
        var t = v === null || v === undefined ? "" : String(v);
        if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
        return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
      }
      var body = rows.filter(matches).map(function (r) {
        return [r.reference, GROUP[r.programme] || r.programme, r.child_name, r.child_age,
                r.home_address,
                r.allergies ? "Yes" : "No", r.allergies_detail || "",
                r.disabilities ? "Yes" : "No", r.disabilities_detail || "",
                r.emergency_name, r.emergency_relationship, r.emergency_phone,
                r.emergency_email || "", r.comments || "",
                STATE[r.status] || r.status, r.note || "",
                when(r.created_at), goesOn(r.created_at)]
               .map(cell).join(",");
      });
      return head.join(",") + "\n" + body.join("\n") + "\n";
    }

    function load() {
      setError("cc-error", "");
      return Promise.all([
        sb.from("child_class_registrations")
          .select("reference, programme, child_name, child_age, home_address, " +
                  "allergies, allergies_detail, disabilities, disabilities_detail, " +
                  "emergency_name, emergency_relationship, emergency_phone, " +
                  "emergency_email, comments, status, note, created_at")
          .order("created_at", { ascending: false }),
        sb.rpc("child_class_registration_summary")
      ]).then(function (out) {
        if (out[0].error) throw out[0].error;
        rows = out[0].data || [];
        summary = (out[1] && out[1].data) || {};
        renderSummary();
        render();
      }).catch(function (err) {
        setError("cc-error",
          "Couldn't load the register. " + (err.message || ""));
      });
    }

    function wire() {
      if (mounted) return;
      mounted = true;

      var tabs = el("cc-tabs");
      if (tabs) tabs.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest(".bk-tab") : null;
        if (!b) return;
        filter = b.getAttribute("data-filter");
        Array.prototype.forEach.call(tabs.querySelectorAll(".bk-tab"), function (t) {
          t.classList.toggle("on", t === b);
        });
        render();
      });

      var box = el("cc-search");
      if (box) box.addEventListener("input", function () {
        search = (box.value || "").trim().toLowerCase();
        render();
      });

      var list = el("cc-list");
      if (list) list.addEventListener("click", function (e) {
        var btn = e.target.closest ? e.target.closest("button[data-act]") : null;
        if (!btn) return;
        var row = btn.closest(".vol-row");
        if (!row) return;
        var ref = row.getAttribute("data-ref");
        var act = btn.getAttribute("data-act");

        function lock(on) {
          Array.prototype.forEach.call(row.querySelectorAll("button"), function (b) {
            b.disabled = on;
          });
        }
        function failed(err) {
          setError("cc-error", "Couldn't do that. " + (err && err.message || ""));
          lock(false);
        }

        // ERASE — a parent's right, and irreversible, so it asks first and goes
        // through db/190's own admin-only RPC rather than a table delete.
        if (act === "erase") {
          if (!window.confirm("Erase this registration for good? This deletes the " +
              "child's details and cannot be undone. Use this for an erasure request.")) return;
          lock(true);
          sb.rpc("erase_child_class_registration", { p_reference: ref }).then(function (res) {
            if (res.error) throw res.error;
            return load();
          }).catch(failed);
          return;
        }

        // ADD A NOTE — the office's own working note, nothing the parent sees.
        if (act === "note") {
          var cur = "";
          var found = rows.filter(function (r) { return r.reference === ref; })[0];
          if (found) cur = found.note || "";
          var note = window.prompt("Office note for this registration (only the office sees it):", cur);
          if (note === null) return;            // cancelled
          lock(true);
          sb.from("child_class_registrations")
            .update({ note: note || null }).eq("reference", ref)
            .then(function (res) {
              if (res.error) throw res.error;
              return load();
            }).catch(failed);
          return;
        }

        // STATUS — registered <-> withdrawn, the only two db/190 allows. A
        // direct update of the two columns the office is granted (status, note),
        // never the child's own details; a correction is a fresh submission.
        lock(true);
        sb.from("child_class_registrations")
          .update({ status: act }).eq("reference", ref)
          .then(function (res) {
            if (res.error) throw res.error;
            return load();
          }).catch(failed);
      });

      var dl = el("cc-csv");
      if (dl) dl.addEventListener("click", function () {
        var blob = new Blob([csv()], { type: "text/csv;charset=utf-8" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "children-class-registrations-" +
                     new Date().toISOString().slice(0, 10) + ".csv";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      });
    }

    return {
      mount: function (identity) {
        var panel = el("cc-panel");
        var noaccess = el("app-noaccess");
        if (!canSee(identity)) {
          if (panel) panel.hidden = true;
          if (noaccess) noaccess.hidden = false;
          return;
        }
        if (noaccess) noaccess.hidden = true;
        if (panel) panel.hidden = false;
        wire();
        load();
      }
    };
  })();

  function renderApp(identity) {
    //  THE RAIL. Mounted here and nowhere else: this function runs only once
    //  the page knows who is signed in, so the list of areas can never be
    //  drawn for somebody who is not. It is a convenience, not a permission —
    //  see admin/shell.js.
    if (window.AdminShell) {
      AdminShell.mount({
        current: 'childclasses',
        title:   'Children\u2019s classes',
        roles:   identity.roles || [],
        name:    (identity.profile && identity.profile.full_name) || "",
        email:   (identity.user && identity.user.email) || ""
      });
    }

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
    try { register.mount(identity); } catch (e) {
      if (window.console) console.warn("children's class register panel unavailable:", e);
    }
  }

  // Decides where to send someone once their password has been accepted.
  function routeAfterPassword() {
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
