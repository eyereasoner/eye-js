// Links the eyereasoner command into this checkout's node_modules/.bin, so that
// npx eyereasoner also works here: npm links the commands of dependencies, but
// not those of the package itself.
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const bin = path.join(root, 'dist', 'bin', 'index.js');
const dir = path.join(root, 'node_modules', '.bin');
const link = path.join(dir, 'eyereasoner');

if (fs.existsSync(bin) && fs.existsSync(dir)) {
  fs.chmodSync(bin, 0o755);
  fs.rmSync(link, { force: true });
  try {
    fs.symlinkSync(path.relative(dir, bin), link);
  } catch {
    // Symbolic links can need extra permissions on Windows; the command is
    // still available as node dist/bin/index.js.
  }
}
