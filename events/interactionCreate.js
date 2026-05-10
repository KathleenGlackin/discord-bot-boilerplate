const { Events, Collection, MessageFlags } = require('discord.js');

module.exports = {
	name: Events.InteractionCreate,
	async execute(interaction) {
		// Handle autocomplete
		if (interaction.isAutocomplete()) {
			const command = interaction.client.commands.get(interaction.commandName);
			if (!command?.autocomplete) return;
			try {
				await command.autocomplete(interaction);
			} catch (err) {
				console.error('Autocomplete error:', err);
			}
			return;
		}

		if (!interaction.isChatInputCommand()) return;

		const command = interaction.client.commands.get(interaction.commandName);
		if (!command) {
			console.error(`No command matching ${interaction.commandName} was found.`);
			return;
		}

		// --- Cooldown check ---
		const { cooldowns } = interaction.client;
		if (!cooldowns.has(command.data.name)) {
			cooldowns.set(command.data.name, new Collection());
		}

		const now = Date.now();
		const timestamps = cooldowns.get(command.data.name);
		const cooldownMs = (command.cooldown ?? 5) * 1_000;

		if (timestamps.has(interaction.user.id)) {
			const expiry = timestamps.get(interaction.user.id) + cooldownMs;
			if (now < expiry) {
				const seconds = Math.round((expiry - now) / 1_000);
				await interaction.reply({
					content: `Please wait **${seconds}s** before using \`/${command.data.name}\` again.`,
					flags: MessageFlags.Ephemeral,
				}).catch(() => {});
				return;
			}
		}

		timestamps.set(interaction.user.id, now);
		setTimeout(() => timestamps.delete(interaction.user.id), cooldownMs);

		// --- Execute ---
		try {
			await command.execute(interaction);
		} catch (err) {
			console.error(`Error executing ${interaction.commandName}:`, err);

			const errorMessage = { content: 'There was an error executing this command.', flags: MessageFlags.Ephemeral };
			if (interaction.replied || interaction.deferred) {
				await interaction.followUp(errorMessage).catch(() => {});
			} else {
				await interaction.reply(errorMessage).catch(() => {});
			}
		}
	},
};
