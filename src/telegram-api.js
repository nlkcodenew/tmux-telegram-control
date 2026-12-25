function defaultSleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Backoff for unbounded caller loops (watch edits, getUpdates polling).
 * Unlike the bounded API-layer retries above, these loops retry forever,
 * so Telegram's retry_after must be honored in full: capping it at 60s
 * would keep hitting the API during an explicit longer flood-wait and
 * can extend the ban. Only the exponential component is capped.
 */
function loopBackoffMs({ retryAfterMs, baseMs, consecutiveFailures, maxExponentialMs = 60000 }) {
  const exponential = Math.min(baseMs * 2 ** consecutiveFailures, maxExponentialMs);
  const retryAfter = (typeof retryAfterMs === 'number' &&
    Number.isFinite(retryAfterMs) && retryAfterMs > 0) ? retryAfterMs : 0;
  return Math.max(retryAfter, exponential);
}

class TelegramAPI {
  /**
   * options (mainly for tests): http (axios-like {get, post}), sleep,
   * random, maxRetries, baseDelayMs, maxDelayMs.
   */
  constructor(botToken, options = {}) {
    this.botToken = botToken;
    this.baseURL = `https://api.telegram.org/bot${botToken}`;
    // Lazy require so unit tests can inject a mock HTTP client in a
    // checkout without node_modules installed.
    this.http = options.http || require('axios');
    this.sleep = options.sleep || defaultSleep;
    this.random = options.random || Math.random;
    this.maxRetries = options.maxRetries ?? 3;
    this.baseDelayMs = options.baseDelayMs ?? 500;
    this.maxDelayMs = options.maxDelayMs ?? 60000;
  }

  /**
   * Delay before retrying a 429: honor Telegram's retry_after
   * (seconds) when present, else bounded exponential backoff.
   * Small jitter avoids synchronized retries. Always capped.
   */
  retryDelayMs(err, attempt) {
    const retryAfter = err.response?.data?.parameters?.retry_after;
    let delay;
    if (typeof retryAfter === 'number' && retryAfter >= 0) {
      delay = retryAfter * 1000;
    } else {
      delay = this.baseDelayMs * 2 ** attempt;
    }
    delay += Math.floor(this.random() * 250);
    return Math.min(delay, this.maxDelayMs);
  }

  /**
   * One Telegram API call with bounded retries on HTTP 429 only.
   * Other errors propagate to the caller immediately.
   */
  async request(method, apiMethod, payload, timeout = 10000) {
    const url = `${this.baseURL}/${apiMethod}`;
    for (let attempt = 0; ; attempt++) {
      try {
        const response = method === 'get'
          ? await this.http.get(url, { params: payload, timeout })
          : await this.http.post(url, payload, { timeout });
        return response.data;
      } catch (err) {
        const status = err.response?.status;
        if (status !== 429 || attempt >= this.maxRetries) {
          throw err;
        }
        await this.sleep(this.retryDelayMs(err, attempt));
      }
    }
  }

  /** Failure shape callers already handle, plus status/retry hints. */
  failure(err) {
    const result = { ok: false };
    if (err.response?.status) result.status = err.response.status;
    const retryAfter = err.response?.data?.parameters?.retry_after;
    if (typeof retryAfter === 'number') result.retryAfterMs = retryAfter * 1000;
    return result;
  }

  /**
   * Get updates (long polling)
   */
  async getUpdates(offset = null) {
    try {
      const params = {
        timeout: 30,
        allowed_updates: ['message', 'callback_query']
      };
      if (offset) params.offset = offset;

      return await this.request('get', 'getUpdates', params, 35000);
    } catch (err) {
      console.error('Failed to get updates:', err.message);
      return this.failure(err);
    }
  }

  /**
   * Send message
   */
  async sendMessage(chatId, text, options = {}) {
    try {
      const { parseMode, ...rest } = options;
      const payload = {
        chat_id: chatId,
        text,
        parse_mode: parseMode || 'Markdown',
        ...rest
      };

      return await this.request('post', 'sendMessage', payload);
    } catch (err) {
      console.error('Failed to send message:', err.message);
      if (err.response) {
        console.error('Response status:', err.response.status);
        console.error('Response data:', JSON.stringify(err.response.data));
      }
      return this.failure(err);
    }
  }

  /**
   * Edit message
   */
  async editMessage(chatId, messageId, text, options = {}) {
    try {
      const { parseMode, ...rest } = options;
      const payload = {
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: parseMode || 'HTML',
        ...rest
      };

      return await this.request('post', 'editMessageText', payload);
    } catch (err) {
      // Silently ignore "message is not modified" errors
      if (err.response && err.response.status === 400 &&
          err.response.data?.description?.includes('message is not modified')) {
        return { ok: true, modified: false };
      }
      console.error('Failed to edit message:', err.message);
      return this.failure(err);
    }
  }

  /**
   * Edit message text (alias for editMessage)
   */
  async editMessageText(chatId, messageId, text, options = {}) {
    return this.editMessage(chatId, messageId, text, options);
  }

  /**
   * Answer callback query
   */
  async answerCallbackQuery(callbackQueryId, text = '') {
    try {
      return await this.request('post', 'answerCallbackQuery', {
        callback_query_id: callbackQueryId,
        text
      });
    } catch (err) {
      // Ignore "query is too old" errors
      if (err.response && err.response.status === 400) {
        return { ok: true };
      }
      console.error('Failed to answer callback:', err.message);
      return this.failure(err);
    }
  }

  /**
   * Set bot commands (menu)
   */
  async setBotCommands(commands) {
    try {
      const scopes = [
        {},
        { scope: { type: 'all_private_chats' } },
        { scope: { type: 'all_group_chats' } },
        { scope: { type: 'all_chat_administrators' } }
      ];

      for (const scopeConfig of scopes) {
        await this.request('post', 'setMyCommands', { commands, ...scopeConfig });
      }
      return { ok: true };
    } catch (err) {
      console.error('Failed to set commands:', err.message);
      return this.failure(err);
    }
  }

  /**
   * Set chat menu button
   */
  async setChatMenuButton(chatId, menuButton) {
    try {
      return await this.request('post', 'setChatMenuButton', {
        chat_id: chatId,
        menu_button: menuButton
      });
    } catch (err) {
      console.error('Failed to set menu button:', err.message);
      return this.failure(err);
    }
  }
}

module.exports = TelegramAPI;
module.exports.loopBackoffMs = loopBackoffMs;
