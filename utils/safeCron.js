/**
 * Runs an async function with exponential-backoff retries.
 *
 * @param {function} fn - async function to run
 * @param {object} [options]
 * @param {string} [options.name='cron'] - label used in logs
 * @param {number} [options.retries=3] - number of retry attempts
 * @param {number} [options.baseDelay=2000] - initial delay in ms
 * @param {number} [options.maxDelay=30000] - maximum delay cap in ms
 */
async function runWithRetry(fn, { name = 'cron', retries = 3, baseDelay = 2_000, maxDelay = 30_000 } = {}) {
	for (let attempt = 1; attempt <= retries + 1; attempt++) {
		try {
			await fn();
			return;
		} catch (err) {
			console.error(`[${name}] Attempt ${attempt} failed:`, err);
			if (attempt > retries) {
				console.error(`[${name}] Giving up after ${retries} retries`);
				return;
			}
			const delay = Math.min(baseDelay * 2 ** (attempt - 1), maxDelay) + Math.random() * 500;
			await new Promise(res => setTimeout(res, delay));
		}
	}
}

module.exports = { runWithRetry };
