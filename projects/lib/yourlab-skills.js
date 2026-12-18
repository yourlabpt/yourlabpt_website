/**
 * The yourlab skills the platform ships, pinned in vendor/yourlab-skills (scripts/sync-yourlab-skills.sh;
 * plan: docs/claude-skills-plan.md). One source for three readers:
 * - GUIDE.md, written into every repository: the build skill's guide.md, then each artefact skill's format.md;
 * - the Servidor container, which gets the skills in its ~/.claude/skills on every run;
 * - «Preparar o repositório», which writes them to the repository's .claude/skills/ (cloud sessions read them there).
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'vendor', 'yourlab-skills');
const SKILLS = path.join(DIR, 'skills');
// GUIDE.md's order: the general part, then the formats in the order artefacts are approved.
const FORMATS = ['yourlab-project', 'yourlab-phase', 'yourlab-diagram', 'yourlab-adr', 'yourlab-mockup', 'yourlab-spec'];

let cached = null;
const read = (file) => fs.readFileSync(path.join(SKILLS, file), 'utf8');

function version() {
  return JSON.parse(fs.readFileSync(path.join(DIR, 'VERSION.json'), 'utf8'));
}

/** The text of GUIDE.md. */
function guideText() {
  if (!cached) cached = [read('yourlab-build/guide.md'), ...FORMATS.map((skill) => read(`${skill}/format.md`))].join('');
  return cached;
}

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));

/** Every skill file, as a repository would hold it: [{ path: '.claude/skills/<skill>/<file>', content }]. */
function repositoryFiles() {
  return walk(SKILLS).sort().map((file) => ({ path: `.claude/skills/${path.relative(SKILLS, file).split(path.sep).join('/')}`, content: fs.readFileSync(file, 'utf8') }));
}

/** Copies the skills into a Claude config folder (the container's ~/.claude), replacing older copies. */
async function installInto(claudeHome) {
  for (const name of fs.readdirSync(SKILLS)) {
    const target = path.join(claudeHome, 'skills', name);
    await fs.promises.rm(target, { recursive: true, force: true });
    await fs.promises.cp(path.join(SKILLS, name), target, { recursive: true });
  }
}

module.exports = { DIR, version, guideText, repositoryFiles, installInto };
