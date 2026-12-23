import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');

fs.mkdirSync(dist, { recursive: true });
for (const sub of ['assets', 'src', 'vendor']) {
  const p = path.join(dist, sub);
  if (fs.existsSync(p)) {
    try {
      fs.rmSync(p, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 });
    } catch {
      // Fall back to in-place overwrite
    }
  }
}

// Copy active 2D Contra static assets (intro video, audio & webmanifest; skip unused 3D .glb archives)
fs.cpSync(path.join(root, 'public'), dist, {
  recursive: true,
  filter: (src) => {
    const base = path.basename(src);
    if (base.endsWith('.glb') || base === 'env') return false;
    return true;
  },
});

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

console.log('Built static DATM Street Fighter 2D PC/Mobile game cleanly into dist/');
