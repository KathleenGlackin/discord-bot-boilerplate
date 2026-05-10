// Example cron job. Export a function that receives the Discord client
// and returns { schedule, task, options? }.
//
// Drop any .js file in this folder and it will be automatically loaded by ready.js.

module.exports = (client) => {
	return {
		// Run every day at midnight (America/New_York by default)
		schedule: '0 0 * * *',

		// Optional per-job settings — these are merged with CronManager defaults.
		options: {
			retries: 2,
			// timezone: 'UTC', // override manager default if needed
		},

		task: async () => {
			// Your task logic here.
			// client is available for Discord API calls.
			console.log('[ExampleCron] Daily task running.');
		},
	};
};
