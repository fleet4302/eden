#!/usr/bin/env python3
"""Builds public/models/people/{man,woman}.glb and people.json from the two Quaternius packs in
reference/. Usage: REF=<reference folder> python3 tools/models/build_people.py"""
import json, os, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
ref = os.environ.get('REF', os.path.join(root, 'reference'))
SRC = {
    'man': 'Ultimate Modular Men- Feb 2022/All together/Blends/Humans_Master.blend',
    'woman': 'Ultimate Modular Women - April 2022/All together/Blends/All together.blend',
}
manifest = {}
for body, rel in SRC.items():
    out = os.path.join(root, 'public', 'models', 'people', body + '.glb')
    env = dict(os.environ, JOB=json.dumps({'src': os.path.join(ref, rel), 'out': out, 'body': body}))
    r = subprocess.run([sys.executable, '-c', "exec(open(%r).read())" % os.path.join(here, 'people.py')],
                       env=env, capture_output=True, text=True, cwd='/tmp')
    line = next((l for l in r.stdout.splitlines() if l.startswith('RESULT')), None)
    if not line:
        print('FAILED', body, (r.stdout + r.stderr)[-1500:])
        sys.exit(1)
    res = json.loads(line[6:])
    # Smaller on the wire: drop repeated keyframes, pack normals, colours and weights into
    # bytes. Positions stay as floats (the beards and marks are placed in the same space).
    tmp = out + '.tmp.glb'
    for cmd in (['resample', out, tmp],
                ['quantize', tmp, out, '--pattern', '{NORMAL,COLOR_0,WEIGHTS_0,JOINTS_0}', '--quantize-weight', '8']):
        subprocess.run(['npx', '--yes', '@gltf-transform/cli'] + cmd, check=True, capture_output=True)
    os.remove(tmp)
    res['file'] = 'people/%s.glb' % body
    res['source'] = rel.split('/')[0] + ' (Quaternius, CC0)'
    manifest[body] = res
    print(body, os.path.getsize(out) // 1024, 'KB', {s: len(p) for s, p in res['pieces'].items()})
with open(os.path.join(root, 'public', 'models', 'people.json'), 'w') as f:
    json.dump(manifest, f, indent=1)
