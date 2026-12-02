'use strict';

const net = require('node:net');

// App ID ของ Discord application (ชื่อที่แสดง: MarshmallowCamp)
// เปลี่ยนแอปได้ด้วย env NIGHTCAMP_DISCORD_APP_ID
const APPLICATION_ID = String(process.env.NIGHTCAMP_DISCORD_APP_ID || '1576243950690242802').trim();
const RETRY_MS = 15000;

class DiscordPresence {
  constructor({ onStatus = () => {}, version = '' } = {}) {
    this.onStatus = onStatus;
    this.version = String(version || '').trim();
    this.pipe = null;
    this.buffer = Buffer.alloc(0);
    this.retryTimer = null;
    this.pipeIndex = 0;
    this.stopped = false;
    this.ready = false;
    this.activityState = { nightMode: false, awakeScreens: 0, activeScreens: 0, openTools: [], helperActive: false };
    this.publishedState = '';
    this.startedAt = Math.floor(Date.now() / 1000);
  }

  start() {
    if (this.stopped || this.pipe || this.retryTimer || process.platform !== 'win32') return;
    this.connectNextPipe(0);
  }

  connectNextPipe(index) {
    if (this.stopped || index >= 10) {
      this.onStatus('Discord IPC not found; retrying in 15s');
      this.scheduleRetry();
      return;
    }

    const pipe = net.createConnection(`\\\\?\\pipe\\discord-ipc-${index}`);
    this.pipe = pipe;
    this.pipeIndex = index;
    this.buffer = Buffer.alloc(0);
    this.ready = false;

    pipe.on('connect', () => {
      this.onStatus(`connected to Discord IPC ${index}`);
      this.writeFrame(0, { v: 1, client_id: APPLICATION_ID });
      this.onStatus(`sent handshake for application ${APPLICATION_ID}`);
    });
    pipe.on('data', (chunk) => this.readFrames(chunk));
    pipe.on('error', (error) => {
      if (this.pipe !== pipe || this.ready) return;
      this.onStatus(`Discord IPC ${index} failed: ${String(error && error.code || error || 'unknown')}`);
      this.pipe = null;
      this.ready = false;
      pipe.destroy();
      this.connectNextPipe(index + 1);
    });
    pipe.on('close', () => {
      if (this.pipe !== pipe) return;
      this.onStatus(`Discord IPC ${index} closed`);
      this.pipe = null;
      this.ready = false;
      this.scheduleRetry();
    });
  }

  readFrames(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 8) {
      const opcode = this.buffer.readUInt32LE(0);
      const length = this.buffer.readUInt32LE(4);
      if (length > 1024 * 1024) {
        this.disconnect();
        return;
      }
      if (this.buffer.length < 8 + length) return;

      const body = this.buffer.toString('utf8', 8, 8 + length);
      this.buffer = this.buffer.subarray(8 + length);
      if (opcode !== 1) continue;

      let message;
      try {
        message = JSON.parse(body);
      } catch {
        continue;
      }
      if (message.evt === 'READY' && !this.ready) {
        this.ready = true;
        this.onStatus(`Discord RPC READY for application ${APPLICATION_ID}`);
        this.publish();
      } else if (message.evt === 'ERROR') {
        const error = message.data || {};
        this.onStatus(`Discord RPC error code=${error.code || 'unknown'} message=${String(error.message || '').slice(0, 300)}`);
      }
    }
  }

  publish() {
    if (!this.pipe || !this.ready) return;
    const { nightMode, awakeScreens, activeScreens, openTools, helperActive } = this.activityState;
    const mode = nightMode ? 'nightmode' : awakeScreens > 0 ? 'playing' : 'idle';
    const modeLabel = mode === 'nightmode' ? 'Night Mode' : mode === 'playing' ? 'Playing' : 'Enjoy!';
    const toolLabels = openTools.map((tool) =>
      tool === 'manual' ? '📖 คู่มือ' : tool === 'wiki' ? '🌐 Wiki' : tool === 'planner' ? '⚙️ Build' : ''
    ).filter(Boolean);
    // หลังจำนวนจอ: เว้นที่ให้ Wiki / Build / คู่มือ และ MR.Camp (ไม่ใส่เวอร์ชันตรงนี้)
    const details = [`🖥️ ${activeScreens}/3`, ...toolLabels, helperActive ? '🔥 MR.Camp' : '']
      .filter(Boolean).join(' · ').slice(0, 128);
    // เวอร์ชันอยู่บรรทัดล่างหลัง Playing/Night Mode — ตอนไม่ได้ใช้จะแสดง Enjoy!
    const activityState = (mode === 'idle' ? 'Enjoy!' :
      this.version ? `${modeLabel} · v${this.version}` : modeLabel).slice(0, 128);
    const activityText = JSON.stringify([activeScreens, awakeScreens, mode, toolLabels, Boolean(helperActive)]);
    if (activityText === this.publishedState) return;
    this.publishedState = activityText;
    this.writeFrame(1, {
      cmd: 'SET_ACTIVITY',
      args: {
        pid: process.pid,
        activity: {
          name: 'MarshmallowCamp',
          details,
          state: activityState,
          assets: {
            large_image: 'nc_test_logo',
            large_text: 'MarshmallowCamp',
            small_image: `status_${mode === 'idle' ? 'sleep' : mode}`,
            small_text: modeLabel
          },
          timestamps: { start: this.startedAt }
        }
      },
      nonce: `${Date.now()}-${process.pid}`
    });
    this.onStatus(`published MarshmallowCamp activity (${details}, ${modeLabel})`);
  }

  setState(state = {}) {
    this.activityState = {
      nightMode: state.nightMode == null ? this.activityState.nightMode : Boolean(state.nightMode),
      awakeScreens: state.awakeScreens == null ? this.activityState.awakeScreens : Math.max(0, Number(state.awakeScreens) || 0),
      activeScreens: state.activeScreens == null ? this.activityState.activeScreens : Math.max(0, Number(state.activeScreens) || 0),
      helperActive: state.helperActive == null ? this.activityState.helperActive : Boolean(state.helperActive),
      openTools: Array.isArray(state.openTools) ? state.openTools.filter((tool) => ['wiki', 'planner', 'manual'].includes(tool)) : this.activityState.openTools
    };
    this.publish();
  }

  writeFrame(opcode, payload) {
    if (!this.pipe || this.pipe.destroyed) return;
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const header = Buffer.alloc(8);
    header.writeUInt32LE(opcode, 0);
    header.writeUInt32LE(body.length, 4);
    this.pipe.write(Buffer.concat([header, body]));
  }

  scheduleRetry() {
    if (this.stopped || this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.start();
    }, RETRY_MS);
    this.retryTimer.unref();
  }

  disconnect() {
    const pipe = this.pipe;
    this.pipe = null;
    this.ready = false;
    if (pipe && !pipe.destroyed) pipe.destroy();
  }

  stop() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.disconnect();
  }
}

module.exports = { DiscordPresence };
