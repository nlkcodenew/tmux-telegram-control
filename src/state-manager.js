const fs = require('fs');
const path = require('path');
const os = require('os');
const { ensurePrivateDir, writePrivateFile } = require('./secure-fs');

const STATE_DIR = path.join(os.homedir(), '.tmux-telegram');

class StateManager {
  constructor(stateDir = STATE_DIR) {
    this.stateDir = stateDir;
    this.stateFile = path.join(stateDir, 'state.json');
    ensurePrivateDir(this.stateDir);
  }

  /**
   * Save current state to disk
   */
  save(currentSessions, watchingSessions) {
    const state = {
      current_sessions: currentSessions,
      watching_sessions: Object.fromEntries(
        Object.entries(watchingSessions).map(([uid, info]) => [
          uid,
          {
            session: info.session,
            chat_id: info.chatId,
            message_id: info.messageId
          }
        ])
      ),
      timestamp: new Date().toISOString()
    };

    try {
      writePrivateFile(this.stateFile, JSON.stringify(state, null, 2));
      return true;
    } catch (err) {
      console.error('Failed to save state:', err.message);
      return false;
    }
  }

  /**
   * Load state from disk
   */
  load() {
    if (!fs.existsSync(this.stateFile)) {
      return { currentSessions: {}, watchingToResume: {} };
    }

    try {
      const data = fs.readFileSync(this.stateFile, 'utf8');
      const state = JSON.parse(data);

      const currentSessions = {};
      for (const [uid, session] of Object.entries(state.current_sessions || {})) {
        currentSessions[parseInt(uid)] = session;
      }

      const watchingToResume = {};
      for (const [uid, info] of Object.entries(state.watching_sessions || {})) {
        watchingToResume[parseInt(uid)] = {
          session: info.session,
          chatId: info.chat_id,
          messageId: info.message_id
        };
      }

      console.log(`✅ Loaded state: ${Object.keys(currentSessions).length} sessions, ${Object.keys(watchingToResume).length} to resume`);
      return { currentSessions, watchingToResume };
    } catch (err) {
      console.error('Failed to load state:', err.message);
      return { currentSessions: {}, watchingToResume: {} };
    }
  }

  /**
   * Clear state file
   */
  clear() {
    if (fs.existsSync(this.stateFile)) {
      fs.unlinkSync(this.stateFile);
      console.log('✅ State cleared');
    }
  }
}

module.exports = StateManager;
