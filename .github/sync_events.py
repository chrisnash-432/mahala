"""Write the leads' events calendar into the site's pages.

The events live in the Google Sheet "Mahala events calendar". The applications backend (apps-script-standalone.gs)
answers its public rows at <sheet web app>?events=1. This script fetches that feed and writes it into the events
block of tribe.html ("Gather with us") and me.html (Your Mahala's Gatherings ahead), between /*EVENTS-DATA*/ and
/*END*/. The workflow .github/workflows/events.yml runs it every hour and commits only when something changed.

It changes nothing, and says why, when the feed cannot be read, is not the expected shape, has no events, or would put
an email address, a phone number or a long dash on the page. Private words are filtered in the Apps Script, where
they are kept out of this public repo.

    python3 .github/sync_events.py            # fetch and write
    python3 .github/sync_events.py --check    # fetch and say what would change, write nothing
    python3 .github/sync_events.py --file feed.json   # use a saved feed instead of fetching
"""
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGES = ("tribe.html", "me.html")
START, END = "/*EVENTS-DATA*/", "/*END*/"
FIELDS = {"id", "title", "kind", "date", "end", "time", "where", "blurb", "question", "tickets", "set"}
KINDS = {"gathering", "talk", "build", "burn"}
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
PHONE = re.compile(r"\+?\d[\d ()-]{8,}\d")
DASHES = re.compile("[–—]")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def feed_url():
    m = re.search(r"sheet:\s*'(https://script\.google\.com/[^']+)'", (ROOT / "site.js").read_text())
    if not m:
        sys.exit("no change: site.js has no sheet address")
    return m.group(1) + "?events=1"


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "mahala-events-sync"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def clean(feed):
    if not isinstance(feed, dict) or not isinstance(feed.get("events"), list):
        sys.exit("no change: the feed is not the expected shape")
    rows = []
    for e in feed["events"]:
        if not isinstance(e, dict) or not DATE.match(str(e.get("date", ""))) or not e.get("title"):
            continue
        row = {k: v for k, v in e.items() if k in FIELDS and v not in (None, "")}
        if row.get("end") and not DATE.match(str(row["end"])):
            row.pop("end")
        if row.get("kind") not in KINDS:
            row["kind"] = "gathering"
        if row.get("tickets") and not str(row["tickets"]).startswith("https://"):
            row.pop("tickets")
        row["set"] = bool(e.get("set"))
        rows.append(row)
    if not rows:
        sys.exit("no change: the feed has no public events (a blank sheet would empty the calendar)")
    out = {"asOf": str(feed.get("asOf") or ""), "events": rows}
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    said = re.sub(r"https://\S+?\"", "\"", text)
    if EMAIL.search(said) or PHONE.search(re.sub(r"\d{4}-\d{2}-\d{2}", "", said)) or DASHES.search(text):
        sys.exit("no change: the feed would put contact details or a long dash on the page")
    if "</" in text:
        sys.exit("no change: the feed carries markup")
    return out, text


def main():
    if "--file" in sys.argv:
        feed = json.loads(Path(sys.argv[sys.argv.index("--file") + 1]).read_text())
    else:
        try:
            feed = fetch(feed_url())
        except Exception as err:  # the site keeps its last good calendar
            sys.exit(f"no change: the feed could not be read ({err})")
    out, text = clean(feed)
    changed = []
    for name in PAGES:
        page = ROOT / name
        html = page.read_text()
        if START not in html:
            continue
        i = html.index(START) + len(START)
        j = html.index(END, i)
        old = json.loads(html[i:j]) if html[i:j].strip() else {}
        if old.get("events") == out["events"]:
            continue
        changed.append(name)
        if "--check" not in sys.argv:
            page.write_text(html[:i] + text + html[j:])
    verb = "would change" if "--check" in sys.argv else "updated"
    print(f"{len(out['events'])} public events; {verb}: {', '.join(changed) or 'nothing'}")


if __name__ == "__main__":
    main()
