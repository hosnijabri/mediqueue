import fs from 'fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const l of process.argv.slice(3)) {
  const doc = await io.read(`${process.argv[2]}/${l}.raw.glb`);
  let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3;
  await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${process.argv[2]}/${l}.glb`, doc);
  console.log(l, 'meshes', doc.getRoot().listMeshes().length, 'tris', tris, 'MB', (fs.statSync(`${process.argv[2]}/${l}.glb`).size / 1e6).toFixed(1));
}
