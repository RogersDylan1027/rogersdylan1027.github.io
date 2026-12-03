#!/usr/bin/env python3
"""My Dashboard pre-merge release check (read-only).

Usage: python3 -I check_release.py <repo_root> [base_ref]
  base_ref defaults to origin/main. Compares the working tree of <repo_root>
  against base_ref and checks the Dashboard release rules. Exit 0 = pass,
  1 = at least one FAIL. WARN lines do not fail the run.

Needs: python3, git, node (for JavaScript syntax checks). No network.
"""
import json, os, re, subprocess, sys, tempfile

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
BASE = sys.argv[2] if len(sys.argv) > 2 else "origin/main"
DASH = "Projects/Dashboard"
fails, warns, oks = [], [], []


def git(*a):
    return subprocess.run(["git", "-C", ROOT, *a], capture_output=True, text=True).stdout


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8", errors="replace") as f:
        return f.read()


def node_check(code, label):
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as t:
        t.write(code)
        p = t.name
    r = subprocess.run(["node", "--check", p], capture_output=True, text=True)
    os.unlink(p)
    if r.returncode:
        lines = r.stderr.strip().splitlines()
        msg = next((l for l in lines if "Error" in l), lines[-1] if lines else "syntax error")
        fails.append(f"JS syntax: {label}: {msg}")
        return False
    return True


changed = [l for l in git("diff", "--name-only", BASE, "--", DASH).splitlines() if l]
changed += [l for l in git("ls-files", "--others", "--exclude-standard", "--", DASH).splitlines() if l]
changed = sorted(set(changed))
existing = [c for c in changed if os.path.exists(os.path.join(ROOT, c))]
oks.append(f"{len(changed)} Dashboard file(s) differ from {BASE}")

# 1. JavaScript syntax of changed HTML inline scripts and changed .js files
for rel in existing:
    if rel.endswith(".js"):
        if node_check(read(rel), rel):
            oks.append(f"JS syntax ok: {rel}")
    elif rel.endswith(".html"):
        html = read(rel)
        n = 0
        for m in re.finditer(r"<script(?P<attrs>[^>]*)>(?P<body>.*?)</script>", html, re.S | re.I):
            attrs = m.group("attrs").lower()
            if "src=" in attrs or ("type=" in attrs and "javascript" not in attrs and "module" not in attrs):
                continue
            body = m.group("body")
            if not body.strip():
                continue
            if "module" in attrs:
                continue  # node --check of ESM needs .mjs; skipped
            n += 1
            node_check(body, f"{rel} inline script #{n}")
        oks.append(f"inline scripts checked: {rel} ({n})")

# 2. projects.json shape and folders
try:
    projects = json.loads(read(f"{DASH}/projects.json"))
    assert isinstance(projects, list)
    ids = set()
    for p in projects:
        for k in ("id", "name", "folder"):
            if not isinstance(p.get(k), str) or not p[k]:
                fails.append(f"projects.json: entry missing {k}: {p}")
        if p.get("id") in ids:
            fails.append(f"projects.json: duplicate id {p.get('id')}")
        ids.add(p.get("id"))
        if p.get("folder") and not os.path.exists(os.path.join(ROOT, DASH, p["folder"], "index.html")):
            fails.append(f"projects.json: {p['folder']}/index.html does not exist")
    oks.append(f"projects.json: {len(projects)} projects")
except Exception as e:  # noqa
    fails.append(f"projects.json does not parse: {e}")


# 3. Central changelog array parses and entries are well formed
def changelog(text):
    s = text.index("dashboardChangelog=[") + len("dashboardChangelog=")
    depth, i, q = 0, s, None
    while i < len(text):
        c = text[i]
        if q:
            if c == "\\":
                i += 1
            elif c == q:
                q = None
        elif c in "\"'`":
            q = c
        elif c == "[":
            depth += 1
        elif c == "]":
            depth -= 1
            if depth == 0:
                break
        i += 1
    src = "process.stdout.write(JSON.stringify(" + text[s:i + 1] + "))"
    r = subprocess.run(["node", "-e", src], capture_output=True, text=True)
    if r.returncode:
        raise ValueError(r.stderr.strip().splitlines()[-1])
    return json.loads(r.stdout)


VER = re.compile(r"^(?:[A-Z][A-Za-z.\- ]*? )?\d+\.\d+\.\d+$")
try:
    head_log = changelog(read(f"{DASH}/index.html"))
    bad = [e for e in head_log if not all(isinstance(e.get(k), str) and e[k].strip() for k in ("version", "title", "description"))]
    if bad:
        fails.append(f"changelog: {len(bad)} entr(y/ies) missing version/title/description")
    badv = [e["version"] for e in head_log if isinstance(e.get("version"), str) and not VER.match(e["version"])]
    if badv:
        fails.append(f"changelog: version not 'X.Y.Z' or 'Project X.Y.Z': {badv[:5]}")
    try:
        base_log = changelog(git("show", f"{BASE}:{DASH}/index.html"))
        base_keys = [(e["version"], e["title"]) for e in base_log]
        head_keys = [(e.get("version"), e.get("title")) for e in head_log]
        lost = [k for k in base_keys if k not in head_keys]
        if lost:
            fails.append(f"changelog: {len(lost)} existing entr(y/ies) removed or retitled: {lost[:3]}")
        if changed and len(head_log) == len(base_log):
            warns.append("changelog: Dashboard files changed but no new changelog entry (fine only for a no-release fix)")
        oks.append(f"changelog: {len(head_log)} entries parse (base {len(base_log)})")
    except Exception as e:  # noqa
        warns.append(f"changelog: could not read base changelog: {e}")
except Exception as e:  # noqa
    fails.append(f"changelog array does not parse: {e}")

# 4. Dashboard version agrees everywhere it is written
VERSION_SPOTS = [
    ("index.html", r"<title>My Dashboard · Version (\d+\.\d+\.\d+)</title>"),
    ("index.html", r"dashboard-config\.js\?v=(\d+\.\d+\.\d+)"),
    ("index.html", r"dashboard-entry\.js\?v=(\d+\.\d+\.\d+)"),
    ("login.html", r"<title>My Dashboard · Login · Version (\d+\.\d+\.\d+)</title>"),
    ("login.html", r"My Dashboard · Version (\d+\.\d+\.\d+)</div>"),
    ("login.html", r"dashboard-config\.js\?v=(\d+\.\d+\.\d+)"),
    ("dashboard-config.js", r'version:\s*"(\d+\.\d+\.\d+)"'),
    ("dashboard-config.js", r"service-worker\.js\?v=(\d+\.\d+\.\d+)"),
    ("dashboard-config.js", r"dashboard-pwa\.js\?v=(\d+\.\d+\.\d+)"),
    ("dashboard-config.js", r"manifest\.webmanifest\?v=(\d+\.\d+\.\d+)"),
    ("service-worker.js", r'CACHE_NAME = "my-dashboard-v(\d+\.\d+\.\d+)"'),
    ("manifest.webmanifest", r"logo-app\.png\?v=(\d+\.\d+\.\d+)"),
    ("Jobs/index.html", r"My Dashboard v(\d+\.\d+\.\d+)"),
]
found = {}
for f, pat in VERSION_SPOTS:
    m = re.search(pat, read(f"{DASH}/{f}"))
    if not m:
        warns.append(f"version spot not found: {f} /{pat}/")
    else:
        found.setdefault(m.group(1), []).append(f)
if len(found) > 1:
    fails.append(f"Dashboard version disagrees across files: {found}")
elif found:
    v = next(iter(found))
    oks.append(f"Dashboard version {v} agrees in {sum(len(x) for x in found.values())} places")
    bm = re.search(VERSION_SPOTS[0][1], git("show", f"{BASE}:{DASH}/index.html"))
    if bm:
        bv = tuple(map(int, bm.group(1).split("."))); hv = tuple(map(int, v.split(".")))
        if hv < bv:
            fails.append(f"Dashboard version goes DOWN: {bm.group(1)} -> {v}")
        elif hv > bv:
            oks.append(f"Dashboard version bump {bm.group(1)} -> {v}")

# 5. Changed cached assets must change their ?v= reference (service worker is cache-first for them)
all_text = {}
for dp, _, fs in os.walk(os.path.join(ROOT, DASH)):
    for fn in fs:
        if fn.endswith((".html", ".js", ".webmanifest")):
            p = os.path.join(dp, fn)
            all_text[os.path.relpath(p, ROOT)] = open(p, encoding="utf-8", errors="replace").read()
for rel in existing:
    if rel.endswith((".html", ".txt", ".md")):
        continue  # pages load network-first; docs aren't cached assets
    name = os.path.basename(rel)
    refs_now = set()
    for t in all_text.values():
        refs_now |= set(re.findall(re.escape(name) + r"\?v=([0-9A-Za-z.\-]+)", t))
    if not refs_now:
        if name == "projects.json":
            warns.append("projects.json changed: installed apps see the old list on their first load after release (service worker is cache-first)")
        continue
    refs_base = set()
    for f in all_text:
        refs_base |= set(re.findall(re.escape(name) + r"\?v=([0-9A-Za-z.\-]+)", git("show", f"{BASE}:{f}")))
    if refs_now <= refs_base:
        fails.append(f"{rel} changed but its ?v= reference did not ({sorted(refs_now)}): installed apps would keep the old copy")
    else:
        oks.append(f"cache-bust ok: {rel} ?v={sorted(refs_now - refs_base)}")

# 6. Secrets in the diff
diff = git("diff", BASE, "--", DASH) + "".join(read(c) for c in existing if c in git("ls-files", "--others", "--exclude-standard", "--", DASH))
PATTERNS = {
    "Supabase secret key": r"sb_secret_[A-Za-z0-9_]{8,}",
    "GitHub token": r"gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}",
    "private key": r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
    "database URL with password": r"postgres(?:ql)?://[^\s:@/]+:[^\s@/]+@",
}
for label, pat in PATTERNS.items():
    for m in re.finditer(pat, diff):
        line = diff[:m.start()].rsplit("\n", 1)[-1]
        if line.startswith("-"):
            continue
        fails.append(f"possible {label} added in diff")
        break
for m in re.finditer(r"eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}", diff):
    import base64
    try:
        claims = json.loads(base64.urlsafe_b64decode(m.group(1) + "=" * (-len(m.group(1)) % 4)))
        if claims.get("role") not in ("anon",):
            fails.append(f"JWT with role {claims.get('role')!r} added in diff")
    except Exception:  # noqa
        fails.append("unreadable JWT-shaped string added in diff")
oks.append("secret scan of diff done")

# 7. Jekyll guard: a Dashboard file starting with front matter would be run through Liquid
for rel in existing:
    if read(rel).startswith("---"):
        fails.append(f"{rel} starts with '---': GitHub Pages' Jekyll build would process it")

for x in oks:
    print("OK   ", x)
for x in warns:
    print("WARN ", x)
for x in fails:
    print("FAIL ", x)
print(f"\nRESULT: {'FAIL' if fails else 'PASS'} ({len(fails)} fail, {len(warns)} warn)")
sys.exit(1 if fails else 0)
