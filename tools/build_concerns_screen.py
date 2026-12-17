#!/usr/bin/env python3
"""Write portal/concerns/index.html, app.js and config.js.

The mechanism lives in tools/screen_builder.py; this file is the description
of THIS screen.

THE ONE SCREEN THAT READS A SAFEGUARDING CONCERN. raise_concern() (091) has
taken them since 27 September; madrasah_concerns_list() (092) could already
list them back; nothing before 179 ever called it, and nothing told a human
one had arrived. This is that screen, and 179 is the notification.

    python3 tools/build_concerns_screen.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from screen_builder import Screen, build, ROOT  # noqa: E402

LEAD = ("Safeguarding concerns raised through the register, read here by "
        "administrators only, at two-step. The person who raised one cannot "
        "look it up again \u2014 what happens next is this screen\u2019s job, "
        "not theirs.")

SCREEN = Screen(
    name="Concerns & incidents",
    nav_key="md-concerns",
    folder="concerns",
    lead=LEAD,
    panel_id="cn-panel",
    module="concerns_module.js",
    var_name="concerns",
    css="concerns.css",
    body=open(os.path.join(ROOT, "tools", "_concerns_body.html"),
              encoding="utf-8").read(),
)

if __name__ == "__main__":
    build(SCREEN)
