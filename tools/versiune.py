"""Crește versiunea aplicației web (ex. 1.10 → 1.11) în version.json și index.html.
Folosire:  python3 tools/versiune.py "Ce s-a schimbat, pe scurt"
Rulează-l la fiecare modificare a aplicației, înainte de commit: așa telefoanele văd că există o versiune nouă."""
import json, re, sys, datetime, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
vf = os.path.join(root, 'version.json')
j = json.load(open(vf))
n = round(float(j['v']) * 100) + 1
v = '%d.%02d' % (n // 100, n % 100)
j['v'] = v
j['data'] = datetime.date.today().isoformat()
if len(sys.argv) > 1:
    j['note'] = sys.argv[1]
json.dump(j, open(vf, 'w'), ensure_ascii=False, indent=2)
ix = os.path.join(root, 'index.html')
s = open(ix).read()
s2, k = re.subn(r"const APP_VER = '[0-9.]+';", "const APP_VER = '%s';" % v, s)
assert k == 1, 'nu găsesc APP_VER în index.html'
open(ix, 'w').write(s2)
sw = os.path.join(root, 'sw.js')
t = open(sw).read()
t = re.sub(r"const CACHE = 'vertech-pontaj-[^']*';", "const CACHE = 'vertech-pontaj-%s';" % v, t)
open(sw, 'w').write(t)
print('Versiunea nouă:', v)
