/**
 * Checks whether Discord is currently connected.
 * Relies on the global.discordState set in index.js.
 */
function discordIsAvailable() {
	return global.discordState?.connected === true;
}

/**
 * Returns true and logs a warning if Discord is unavailable.
 * Use at the top of cron tasks that require Discord to be online.
 *
 * @example
 * if (skipIfDiscordDown('MyJob')) return;
 */
function skipIfDiscordDown(name = 'cron') {
	if (!discordIsAvailable()) {
		console.warn(`[${name}] Skipped — Discord unavailable`);
		return true;
	}
	return false;
}

module.exports = { discordIsAvailable, skipIfDiscordDown };
