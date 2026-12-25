'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { validateTelegramConfig, isAuthorized, parseStateUserId } = require('../src/auth');
const { ensurePrivateDir, writePrivateFile } = require('../src/secure-fs');
const StateManager = require('../src/state-manager');
const TelegramAPI = require('../src/telegram-api');
const { loopBackoffMs } = TelegramAPI;

const TOKEN = '123456:fake-test-token-not-real';

// --- allowedUserId / chatId validation ---

test('validateTelegramConfig accepts valid config, chatId null', () => {
  assert.deepEqual(
    validateTelegramConfig({ botToken: TOKEN, allowedUserId: 42, chatId: null }),
    { allowedUserId: 42, chatId: null }
  );
});

test('validateTelegramConfig rejects string/float/zero/negative allowedUserId', () => {
  for (const bad of ['42', 42.5, 0, -1, null, undefined, NaN]) {
    assert.throws(
      () => validateTelegramConfig({ botToken: TOKEN, allowedUserId: bad }),
      /allowedUserId must be a positive integer/
    );
  }
});

test('validateTelegramConfig normalizes numeric-string chatId (legacy init)', () => {
  assert.equal(
    validateTelegramConfig({ botToken: TOKEN, allowedUserId: 42, chatId: '-100123' }).chatId,
    -100123
  );
  assert.equal(
    validateTelegramConfig({ botToken: TOKEN, allowedUserId: 42, chatId: '' }).chatId,
    null
  );
});

test('validateTelegramConfig rejects invalid chatId, accepts negative group id', () => {
  assert.equal(
    validateTelegramConfig({ botToken: TOKEN, allowedUserId: 42, chatId: -100123 }).chatId,
    -100123
  );
  for (const bad of [1.5, 0, 'abc', {}]) {
    assert.throws(
      () => validateTelegramConfig({ botToken: TOKEN, allowedUserId: 42, chatId: bad }),
      /chatId must be an integer/
    );
  }
});

test('validation errors never contain the bot token', () => {
  try {
    validateTelegramConfig({ botToken: TOKEN, allowedUserId: 'x' });
    assert.fail('should throw');
  } catch (err) {
    assert.ok(!err.message.includes(TOKEN));
  }
});

// --- authorization gate (chatId enforcement + silent drop decision) ---

test('isAuthorized: wrong user dropped regardless of chat', () => {
  const tg = { allowedUserId: 42, chatId: 100 };
  assert.deepEqual(isAuthorized(tg, 7, 100), { ok: false, reason: 'user' });
});

test('isAuthorized: configured chatId drops other chats (incl. groups)', () => {
  const tg = { allowedUserId: 42, chatId: 100 };
  assert.deepEqual(isAuthorized(tg, 42, -100999), { ok: false, reason: 'chat' });
  assert.deepEqual(isAuthorized(tg, 42, '100'), { ok: true, reason: null });
});

test('isAuthorized: unset chatId keeps legacy any-chat behavior', () => {
  const tg = { allowedUserId: 42, chatId: null };
  assert.equal(isAuthorized(tg, 42, -100999).ok, true);
});

// --- private file modes / chmod race ---

function mode(p) {
  return fs.statSync(p).mode & 0o777;
}

test('writePrivateFile creates dir 0700 and file 0600, no temp left', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-sec-'));
  const file = path.join(base, 'sub', 'config.json');
  writePrivateFile(file, '{"a":1}');
  assert.equal(mode(path.join(base, 'sub')), 0o700);
  assert.equal(mode(file), 0o600);
  assert.equal(fs.readFileSync(file, 'utf8'), '{"a":1}');
  assert.deepEqual(fs.readdirSync(path.join(base, 'sub')), ['config.json']);
  fs.rmSync(base, { recursive: true, force: true });
});

test('writePrivateFile fixes modes of pre-existing dir and file', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-sec-'));
  const file = path.join(base, 'config.json');
  fs.writeFileSync(file, 'old', { mode: 0o644 });
  fs.chmodSync(base, 0o755);
  fs.chmodSync(file, 0o644);
  writePrivateFile(file, 'new');
  assert.equal(mode(base), 0o700);
  assert.equal(mode(file), 0o600);
  assert.equal(fs.readFileSync(file, 'utf8'), 'new');
  fs.rmSync(base, { recursive: true, force: true });
});

test('ensurePrivateDir chmods a pre-existing directory to 0700', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-sec-'));
  fs.chmodSync(base, 0o755);
  ensurePrivateDir(base);
  assert.equal(mode(base), 0o700);
  fs.rmSync(base, { recursive: true, force: true });
});

test('StateManager saves state.json 0600 in a 0700 dir and loads it back', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-state-'));
  const sm = new StateManager(base);
  assert.equal(sm.save({ 42: 'work' }, {}), true);
  assert.equal(mode(base), 0o700);
  assert.equal(mode(path.join(base, 'state.json')), 0o600);
  assert.deepEqual(sm.load().currentSessions, { 42: 'work' });
  fs.rmSync(base, { recursive: true, force: true });
});

// --- Telegram 429 backoff (mocked HTTP + fake sleep) ---

function err429(retryAfter) {
  const err = new Error('Request failed with status code 429');
  err.response = {
    status: 429,
    data: retryAfter === undefined ? {} : { parameters: { retry_after: retryAfter } }
  };
  return err;
}

test('429 honors retry_after then succeeds', async () => {
  const sleeps = [];
  let calls = 0;
  const http = {
    post: async () => {
      calls += 1;
      if (calls < 3) throw err429(2);
      return { data: { ok: true, result: { message_id: 1 } } };
    }
  };
  const api = new TelegramAPI(TOKEN, {
    http, sleep: async ms => sleeps.push(ms), random: () => 0
  });
  const res = await api.sendMessage(100, 'hi');
  assert.equal(res.ok, true);
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [2000, 2000]);
});

test('429 without retry_after uses bounded exponential backoff', async () => {
  const sleeps = [];
  let calls = 0;
  const http = {
    post: async () => {
      calls += 1;
      if (calls < 3) throw err429(undefined);
      return { data: { ok: true } };
    }
  };
  const api = new TelegramAPI(TOKEN, {
    http, sleep: async ms => sleeps.push(ms), random: () => 0, baseDelayMs: 100
  });
  assert.equal((await api.editMessage(100, 1, 'x')).ok, true);
  assert.deepEqual(sleeps, [100, 200]);
});

test('429 retries are capped and failure reports status + retryAfterMs', async () => {
  const sleeps = [];
  let calls = 0;
  const http = { post: async () => { calls += 1; throw err429(5); } };
  const api = new TelegramAPI(TOKEN, {
    http, sleep: async ms => sleeps.push(ms), random: () => 0, maxRetries: 2
  });
  const res = await api.sendMessage(100, 'hi');
  assert.equal(calls, 3); // initial + 2 retries, no infinite loop
  assert.deepEqual(sleeps, [5000, 5000]);
  assert.equal(res.ok, false);
  assert.equal(res.status, 429);
  assert.equal(res.retryAfterMs, 5000);
});

test('retry delay is capped at maxDelayMs even for huge retry_after', async () => {
  const sleeps = [];
  let calls = 0;
  const http = {
    post: async () => {
      calls += 1;
      if (calls === 1) throw err429(3600);
      return { data: { ok: true } };
    }
  };
  const api = new TelegramAPI(TOKEN, {
    http, sleep: async ms => sleeps.push(ms), random: () => 0, maxDelayMs: 60000
  });
  assert.equal((await api.sendMessage(100, 'hi')).ok, true);
  assert.deepEqual(sleeps, [60000]);
});

test('non-429 errors are not retried', async () => {
  let calls = 0;
  const err = new Error('bad request');
  err.response = { status: 400, data: { description: 'chat not found' } };
  const http = { post: async () => { calls += 1; throw err; } };
  const api = new TelegramAPI(TOKEN, { http, sleep: async () => {}, random: () => 0 });
  const res = await api.sendMessage(100, 'hi');
  assert.equal(calls, 1);
  assert.equal(res.ok, false);
  assert.equal(res.status, 400);
});

test('editMessage still treats "message is not modified" as ok', async () => {
  const err = new Error('bad request');
  err.response = { status: 400, data: { description: 'Bad Request: message is not modified' } };
  const http = { post: async () => { throw err; } };
  const api = new TelegramAPI(TOKEN, { http, sleep: async () => {} });
  assert.deepEqual(await api.editMessage(100, 1, 'x'), { ok: true, modified: false });
});

// --- muse2 REVISE R1: loop backoff honors long retry_after in full ---

test('loopBackoffMs honors retry_after above the 60s exponential cap', () => {
  // Watch loop: retry_after=3600s must sleep the full hour, not 60s.
  assert.equal(
    loopBackoffMs({ retryAfterMs: 3600_000, baseMs: 2000, consecutiveFailures: 1 }),
    3600_000
  );
  // Poll loop shape: same rule.
  assert.equal(
    loopBackoffMs({ retryAfterMs: 300_000, baseMs: 2500, consecutiveFailures: 3 }),
    300_000
  );
});

test('loopBackoffMs caps only the exponential component at 60s', () => {
  assert.equal(loopBackoffMs({ baseMs: 2000, consecutiveFailures: 1 }), 4000);
  assert.equal(loopBackoffMs({ baseMs: 2000, consecutiveFailures: 10 }), 60000);
  // A short retry_after does not shorten the exponential delay.
  assert.equal(
    loopBackoffMs({ retryAfterMs: 1000, baseMs: 2000, consecutiveFailures: 4 }),
    32000
  );
  // Invalid retry_after values are ignored, not treated as 0ms loops.
  for (const bad of [undefined, null, NaN, -5, '5000']) {
    assert.equal(
      loopBackoffMs({ retryAfterMs: bad, baseMs: 2500, consecutiveFailures: 1 }),
      5000
    );
  }
});

// --- muse2 REVISE R2: resume gate with state-shaped string keys ---

test('parseStateUserId converts state string keys for the resume gate', () => {
  const watchingToResume = { '42': { session: 'work', chatId: 100 } };
  const [key, info] = Object.entries(watchingToResume)[0];
  const uid = parseStateUserId(key);
  assert.equal(uid, 42);
  assert.equal(
    isAuthorized({ allowedUserId: 42, chatId: 100 }, uid, info.chatId).ok,
    true
  );
  // Wrong user / wrong chat still fail closed after conversion.
  assert.equal(isAuthorized({ allowedUserId: 43, chatId: 100 }, uid, 100).ok, false);
  assert.equal(isAuthorized({ allowedUserId: 42, chatId: 100 }, uid, 999).ok, false);
});

test('parseStateUserId rejects non-plain-integer keys', () => {
  for (const bad of ['42abc', '', '0', '-42', '4.2', ' 42', '9007199254740993', 42, null, undefined]) {
    assert.equal(parseStateUserId(bad), null, `key ${JSON.stringify(bad)}`);
  }
});
