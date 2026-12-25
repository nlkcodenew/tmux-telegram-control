'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  redactSecrets,
  preparePaneText,
  isGrokSummaryEnabled,
  summarizePaneOutput,
} = require('../src/grok-summarize');

test('redactSecrets removes common secret shapes', () => {
  const input = [
    'XAI_API_KEY=xai-1234567890abcdef',
    'Authorization: Bearer abcdefgh12345678',
    'bot token 123456789:AAEabcdefghijklmnopqrstuvwxyz1234567',
    'password=hunter2',
    'normal output line',
  ].join('\n');
  const out = redactSecrets(input);
  assert.ok(!out.includes('xai-1234567890abcdef'));
  assert.ok(!out.includes('abcdefgh12345678'));
  assert.ok(!out.includes('AAEabcdefghijklmnopqrstuvwxyz1234567'));
  assert.ok(!out.includes('hunter2'));
  assert.ok(out.includes('normal output line'));
  assert.ok(out.includes('[REDACTED]'));
});

test('preparePaneText truncates to the tail', () => {
  const text = 'a'.repeat(100) + 'TAIL';
  const out = preparePaneText(text, 10);
  assert.ok(out.endsWith('TAIL'));
  assert.ok(out.includes('[truncated]'));
});

test('isGrokSummaryEnabled requires opt-in, key, and model', () => {
  assert.equal(isGrokSummaryEnabled({}), false);
  assert.equal(isGrokSummaryEnabled({ GROK_SUMMARY_ENABLED: '1' }), false);
  assert.equal(
    isGrokSummaryEnabled({ GROK_SUMMARY_ENABLED: '1', XAI_API_KEY: 'k' }),
    false
  );
  assert.equal(
    isGrokSummaryEnabled({ GROK_SUMMARY_ENABLED: '1', XAI_API_KEY: 'k', XAI_MODEL: 'm' }),
    true
  );
  assert.equal(
    isGrokSummaryEnabled({ GROK_SUMMARY_ENABLED: 'true', XAI_API_KEY: 'k', XAI_MODEL: 'm' }),
    false
  );
});

test('summarizePaneOutput sends redacted text and returns summary (mocked HTTP)', async () => {
  let seenUrl;
  let seenOptions;
  const fetchImpl = async (url, options) => {
    seenUrl = url;
    seenOptions = options;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: '  Build finished successfully.  ' } }],
      }),
    };
  };
  const summary = await summarizePaneOutput({
    text: 'compiling...\nAPI_KEY=supersecretvalue\nbuild ok',
    apiKey: 'test-key-not-real',
    model: 'test-model',
    fetchImpl,
  });
  assert.equal(summary, 'Build finished successfully.');
  assert.equal(seenUrl, 'https://api.x.ai/v1/chat/completions');
  assert.equal(seenOptions.headers.Authorization, 'Bearer test-key-not-real');
  const body = JSON.parse(seenOptions.body);
  assert.equal(body.model, 'test-model');
  const userContent = body.messages.find((m) => m.role === 'user').content;
  assert.ok(!userContent.includes('supersecretvalue'));
  assert.ok(userContent.includes('[REDACTED]'));
});

test('summarizePaneOutput rejects missing key/model without calling HTTP', async () => {
  let called = false;
  const fetchImpl = async () => { called = true; };
  await assert.rejects(
    summarizePaneOutput({ text: 'x', model: 'm', fetchImpl }),
    /XAI_API_KEY is not set/
  );
  await assert.rejects(
    summarizePaneOutput({ text: 'x', apiKey: 'k', fetchImpl }),
    /XAI_MODEL is not set/
  );
  assert.equal(called, false);
});

test('summarizePaneOutput surfaces HTTP status without leaking the key', async () => {
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({}) });
  await assert.rejects(
    summarizePaneOutput({ text: 'x', apiKey: 'test-key-not-real', model: 'm', fetchImpl }),
    (err) => {
      assert.match(err.message, /HTTP 401/);
      assert.ok(!err.message.includes('test-key-not-real'));
      return true;
    }
  );
});
