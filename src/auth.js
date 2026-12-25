'use strict';

/**
 * Validate and normalize the `telegram` section of config.json.
 * Throws an Error with a clear, token-free message on invalid input.
 * Returns { allowedUserId, chatId } with chatId null when unset.
 *
 * allowedUserId must be a positive integer JSON number (strings are
 * rejected: they previously failed closed silently, which looked like
 * a dead bot). chatId may be a negative integer (group chats) and,
 * for compatibility with configs written by older `init` versions, a
 * numeric string, which is normalized to a number.
 */
function validateTelegramConfig(telegram) {
  if (!telegram || typeof telegram !== 'object') {
    throw new Error('config.telegram is missing or not an object');
  }

  if (typeof telegram.botToken !== 'string' || telegram.botToken.length === 0) {
    throw new Error('config.telegram.botToken must be a non-empty string');
  }

  const { allowedUserId } = telegram;
  if (typeof allowedUserId !== 'number' || !Number.isInteger(allowedUserId) || allowedUserId <= 0) {
    throw new Error(
      'config.telegram.allowedUserId must be a positive integer number ' +
      '(not a string); fix ~/.tmux-telegram/config.json or rerun: tmux-telegram init'
    );
  }

  let chatId = telegram.chatId;
  if (chatId === undefined || chatId === null || chatId === '') {
    chatId = null;
  } else {
    if (typeof chatId === 'string' && /^-?\d+$/.test(chatId.trim())) {
      chatId = Number(chatId.trim());
    }
    if (typeof chatId !== 'number' || !Number.isInteger(chatId) || chatId === 0) {
      throw new Error(
        'config.telegram.chatId must be an integer (negative for group chats) or null'
      );
    }
  }

  return { allowedUserId, chatId };
}

/**
 * Authorization gate for messages and callbacks.
 * The user must match allowedUserId. When chatId is configured, the
 * chat must match it too, so pane output cannot be pulled into a
 * group chat. When chatId is not configured, any chat is accepted
 * (legacy behavior; startup logs a warning recommending chatId).
 */
function isAuthorized(telegram, userId, chatId) {
  if (userId !== telegram.allowedUserId) {
    return { ok: false, reason: 'user' };
  }
  if (telegram.chatId !== null && telegram.chatId !== undefined &&
      Number(chatId) !== telegram.chatId) {
    return { ok: false, reason: 'chat' };
  }
  return { ok: true, reason: null };
}

/**
 * Parse a user id coming back from saved state. State objects are keyed
 * by user id, so keys are strings ('42'), while isAuthorized strict-
 * compares against the numeric allowedUserId. Returns the numeric id,
 * or null for anything that is not a plain positive-integer string
 * (parseInt would wrongly accept '42abc').
 */
function parseStateUserId(key) {
  if (typeof key !== 'string' || !/^\d+$/.test(key)) return null;
  const uid = Number(key);
  return (Number.isSafeInteger(uid) && uid > 0) ? uid : null;
}

module.exports = { validateTelegramConfig, isAuthorized, parseStateUserId };
