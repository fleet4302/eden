# Converts one source model from reference/ into a game-ready .glb (animal pass, 2026-12-13).
# Blender (pip install bpy) aborts if run as `python3 convert.py` or with arguments, so run:
#   JOB='{"src": "...", "out": "...", ...}' python3 -c "exec(open('tools/models/convert.py').read())"
# One process per model. What it does: import, recolour every material to the game's muted
# palette (eyes small and dark), bake colours to flat vertex colours (the game's lit shader
# draws vertex colours only), flat-shade, decimate to a triangle budget, tidy clip names, export.
import bpy, os, json, colorsys

job = json.loads(os.environ['JOB'])
src = job['src']
before = set(bpy.data.objects)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
if src.endswith('.gltf') or src.endswith('.glb'):
    bpy.ops.import_scene.gltf(filepath=src)
elif src.endswith('.fbx'):
    bpy.ops.import_scene.fbx(filepath=src)
else:
    bpy.ops.wm.open_mainfile(filepath=src)

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
only = job.get('only')
if only:
    for o in meshes:
        if o.name not in only:
            bpy.data.objects.remove(o)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
# Rigs come with helper meshes (bone shapes): keep only what the skeleton actually moves.
if arms:
    skinned = [o for o in meshes if any(m.type == 'ARMATURE' for m in o.modifiers) and len(o.vertex_groups) > 0]
    if skinned:
        for o in meshes:
            if o not in skinned:
                bpy.data.objects.remove(o)
        meshes = skinned


def base_colour(mat):
    if mat is None:
        return (0.5, 0.5, 0.5)
    if mat.use_nodes and mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs['Base Color'].default_value
                return (c[0], c[1], c[2])
    c = mat.diffuse_color
    return (c[0], c[1], c[2])


def to_srgb(x):
    return 12.92 * x if x <= 0.0031308 else 1.055 * (x ** (1 / 2.4)) - 0.055


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


sat = job.get('sat', 0.62)
val = job.get('val', 0.78)
tint = hex_rgb(job['tint']) if job.get('tint') else None
tint_k = job.get('tintK', 0.35)
overrides = {k.lower(): hex_rgb(v) for k, v in job.get('colours', {}).items()}
report = {}


def game_colour(mat):
    name = (mat.name if mat else 'none').split('.')[0].lower() if False else (mat.name if mat else 'none').lower()
    for k, v in overrides.items():
        if k in name:
            return v
    # No cartoon eyes: whites and pupils alike go to one small dark eye.
    if 'eye' in name or 'pupil' in name:
        return hex_rgb('#14110e')
    r, g, b = (to_srgb(x) for x in base_colour(mat))
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    r, g, b = colorsys.hsv_to_rgb(h, s * sat, min(1, v * val))
    if tint:
        r, g, b = (r * (1 - tint_k) + r * tint[0] * tint_k * 1.6, g * (1 - tint_k) + g * tint[1] * tint_k * 1.6, b * (1 - tint_k) + b * tint[2] * tint_k * 1.6)
    return (min(1, r), min(1, g), min(1, b))


for o in meshes:
    me = o.data
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)
    col = me.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    cols = []
    for m in me.materials:
        c = game_colour(m)
        cols.append(c)
        report[m.name if m else 'none'] = '#%02x%02x%02x' % tuple(int(x * 255) for x in c)
    if not cols:
        cols = [(0.5, 0.5, 0.5)]
    for poly in me.polygons:
        c = cols[min(poly.material_index, len(cols) - 1)]
        for li in poly.loop_indices:
            # BYTE_COLOR is stored as sRGB; the exporter writes linear, the game expects sRGB,
            # so the game-side loader converts back (see src/render/models.ts).
            col.data[li].color_srgb = (c[0], c[1], c[2], 1.0)
        poly.use_smooth = False
    me.color_attributes.active_color = col
    me.color_attributes.render_color_index = 0
    one = bpy.data.materials.new('Flat')
    me.materials.clear()
    me.materials.append(one)

# One mesh.
if len(meshes) > 1:
    for o in bpy.data.objects:
        o.select_set(False)
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    meshes = [meshes[0]]
mesh = meshes[0]
mesh.name = job.get('name', 'model')

budget = job.get('tris')
mesh.data.calc_loop_triangles()
n = len(mesh.data.loop_triangles)
if budget and n > budget:
    mod = mesh.modifiers.new('dec', 'DECIMATE')
    mod.ratio = budget / n
    bpy.context.view_layer.objects.active = mesh
    # Keep the armature modifier last: decimate first.
    while mesh.modifiers[0].name != 'dec':
        bpy.ops.object.modifier_move_up(modifier='dec')
    bpy.ops.object.modifier_apply(modifier='dec')
    for poly in mesh.data.polygons:
        poly.use_smooth = False
mesh.data.calc_loop_triangles()
tris = len(mesh.data.loop_triangles)

# Clip names: "Armature|Walk" → "Walk"; drop anything asked to be dropped.
keep = job.get('clips')
for a in list(bpy.data.actions):
    a.name = a.name.split('|')[-1]
    short = a.name.split('_', 1)[-1] if job.get('stripPrefix') else a.name
    a.name = short
    if keep is not None and a.name not in keep:
        bpy.data.actions.remove(a)
clips = sorted(a.name for a in bpy.data.actions)

# Size, for the game to scale by.
import mathutils
mn = [1e9] * 3
mx = [-1e9] * 3
for v in mesh.data.vertices:
    w = mesh.matrix_world @ v.co
    for i in range(3):
        mn[i] = min(mn[i], w[i])
        mx[i] = max(mx[i], w[i])

# Which way it faces: from the middle of the body towards the head bone.
forward = job.get('forward')
if forward is None and arms:
    head = None
    for b in arms[0].data.bones:
        if 'head' in b.name.lower() and (head is None or len(b.name) < len(head.name)):
            head = b
    if head is not None:
        h = arms[0].matrix_world @ head.head_local
        dx = h[0] - (mn[0] + mx[0]) / 2
        dy = h[1] - (mn[1] + mx[1]) / 2
        forward = [1 if dx > 0 else -1, 0] if abs(dx) > abs(dy) else [0, 1 if dy > 0 else -1]
out = job['out']
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    export_animations=bool(arms) and len(clips) > 0,
    export_animation_mode='ACTIONS',
    export_force_sampling=True,
    export_frame_step=job.get('step', 2),
    export_optimize_animation_size=True,
    export_skins=bool(arms),
    export_materials='NONE',
    export_vertex_color='ACTIVE',
    export_all_vertex_colors=False,
    export_normals=True,
    export_texcoords=False,
    export_yup=True,
    export_def_bones=False,
)
print('RESULT' + json.dumps({
    'out': out, 'tris': tris, 'from': n, 'clips': clips,
    'size': [round(mx[i] - mn[i], 3) for i in range(3)], 'min': [round(x, 3) for x in mn],
    'bones': len(arms[0].data.bones) if arms else 0, 'colours': report, 'forward': forward,
}))
