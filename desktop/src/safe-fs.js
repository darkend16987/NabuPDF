"use strict";

// ---------------------------------------------------------------------------
// File-system probes that never block the main process (docs/REVIEW-2026-10-01 M1, M3).
//
// The main process is the app's one event loop: while it sits in a synchronous
// fs call, EVERY window is "Not Responding". Local disks answer in microseconds, so
// `existsSync` / `readFileSync` looked free — until the path is a UNC share, a mapped
// drive on a VPN that dropped, a NAS or a spun-down HDD. Windows then waits tens of
// seconds (measured 21 s for an unreachable share) per call, and the session restore
// does one call PER remembered tab.
//
// Three things here:
//
//   probe()          stat a path asynchronously and stop WAITING after `ms`. The stat
//                    itself cannot be cancelled (it holds a libuv thread-pool slot until
//                    the OS gives up) but the app no longer waits for it, so a dead share
//                    costs a bounded delay instead of freezing every window.
//   createOrdered()  run async jobs for the same key (one webContents) strictly one after
//                    another. Sending a document used to be synchronous and therefore
//                    ordered by construction; once the read is async, two quick sends to
//                    the same renderer could otherwise arrive in the order their reads
//                    FINISHED (a small file overtaking a big one).
//   readDocument()   read a file the USER asked to open, and always come back with an answer:
//                    the bytes, or why not. Never "nothing" (BI-150).
//
// Pure Node, no Electron import: tested directly (test/safe-fs.test.js).
// ---------------------------------------------------------------------------

const fs = require("fs");

// How long a caller waits for a stat before giving up. Long enough for a slow-but-alive
// NAS to answer, short enough that launching with a dead share feels like a pause and
// not a hang.
const PROBE_TIMEOUT_MS = 3000;

/**
 * Stat `p` without blocking and without throwing.
 * Resolves to `{ stats, timedOut }`: `stats` is the fs.Stats or null (missing / not
 * accessible / timed out); `timedOut` is true only when we stopped waiting.
 */
function probe(p, { ms = PROBE_TIMEOUT_MS, fsp = fs.promises } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => done({ stats: null, timedOut: true }), ms);
    let pending;
    try {
      pending = fsp.stat(p);
    } catch (_) {
      done({ stats: null, timedOut: false });
      return;
    }
    pending.then(
      (stats) => done({ stats, timedOut: false }),
      () => done({ stats: null, timedOut: false })
    );
  });
}

async function exists(p, opts) {
  const { stats } = await probe(p, opts);
  return !!stats;
}

async function isFile(p, opts) {
  const { stats } = await probe(p, opts);
  return !!stats && stats.isFile();
}

async function isDirectory(p, opts) {
  const { stats } = await probe(p, opts);
  return !!stats && stats.isDirectory();
}

/**
 * Probe many paths at once (so N dead shares cost ONE timeout, not N).
 * Resolves to a Map path -> "exists" | "missing" | "timeout".
 */
async function probeMany(paths, opts) {
  const unique = [...new Set(paths.filter((p) => typeof p === "string" && p))];
  const states = await Promise.all(
    unique.map(async (p) => {
      const { stats, timedOut } = await probe(p, opts);
      return [p, timedOut ? "timeout" : stats ? "exists" : "missing"];
    })
  );
  return new Map(states);
}

// readDocument: when to tell the user we are waiting, how long a stat may take before we call
// the disk unresponsive (a sleeping HDD needs ~10 s, Windows reports a dead share after
// ~21 s), and how long a file held by another program (antivirus, sync, an export still being
// written) is retried: ~3.8 s in all.
const SLOW_MS = 800;
const OPEN_STAT_TIMEOUT_MS = 60000;
const RETRY_DELAYS_MS = [250, 500, 1000, 2000];
const RETRY_CODES = new Set(["EBUSY", "EPERM", "EAGAIN", "EMFILE", "UNKNOWN"]);

function reasonFor(err) {
  const code = err && err.code;
  if (code === "ENOENT" || code === "ENOTDIR") return "missing";
  if (code === "EBUSY") return "locked";
  if (code === "EPERM" || code === "EACCES") return "denied";
  return "unreadable";
}

/**
 * Read the document at `p` for a user who is waiting for it (BI-150). Never throws.
 * Resolves to `{ data, waited }`, `{ reason }` or `{ cancelled: true }`; `reason` is
 * "missing" | "timeout" | "locked" | "denied" | "unreadable".
 * `onSlow` is called at most once, when the answer takes longer than `slowMs`.
 * Aborting `signal` stops the wait (the fs call itself cannot be cancelled).
 */
async function readDocument(
  p,
  { fsp = fs.promises, onSlow, signal, slowMs = SLOW_MS, statMs = OPEN_STAT_TIMEOUT_MS, retryDelays = RETRY_DELAYS_MS } = {}
) {
  let waited = false;
  let stop = false;
  const timers = new Set();
  const after = (ms, fn) => timers.add(setTimeout(fn, ms));

  const work = async () => {
    for (let i = 0; ; i++) {
      try {
        const stats = await Promise.race([
          fsp.stat(p),
          new Promise((_, reject) => after(statMs, () => reject(Object.assign(new Error("stat timed out"), { timedOut: true })))),
        ]);
        if (!stats.isFile()) return { reason: "missing" };
        if (stop) return { cancelled: true };
        const data = await fsp.readFile(p);
        return { data, waited };
      } catch (err) {
        if (err && err.timedOut) return { reason: "timeout" };
        if (stop || i >= retryDelays.length || !RETRY_CODES.has(err && err.code)) return { reason: reasonFor(err) };
        await new Promise((r) => after(retryDelays[i], r));
        if (stop) return { cancelled: true };
      }
    }
  };
  const aborted = new Promise((resolve) => {
    if (!signal) return;
    const onAbort = () => resolve({ cancelled: true });
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
  });
  after(slowMs, () => {
    waited = true;
    if (onSlow) onSlow();
  });
  try {
    return await Promise.race([aborted, work()]);
  } finally {
    stop = true;
    for (const t of timers) clearTimeout(t);
  }
}

/**
 * Per-key serial execution. `run(key, fn)` calls `fn()` once every earlier job for the same
 * key has settled, and resolves/rejects with fn's outcome. A failing job never blocks the
 * ones behind it. Keys are held weakly, so a closed webContents leaves nothing behind.
 */
function createOrdered() {
  const tails = new WeakMap();
  return {
    run(key, fn) {
      const prev = tails.get(key) || Promise.resolve();
      const job = prev.then(() => fn());
      // The tail must never reject, or the next job would be skipped over a stale error.
      const tail = job.then(
        () => undefined,
        () => undefined
      );
      tails.set(key, tail);
      return job;
    },
  };
}

module.exports = { PROBE_TIMEOUT_MS, probe, exists, isFile, isDirectory, probeMany, readDocument, createOrdered };
