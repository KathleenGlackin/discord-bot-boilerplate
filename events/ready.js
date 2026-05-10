const { Events } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const CronManager = require('../utils/cronManager');

module.exports = {
	name: Events.ClientReady,
	once: true,
	async execute(client) {
		console.log(`${client.user.username} is online.`);

		// --- Load and register cron jobs dynamically ---
		const cronPath = path.join(__dirname, '../cron');
		const cronManager = new CronManager(client);

		for (const file of fs.readdirSync(cronPath).filter(f => f.endsWith('.js'))) {
			const filePath = path.join(cronPath, file);
			try {
				const cronJob = require(filePath);

				if (typeof cronJob !== 'function') {
					console.warn(`[WARNING] Cron job ${file} does not export a function.`);
					continue;
				}

				const jobConfig = cronJob(client);

				if (!jobConfig || typeof jobConfig !== 'object') {
					console.warn(`[WARNING] Cron job ${file} did not return a config object.`);
					continue;
				}

				const { schedule, task, options } = jobConfig;

				if (!schedule || typeof task !== 'function') {
					console.warn(`[WARNING] Cron job ${file} missing schedule or task.`);
					continue;
				}

				cronManager.add(schedule, task, { name: file, ...(options || {}) });
				console.log(`Loaded cron job: ${file}`);
			} catch (err) {
				console.error(`Failed to load cron job ${file}:`, err);
			}
		}

		cronManager.startAll();
	},
};
