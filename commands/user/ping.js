const { SlashCommandBuilder, MessageFlags } = require('discord.js');

module.exports = {
	cooldown: 5, // seconds between uses per user
	data: new SlashCommandBuilder()
		.setName('ping')
		.setDescription('Replies with Pong!'),
	async execute(interaction) {
		await interaction.reply({
			content: `Pong! Latency: **${interaction.client.ws.ping}ms**`,
			flags: MessageFlags.Ephemeral,
		});
	},
};
