// Prefixes all console methods with ISO timestamps in the configured timezone.
// Require this file once at the top of index.js to apply globally.
const orig = {
	log: console.log.bind(console),
	info: console.info.bind(console),
	warn: console.warn.bind(console),
	error: console.error.bind(console),
	debug: console.debug ? console.debug.bind(console) : console.log.bind(console),
};

const TIMEZONE = process.env.LOG_TIMEZONE || 'America/New_York';

function timestamp() {
	return new Date().toLocaleString('en-US', {
		timeZone: TIMEZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		fractionalSecondDigits: 3,
		hour12: false,
	});
}

console.log = (...args) => orig.log(`[${timestamp()}]`, ...args);
console.info = (...args) => orig.info(`[${timestamp()}] [INFO]`, ...args);
console.warn = (...args) => orig.warn(`[${timestamp()}] [WARN]`, ...args);
console.error = (...args) => orig.error(`[${timestamp()}] [ERROR]`, ...args);
console.debug = (...args) => orig.debug(`[${timestamp()}] [DEBUG]`, ...args);
