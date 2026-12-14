#!/usr/bin/env python3
"""Runs tools/models/convert.py once per job in jobs.json (one Blender process each) and writes
public/models/manifest.json. Usage: python3 tools/models/build.py [name ...]
Sources live in reference/ (git-ignored, CC0 packs; see CREDITS.md). REF=<folder> overrides."""
import json, os, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
ref = os.environ.get('REF', os.path.join(root, 'reference'))
jobs = json.load(open(os.path.join(here, 'jobs.json')))
want = set(sys.argv[1:])
man_path = os.path.join(root, 'public', 'models', 'manifest.json')
manifest = json.load(open(man_path)) if os.path.exists(man_path) else {}
for job in jobs:
    if want and job['name'] not in want:
        continue
    j = dict(job)
    j['src'] = os.path.join(ref, job['src'])
    j['out'] = os.path.join(root, 'public', 'models', job['out'])
    env = dict(os.environ, JOB=json.dumps(j))
    r = subprocess.run([sys.executable, '-c', "exec(open(%r).read())" % os.path.join(here, 'convert.py')],
                       env=env, capture_output=True, text=True, cwd='/tmp')
    line = next((l for l in r.stdout.splitlines() if l.startswith('RESULT')), None)
    if not line:
        print('FAILED', job['name'], (r.stdout + r.stderr)[-600:])
        continue
    res = json.loads(line[6:])
    # Blender is Z-up; the .glb is Y-up: (x, y, z) -> (x, z, -y).
    f = res['forward'] or [0, -1]
    manifest[job['name']] = {
        'file': job['out'], 'tris': res['tris'], 'clips': res['clips'], 'bones': res['bones'],
        'length': max(res['size'][0], res['size'][1]), 'height': res['size'][2],
        'floor': res['min'][2], 'forward': [f[0], -f[1]], 'source': job['src'].split('/')[0],
    }
    print('ok', job['name'], res['tris'], 'of', res['from'], 'clips', len(res['clips']), 'fwd', f, os.path.getsize(j['out']) // 1024, 'KB')
json.dump(manifest, open(man_path, 'w'), indent=1, sort_keys=True)
