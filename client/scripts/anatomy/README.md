# Rebuilding public/models/*.glb
1. Download Z-Anatomy (Models-of-human-anatomy repo, Z-Anatomy.zip -> Startup.blend) and Blender 4.2 (extract it to a SHORT path such as C:\bl423; deep paths break its glTF exporter on Windows).
2. `blender -b Startup.blend --python export.py -- OUTDIR muscular,skeleton,nervous,organs`  (decimates, drops non-commercial parts, writes <layer>.raw.glb + <layer>.json)
3. `node compress.mjs OUTDIR muscular skeleton nervous organs` (needs @gltf-transform/core, extensions, functions and meshoptimizer) -> <layer>.glb
4. Copy <layer>.glb and <layer>.json into public/models/.
