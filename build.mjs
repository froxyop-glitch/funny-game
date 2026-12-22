import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');

fs.mkdirSync(dist, { recursive: true });
for (const sub of ['assets', 'src']) {
  const p = path.join(dist, sub);
  if (fs.existsSync(p)) {
    try {
      fs.rmSync(p, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 });
    } catch {
      // Fall back to in-place overwrite
    }
  }
}

// Copy static public assets & manifest
fs.cpSync(path.join(root, 'public'), dist, { recursive: true });

// Copy pure ES module Three.js files into dist/vendor/three
const vendorBuild = path.join(dist, 'vendor', 'three', 'build');
const vendorLoaders = path.join(dist, 'vendor', 'three', 'examples', 'jsm', 'loaders');
const vendorUtils = path.join(dist, 'vendor', 'three', 'examples', 'jsm', 'utils');
fs.mkdirSync(vendorBuild, { recursive: true });
fs.mkdirSync(vendorLoaders, { recursive: true });
fs.mkdirSync(vendorUtils, { recursive: true });

const nmThree = path.join(root, 'node_modules', 'three');
for (const f of ['three.module.js', 'three.core.js']) {
  fs.copyFileSync(path.join(nmThree, 'build', f), path.join(vendorBuild, f));
}
fs.copyFileSync(
  path.join(nmThree, 'examples', 'jsm', 'loaders', 'GLTFLoader.js'),
  path.join(vendorLoaders, 'GLTFLoader.js')
);
fs.copyFileSync(
  path.join(nmThree, 'examples', 'jsm', 'loaders', 'DRACOLoader.js'),
  path.join(vendorLoaders, 'DRACOLoader.js')
);
fs.copyFileSync(
  path.join(nmThree, 'examples', 'jsm', 'utils', 'BufferGeometryUtils.js'),
  path.join(vendorUtils, 'BufferGeometryUtils.js')
);

// Copy Three.js Draco glTF WASM/JS decoders
const vendorDraco = path.join(dist, 'vendor', 'draco', 'gltf');
fs.mkdirSync(vendorDraco, { recursive: true });
const nmDraco = path.join(nmThree, 'examples', 'jsm', 'libs', 'draco', 'gltf');
for (const f of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  fs.copyFileSync(path.join(nmDraco, f), path.join(vendorDraco, f));
}

// Copy cannon-es pure ES module physics engine
const vendorCannon = path.join(dist, 'vendor', 'cannon-es');
fs.mkdirSync(vendorCannon, { recursive: true });
fs.copyFileSync(
  path.join(root, 'node_modules', 'cannon-es', 'dist', 'cannon-es.js'),
  path.join(vendorCannon, 'cannon-es.js')
);

// Copy standalone PeerJS UMD bundle for cross-network WebRTC Room ID multiplayer
const vendorPeer = path.join(dist, 'vendor', 'peerjs');
fs.mkdirSync(vendorPeer, { recursive: true });
fs.copyFileSync(
  path.join(root, 'node_modules', 'peerjs', 'dist', 'peerjs.min.js'),
  path.join(vendorPeer, 'peerjs.min.js')
);

// Copy app entry & src
fs.copyFileSync(path.join(root, 'index.html'), path.join(dist, 'index.html'));
fs.cpSync(path.join(root, 'src'), path.join(dist, 'src'), { recursive: true });

console.log('Built static PC/Mobile WebGL game cleanly into dist/');
