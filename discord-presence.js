'use strict';

const net = require('node:net');

const APPLICATION_ID = '1576243950690242802';
const RETRY_MS = 15000;

class DiscordPresence {
  constructor() {
    this.pipe = null;
    this.buffer = Buffer.alloc(0);
    this.retryTimer = null;
    this.pipeIndex = 0;
    this.stopped = false;
    this.ready = false;
    this.activityState = { nightMode: false, awakeScreens: 0, activeScreens: 0, openTools: [] };
    this.publishedState = '';
    this.startedAt = Math.floor(Date.now() / 1000);
  }

  start() {
    if (this.stopped || this.pipe || this.retryTimer || process.platform !== 'win32') return;
    this.connectNextPipe(0);
  }

  connectNextPipe(index) {
    if (this.stopped || index >= 10) {
      this.scheduleRetry();
      return;
    }

    const pipe = net.createConnection(`\\\\?\\pipe\\discord-ipc-${index}`);
    this.pipe = pipe;
    this.pipeIndex = index;
    this.buffer = Buffer.alloc(0);
    this.ready = false;

    pipe.on('connect', () => {
      this.writeFrame(0, { v: 1, client_id: APPLICATION_ID });
    });
    pipe.on('data', (chunk) => this.readFrames(chunk));
    pipe.on('error', () => {
      if (this.pipe !== pipe || this.ready) return;
      this.pipe = null;
      this.ready = false;
      pipe.destroy();
      this.connectNextPipe(index + 1);
    });
    pipe.on('close', () => {
      if (this.pipe !== pipe) return;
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
        this.publish();
      }
    }
  }

  publish() {
    if (!this.pipe || !this.ready) return;
    const { nightMode, awakeScreens, activeScreens, openTools } = this.activityState;
    const status = nightMode ? 'Night Mode' : awakeScreens > 0 ? 'Playing' : 'Sleep';
    const toolNames = openTools.map((tool) => tool === 'wiki' ? 'Wiki' : tool === 'planner' ? 'Build' : tool === 'manual' ? 'JAMESMER' : '').filter(Boolean);
    const toolText = toolNames.length ? ` · 🌐 ${toolNames.join(', ')}` : '';
    const activityText = JSON.stringify([status, activeScreens, toolNames, openTools.includes('manual')]);
    if (activityText === this.publishedState) return;
    this.publishedState = activityText;
    this.writeFrame(1, {
      cmd: 'SET_ACTIVITY',
      args: {
        pid: process.pid,
        activity: {
          name: 'Play NC',
          details: `🖥️ ${activeScreens}/2${toolText}`,
          state: status,
          timestamps: { start: this.startedAt }
        }
      },
      nonce: `${Date.now()}-${process.pid}`
    });
  }

  setState(state = {}) {
    this.activityState = {
      nightMode: state.nightMode == null ? this.activityState.nightMode : Boolean(state.nightMode),
      awakeScreens: state.awakeScreens == null ? this.activityState.awakeScreens : Math.max(0, Number(state.awakeScreens) || 0),
      activeScreens: state.activeScreens == null ? this.activityState.activeScreens : Math.max(0, Number(state.activeScreens) || 0),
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
