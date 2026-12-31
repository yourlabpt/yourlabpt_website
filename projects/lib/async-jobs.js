/**
 * Slow requests answered later. A call to the model can take minutes (a whole Archify
 * diagram, a repair round); Cloudflare cuts any request at 100 s (524). For the routes
 * that wait on the model, a browser that sends `X-Prefer-Async: 1` gets `202 { jobId }`
 * at once; the route runs exactly as before, its answer is kept here, and
 * `GET /api/projects/jobs/:jobId` returns it — same status, same body.
 *
 * The routes themselves do not change: their `res.status()/json()/send()` are captured.
 * Callers that do not send the header get the old synchronous answer.
 */
const crypto = require('crypto');

// The routes that wait on the model.
const SLOW = [
  /^\/api\/projects\/[^/]+\/packs\/[^/]+$/,
  /^\/api\/projects\/[^/]+\/ai-steps\/run$/,
  /^\/api\/projects\/[^/]+\/nova\/(criticar|ia|pecas|sincronizar|caderno|codigo)$/,
  // Writing the drawings read from the code: a commit per file on a Git host.
  /^\/api\/projects\/[^/]+\/nova\/sincronizar\/usar$/,
  // A whole exam, or a method rewritten and tried twice (lib/pack-evals.js).
  /^\/api\/projects\/prompt-packs\/[^/]+\/(avaliar|melhorar)$/,
  /^\/api\/projects\/[^/]+\/work-items\/[^/]+\/resolve$/,
  // A merge talks to the repository, and to the AI when two versions have to become one.
  /^\/api\/projects\/[^/]+\/work-items\/[^/]+\/(change\/(merge|desbloquear)|escolhas|largar)$/,
  /^\/api\/projects\/[^/]+\/nova\/construcao$/,
  /^\/api\/projects\/[^/]+\/mockups(\/[^/]+\/iterate)?$/,
  // «Vista Archify»: drawn on demand, one at a time, so it can wait for its turn.
  /^\/api\/projects\/[^/]+\/archify\/render$/,
  // One file's functions, explained by the AI.
  /^\/api\/projects\/[^/]+\/nova\/codigo\/explicar$/,
];
// An answer ready this soon goes back on the request itself: a job only when it would make
// someone wait (a kept diagram, a quick check never pay a poll).
const GRACE_MS = 1500;
const KEEP_DONE_MS = 15 * 60 * 1000;
const MAX_RUNNING_MS = 15 * 60 * 1000;
const MAX_JOBS = 200;

const jobs = new Map();

function sweep(now = Date.now()) {
  for (const [id, job] of jobs) {
    if ((job.status === 'done' && now - job.doneAt > KEEP_DONE_MS) || now - job.startedAt > MAX_RUNNING_MS) jobs.delete(id);
  }
  while (jobs.size > MAX_JOBS) jobs.delete(jobs.keys().next().value);
}

/** Express middleware: put it before the routes it covers. */
function asyncJobs(req, res, next) {
  if (req.method !== 'POST' || req.get('X-Prefer-Async') !== '1' || !SLOW.some((pattern) => pattern.test(req.path))) return next();
  sweep();
  const job = { id: `job_${crypto.randomBytes(18).toString('base64url')}`, status: 'running', startedAt: Date.now(), doneAt: 0, httpStatus: 0, body: null, userId: '' };
  jobs.set(job.id, job);
  const real = { status: res.status, json: res.json, send: res.send, sendStatus: res.sendStatus };
  let answered = false;
  const timer = setTimeout(() => {
    answered = true;
    // Express's json() calls this.send(), captured below: the real ones for this answer only.
    const captured = { status: res.status, json: res.json, send: res.send, sendStatus: res.sendStatus };
    Object.assign(res, real);
    res.status(202).json({ jobId: job.id });
    Object.assign(res, captured);
  }, GRACE_MS);

  // The route's answer goes on the request while it is still open, to the job after.
  let code = 200;
  const finish = (body) => {
    if (job.status === 'done') return res;
    if (!answered) {
      answered = true;
      clearTimeout(timer);
      jobs.delete(job.id);
      // For good: api.js compresses a big answer first and calls res.send() a moment later.
      // Put back to the captured one by then, that send went nowhere and the request hung
      // until Cloudflare cut it (524): every page over 32 KB answered within the grace.
      Object.assign(res, real);
      res.status(code).json(body);
      return res;
    }
    Object.assign(job, { status: 'done', doneAt: Date.now(), httpStatus: code, body, userId: req.auth?.user?.id || '' });
    return res;
  };
  res.status = (value) => { code = Number(value) || 200; return res; };
  res.json = (body) => finish(body);
  res.send = (body) => finish(typeof body === 'string' ? { message: body } : body);
  res.sendStatus = (value) => { code = Number(value) || 200; return finish(null); };
  next();
}

/** GET /api/projects/jobs/:jobId — the answer once it exists; only to the person who asked. */
function registerJobRoutes(app, { authMiddleware }) {
  app.get('/api/projects/jobs/:jobId', authMiddleware, (req, res) => {
    const job = jobs.get(String(req.params.jobId || ''));
    if (!job) return res.status(404).json({ message: 'Este pedido já não existe (expirou ou o servidor reiniciou). Peça de novo.' });
    if (job.status !== 'done') return res.json({ status: 'running', seconds: Math.round((Date.now() - job.startedAt) / 1000) });
    // The route ran its own auth: a job that ended in 401/403 has no owner, and says so.
    if (job.userId && job.userId !== req.auth.user.id) return res.status(404).json({ message: 'Pedido desconhecido.' });
    return res.json({ status: 'done', httpStatus: job.httpStatus, body: job.body });
  });
}

module.exports = { asyncJobs, registerJobRoutes, SLOW, GRACE_MS, _jobs: jobs };
