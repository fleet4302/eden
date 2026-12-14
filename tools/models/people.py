# Converts one Ultimate Modular Men/Women master .blend into one game-ready .glb holding every
# wearable piece as its own skinned mesh on the shared skeleton, plus the pack's 24 clips
# (character creation, 2026-12-13). Run through tools/models/build_people.py (Blender must be
# started the same odd way as convert.py). JOB = {"src", "out", "body": "man" | "woman"}.
#
# Every source mesh is split by material and each part given a slot, a piece and a role:
#   slot   face | hair | beard | hat | top | legs | feet | back
#   role   skin  (baked white: the game tints it with the skin tone)
#          hair  (baked white: tinted with the hair colour)
#          dye   (baked white: the piece's main colour, tinted with its dye)
#          fixed (baked in the game's muted colours and left alone)
# Mesh names are "<slot>__<piece>__<role>".
import bpy, os, json, colorsys

job = json.loads(os.environ['JOB'])
bpy.ops.wm.open_mainfile(filepath=job['src'])
woman = job['body'] == 'woman'
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')

for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name in ('Pistol', 'Sword'):
        bpy.data.objects.remove(o)

SKIN = {'skin': 1.0, 'skin_darker': 0.86}
HAIR = {'hair': 1.0, 'hair_white': 1.0, 'hair_brown': 1.0, 'hair_black': 1.0, 'hair_blond': 0.8}
FACE_FIXED = {'eye', 'earrings'} | ({'brown'} if woman else set())
# Heads whose "hat" colours are really the hair.
HAIR_HEADS = {'punk': {'red_dark': 1.0, 'red': 0.8, 'pink': 1.0, 'black': 0.75}}
if woman:
    HAIR_HEADS['worker'] = {'darkbrown': 1.0}
    HAIR_HEADS['formal'] = {'red': 1.0}
    HAIR_HEADS['medieval'] = {'darkbrown': 1.0}
FULL = {'swat', 'spacesuit', 'horse'}


def base_colour(mat):
    if mat.use_nodes and mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs['Base Color'].default_value
                return (c[0], c[1], c[2])
    c = mat.diffuse_color
    return (c[0], c[1], c[2])


def to_srgb(x):
    return 12.92 * x if x <= 0.0031308 else 1.055 * (x ** (1 / 2.4)) - 0.055


def worn(mat):
    """The pack's bright colour, dulled and darkened to something that has been lived in."""
    name = mat.name.lower()
    if 'eye' in name:
        return (0.08, 0.07, 0.06)
    r, g, b = (to_srgb(x) for x in base_colour(mat))
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    return colorsys.hsv_to_rgb(h, s * 0.5, min(1, v * 0.66))


def hexed(c):
    return '#%02x%02x%02x' % tuple(int(max(0, min(1, x)) * 255) for x in c)


def split(o):
    """Separate one mesh by material; returns the resulting objects."""
    before = {x.name for x in bpy.data.objects}
    o.hide_viewport = False
    o.hide_set(False)
    for x in bpy.data.objects:
        x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    return [o] + [x for x in bpy.data.objects if x.name not in before]


def skin_to(o):
    """A prop hung on the rig without weights (the backpack): weight it to one bone."""
    if any(m.type == 'ARMATURE' for m in o.modifiers) and len(o.vertex_groups) > 0:
        return
    bone = o.parent_bone if o.parent_type == 'BONE' and o.parent_bone else 'Chest'
    if bone not in arm.data.bones:
        bone = 'Torso'
    world = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = world
    o.data.transform(world)
    from mathutils import Matrix
    o.matrix_world = Matrix.Identity(4)
    o.parent = arm
    o.parent_type = 'OBJECT'
    g = o.vertex_groups.new(name=bone)
    g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    mod = o.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm


parts = {}   # key -> [objects]
pieces = {}  # slot -> piece -> info
dye_of = {}  # (slot, piece) -> material name that is its dye

for src in [o for o in bpy.data.objects if o.type == 'MESH']:
    name = src.name.replace('Formad', 'Formal')
    if name == 'Backpack':
        outfit, kind = 'backpack', 'Back'
    elif name == 'Horse_Head':
        outfit, kind = 'horse', 'Head'
    else:
        outfit, kind = name.rsplit('_', 1)
        outfit = outfit.lower()
    # The packs model half a body and mirror it: make the mirror real before anything else.
    src.hide_viewport = False
    src.hide_set(False)
    for x in bpy.data.objects:
        x.select_set(False)
    src.select_set(True)
    bpy.context.view_layer.objects.active = src
    for mod in list(src.modifiers):
        if mod.type != 'ARMATURE':
            bpy.ops.object.modifier_apply(modifier=mod.name)
    skin_to(src)
    has_skin = any(m and m.name.lower() in SKIN for m in src.data.materials)
    order = [m.name.lower() for m in src.data.materials if m]
    for o in split(src):
        if not o.data.polygons:
            bpy.data.objects.remove(o)
            continue
        mat = o.data.materials[o.data.polygons[0].material_index]
        m = mat.name.lower()
        shade = 1.0
        if kind == 'Head':
            if outfit in FULL or not has_skin:
                slot, piece, role = 'hat', outfit, 'fixed'
            elif m in SKIN:
                slot, piece, role, shade = 'face', outfit, 'skin', SKIN[m]
            elif m == 'eyebrows':
                slot, piece, role, shade = 'face', outfit, 'hair', 0.8
            elif m in FACE_FIXED:
                slot, piece, role = 'face', outfit, 'fixed'
            elif m == 'moustache':
                slot, piece, role = 'beard', 'moustache', 'hair'
            elif m in HAIR:
                slot, piece, role, shade = 'hair', outfit, 'hair', HAIR[m]
            elif outfit in HAIR_HEADS and m in HAIR_HEADS[outfit]:
                slot, piece, role, shade = 'hair', outfit, 'hair', HAIR_HEADS[outfit][m]
            else:
                slot, piece = 'hat', outfit
                role = 'dye' if dye_of.setdefault((slot, piece), m) == m else 'fixed'
        elif kind == 'Back':
            slot, piece, role = 'back', outfit, 'fixed'
        else:
            slot = {'Body': 'top', 'Legs': 'legs', 'Pants': 'legs', 'Feet': 'feet'}[kind]
            piece = outfit
            if m in SKIN:
                role, shade = 'skin', SKIN[m]
            else:
                # The first cloth colour listed on the piece is the one you can dye.
                first = next(x for x in order if x not in SKIN)
                dye_of.setdefault((slot, piece), first)
                role = 'dye' if dye_of[(slot, piece)] == m else 'fixed'
        info = pieces.setdefault(slot, {}).setdefault(piece, {'roles': [], 'tris': 0})
        if role not in info['roles']:
            info['roles'].append(role)
        if role == 'dye':
            info['dye'] = hexed(worn(mat))
        if slot == 'hair':
            info.setdefault('colour', hexed(worn(mat)))
        if slot == 'hat' and (outfit in FULL or not has_skin):
            info['full'] = True
        c = worn(mat) if role == 'fixed' else (shade, shade, shade)
        me = o.data
        for a in list(me.color_attributes):
            me.color_attributes.remove(a)
        col = me.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
        for poly in me.polygons:
            for li in poly.loop_indices:
                col.data[li].color_srgb = (c[0], c[1], c[2], 1.0)
            poly.use_smooth = False
        me.color_attributes.active_color = col
        me.color_attributes.render_color_index = 0
        me.materials.clear()
        parts.setdefault('%s__%s__%s' % (slot, piece, role), []).append(o)

for key, objs in parts.items():
    for x in bpy.data.objects:
        x.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    objs[0].name = key
    objs[0].data.name = key
    objs[0].data.calc_loop_triangles()
    slot, piece, _ = key.split('__')
    pieces[slot][piece]['tris'] += len(objs[0].data.loop_triangles)

for a in list(bpy.data.actions):
    a.name = a.name.split('|')[-1]
clips = sorted(a.name for a in bpy.data.actions)

bones = {}
for b in arm.data.bones:
    h = arm.matrix_world @ b.head_local
    bones[b.name] = [round(h[0], 3), round(h[2], 3), round(-h[1], 3)]

out = job['out']
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    export_animations=True,
    export_animation_mode='ACTIONS',
    export_force_sampling=True,
    export_frame_step=2,
    export_optimize_animation_size=True,
    export_skins=True,
    export_materials='NONE',
    export_vertex_color='ACTIVE',
    export_all_vertex_colors=False,
    export_normals=True,
    export_texcoords=False,
    export_yup=True,
    export_def_bones=False,
)
print('RESULT' + json.dumps({'pieces': pieces, 'clips': clips, 'bones': bones}))
