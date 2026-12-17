/* ===========================================================================
   Taiyabah Masjid — User access
   Bolton Central Islamic Society · Registered charity 1041569

   WHY THIS EXISTS
   ---------------
   Until this screen, adding a volunteer or making somebody an administrator
   meant opening the Supabase SQL editor. That is not a handover; it is a
   dependency on one person being reachable. Planned 8 September, built on the
   12th because the new admin dashboard put "1 without 2FA" on the front page
   and there was nowhere to go and fix it.

   THE RULE THAT SHAPES ALL OF IT
   ------------------------------
   An invite records the role that is INTENDED. The role is not granted until
   the person has signed in and set up an authenticator.

   That is not caution for its own sake. 011_require_two_step.sql refuses to
   run while any role-holder lacks an authenticator, and the standing rule is
   to re-run 011 after every migration — so granting a role to somebody who
   then takes a fortnight to enrol would block all database work for that
   fortnight. Writing the intention down instead means an invite nobody
   accepts never creates a privileged account at all.

   WHAT THIS PAGE DOES NOT DECIDE
   ------------------------------
   Whether you may see the list, whether a role change is allowed, whether the
   last two administrators can be removed. All of that is in Postgres:
   staff_list(), set_person_roles(), and the keep_two_admins trigger. This
   page draws the answer and shows the refusal.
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
     THE CLAIM
     ======================================================================= */
  /* =========================================================================
     THE VOLUNTEER LIST

     WHAT THIS PAGE IS FOR. Migration 023 stores registrations. Until this
     page existed there was exactly one way to read them back: SQL in the
     Supabase editor — which nobody in the office is going to run, so the
     registrations would pile up unread and the form would have been a way of
     collecting people's mobile numbers for nothing.

     That mistake has now been made twice on this site: the course sign-ups in
     September, and Gift Aid the same week. Turning a form on and giving a
     human a way to read it back are two jobs, and only the first one feels
     finished.

     THE QUESTION THE COMMITTEE ACTUALLY ASKED is not "who registered" but
     "have we got enough people to open?" — so the counts are at the top and
     the list is underneath, rather than the other way round.
     ======================================================================= */
  /* =========================================================================
     WHO CAN GET IN

     Everything on this screen used to need somebody opening the Supabase SQL
     editor. That is not a handover — it is a dependency on one person.

     WHAT THE PAGE DOES NOT DECIDE. Whether you may see this list, whether a
     role change is allowed, whether an administrator can be removed: all of
     that is settled in Postgres by staff_list(), set_person_roles() and the
     keep_two_admins trigger. The buttons below are refused by the database
     when they should be, and the page shows what it said. A guard that lives
     only here is not a guard.
     ======================================================================= */
  var access = (function () {
    var data = { people: [], invites: [], admins: 0, me: null };
    var mounted = false;
    // Which person's page is open, if any. Held here rather than in the DOM so
    // that load(), which runs after every change, can redraw the open page with
    // the new answer instead of leaving it showing what was true a moment ago.
    var openId = null;

    // "" means everyone. Held here, not read fresh off the <select> each
    // render, so a reload triggered by load() (after every change) keeps
    // showing whichever group was open rather than snapping back to "All".
    var roleFilter = "";

    function canSee(identity) { return identity.roles.indexOf("admin") !== -1; }

    function esc(v) {
      return String(v === null || v === undefined ? "" : v)
        .replace(/[&<>"']/g, function (c) {
          return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;",
                    '"': "&quot;", "'": "&#39;" })[c];
        });
    }

    // Roles in plain English. Nobody in a masjid office should have to know
    // what "hall_office" means to work out who can do what.
    var SAYS = {
      admin:       "Global Admin",
      hall_office: "Hall bookings and nikāḥ",
      madrasah:    "Madrasah",
      //  db/132.
      imam:        "Imam Role",
      //  db/178/179.
      safeguarding_lead: "Safeguarding Lead",
      //  KEPT, though nothing grants it any more. Until 18 September the
      //  "Madrasah" tick box wrote `teacher`, and if any account anywhere
      //  still holds it this list is what stops that row rendering the raw
      //  word at somebody in the office. It is never offered; it is only
      //  ever read back. Deliberately NOT plain "Madrasah" - that is the
      //  office role two lines up, which sees every child and family;
      //  `teacher` only ever saw the classes that one person taught, and
      //  the two must not read the same on a tile or in this filter.
      teacher:     "Madrasah (Teacher)",
      parent:      "Parent"
    };

    var MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    function when(iso) {
      if (!iso) return "never";
      var d = new Date(iso);
      if (isNaN(d)) return "never";
      var days = Math.floor((Date.now() - d) / 86400000);
      if (days <= 0) return "today";
      if (days === 1) return "yesterday";
      if (days < 30) return days + " days ago";
      return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
    }

    function say(id, msg, isError) {
      var box = el(id);
      if (!box) return;
      if (!msg) { box.hidden = true; box.textContent = ""; return; }
      box.textContent = msg;
      box.hidden = false;
      box.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function renderSummary() {
      var box = el("acc-sum");
      if (!box) return;
      var staff = data.people.filter(function (p) {
        return (p.roles || []).some(function (r) { return r !== "parent"; });
      });
      var no2fa = staff.filter(function (p) { return !p.two_step; }).length;
      box.innerHTML =
        '<div><span class="n">' + staff.length + '</span><span class="k">Staff accounts</span></div>' +
        '<div><span class="n">' + data.admins + '</span><span class="k">Administrators</span></div>' +
        '<div class="' + (no2fa ? "" : "big") + '"><span class="n" style="' +
          (no2fa ? "color:var(--danger);" : "") + '">' + no2fa +
          '</span><span class="k">Without two-step</span></div>';
    }

    function renderPending() {
      var lab = el("acc-pending-lab"), box = el("acc-pending");
      if (!box) return;
      if (!data.invites.length) { box.innerHTML = ""; if (lab) lab.hidden = true; return; }
      if (lab) lab.hidden = false;
      box.innerHTML = data.invites.map(function (i) {
        return '<div class="acc-row" data-email="' + esc(i.email) + '">' +
          '<div class="acc-top"><span class="acc-name">' + esc(i.name || i.email) + "</span>" +
            '<span class="acc-meta">' + (i.expired ? "expired" : "invited " + esc(when(i.invited_at))) + "</span></div>" +
          '<div class="acc-mail">' + esc(i.email) +
            (i.phone ? " &middot; " + esc(i.phone) : "") + "</div>" +
          '<div class="acc-chips">' +
            (i.roles || []).map(function (r) {
              return '<span class="can">' + esc(SAYS[r] || r) + "</span>"; }).join("") +
            '<span>' + (i.expired ? "Link no longer works" : "Not accepted yet") + "</span>" +
            (i.incomplete ? '<span class="no2fa">Missing a name or a number</span>' : "") + "</div>" +
          '<div class="acc-meta">' +
            (i.incomplete
              // The database refuses to grant roles from an invitation with no
              // name and no number, which is every invitation made before that
              // became a requirement. Saying so here beats somebody waiting a
              // week for an invite that was never going to work.
              ? "This was made before a name and a number were required, so it will " +
                "not work. Cancel it and invite them again."
              : "Nothing is granted until they sign in and set up an authenticator.") +
          "</div>" +
          '<div class="acc-acts"><button type="button" data-act="cancel">Cancel this invitation</button></div>' +
        "</div>";
      }).join("");
    }

    function staffOnly() {
      return data.people.filter(function (p) {
        return (p.roles || []).some(function (r) { return r !== "parent"; });
      });
    }

    function person(id) {
      return staffOnly().filter(function (p) { return p.id === id; })[0];
    }

    /* The last two administrators cannot have the role taken away. Said on the
       screen rather than letting somebody press it and read an error: the
       database refuses it either way, but being told first is better. */
    function lastTwoAdmins(p) {
      return (p.roles || []).indexOf("admin") !== -1 && data.admins <= 2;
    }

    /* ---- the tiles -------------------------------------------------------
       A tile is a <button>, not a div with a click handler: that is what
       gives it keyboard focus, Enter and Space, and a role a screen reader
       announces. Everything that can be DONE to somebody lives on their own
       page — a grid of tiles each carrying a Suspend button is a grid of
       things to press by accident. */
    // ROLE_ORDER fixes the dropdown's order so it reads the same every time
    // rather than however staff_list() happened to sort that page's roles —
    // "Everything" first because that is the group the office asked to tell
    // apart from the rest, "Madrasah (old)" last because nothing grants it
    // any more (see SAYS above) and a filter for it should read as the
    // leftover category it is.
    var ROLE_ORDER = ["admin", "hall_office", "madrasah", "imam",
                      "safeguarding_lead", "teacher"];

    /* The dropdown only ever offers a role somebody on THIS page actually
       holds — an empty "Imams' questions" filter is a dead end, not a useful
       choice, at a masjid that has not granted it to anyone yet. */
    function renderRoleFilter(staff) {
      var sel = el("acc-role-filter");
      if (!sel) return;
      var present = {};
      staff.forEach(function (p) {
        (p.roles || []).forEach(function (r) { if (r !== "parent") present[r] = true; });
      });
      var prev = roleFilter;
      sel.innerHTML = '<option value="">All staff</option>' +
        ROLE_ORDER.filter(function (r) { return present[r]; }).map(function (r) {
          return '<option value="' + esc(r) + '">' + esc(SAYS[r] || r) + "</option>";
        }).join("");
      // The role just filtered on can stop existing (its last holder was
      // edited away) while this dropdown is still open on it. Falling back
      // to "All staff" beats a <select> showing a value it no longer offers.
      sel.value = present[prev] ? prev : "";
      roleFilter = sel.value;
    }

    function renderPeople() {
      var box = el("acc-list");
      if (!box) return;
      var staff = staffOnly();
      renderRoleFilter(staff);
      if (roleFilter) {
        staff = staff.filter(function (p) {
          return (p.roles || []).indexOf(roleFilter) !== -1;
        });
      }
      if (!staff.length) {
        box.innerHTML = '<div class="acc-empty">' +
          (roleFilter ? "Nobody has that role." : "No staff accounts yet.") + "</div>";
        return;
      }

      box.innerHTML = staff.map(function (p) {
        var roles = (p.roles || []).filter(function (r) { return r !== "parent"; });
        var needs = p.needs || [];
        var noPhone = needs.indexOf("phone") !== -1;

        return '<button type="button" class="acc-tile' + (p.is_me ? " me" : "") +
                 (p.active === false ? " off" : "") + '" data-id="' + esc(p.id) + '">' +
          '<span class="t-name">' + esc(p.name || "(no name yet)") +
            (p.is_me ? ' <span class="t-you">&mdash; you</span>' : "") + "</span>" +
          '<span class="acc-chips t-chips">' +
            (roles.length
              ? roles.map(function (r) { return '<span class="can">' + esc(SAYS[r] || r) + "</span>"; }).join("")
              : '<span>No access</span>') +
            (p.active === false ? "<span>Suspended</span>" : "") +
          "</span>" +
          '<span class="t-lines">' +
            '<span class="t-line">' + esc(p.email || "no email") + "</span>" +
            '<span class="t-line">' +
              (noPhone ? '<span class="gap">No phone number</span>' : "<b>" + esc(p.phone) + "</b>") +
            "</span>" +
          "</span>" +
          '<span class="acc-chips t-chips">' +
            (p.two_step
              ? '<span class="ok2fa">Two-step on</span>'
              : '<span class="no2fa">No authenticator</span>') +
          "</span>" +
          '<span class="t-more">Open &rarr;</span>' +
        "</button>";
      }).join("");
    }

    /* ---- one person ------------------------------------------------------ */
    /* Opening and closing a person's page is where everything transient gets
       cleared — NOT in renderPerson(). renderPerson runs again after every
       save, because load() redraws with the new answer, and the first version
       cleared the messages and hid the reset link in the same breath. The
       result was a "Contact details saved" that appeared and vanished in the
       same frame, and a reset link that flashed and disappeared before it
       could be copied. Drawing and resetting are two jobs. */
    function freshPage() {
      say("pp-error", ""); say("pp-ok", "");
      var r = el("pp-pw-result"); if (r) r.hidden = true;
      var a = el("pp-pw-new"),  b = el("pp-pw-again");
      if (a) a.value = ""; if (b) b.value = "";
    }

    function showList() {
      openId = null;
      freshPage();
      el("acc-list-view").hidden = false;
      el("acc-person-view").hidden = true;
      window.scrollTo(0, 0);
    }

    function showPerson(id) {
      var p = person(id);
      if (!p) return;
      openId = id;
      freshPage();
      el("acc-list-view").hidden = true;
      el("acc-person-view").hidden = false;
      renderPerson();
      window.scrollTo(0, 0);
    }

    function renderPerson() {
      var p = person(openId);
      // The person can vanish under us: load() runs after every change, and a
      // suspended-then-role-stripped account drops out of the staff list. Going
      // back to the list beats rendering a page of blanks.
      if (!p) { showList(); return; }

      var roles = (p.roles || []).filter(function (r) { return r !== "parent"; });
      var needs = p.needs || [];

      el("pp-name").textContent = p.name || "(no name yet)";
      el("pp-mail").textContent = p.email || "";

      el("pp-chips").innerHTML =
        (roles.length
          ? roles.map(function (r) { return '<span class="can">' + esc(SAYS[r] || r) + "</span>"; }).join("")
          : '<span>No access</span>') +
        (p.two_step ? '<span class="ok2fa">Two-step on</span>'
                    : '<span class="no2fa">No authenticator</span>') +
        (p.active === false ? "<span>Suspended</span>" : "");

      el("pp-edit-name").value  = p.name || "";
      el("pp-edit-phone").value = p.phone || "";
      el("pp-edit-email").value = p.email || "";

      /* Your own password you change. Somebody else's you cannot touch — you
         can only send them a link to change it themselves. */
      el("pp-pw-mine").hidden   = !p.is_me;
      el("pp-pw-theirs").hidden = !!p.is_me;
      el("pp-pw-why").innerHTML = p.is_me
        ? "Changing it here signs nothing else out. Your authenticator is " +
          "separate and is not affected."
        : "You cannot see or set " +
          (p.name ? esc(p.name) + "&rsquo;s" : "their") + " password, and " +
          "neither can anybody else at the masjid. Sending a link lets them " +
          "choose a new one themselves &mdash; which is the only version of this " +
          "that leaves their sign-ins meaning anything.";

      var gap = el("pp-contact-gap");
      if (needs.indexOf("phone") !== -1) {
        gap.hidden = false;
        gap.innerHTML = "There is no phone number on this account. The masjid needs one " +
          "for every staff account &mdash; it is how somebody gets hold of them when an " +
          "account is stuck, and it is what makes handover possible.";
      } else {
        gap.hidden = true;
      }

      // Your own roles: not editable, by the same rule the database enforces.
      el("pp-roles-edit").hidden = !!p.is_me;
      el("pp-roles-mine").hidden = !p.is_me;
      Array.prototype.forEach.call(document.querySelectorAll(".pp-r"), function (c) {
        c.checked = roles.indexOf(c.value) !== -1;
      });

      el("pp-signin").innerHTML =
        fact("Two-step", p.two_step ? "On" : "Not set up", !p.two_step) +
        fact("Last signed in", when(p.last_in)) +
        fact("Account made", when(p.since)) +
        (p.two_step ? "" :
          '<div class="pp-warn">Until they set up an authenticator this account blocks ' +
          'every future change to the database. Nobody can do it for them &mdash; they ' +
          'have to sign in and scan the square.</div>');

      el("pp-access").innerHTML =
        fact("Status", p.active === false ? "Suspended" : "Active", p.active === false) +
        fact("Email address", esc(p.email) || "&mdash;") +
        fact("Phone", p.phone
          ? '<a href="tel:' + esc(String(p.phone).replace(/[^0-9+]/g, "")) + '">' + esc(p.phone) + "</a>"
          : "not on file", !p.phone);

      var acts = el("pp-access-acts"), note = el("pp-access-note");
      if (p.is_me) {
        acts.innerHTML = "";
        note.textContent = "You cannot suspend your own account.";
      } else if (p.active === false) {
        acts.innerHTML = '<button type="button" class="go" data-act="restore">Restore access</button>';
        note.textContent = "";
      } else {
        var stuck = lastTwoAdmins(p);
        acts.innerHTML = '<button type="button" class="no" data-act="suspend"' +
          (stuck ? " disabled" : "") + ">Suspend this account</button>";
        note.textContent = stuck
          ? "One of the last two administrators. The masjid must keep two, so this " +
            "cannot be suspended until somebody else is made an administrator."
          : "";
      }
    }

    /* `v` is HTML, not text — some facts carry a tel: link. Every caller is
       responsible for escaping what it puts in, and each one does. Written
       here so the next person reading it does not have to work that out from
       the call sites. */
    function fact(k, v, bad) {
      return '<div class="pp-fact"><span class="k">' + esc(k) + "</span>" +
             '<span class="v' + (bad ? " gap" : "") + '">' + v + "</span></div>";
    }

    function render() {
      renderSummary(); renderPending(); renderPeople();
      if (openId) renderPerson();
    }

    function load() {
      say("acc-error", "");
      return sb.rpc("staff_list").then(function (res) {
        if (res.error) throw res.error;
        var d = res.data || {};
        if (d.allowed === false) throw new Error("Not allowed.");
        data = { people: d.people || [], invites: d.invites || [],
                 admins: Number(d.admins || 0), me: d.me };
        render();
      }).catch(function (err) {
        say("acc-error", "Couldn't load the accounts. " + (err.message || ""), true);
      });
    }

    function chosenRoles() {
      return Array.prototype.slice.call(document.querySelectorAll(".inv-r"))
        .filter(function (c) { return c.checked; })
        .map(function (c) { return c.value; });
    }

    /*  WHICH ROLES MAKE THE PAGE ASK TWICE.

        admin reaches every payment and record; the madrasah reaches children's
        data. Both make the confirm box appear.

        THIS LIST HAD TO CHANGE WITH THE TICK BOX AND ALMOST DID NOT. When the
        "Madrasah" box was pointed at the role that actually exists, this still
        named `teacher` — so the one role on the page that reaches children's
        records quietly stopped asking anybody to type the address again. It
        was the existing test for the loud path that caught it, which is the
        argument for that test in one sentence.

        `teacher` stays in the test. Nothing grants it now, but if an account
        somewhere still holds it, it still reaches what it always did.        */
    function loud(roles) {
      return roles.indexOf("admin") !== -1
          || roles.indexOf("madrasah") !== -1
          || roles.indexOf("teacher") !== -1;
    }

    function refreshConfirm() {
      var roles = chosenRoles();
      var wrap = el("inv-confirm-wrap");
      if (!wrap) return;
      wrap.hidden = !loud(roles);
      var what = el("inv-confirm-what");
      if (what) {
        what.textContent = roles.indexOf("admin") !== -1
          ? "everything, including the power to change what other people can do"
          : "the madrasah portal, which holds children's records";
      }
    }

    function wire() {
      if (mounted) return;
      mounted = true;

      // Purely client-side: the dropdown changes which tiles are DRAWN from
      // data already on the page, not what is asked of the database, so
      // this re-renders rather than reloading.
      el("acc-role-filter").addEventListener("change", function (e) {
        roleFilter = e.target.value;
        renderPeople();
      });

      el("acc-invite-open").addEventListener("click", function () {
        el("acc-invite").hidden = false;
        el("inv-result").hidden = true;
        say("acc-ok", "");
        el("inv-name").focus();
      });
      el("inv-cancel").addEventListener("click", function () {
        el("acc-invite").hidden = true;
      });
      Array.prototype.forEach.call(document.querySelectorAll(".inv-r"), function (c) {
        c.addEventListener("change", refreshConfirm);
      });

      el("inv-send").addEventListener("click", function () {
        var email = (el("inv-email").value || "").trim().toLowerCase();
        var name  = (el("inv-name").value || "").trim();
        var phone = (el("inv-phone").value || "").trim();
        var roles = chosenRoles();
        say("acc-error", "");

        if (name.length < 2) {
          say("acc-error", "Put their full name in. An account nobody can put a " +
              "name to is no use at handover.", true); return;
        }
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
          say("acc-error", "That does not look like an email address.", true); return;
        }
        // The same rule as pending_access.phone_shape and hall_bookings.phone_shape.
        // Checked here only so the person is told before an account is created;
        // the database is what actually enforces it.
        if (!/^[0-9]{10,13}$/.test(phone.replace(/[^0-9]/g, ""))) {
          say("acc-error", "That does not look like a phone number. Somebody has " +
              "to be able to ring them.", true); return;
        }
        if (!roles.length) {
          say("acc-error", "Choose what they will be able to do.", true); return;
        }
        if (loud(roles)) {
          var typed = (el("inv-confirm").value || "").trim().toLowerCase();
          if (typed !== email) {
            say("acc-error", "Type their email address again in the confirm box. " +
                "This one gives far-reaching access, so it asks twice.", true);
            return;
          }
        }

        var btn = el("inv-send");
        btn.disabled = true; btn.textContent = "Creating…";

        sb.auth.getSession().then(function (s) {
          var token = s.data && s.data.session && s.data.session.access_token;
          if (!token) throw new Error("Your session has expired. Sign in again.");
          return fetch(apiUrl + "/functions/v1/invite-user", {
            method: "POST",
            headers: { "content-type": "application/json",
                       apikey: cfg.SUPABASE_ANON_KEY,
                       Authorization: "Bearer " + token },
            body: JSON.stringify({
              email: email, full_name: name, phone: phone, roles: roles,
              note: (el("inv-note").value || "").trim(),
              send_email: !!el("inv-send-email").checked
            })
          });
        }).then(function (r) {
          return r.text().then(function (t) {
            var body; try { body = JSON.parse(t); } catch (e) { body = { error: t }; }
            return { ok: r.ok, body: body };
          });
        }).then(function (res) {
          if (!res.ok) throw new Error(res.body.error || "That did not work.");
          var b = res.body;

          el("inv-url").textContent = b.link;
          el("inv-result").hidden = false;

          /* The link is shown whether or not the email went, and the wording
             says which happened. The failure mode this is written against is
             the screen saying "emailed" while nothing was sent — which is
             exactly what the old code would have done, because it treated a
             200 from the mail step as delivery. */
          if (b.emailed) {
            el("inv-result-h").textContent = "Emailed to " + b.email;
            el("inv-result-p").innerHTML =
              "It has been sent from the masjid&rsquo;s address. The link below is the " +
              "same one, in case they say it has not arrived &mdash; it works once, and " +
              "stops working after 24 hours.";
            say("acc-ok", "Invitation emailed to " + b.email + ".");
          } else {
            el("inv-result-h").textContent = "Send them this link";
            el("inv-result-p").innerHTML =
              "<strong>Nothing was emailed" +
              (b.email_note ? " &mdash; " + esc(b.email_note) : "") + ".</strong> " +
              "Copy this and give it to them however you normally reach them. " +
              "It works once, and stops working after 24 hours.";
            say("acc-ok", "Invitation created, but not emailed. The link is below.");
          }

          el("inv-email").value = ""; el("inv-note").value = "";
          el("inv-name").value = ""; el("inv-phone").value = "";
          el("inv-confirm").value = "";
          Array.prototype.forEach.call(document.querySelectorAll(".inv-r"),
            function (c) { c.checked = false; });
          refreshConfirm();
          return load();
        }).catch(function (err) {
          say("acc-error", err.message || "That did not work.", true);
        }).finally(function () {
          btn.disabled = false; btn.textContent = "Create the invitation";
        });
      });

      el("inv-copy").addEventListener("click", function () {
        var text = el("inv-url").textContent;
        var done = function () {
          el("inv-copy").textContent = "Copied";
          setTimeout(function () { el("inv-copy").textContent = "Copy the link"; }, 2000);
        };
        // navigator.clipboard needs a secure context and permission; the
        // fallback is what actually runs in some browsers, so it is not
        // decoration.
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { pick(text, done); });
        } else { pick(text, done); }
      });

      el("inv-done").addEventListener("click", function () {
        el("acc-invite").hidden = true;
        el("inv-result").hidden = true;
      });

      el("acc-pending").addEventListener("click", function (e) {
        var btn = e.target.closest ? e.target.closest("button[data-act]") : null;
        if (!btn) return;
        var row = btn.closest(".acc-row");
        var email = row && row.getAttribute("data-email");
        if (!email) return;
        if (!window.confirm("Cancel the invitation for " + email + "?")) return;
        sb.rpc("cancel_invite", { p_email: email }).then(function (res) {
          if (res.error) throw res.error;
          say("acc-ok", "Invitation cancelled.");
          return load();
        }).catch(function (err) {
          say("acc-error", "Couldn't cancel that. " + (err.message || ""), true);
        });
      });

      /* A tile opens that person's page. Nothing else. The old screen put
         "Change what they can do" behind a window.prompt() asking somebody to
         type "hall, madrasah" as a comma-separated list — which is a text
         field pretending to be tick boxes, and the sort of thing that works
         for the person who wrote it and nobody else. */
      el("acc-list").addEventListener("click", function (e) {
        var tile = e.target.closest ? e.target.closest(".acc-tile") : null;
        if (!tile) return;
        var id = tile.getAttribute("data-id");
        if (id) showPerson(id);
      });

      el("pp-back").addEventListener("click", showList);

      el("pp-save-contact").addEventListener("click", function () {
        var p = person(openId);
        if (!p) return;
        var name  = (el("pp-edit-name").value || "").trim();
        var phone = (el("pp-edit-phone").value || "").trim();
        say("pp-error", ""); say("pp-ok", "");

        if (name.length < 2) {
          say("pp-error", "Put their full name in.", true); return;
        }
        if (!/^[0-9]{10,13}$/.test(phone.replace(/[^0-9]/g, ""))) {
          say("pp-error", "That does not look like a phone number.", true); return;
        }

        var btn = el("pp-save-contact");
        btn.disabled = true; btn.textContent = "Saving…";
        sb.rpc("set_person_contact", {
          p_user: openId, p_full_name: name, p_phone: phone
        }).then(function (res) {
          if (res.error) throw res.error;
          say("pp-ok", "Contact details saved.");
          return load();
        }).catch(function (err) {
          say("pp-error", err.message || "That did not work.", true);
        }).finally(function () {
          btn.disabled = false; btn.textContent = "Save contact details";
        });
      });

      el("pp-save-roles").addEventListener("click", function () {
        var p = person(openId);
        if (!p) return;
        var current = (p.roles || []).filter(function (r) { return r !== "parent"; });
        var want = Array.prototype.slice.call(document.querySelectorAll(".pp-r"))
          .filter(function (c) { return c.checked; })
          .map(function (c) { return c.value; });
        say("pp-error", ""); say("pp-ok", "");

        // Making somebody an administrator is the one change on this screen
        // that cannot be walked back by the person who made it — they would
        // then be able to change it themselves. It asks.
        if (want.indexOf("admin") !== -1 && current.indexOf("admin") === -1) {
          if (!window.confirm(
                "Make " + (p.name || p.email) + " a full administrator?\n\n" +
                "They will see every payment and every record, and be able to " +
                "change what anybody else can do — including you.")) return;
        }
        if (!want.length && current.length) {
          if (!window.confirm(
                "Take away everything " + (p.name || p.email) + " can do?\n\n" +
                "The account stays and so does the record of what they did. " +
                "They just will not be able to reach anything.")) return;
        }

        var btn = el("pp-save-roles");
        btn.disabled = true; btn.textContent = "Saving…";
        sb.rpc("set_person_roles", { p_user: openId, p_roles: want }).then(function (res) {
          if (res.error) throw res.error;
          say("pp-ok", "Saved what " + (p.name || p.email) + " can do.");
          return load();
        }).catch(function (err) {
          say("pp-error", err.message || "That did not work.", true);
          return load();
        }).finally(function () {
          btn.disabled = false; btn.textContent = "Save what they can do";
        });
      });

      /* CHANGING YOUR OWN PASSWORD.
         Done by the Supabase client against the session that is already
         signed in and already at aal2. No Edge Function, no service key, and
         nothing about it passes through the masjid's own code — which is the
         point: the fewer places a password is handled, the fewer places it can
         be logged by accident. */
      el("pp-pw-save").addEventListener("click", function () {
        var a = el("pp-pw-new").value || "";
        var b = el("pp-pw-again").value || "";
        say("pp-error", ""); say("pp-ok", "");

        if (a.length < 12) {
          say("pp-error", "Use at least twelve characters. Three or four " +
              "unrelated words is easier to remember and harder to guess than " +
              "one word with symbols in it.", true);
          return;
        }
        if (a !== b) {
          say("pp-error", "The two do not match.", true); return;
        }

        var btn = el("pp-pw-save");
        btn.disabled = true; btn.textContent = "Changing…";
        sb.auth.updateUser({ password: a }).then(function (res) {
          if (res.error) throw res.error;
          el("pp-pw-new").value = ""; el("pp-pw-again").value = "";
          say("pp-ok", "Your password has been changed. Your authenticator is " +
              "unaffected — you will still be asked for a code next time.");
        }).catch(function (err) {
          say("pp-error", err.message || "That did not work.", true);
        }).finally(function () {
          btn.disabled = false; btn.textContent = "Change my password";
        });
      });

      /* SENDING SOMEBODY ELSE A RESET.
         The Edge Function generates a recovery link with the service key,
         records the act against the administrator who did it, and asks notify
         to email it. The link comes back either way, for the same reason the
         invitation's does: a reset that silently fails to arrive is worse than
         one that was never offered. */
      el("pp-pw-send").addEventListener("click", function () {
        var p = person(openId);
        if (!p) return;
        say("pp-error", ""); say("pp-ok", "");

        if (!window.confirm(
              "Send " + (p.name || p.email) + " a link to set a new password?\n\n" +
              "It goes to " + p.email + ". Their current password keeps working " +
              "until they use it.")) return;

        var btn = el("pp-pw-send");
        btn.disabled = true; btn.textContent = "Sending…";

        sb.auth.getSession().then(function (s) {
          var token = s.data && s.data.session && s.data.session.access_token;
          if (!token) throw new Error("Your session has expired. Sign in again.");
          return fetch(apiUrl + "/functions/v1/invite-user", {
            method: "POST",
            headers: { "content-type": "application/json",
                       apikey: cfg.SUPABASE_ANON_KEY,
                       Authorization: "Bearer " + token },
            body: JSON.stringify({
              action: "reset", email: p.email, full_name: p.name || "",
              send_email: true
            })
          });
        }).then(function (r) {
          return r.text().then(function (t) {
            var body; try { body = JSON.parse(t); } catch (e) { body = { error: t }; }
            return { ok: r.ok, body: body };
          });
        }).then(function (res) {
          if (!res.ok) throw new Error(res.body.error || "That did not work.");
          var b = res.body;
          el("pp-pw-url").textContent = b.link;
          el("pp-pw-result").hidden = false;
          if (b.emailed) {
            el("pp-pw-h").textContent = "Emailed to " + b.email;
            el("pp-pw-p").innerHTML =
              "They have been sent a link to choose a new password. The same " +
              "link is below in case they say it has not arrived &mdash; it works " +
              "once, and stops working after 24 hours.";
            say("pp-ok", "Reset link emailed to " + b.email + ".");
          } else {
            el("pp-pw-h").textContent = "Send them this link";
            el("pp-pw-p").innerHTML =
              "<strong>Nothing was emailed" +
              (b.email_note ? " &mdash; " + esc(b.email_note) : "") + ".</strong> " +
              "Give them this instead. It works once, and stops working after " +
              "24 hours. Do not post it anywhere others can read.";
            say("pp-ok", "Reset link made, but not emailed. It is below.");
          }
          return load();
        }).catch(function (err) {
          say("pp-error", err.message || "That did not work.", true);
        }).finally(function () {
          btn.disabled = false; btn.textContent = "Send them a reset link";
        });
      });

      el("pp-pw-copy").addEventListener("click", function () {
        var text = el("pp-pw-url").textContent;
        var done = function () {
          el("pp-pw-copy").textContent = "Copied";
          setTimeout(function () { el("pp-pw-copy").textContent = "Copy the link"; }, 2000);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { pick(text, done); });
        } else { pick(text, done); }
      });

      el("pp-access-acts").addEventListener("click", function (e) {
        var btn = e.target.closest ? e.target.closest("button[data-act]") : null;
        if (!btn) return;
        var p = person(openId);
        if (!p) return;
        var on = btn.getAttribute("data-act") === "restore";

        if (!window.confirm(on
              ? "Give " + (p.name || p.email) + " their access back?"
              : "Suspend " + (p.name || p.email) + "? Their access stops immediately. " +
                "The account and the record of what they did are kept.")) return;

        btn.disabled = true;
        say("pp-error", ""); say("pp-ok", "");
        sb.rpc("set_person_active", { p_user: openId, p_active: on }).then(function (res) {
          if (res.error) throw res.error;
          say("pp-ok", on ? "Access restored." : "Access suspended.");
          return load();
        }).catch(function (err) {
          say("pp-error", err.message || "That did not work.", true);
          return load();
        });
      });
    }

    // Older browsers, and any page where the clipboard API is refused.
    function pick(text, done) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* leave it on screen */ }
      document.body.removeChild(ta);
    }

    return {
      mount: function (identity) {
        var panel = el("acc-panel"), noaccess = el("app-noaccess");
        if (!canSee(identity)) {
          if (panel) panel.hidden = true;
          if (noaccess) noaccess.hidden = false;
          return;
        }
        if (noaccess) noaccess.hidden = true;
        if (panel) panel.hidden = false;

        /* The page goes full width, and the brand panel goes with it. A list
           of people wants the width; a sign-in form does not, which is why
           this happens HERE and not in the markup — somebody who never gets
           past the sign-in card should keep the two-column page. */
        var shell = document.querySelector(".shell");
        if (shell) shell.classList.add("wide-mode");

        // The top bar now carries the way back, the masjid's name and sign
        // out, so the three things it replaces are hidden rather than shown
        // twice.
        var top = el("app-top");
        if (top) {
          top.hidden = false;
          el("app-top-email").textContent = identity.user.email;
        }
        ["app-who", "app-roles", "app-signout"].forEach(function (id) {
          var n = el(id);
          if (n) n.hidden = true;
        });
        var out = el("app-signout-top");
        if (out && !out.wired) {
          out.wired = true;
          out.addEventListener("click", function () {
            sb.auth.signOut().then(function () {
              // Take the page back OUT of wide mode. Without this the sign-in
              // card comes back full width with no brand panel beside it —
              // signing out would visibly break the page you land on.
              var s = document.querySelector(".shell");
              if (s) s.classList.remove("wide-mode");
              el("signin-email").value = "";
              el("signin-password").value = "";
              setError("signin-error", "");
              show("view-signin");
            });
          });
        }

        wire();
        load();
      }
    };
  })();

  function renderApp(identity) {
    //  THE RAIL. Mounted here and nowhere else: this function runs only
    //  once the page knows who is signed in, so the list of areas can
    //  never be drawn for somebody who is not. It is a convenience, not
    //  a permission — see admin/shell.js.
    if (window.AdminShell) {
      AdminShell.mount({
        current: 'access',
        title:   'User access',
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
    try { access.mount(identity); } catch (e) {
      if (window.console) console.warn("access panel unavailable:", e);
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
