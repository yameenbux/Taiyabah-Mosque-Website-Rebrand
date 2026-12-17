#!/usr/bin/env python3
"""Write portal/register-told/index.html, app.js and config.js.

The mechanism lives in tools/screen_builder.py; this file is the description
of THIS screen.

WHY THIS SCREEN EXISTS. mark_register() (084) refuses every mark until every
family on the roll has been recorded as told the register is starting, and
nothing before this screen could write that record for the 'attendance_notice'
kind attendance_permitted() actually checks — the Register screen's own lock
sent the office to Notices to parents instead, which records the wrong kind
and never unlocked anything.

    python3 tools/build_register_told_screen.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from screen_builder import Screen, build, ROOT  # noqa: E402

LEAD = ("The register will not open for anybody until every family with a "
        "child on the roll has been recorded as told it is starting \u2014 the "
        "privacy notice promises it, and the database refuses every mark "
        "until it is done.")

SCREEN = Screen(
    name="Tell families: register",
    nav_key="md-register-told",
    folder="register-told",
    lead=LEAD,
    panel_id="rt-panel",
    module="register_told_module.js",
    var_name="registerTold",
    css="register-told.css",
    body=open(os.path.join(ROOT, "tools", "_register_told_body.html"),
              encoding="utf-8").read(),
    page_title="Tell families: register",
)

if __name__ == "__main__":
    build(SCREEN)
