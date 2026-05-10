# Discord Bot Boilerplate

A Discord.js bot boilerplate with PostgreSQL, Docker, dynamic command/event/cron loading, and other fun stuff built-in. Built from what I use to host bots on my desktop.

## Features

- **Recursive command loader** — drop `.js` files anywhere under `commands/` and they're registered automatically
- **Dynamic event loader** — all files in `events/` are loaded at startup
- **Dynamic cron loader** — all files in `cron/` are loaded and scheduled at startup
- **CronManager** — pauses cron jobs when Discord disconnects, resumes on recovery
- **Disconnect watchdog** — exits after 3 minutes offline so Docker can restart the container
- **Hardened error handling** — transient network errors are absorbed; fatal errors trigger a clean shutdown
- **Timestamped logger** — all console output is prefixed with a local timestamp
- **PostgreSQL pool** — configurable via environment variables
- **Docker + Compose** — production-ready multi-service setup

## Quick Start (after bot credentials have been obtained)

### 1. Configure environment

```bash
cp .env.example .env
# Fill in TOKEN, CLIENT_ID, GUILD_ID, and DATABASE_URL
```

### 2. Install dependencies

```bash
npm install
```

### 3. Deploy slash commands

```bash
npm run deploy-commands
```

### 4. Start the bot

```bash
npm start
# or with Docker:
docker compose up -d --build
```

## Project Structure

```
index.js              # Entry point — client setup, loaders, error handling
deploy-commands.js    # Registers slash commands with Discord
db.js                 # PostgreSQL pool

config/
  channels.js         # Channel ID constants
  roles.js            # Role ID constants

commands/
  admin/              # Subfolders are fine — loader is recursive
    adminping.js
  user/
    ping.js

events/
  ready.js            # Fires once on login — starts cron jobs
  interactionCreate.js # Handles slash commands + autocomplete + cooldowns

cron/
  example.js          # Each file exports (client) => { schedule, task, options }

utils/
  logger.js           # Timestamped global console wrapper
  cronManager.js      # Discord-aware cron scheduler
  cronGuard.js        # skipIfDiscordDown() helper for cron tasks
  safeCron.js         # runWithRetry() helper
```

## Adding Commands

Create a file under `commands/` (any subfolder):

```js
const { SlashCommandBuilder, MessageFlags } = require('discord.js');

module.exports = {
  cooldown: 5, // optional seconds between uses (default: 5)
  data: new SlashCommandBuilder()
    .setName('hello')
    .setDescription('Says hello'),
  async execute(interaction) {
    await interaction.reply({ content: 'Hello!', flags: MessageFlags.Ephemeral });
  },
};
```

Then run `npm run deploy-commands` to push the updated command list to Discord.

## Adding Events

Create a file under `events/` (I find it easy to name the files after the event itself, [a full list of Discord.js events can be found here](https://gist.github.com/Iliannnn/f4985563833e2538b1b96a8cb89d72bb)):

```js
const { Events } = require('discord.js');

module.exports = {
  name: Events.GuildMemberAdd,
  // once: true,  // uncomment if this should only fire one time ever
  async execute(member) {
    const channel = member.guild.systemChannel;
    if (!channel) return;
    await channel.send(`Welcome to the server, ${member}!`);
  },
};
```

No registration needed — the `ready` event loader picks it up automatically.

## Adding Cron Jobs

Create a file under `cron/`:

```js
module.exports = (client) => ({
  schedule: '0 9 * * 1', // Every Monday at 9am
  options: { retries: 2 },
  task: async () => {
    console.log('[WeeklyJob] Running...');
  },
});
```

No registration needed — the `ready` event loader picks it up automatically.

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `TOKEN` | Yes | — | Discord bot token |
| `CLIENT_ID` | Yes | — | Discord application ID |
| `GUILD_ID` | Yes | — | Guild ID for command deployment |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `POSTGRES_USER` | Docker | — | DB user (used by Compose) |
| `POSTGRES_PASSWORD` | Docker | — | DB password (used by Compose) |
| `POSTGRES_DB` | Docker | — | DB name (used by Compose) |
| `DB_POOL_MAX` | No | `10` | Max pool connections |
| `DB_IDLE_TIMEOUT_MS` | No | `30000` | Idle client timeout |
| `DB_CONN_TIMEOUT_MS` | No | `5000` | Connection acquire timeout |
| `LOG_TIMEZONE` | No | `America/New_York` | Timezone for log timestamps |
| `CRON_TIMEZONE` | No | `America/New_York` | Default timezone for cron schedules |
| `NODE_ENV` | No | `production` | Set to `development` to skip SSL on DB |
