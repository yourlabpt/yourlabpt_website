/**
 * The platform page names its scripts and styles as static/<file>?v=N. A browser (and Cloudflare,
 * which serves them with max-age=14400) keeps a file for hours under the same address, so a deploy
 * that forgets to bump N keeps serving the old code. Here N becomes the file's own change time, read
 * when the page is served: every changed file gets a new address, unchanged ones keep theirs.
 */
const fs = require('fs');
const path = require('path');

function versioned(html, publicDir) {
  return String(html).replace(/(\/projects\/static\/)([\w./-]+?\.(?:js|css))\?v=[\w.-]+/g, (whole, prefix, file) => {
    try {
      const stamp = Math.floor(fs.statSync(path.join(publicDir, file)).mtimeMs).toString(36);
      return `${prefix}${file}?v=${stamp}`;
    } catch {
      return whole;
    }
  });
}

module.exports = { versioned };
