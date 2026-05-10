const cron = require('node-cron');
const dns = require('node:dns');

/**
 * Manages a collection of cron jobs that are aware of Discord's connection
 * state. Jobs are paused when Discord disconnects and resumed on recovery.
 */
class CronManager {
	constructor(client, options = {}) {
		this.client = client;
		this.jobs = [];
		this.defaultTimezone = options.timezone || process.env.CRON_TIMEZONE || 'America/New_York';
		this.discordDown = false;
		this._recoveryTimer = null;
		this._started = false;
		this._resumeDebounceTimer = null;

		client.on('ready', () => {
			this.discordDown = false;
			this._stopRecoveryWatcher();
			this.startAll();
			console.log('[CronManager] Discord ready — crons active.');
		});

		client.on('shardDisconnect', () => {
			this.discordDown = true;
			this.stopAll();
			this._startRecoveryWatcher();
			console.warn('[CronManager] Discord disconnected — crons paused.');
		});

		client.on('shardError', () => {
			this.discordDown = true;
			this.stopAll();
			this._startRecoveryWatcher();
			console.warn('[CronManager] Shard error — crons paused.');
		});

		client.on('shardResume', () => {
			this.discordDown = false;
			this._stopRecoveryWatcher();
			this._handleShardResumeDebounced();
		});
	}

	_startRecoveryWatcher() {
		if (this._recoveryTimer) return;
		this._recoveryTimer = setInterval(() => {
			dns.resolve('discord.com', (err, addresses) => {
				if (!err && addresses?.length) {
					console.log('[CronManager] DNS resolved — restarting crons.');
					this.discordDown = false;
					this.startAll();
					this._stopRecoveryWatcher();
				}
			});
		}, 15_000);
	}

	_stopRecoveryWatcher() {
		if (!this._recoveryTimer) return;
		clearInterval(this._recoveryTimer);
		this._recoveryTimer = null;
	}

	_handleShardResumeDebounced() {
		if (this._resumeDebounceTimer) return;
		this._resumeDebounceTimer = setTimeout(() => {
			this._resumeDebounceTimer = null;
			const wasRunning = this._started;
			this.startAll();
			if (!wasRunning) console.log('[CronManager] Shard resumed — crons restarted.');
		}, 3_000);
	}

	/**
	 * Add a cron job.
	 * @param {string} schedule - node-cron expression, e.g. '0 0 * * *'
	 * @param {function} taskFn - async function to execute
	 * @param {object} [options]
	 * @param {string} [options.name] - label used in logs
	 * @param {number} [options.retries=2] - retry attempts on failure
	 * @param {string} [options.timezone] - overrides the manager default
	 */
	add(schedule, taskFn, options = {}) {
		const { retries = 2, name = 'unnamed', timezone = this.defaultTimezone } = options;
		let running = false;

		const wrappedFn = async () => {
			if (this.discordDown) {
				console.log(`[${name}] Skipping — Discord offline`);
				return;
			}
			if (running) {
				console.log(`[${name}] Previous run still in progress — skipping`);
				return;
			}

			running = true;
			for (let attempt = 0; attempt <= retries; attempt++) {
				try {
					await taskFn();
					break;
				} catch (err) {
					console.error(`[${name}] Attempt ${attempt + 1} failed:`, err);
					if (attempt < retries) {
						const delay = 5_000 * Math.pow(2, attempt);
						console.log(`[${name}] Retrying in ${delay / 1000}s...`);
						await new Promise(r => setTimeout(r, delay));
					}
				}
			}
			running = false;
		};

		const job = cron.schedule(schedule, wrappedFn, { timezone });
		this.jobs.push({ name, job });
	}

	startAll() {
		if (this._started) {
			console.log('[CronManager] startAll called but crons already running.');
			return;
		}
		for (const j of this.jobs) j.job.start();
		this._started = true;
		console.log('[CronManager] All cron jobs started.');
	}

	stopAll() {
		if (!this._started) {
			console.log('[CronManager] stopAll called but crons already stopped.');
			return;
		}
		for (const j of this.jobs) j.job.stop();
		this._started = false;
		console.log('[CronManager] All cron jobs stopped.');
	}
}

module.exports = CronManager;
