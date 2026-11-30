import https from 'https';
import fs from 'fs';
import path from 'path';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';

function fetchBuffer(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchBuffer(res.headers.location).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

function parseGLB(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binOffset = 20 + jsonLen + 8;
  const bin = buf.subarray(binOffset);
  return { json, bin };
}

function getAccessorTypedArray(json, bin, accessorIdx) {
  const acc = json.accessors[accessorIdx];
  const bv = json.bufferViews[acc.bufferView];
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const numComponents =
    acc.type === 'SCALAR' ? 1 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC3' ? 3 : 4;
  const length = acc.count * numComponents;

  if (acc.componentType === 5126) {
    const slice = bin.subarray(byteOffset, byteOffset + length * 4);
    const ab = new ArrayBuffer(slice.byteLength);
    new Uint8Array(ab).set(slice);
    return new Float32Array(ab, 0, length);
  }
  if (acc.componentType === 5125) {
    const slice = bin.subarray(byteOffset, byteOffset + length * 4);
    const ab = new ArrayBuffer(slice.byteLength);
    new Uint8Array(ab).set(slice);
    return new Uint32Array(ab, 0, length);
  }
  if (acc.componentType === 5123) {
    const slice = bin.subarray(byteOffset, byteOffset + length * 2);
    const ab = new ArrayBuffer(slice.byteLength);
    new Uint8Array(ab).set(slice);
    return new Uint16Array(ab, 0, length);
  }
  throw new Error(`Unsupported componentType: ${acc.componentType}`);
}

function extractCombinedMesh(json, bin, filterFn) {
  const positionsList = [];
  const indicesList = [];
  let vertexOffset = 0;

  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    if (filterFn && !filterFn(node.name || '')) continue;

    const mesh = json.meshes[node.mesh];
    for (const prim of mesh.primitives) {
      const pos = getAccessorTypedArray(json, bin, prim.attributes.POSITION);
      const idx = getAccessorTypedArray(json, bin, prim.indices);

      positionsList.push(pos);
      const shiftedIdx = new Uint32Array(idx.length);
      for (let i = 0; i < idx.length; i++) {
        shiftedIdx[i] = idx[i] + vertexOffset;
      }
      indicesList.push(shiftedIdx);
      vertexOffset += pos.length / 3;
    }
  }

  const totalPosLen = positionsList.reduce((acc, a) => acc + a.length, 0);
  const totalIdxLen = indicesList.reduce((acc, a) => acc + a.length, 0);

  const combinedPos = new Float32Array(totalPosLen);
  let pOff = 0;
  for (const p of positionsList) {
    combinedPos.set(p, pOff);
    pOff += p.length;
  }

  const combinedIdx = new Uint32Array(totalIdxLen);
  let iOff = 0;
  for (const ix of indicesList) {
    combinedIdx.set(ix, iOff);
    iOff += ix.length;
  }

  return { positions: combinedPos, indices: combinedIdx };
}

function weldVertices(positions, indices, precision = 1e5) {
  const vertMap = new Map();
  const uniquePos = [];
  const remap = new Uint32Array(positions.length / 3);
  let uniqueCount = 0;

  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const key = `${Math.round(x * precision)},${Math.round(y * precision)},${Math.round(z * precision)}`;
    let idx = vertMap.get(key);
    if (idx === undefined) {
      idx = uniqueCount++;
      vertMap.set(key, idx);
      uniquePos.push(x, y, z);
    }
    remap[i] = idx;
  }

  const weldedIndices = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) {
    weldedIndices[i] = remap[indices[i]];
  }

  return {
    positions: new Float32Array(uniquePos),
    indices: weldedIndices,
  };
}

function simplifyAndCompact(rawPositions, rawIndices, targetTris, targetError = 0.05) {
  const { positions, indices } = weldVertices(rawPositions, rawIndices);
  const targetIndexCount = Math.min(indices.length, targetTris * 3);
  const [simplifiedIdx] = MeshoptSimplifier.simplify(
    indices,
    positions,
    3,
    targetIndexCount,
    targetError
  );

  // Compact used vertices
  const usedMap = new Int32Array(positions.length / 3).fill(-1);
  let newVertCount = 0;
  const finalIndices = new Uint32Array(simplifiedIdx.length);

  for (let i = 0; i < simplifiedIdx.length; i++) {
    const oldV = simplifiedIdx[i];
    let newV = usedMap[oldV];
    if (newV === -1) {
      newV = newVertCount++;
      usedMap[oldV] = newV;
    }
    finalIndices[i] = newV;
  }

  const finalPositions = new Float32Array(newVertCount * 3);
  for (let oldV = 0; oldV < usedMap.length; oldV++) {
    const newV = usedMap[oldV];
    if (newV !== -1) {
      finalPositions[newV * 3] = Math.fround(positions[oldV * 3]);
      finalPositions[newV * 3 + 1] = Math.fround(positions[oldV * 3 + 1]);
      finalPositions[newV * 3 + 2] = Math.fround(positions[oldV * 3 + 2]);
    }
  }

  // Compute smooth vertex normals via Three.js BufferGeometry
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(finalPositions, 3));
  geo.setIndex(new THREE.BufferAttribute(finalIndices, 1));
  geo.computeVertexNormals();
  const finalNormals = geo.attributes.normal.array;

  return {
    positions: finalPositions,
    normals: new Float32Array(finalNormals),
    indices: newVertCount < 65536 ? new Uint16Array(finalIndices) : finalIndices,
    vertCount: newVertCount,
    triCount: finalIndices.length / 3,
  };
}

function normalizeBodyGroup(processedMeshes, targetHeight = 1.824) {
  const shell = processedMeshes.find((m) => m.name === 'body_shell');
  if (!shell || shell.positions.length === 0) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < shell.positions.length; i += 3) {
    const x = shell.positions[i];
    const y = shell.positions[i + 1];
    const z = shell.positions[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const height = maxY - minY;
  // Scale uniformly so Male and Female silhouettes share consistent pedestal & camera framing
  const scale = height > 0 ? targetHeight / height : 1;

  for (const m of processedMeshes) {
    for (let i = 0; i < m.positions.length; i += 3) {
      m.positions[i] = Math.fround((m.positions[i] - cx) * scale);
      m.positions[i + 1] = Math.fround((m.positions[i + 1] - cy) * scale);
      m.positions[i + 2] = Math.fround((m.positions[i + 2] - cz) * scale);
    }
  }
}

function buildCombinedGLB(meshEntries, sceneName = 'NIH_Visible_Human_Anatomy') {
  const bufferViews = [];
  const accessors = [];
  const meshes = [];
  const nodes = [];
  const binChunks = [];
  let byteOffset = 0;

  function pushBuffer(typedArray, target) {
    const buf = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (buf.byteLength % 4)) % 4;
    const padded = pad > 0 ? Buffer.concat([buf, Buffer.alloc(pad)]) : buf;

    const bvIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: buf.byteLength,
      ...(target ? { target } : {}),
    });
    binChunks.push(padded);
    byteOffset += padded.byteLength;
    return bvIndex;
  }

  meshEntries.forEach((m, idx) => {
    const posBv = pushBuffer(m.positions, 34962);
    const normBv = pushBuffer(m.normals, 34962);
    const idxBv = pushBuffer(m.indices, 34963);

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < m.positions.length; i += 3) {
      const x = m.positions[i];
      const y = m.positions[i + 1];
      const z = m.positions[i + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    const posAcc = accessors.length;
    accessors.push({
      bufferView: posBv,
      componentType: 5126,
      count: m.vertCount,
      type: 'VEC3',
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
    });

    const normAcc = accessors.length;
    accessors.push({
      bufferView: normBv,
      componentType: 5126,
      count: m.vertCount,
      type: 'VEC3',
    });

    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxBv,
      componentType: m.indices instanceof Uint16Array ? 5123 : 5125,
      count: m.indices.length,
      type: 'SCALAR',
    });

    meshes.push({
      name: m.name,
      primitives: [
        {
          attributes: { POSITION: posAcc, NORMAL: normAcc },
          indices: idxAcc,
          mode: 4,
        },
      ],
    });

    nodes.push({
      name: m.name,
      mesh: idx,
    });
  });

  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'Aegis Health AI - NIH Human Reference Atlas Visible Human GLB Builder (CC BY 4.0)',
    },
    scene: 0,
    scenes: [{ name: sceneName, nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: byteOffset }],
  };

  const jsonStr = JSON.stringify(gltfJson);
  const jsonPad = (4 - (Buffer.byteLength(jsonStr, 'utf8') % 4)) % 4;
  const jsonBuf = Buffer.concat([
    Buffer.from(jsonStr, 'utf8'),
    Buffer.alloc(jsonPad, 0x20),
  ]);

  const binBuf = Buffer.concat(binChunks);
  const totalLength = 12 + 8 + jsonBuf.byteLength + 8 + binBuf.byteLength;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.byteLength, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuf.byteLength, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  return Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binBuf]);
}

const VASCULATURE_FILTER = (n) =>
  n.includes('aorta') ||
  n.includes('aortic_arch') ||
  n.includes('vena_cava') ||
  n.includes('iliac') ||
  n.includes('renal_artery') ||
  n.includes('renal_vein') ||
  n.includes('pulmonary_trunk') ||
  n.includes('pulmonary_artery') ||
  n.includes('carotid') ||
  n.includes('subclavian') ||
  n.includes('brachiocephalic') ||
  n.includes('celiac') ||
  n.includes('splenic') ||
  n.includes('hepatic');

const MALE_SOURCES = [
  {
    name: 'body_shell',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/skin-male/v1.4/assets/3d-vh-m-skin.glb',
    targetTris: 16500,
    filter: null,
  },
  {
    name: 'brain',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/brain-male/v1.4/assets/3d-allen-m-brain.glb',
    targetTris: 3600,
    filter: null,
  },
  {
    name: 'heart',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/heart-male/v1.3/assets/3d-vh-m-heart.glb',
    targetTris: 3800,
    filter: (n) =>
      n.includes('atrium') || n.includes('ventricle') || n.includes('aortic') || n.includes('pulmonary'),
  },
  {
    name: 'lungs',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/lung-male/v1.4/assets/3d-vh-m-lung.glb',
    targetTris: 5800,
    filter: (n) => n.includes('segment') || (n.includes('bronchus') && !n.includes('cartilage')),
  },
  {
    name: 'liver',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/liver-male/v1.2/assets/3d-vh-m-liver.glb',
    targetTris: 3200,
    filter: (n) => n === 'VH_M_liver_capsule' || n === 'VH_M_bare_area_of_liver',
  },
  {
    name: 'pancreas',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/pancreas-male/v1.3/assets/3d-vh-m-pancreas.glb',
    targetTris: 1800,
    filter: null,
  },
  {
    name: 'kidney_left',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/kidney-male-left/v1.3/assets/3d-vh-m-kidney-l.glb',
    targetTris: 1600,
    filter: (n) => n === 'VH_M_kidney_capsule_L' || n === 'VH_M_hilum_of_kidney_L',
  },
  {
    name: 'kidney_right',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/kidney-male-right/v1.3/assets/3d-vh-m-kidney-r.glb',
    targetTris: 1600,
    filter: (n) => n === 'VH_M_kidney_capsule_R' || n === 'VH_M_hilum_of_kidney_R',
  },
  {
    name: 'spleen',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/spleen-male/v1.3/assets/3d-vh-m-spleen.glb',
    targetTris: 1400,
    filter: null,
  },
  {
    name: 'vasculature',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/blood-vasculature-male/v1.3/assets/3d-vh-m-blood-vasculature.glb',
    targetTris: 4600,
    filter: VASCULATURE_FILTER,
  },
];

const FEMALE_SOURCES = [
  {
    name: 'body_shell',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/skin-female/v1.5/assets/3d-vh-f-skin.glb',
    targetTris: 16500,
    filter: null,
  },
  {
    name: 'brain',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/brain-female/v1.4/assets/3d-allen-f-brain.glb',
    targetTris: 3600,
    filter: null,
  },
  {
    name: 'heart',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/heart-female/v1.3/assets/3d-vh-f-heart.glb',
    targetTris: 3800,
    filter: (n) =>
      n.includes('atrium') || n.includes('ventricle') || n.includes('aortic') || n.includes('pulmonary'),
  },
  {
    name: 'lungs',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/lung-female/v1.4/assets/3d-vh-f-lung.glb',
    targetTris: 5800,
    filter: (n) => n.includes('segment') || (n.includes('bronchus') && !n.includes('cartilage')),
  },
  {
    name: 'liver',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/liver-female/v1.2/assets/3d-vh-f-liver.glb',
    targetTris: 3200,
    filter: (n) => n === 'VH_F_capsule_of_the_liver' || n === 'VH_F_bare_area_of_liver',
  },
  {
    name: 'pancreas',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/pancreas-female/v1.3/assets/3d-vh-f-pancreas.glb',
    targetTris: 1800,
    filter: null,
  },
  {
    name: 'kidney_left',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/kidney-female-left/v1.3/assets/3d-vh-f-kidney-l.glb',
    targetTris: 1600,
    filter: (n) => n === 'VH_F_kidney_capsule_L' || n === 'VH_F_hilum_of_kidney_L',
  },
  {
    name: 'kidney_right',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/kidney-female-right/v1.3/assets/3d-vh-f-kidney-r.glb',
    targetTris: 1600,
    filter: (n) => n === 'VH_F_kidney_capsule_R' || n === 'VH_F_hilum_of_kidney_R',
  },
  {
    name: 'spleen',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/spleen-female/v1.3/assets/3d-vh-f-spleen.glb',
    targetTris: 1400,
    filter: null,
  },
  {
    name: 'uterus',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/uterus-female/v1.2/assets/3d-vh-f-uterus.glb',
    targetTris: 1400,
    filter: null,
  },
  {
    name: 'vasculature',
    url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/blood-vasculature-female/v1.3/assets/3d-vh-f-blood-vasculature.glb',
    targetTris: 4600,
    filter: VASCULATURE_FILTER,
  },
];

async function buildVariant(label, sources, outFilename, shouldNormalize) {
  console.log(`\n=== Building ${label} (${sources.length} NIH HRA reference organs) ===`);
  const processed = [];

  // Download & process in parallel batches of 4
  for (let i = 0; i < sources.length; i += 4) {
    const batch = sources.slice(i, i + 4);
    const batchResults = await Promise.all(
      batch.map(async (src) => {
        const buf = await fetchBuffer(src.url);
        const { json, bin } = parseGLB(buf);
        const raw = extractCombinedMesh(json, bin, src.filter);
        if (raw.positions.length === 0) {
          throw new Error(`No geometry extracted for ${label}/${src.name} from ${src.url}`);
        }
        const decimated = simplifyAndCompact(raw.positions, raw.indices, src.targetTris, 0.25);
        console.log(
          `  [${label}] ${src.name}: ${raw.indices.length / 3} -> ${decimated.triCount} tris (${decimated.vertCount} verts)`
        );
        return { name: src.name, ...decimated };
      })
    );
    processed.push(...batchResults);
  }

  if (shouldNormalize) {
    normalizeBodyGroup(processed, 1.824);
  }

  const outDir = path.resolve('public/models');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, outFilename);
  const glbBuf = buildCombinedGLB(processed, `NIH_Visible_Human_${label}`);
  fs.writeFileSync(outPath, glbBuf);
  console.log(`Wrote ${outPath} (${(glbBuf.byteLength / 1024).toFixed(1)} KB)`);
}

async function main() {
  await MeshoptSimplifier.ready;
  const arg = process.argv[2] || 'all';
  if (arg === 'all' || arg === 'male') {
    await buildVariant('Male', MALE_SOURCES, 'nih-human-anatomy.glb', false);
  }
  if (arg === 'all' || arg === 'female') {
    await buildVariant('Female', FEMALE_SOURCES, 'nih-human-anatomy-female.glb', true);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
