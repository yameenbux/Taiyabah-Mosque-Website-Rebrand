"""Turn the hook's captures into the guide's pictures. NOT a test.

    python3 docs/admin-guide/shots/make_images.py /path/to/SHOT_OUT

Step two of retaking the screenshots (step one, the capture, is in
../README.md). For each picture the guide uses, this picks one capture,
crops it and writes img/<name>.jpg at print resolution. It refuses to write
anything if a picture has no capture, so a suite that stopped early cannot
quietly leave an old picture in place.

Which capture: the hook saves up to ten per screen, one each time a suite
leaves the page. The fullest one - the largest file - is the screen with
the most on it, which is what a reader needs to recognise it.

How it is cropped: the top of the page, cut to roughly 4:3, full width.
For a madrasah screen whose left-hand menu would take half the picture, the
crop keeps the working area to the right of it - except where that would
cut off what the chapter is describing (FULL_WIDTH below).

Every picture still has to be LOOKED AT before it is committed. Only
invented fixtures are captured, but a real name some fixtures carry is
replaced at capture time (SHOT_REDACT), and a regex is not a guarantee.
"""
import os
import re
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(os.path.dirname(HERE), "img")

#  Printed width. The guide's text column is 170 mm; 2000 px is about
#  300 dpi across it, which is sharp on paper without a 20 MB PDF.
WIDTH = 2000

#  The screen each capture belongs to (the page's path, slashes as "_")
#  and the picture it becomes.
PICTURES = {
    "access": "access", "portals": "admin-centre", "newbuild": "newbuild",
    "venue": "venue", "collections": "collections", "courses": "courses",
    "giftaid": "giftaid", "members": "members", "notices": "notices",
    "times": "times", "screens": "screens",
    "portal": "madrasah-home", "portal_pupils": "pupils", "portal_pupil": "pupil",
    "portal_families": "families", "portal_classes": "classes",
    "portal_staff": "staff", "portal_register": "register",
    "portal_messages": "messages", "portal_notices": "notices-parents",
    "portal_progress": "progress", "portal_fees": "fees",
    "portal_fees_owing": "fees-owing", "portal_fees_structure": "fees-structure",
    "portal_fees_transfers": "fees-transfers",
    "portal_fees_discounts": "fees-discounts",
    "portal_fees_refunds": "fees-refunds", "portal_fees_families": "fees-families",
    "portal_fees_annual": "fees-annual", "portal_admissions": "admissions",
    "portal_archive": "archive", "portal_calendar": "calendar",
    "portal_people": "admin-staff", "portal_profile": "profile",
    "portal_parent": "parent", "portal_parent_absence": "parent-absence",
    "portal_parent_messages": "parent-messages",
}

#  Madrasah screens where cutting the menu off would cut off the point.
FULL_WIDTH = {"admin-centre", "families", "register", "messages", "progress", "fees-structure",
              "parent", "parent-messages"}

#  Where "the fullest capture" picks the wrong one, the capture is named.
#  dashboard_test's largest is a no-access card from its invitation checks;
#  the New Build page's largest is the editor half-way through a change, and
#  another suite also opens it at a sign-in card. Looked at, not guessed.
EXACT = {
    "admin-centre": "dashboard_test__portals__w1280__00.png",
    "newbuild": "newbuild_test__newbuild__w1400__00.png",
}

NAME = re.compile(r"(.+?)__(.+)__w(\d+)__(\d+)\.png$")


def dark(px):
    return sum(px[:3]) < 200


def main(src):
    found = {}
    for f in os.listdir(src):
        m = NAME.match(f)
        if not m or int(m.group(3)) < 1000:      # desktop widths only
            continue
        slug, n = m.group(2), int(m.group(4))
        if slug not in PICTURES:
            continue
        path = os.path.join(src, f)
        found.setdefault(slug, []).append((n, os.path.getsize(path), path, int(m.group(3))))

    missing = [s for s in PICTURES if s not in found]
    if missing:
        print("NO CAPTURE FOR:", ", ".join(missing))
        print("Nothing written. Run the suite that opens each of these first.")
        return 1

    for slug, name in sorted(PICTURES.items(), key=lambda x: x[1]):
        caps = found[slug]
        if name in EXACT:
            caps = [c for c in caps if os.path.basename(c[2]) == EXACT[name]]
            if not caps:
                print("NO CAPTURE NAMED", EXACT[name], "- nothing more written.")
                return 1
        pick = max(caps, key=lambda c: c[1])
        im = Image.open(pick[2]).convert("RGB")
        w, h = im.size
        k = w / float(pick[3])                    # capture scale (2 at SHOT_SCALE=2)
        probe_y = min(h - 1, int(300 * k))
        menu = dark(im.getpixel((int(w * 0.2), probe_y))) and \
            not dark(im.getpixel((int(w * 0.85), probe_y)))
        if menu and name not in FULL_WIDTH:
            box = (int(w * 0.5 - 8 * k), 0, w, min(h, int(w * 0.5 * 1.45)))
        else:
            box = (0, 0, w, min(h, int(w * 0.72)))
        c = im.crop(box)
        if c.width > WIDTH:
            c = c.resize((WIDTH, int(c.height * WIDTH / float(c.width))), Image.LANCZOS)
        out = os.path.join(IMG, name + ".jpg")
        c.save(out, quality=84, optimize=True, progressive=True)
        print("%-16s %4dx%-4d from %s" % (name, c.width, c.height, os.path.basename(pick[2])))
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
