// Vite plugin: exposes the list of files in public/ as `virtual:public-manifest`,
// so the site knows which team assets exist without requesting missing files (no 404 noise).
// In dev, adding/removing a file in public/ triggers a full reload with a fresh list.
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ID = 'virtual:public-manifest';
const RESOLVED = `\0${ID}`;

function listFiles(dir, root = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listFiles(full, root);
    return [relative(root, full).split(sep).join('/')];
  });
}

export function publicManifest() {
  let publicDir = '';
  return {
    name: 'public-manifest',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    resolveId(id) {
      return id === ID ? RESOLVED : null;
    },
    load(id) {
      if (id !== RESOLVED) return null;
      const files = publicDir ? listFiles(publicDir) : [];
      return `export default ${JSON.stringify(files)};`;
    },
    configureServer(server) {
      const refresh = (file) => {
        if (!file.startsWith(publicDir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.add(publicDir);
      server.watcher.on('add', refresh);
      server.watcher.on('unlink', refresh);
    },
  };
}
