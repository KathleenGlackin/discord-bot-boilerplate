/* -------------------------
   Global HTTP (Undici) tuning
-------------------------- */
const { setGlobalDispatcher, Agent } = require('undici');

setGlobalDispatcher(
	new Agent({
		connections: 20,
		pipelining: 1,
		connectTimeout: 30_000,
		headersTimeout: 60_000,
		bodyTimeout: 60_000,
		keepAliveTimeout: 60_000,
		keepAliveMaxTimeout: 600_000,
	})
);

/* -------------------------
   Imports
-------------------------- */
const fs = require('node:fs');
const path = require('node:path');
const dns = require('dns');
// Initialize global logger early so all console output is timestamped
require('./utils/logger');
const { Client, Collection, GatewayIntentBits } = require('discord.js');
const { closePool } = require('./db');
require('dotenv').config();

/* -------------------------
   DNS configuration
-------------------------- */
dns.setDefaultResultOrder('ipv4first');
dns.setServers(['1.1.1.1', '1.0.0.1', '8.8.8.8', '8.8.4.4']);

// Periodic DNS health check
setInterval(() => {
	dns.resolve4('discord.com', (err) => {
		if (err) console.error('[DNS_CHECK] Failed to resolve discord.com:', err.code);
	});
}, 60_000);

/* -------------------------
   Discord availability state
-------------------------- */
global.discordState = {
	connected: false,
	lastDisconnect: null,
	lastReconnect: null,
	outageCount: 0,
	reconnectHistory: [],
};

function logReconnectionPattern() {
	const now = Date.now();
	global.discordState.reconnectHistory.push(now);
	if (global.discordState.reconnectHistory.length > 10) {
		global.discordState.reconnectHistory.shift();
	}
	const tenMinutesAgo = now - 10 * 60 * 1000;
	const recent = global.discordState.reconnectHistory.filter(t => t > tenMinutesAgo).length;
	if (recent >= 5) {
		console.error(`[DISCORD] ALERT: ${recent} reconnections in 10 minutes — potential instability`);
	}
}

/* -------------------------
   Disconnect watchdog
-------------------------- */
let disconnectTimer = null;
const MAX_DISCONNECT_TIME = 180_000; // 3 minutes

function startDisconnectWatchdog() {
	if (disconnectTimer) return;
	console.warn('[WATCHDOG] Discord disconnected — starting timer');
	disconnectTimer = setTimeout(() => {
		console.error('[WATCHDOG] Discord did not recover in time — exiting');
		shutdown(1);
	}, MAX_DISCONNECT_TIME);
}

function clearDisconnectWatchdog() {
	if (!disconnectTimer) return;
	console.log('[WATCHDOG] Discord recovered — clearing timer');
	clearTimeout(disconnectTimer);
	disconnectTimer = null;
}

/* -------------------------
   Discord client
-------------------------- */
const client = new Client({
	intents: [
		GatewayIntentBits.Guilds,
		GatewayIntentBits.GuildMembers,
		GatewayIntentBits.GuildMessages,
		GatewayIntentBits.MessageContent,
		GatewayIntentBits.GuildMessageReactions,
	],
	rest: {
		timeout: 60_000,
		retries: 5,
	},
	ws: {
		handshakeTimeout: 60_000,
		large_threshold: 250,
	},
	shards: 'auto',
});

client.commands = new Collection();
client.cooldowns = new Collection();

/* -------------------------
   Gateway monitoring
-------------------------- */
client.once('clientReady', () => {
	global.discordState.connected = true;
	global.discordState.lastReconnect = Date.now();
	console.log('[DISCORD] Gateway ready');
	clearDisconnectWatchdog();
});

client.on('shardDisconnect', (event, shardId) => {
	global.discordState.connected = false;
	global.discordState.lastDisconnect = Date.now();
	global.discordState.outageCount++;
	const closeCode = event?.code || 'unknown';
	const closeReason = event?.reason || 'no reason';
	console.warn(
		`[DISCORD] Shard ${shardId} disconnected (outage #${global.discordState.outageCount}) — Code: ${closeCode}, Reason: ${closeReason}`
	);
	startDisconnectWatchdog();
});

client.on('shardReconnecting', (shardId) => {
	const now = Date.now();
	const recentReconnect =
		global.discordState.lastReconnect && now - global.discordState.lastReconnect < 300_000;
	if (recentReconnect) {
		console.warn(`[DISCORD] Shard ${shardId} reconnecting (frequent reconnects detected)`);
	} else {
		console.log(`[DISCORD] Shard ${shardId} reconnecting`);
	}
});

client.on('shardResume', (shardId) => {
	global.discordState.connected = true;
	global.discordState.lastReconnect = Date.now();
	logReconnectionPattern();
	console.log(`[DISCORD] Shard ${shardId} resumed`);
	clearDisconnectWatchdog();
});

client.on('shardError', (err) => {
	console.error('[DISCORD] Shard error:', err);
});

client.on('rateLimit', (info) => {
	console.warn('[DISCORD] Rate limit hit:', info);
});

/* -------------------------
   Command loader
-------------------------- */
function loadCommandsRecursively(dir) {
	const entries = fs.readdirSync(dir, { withFileTypes: true });
	for (const entry of entries) {
		const entryPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			loadCommandsRecursively(entryPath);
		} else if (entry.isFile() && entry.name.endsWith('.js')) {
			const command = require(entryPath);
			if ('data' in command && 'execute' in command) {
				client.commands.set(command.data.name, command);
			} else {
				console.warn(`[WARNING] Command at ${entryPath} missing data/execute`);
			}
		}
	}
}

loadCommandsRecursively(path.join(__dirname, 'commands'));

/* -------------------------
   Event loader
-------------------------- */
const eventsPath = path.join(__dirname, 'events');
for (const file of fs.readdirSync(eventsPath).filter(f => f.endsWith('.js'))) {
	const event = require(path.join(eventsPath, file));
	if (event.once) {
		client.once(event.name, (...args) => event.execute(...args));
	} else {
		client.on(event.name, (...args) => event.execute(...args));
	}
}

/* -------------------------
   Login
-------------------------- */
client.login(process.env.TOKEN);

/* -------------------------
   Graceful shutdown
-------------------------- */
async function shutdown(code = 0) {
	console.log('Shutting down...');
	try {
		await closePool().catch(() => {});
		await client.destroy().catch(() => {});
	} finally {
		process.exit(code);
	}
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

/* -------------------------
   Hardened error handling
-------------------------- */
process.on('uncaughtException', (err) => {
	console.error('Uncaught exception:', err);
	// Transient network errors — allow recovery without exiting
	if (
		err?.code === 'UND_ERR_CONNECT_TIMEOUT' ||
		err?.message?.includes('Opening handshake') ||
		err?.message?.includes('ETIMEDOUT') ||
		err?.message?.includes('ECONNRESET')
	) {
		console.warn('[DISCORD] Transient network error — allowing recovery');
		return;
	}
	shutdown(1);
});

process.on('unhandledRejection', (reason) => {
	const msg = reason?.message ? String(reason.message) : '';
	const code = reason?.code ?? '';
	const transientCodes = new Set([
		'UND_ERR_CONNECT_TIMEOUT',
		'UND_ERR_BODY_TIMEOUT',
		'EAI_AGAIN',
		'ENOTFOUND',
	]);
	if (transientCodes.has(code) || /getaddrinfo|body timeout|connect timeout|opening handshake/i.test(msg)) {
		console.warn('[UNHANDLED REJECTION] Transient network error — allowing recovery:', reason);
		return;
	}
	console.error('Unhandled rejection:', reason);
});
