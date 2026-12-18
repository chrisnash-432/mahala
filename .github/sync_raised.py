"""Copy The Seed's BackaBuddy total into site.js, so every page shows the same raised figure.

BackaBuddy's campaign page reads its numbers from a public JSON endpoint; this script reads the same one.
It updates raised.backabuddy, raised.donors and raised.enteredOn in site.js, and when anything changed it bumps
site.js?v=N in every page so browsers fetch the new file. carried and grants stay as a steward entered them.
If BackaBuddy can't be read, or answers with something odd, nothing changes and the site keeps its last figure.
Run: python3 .github/sync_raised.py
"""
import datetime
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.backabuddy.co.za/api/v1/campaigns/short/the-seed?idType=0"


def fetch():
    req = urllib.request.Request(API, headers={"User-Agent": "wearemahala.com raised sync", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        d = json.load(r)["data"]
    total = float(d["donationsReceivedTotal"]) + float(d.get("offlineDonations") or 0)
    donors = int(d.get("uniqueDonors") or 0)
    if total < 0 or total > 10_000_000:
        raise ValueError(f"unlikely total {total}")
    return round(total), donors


def main():
    try:
        total, donors = fetch()
    except Exception as e:  # keep the last good figure
        print(f"BackaBuddy not read, nothing changed: {e}")
        return 0
    site = ROOT / "site.js"
    s = site.read_text(encoding="utf-8")
    m = re.search(r"raised: \{([^}]*)\}", s)
    if not m:
        print("raised line not found in site.js")
        return 1
    body = m.group(1)
    old_bab = re.search(r"backabuddy: (\d+)", body)
    old_don = re.search(r"donors: (\d+)", body)
    if old_bab and int(old_bab.group(1)) == total and old_don and int(old_don.group(1)) == donors:
        print(f"unchanged: R {total} from {donors} donors")
        return 0
    if total < (int(old_bab.group(1)) if old_bab else 0):
        print(f"BackaBuddy shows less than before ({total}); left for a steward to check")
        return 0
    new = re.sub(r"backabuddy: \d+", f"backabuddy: {total}", body)
    new = re.sub(r"donors: \d+", f"donors: {donors}", new) if old_don else new.replace(f"backabuddy: {total}", f"backabuddy: {total}, donors: {donors}")
    today = datetime.date.today().isoformat()
    new = re.sub(r"enteredOn: '[^']*'", f"enteredOn: '{today}'", new)
    s = s[: m.start(1)] + new + s[m.end(1):]
    site.write_text(s, encoding="utf-8")
    for page in ROOT.glob("*.html"):
        t = page.read_text(encoding="utf-8")
        t2 = re.sub(r"site\.js\?v=(\d+)", lambda x: f"site.js?v={int(x.group(1)) + 1}", t)
        if t2 != t:
            page.write_text(t2, encoding="utf-8")
    print(f"updated: R {total} from {donors} donors")
    return 0


if __name__ == "__main__":
    sys.exit(main())
