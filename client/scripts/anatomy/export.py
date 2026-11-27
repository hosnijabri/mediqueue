"""Export Z-Anatomy layers to decimated GLBs + manifests. Run: blender -b Startup.blend --python export.py -- OUTDIR [layers]
Z-Anatomy (c) CC BY-SA 4.0. Non-commercial parts (inner ear, kidney) are excluded."""
import bpy, sys, re, json, os

OUT = sys.argv[sys.argv.index('--') + 1]
ONLY = sys.argv[sys.argv.index('--') + 2].split(',') if len(sys.argv) > sys.argv.index('--') + 2 else None
os.makedirs(OUT, exist_ok=True)
dg = bpy.context.evaluated_depsgraph_get()
top = {c.name: c for c in bpy.context.scene.collection.children}
clean = lambda n: re.sub(r'\.(j|g|l|r)$', '', n)
side = lambda n: (re.search(r'\.(l|r)$', n) or [None, ''])[1]

# CC BY-NC parts of Z-Anatomy (Dundee inner ear, kidney) + things we do not want in a body model
NC = re.compile(r'kidney|renal|cochle|vestibul|semicircular|labyrinth|ossicle|malleus|incus|stapes|tympan|utricle|saccule|ampulla|ear\b|auditory', re.I)
JUNK = re.compile(r'^visceral systems|sulcus|sulci|fissure|\bpole\b|choroid|dura|falx|tentorium|meninges|eye|cornea|iris|lens|retina|sclera|ciliary|vitreous|lacrimal|orbit|leaflet|valve|papillary|chordae|nodes?\b|tonsil|bursa|capsule|sheath|fascia(?!l? lata)', re.I)

def mats(o): return {s.material.name for s in o.material_slots if s.material}
def meshy(o): return o.type in ('MESH', 'CURVE') and (o.type == 'CURVE' or len(o.data.polygons) > 0)

def pick(col_names, bad_mats=(), want_mats=None, kinds=('MESH', 'CURVE'), extra_bad=JUNK, name_ok=None):
    out = []
    for cn in col_names:
        for o in top[cn].all_objects:
            if o.type not in kinds or not meshy(o): continue
            m = mats(o); n = o.name
            if 'Text' in m or NC.search(n) or (extra_bad and extra_bad.search(n)): continue
            if m & set(bad_mats): continue
            if want_mats and not (m & set(want_mats)): continue
            if name_ok and not name_ok(n, m): continue
            out.append(o)
    return out

NERVE_BAD = re.compile(r'dura|falx|tentorium|meninges|choroid|eye|cornea|iris|lens|retina|sclera|ciliary|vitreous|lacrimal|orbit|cochle|vestib|semicircular|sulcus|sulci|fissure|nucle|ganglion|tract|chiasm|stria|capsule|ventricle|aqueduct', re.I)
LAYERS = {
    'muscular': dict(budget=650000, objs=lambda: pick(['4: Muscular system'], bad_mats=['Fascia', 'Bursa', 'Articular capsule', 'Ligament', 'Cartilage'])),
    'skeleton': dict(budget=260000, objs=lambda: pick(['1: Skeletal system'], bad_mats=['Text']) + pick(['3: Joints'], want_mats=['Cartilage'])),
    'nervous': dict(budget=300000, objs=lambda: pick(['7: Nervous system & Sense organs'], extra_bad=NERVE_BAD)),
    'organs': dict(budget=300000, objs=lambda: pick(['8: Visceral systems'], bad_mats=['Text']) + pick(['5: Cardiovascular system'], kinds=('MESH',)) + pick(['6: Lymphoid organs'], kinds=('MESH',), name_ok=lambda n, m: bool(re.search(r'spleen|thymus', n, re.I)))),
}

def parents(o):
    p = []; x = o.parent
    while x:
        p.append(clean(x.name)); x = x.parent
    return p[::-1]

SIMPLE = {}
def simple(m):
    # Z-Anatomy materials use custom node groups the glTF exporter cannot read: rebuild a plain material with the same base colour.
    if m is None: return DEFAULT
    if m.name not in SIMPLE:
        col = tuple(m.diffuse_color)
        try:
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED': col = tuple(n.inputs['Base Color'].default_value); break
        except Exception: pass
        nm = bpy.data.materials.new(m.name + '_s'); nm.use_nodes = True
        b = nm.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = col; b.inputs['Roughness'].default_value = 0.5
        nm.diffuse_color = col; SIMPLE[m.name] = nm
    return SIMPLE[m.name]
DEFAULT = bpy.data.materials.new('Default')
for layer, cfg in LAYERS.items():
    if ONLY and layer not in ONLY: continue
    objs = cfg['objs'](); print('PICKED', layer, len(objs), flush=True)
    tmp = bpy.data.collections.new('tmp_' + layer); bpy.context.scene.collection.children.link(tmp)
    made = []; total = 0
    for o in objs:
        if o.type == 'CURVE':  # keep nerve tubes light: fewer segments along and around
            o.data.resolution_u = min(o.data.resolution_u, 3); o.data.bevel_resolution = min(o.data.bevel_resolution, 1)
        eo = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = bpy.data.meshes.new_from_object(eo, depsgraph=dg)
        if len(me.polygons) == 0: bpy.data.meshes.remove(me); continue
        me.transform(o.matrix_world)
        for m_ in list(o.material_slots):
            pass
        old = [simple(sl.material) for sl in o.material_slots] or [DEFAULT]
        me.materials.clear()
        for m_ in old: me.materials.append(m_)
        for p_ in me.polygons:
            if p_.material_index >= len(me.materials): p_.material_index = 0
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        made.append((o, me, tris)); total += tris
    ratio = min(1.0, cfg['budget'] / max(1, total))
    items = []
    for i, (o, me, tris) in enumerate(made):
        no = bpy.data.objects.new(f'o{i}', me); tmp.objects.link(no)
        r = max(ratio, min(1.0, 500 / max(1, tris)))
        if r < 0.98 and o.type == 'MESH':
            md = no.modifiers.new('d', 'DECIMATE'); md.ratio = r
        items.append(dict(id=f'o{i}', name=clean(o.name), side=side(o.name), path=parents(o), mats=sorted(mats(o)), kind=o.type))
    bpy.ops.object.select_all(action='DESELECT')
    for no in tmp.objects: no.select_set(True)
    bpy.context.view_layer.objects.active = tmp.objects[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{layer}.raw.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_image_format='NONE', export_materials='EXPORT', export_cameras=False, export_lights=False, export_texcoords=False, export_extras=False, export_animations=False, export_skins=False, export_morph=False)
    json.dump(items, open(os.path.join(OUT, f'{layer}.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(f'LAYER {layer}: objects={len(items)} tris {total} -> ratio {ratio:.3f}')
    for no in list(tmp.objects): bpy.data.objects.remove(no)
    bpy.data.collections.remove(tmp)
