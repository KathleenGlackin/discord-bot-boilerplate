const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

module.exports = {
	// cooldown: 10, // optional: seconds between uses per user (default: 5)
	data: new SlashCommandBuilder()
		.setName('adminping')
		.setDescription('Replies with Pong! (admin only)')
		.setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
	async execute(interaction) {
		await interaction.reply({
			content: `Pong! Latency: **${interaction.client.ws.ping}ms**`,
			flags: MessageFlags.Ephemeral,
		});
	},
};
