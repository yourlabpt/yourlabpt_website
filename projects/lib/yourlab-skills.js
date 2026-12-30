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
const FORMATS = ['yourlab-project', 'yourlab-phase', 'yourlab-diagram', 'yourlab-adr', 'yourlab-mockup', 'yourlab-spec', 'yourlab-canvas'];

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

const NAMES = ['yourlab-build', 'yourlab-diagram', 'yourlab-spec', 'yourlab-adr', 'yourlab-phase', 'yourlab-project', 'yourlab-mockup', 'yourlab-canvas', 'yourlab-request', 'yourlab-scan'];
// Which artefact skill a path needs (the same map as lib/eval-cases.js).
const BY_PATH = [
  [/^yourlab\/diagrams\/|^yourlab\/database\.md$|^yourlab\/workflows\//, 'yourlab-diagram'],
  [/^openspec\/specs\//, 'yourlab-spec'],
  [/^yourlab\/decisions\//, 'yourlab-adr'],
  [/^yourlab\/phases\//, 'yourlab-phase'],
  [/^yourlab\/(project|ideas|questions)\.md$/, 'yourlab-project'],
  [/^yourlab\/mockup\//, 'yourlab-mockup'],
  [/^yourlab\/canvas\.md$/, 'yourlab-canvas'],
];
// And what a task's words ask for, when it points at no file yet.
const BY_WORDS = [
  [/diagrama|fluxo|workflow|arquitectura|arquitetura|base de dados|tabela/i, 'yourlab-diagram'],
  [/requisito|spec|cen[aá]rio|caso de teste/i, 'yourlab-spec'],
  [/\badr\b|decis[aã]o de arquitectura|depend[eê]ncia nova/i, 'yourlab-adr'],
  [/\bfase\b|roadmap|entreg[aá]ve/i, 'yourlab-phase'],
  [/project\.md|caracter[ií]stica|objetivo|ideia|quest[aã]o/i, 'yourlab-project'],
  [/mockup|ecr[aã]|prot[oó]tipo/i, 'yourlab-mockup'],
  [/\bcanvas\b|\bimpacto\b/i, 'yourlab-canvas'],
  [/sincroni[sz]\w* o reposit|estado act?ual d[oa]|an[aá]lis\w+ (o|do) (c[oó]digo|reposit)/i, 'yourlab-scan'],
];

const skillOfPath = (filePath) => BY_PATH.find(([pattern]) => pattern.test(String(filePath)))?.[1] || '';

/** The skills a task needs: always the method, plus the artefact skill of every path it touches or names. */
function forTask({ title = '', description = '', paths = [] } = {}) {
  const words = `${title}\n${description}`;
  const found = new Set(['yourlab-build', ...paths.map(skillOfPath).filter(Boolean), ...BY_WORDS.filter(([pattern]) => pattern.test(words)).map(([, name]) => name)]);
  return NAMES.filter((name) => found.has(name));
}

/** One skill's text, for a Claude that does not have it loaded (MCP ler_skill). */
function readSkill(name) {
  if (!NAMES.includes(name)) return null;
  const has = (file) => fs.existsSync(path.join(SKILLS, name, file));
  return {
    name,
    version: version().version,
    skill: fs.readFileSync(path.join(SKILLS, name, 'SKILL.md'), 'utf8'),
    // The method's long reference is the repository's yourlab/GUIDE.md; an artefact skill comes with its format.
    format: has('format.md') ? fs.readFileSync(path.join(SKILLS, name, 'format.md'), 'utf8') : '',
  };
}

module.exports = { DIR, NAMES, version, guideText, repositoryFiles, installInto, forTask, skillOfPath, readSkill };
