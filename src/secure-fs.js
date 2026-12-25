'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Ensure a directory exists with mode 0o700. The mode is also applied
 * to a pre-existing directory, since mkdir's mode option only takes
 * effect on creation.
 */
function ensurePrivateDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
}

/**
 * Write a file with mode 0o600 without a world-readable window:
 * write to a temp file in the same directory (created 0o600), then
 * rename over the target. Rename also fixes the mode of a
 * pre-existing target file, which writeFileSync's mode option alone
 * would not. The parent directory is ensured 0o700.
 */
function writePrivateFile(file, data) {
  const dir = path.dirname(file);
  ensurePrivateDir(dir);
  const tmp = path.join(
    dir,
    `.${path.basename(file)}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`
  );
  try {
    fs.writeFileSync(tmp, data, { mode: 0o600 });
    fs.chmodSync(tmp, 0o600);
    fs.renameSync(tmp, file);
    fs.chmodSync(file, 0o600);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* temp may not exist */ }
    throw err;
  }
}

module.exports = { ensurePrivateDir, writePrivateFile };
