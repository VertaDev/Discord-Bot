const { SlashCommandBuilder, ChannelType } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('event')
        .setDescription('Manage server events')
        .addSubcommand(sub =>
            sub.setName('create')
                .setDescription('Schedule a new server event')
                .addStringOption(opt =>
                    opt.setName('name')
                        .setDescription('Event name')
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('date')
                        .setDescription('Date in YYYY-MM-DD format')
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('time')
                        .setDescription('Time in HH:MM (24h) format')
                        .setRequired(true))
                .addStringOption(opt =>
                    opt.setName('description')
                        .setDescription('Event description')
                        .setRequired(false))
                .addChannelOption(opt =>
                    opt.setName('channel')
                        .setDescription('Voice channel to host the event (optional)')
                        .addChannelTypes(ChannelType.GuildVoice)
                        .setRequired(false))
        )
        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('List all upcoming scheduled events')
        )
        .addSubcommand(sub =>
            sub.setName('cancel')
                .setDescription('Cancel an upcoming event')
                .addStringOption(opt =>
                    opt.setName('name')
                        .setDescription('Name of the event to cancel')
                        .setRequired(true))
        ),

    async execute(interaction) {
        const sub = interaction.options.getSubcommand();

        if (sub === 'create') {
            const name        = interaction.options.getString('name');
            const date        = interaction.options.getString('date');
            const time        = interaction.options.getString('time');
            const description = interaction.options.getString('description') ?? 'No description provided.';
            const channel     = interaction.options.getChannel('channel');

            const startTime = new Date(`${date}T${time}:00`);

            if (isNaN(startTime.getTime())) {
                return interaction.reply({ content: 'Invalid date/time. Use YYYY-MM-DD and HH:MM.', ephemeral: true });
            }
            if (startTime <= new Date()) {
                return interaction.reply({ content: 'Event start time must be in the future.', ephemeral: true });
            }

            const endTime = new Date(startTime.getTime() + 2 * 60 * 60 * 1000); // default +2h

            try {
                const options = {
                    name,
                    description,
                    scheduledStartTime: startTime,
                    scheduledEndTime: endTime,
                    privacyLevel: 2, // GUILD_ONLY
                };

                if (channel) {
                    options.entityType = 2; // VOICE
                    options.channel = channel.id;
                } else {
                    options.entityType = 3; // EXTERNAL
                    options.entityMetadata = { location: 'TBD' };
                }

                const event = await interaction.guild.scheduledEvents.create(options);

                await interaction.reply({
                    content: `Event **${event.name}** scheduled for <t:${Math.floor(startTime.getTime() / 1000)}:F>!`,
                });
            } catch (err) {
                console.error(err);
                await interaction.reply({ content: 'Failed to create event. Check my permissions (Manage Events).', ephemeral: true });
            }
        }

        if (sub === 'list') {
            const events = await interaction.guild.scheduledEvents.fetch();
            if (events.size === 0) {
                return interaction.reply({ content: 'No upcoming events scheduled.', ephemeral: true });
            }

            const lines = events
                .sort((a, b) => a.scheduledStartTimestamp - b.scheduledStartTimestamp)
                .map(e => `• **${e.name}** — <t:${Math.floor(e.scheduledStartTimestamp / 1000)}:F>`)
                .join('\n');

            await interaction.reply({ content: `**Upcoming Events:**\n${lines}` });
        }

        if (sub === 'cancel') {
            const name = interaction.options.getString('name').toLowerCase();
            const events = await interaction.guild.scheduledEvents.fetch();

            const match = events.find(e => e.name.toLowerCase() === name);
            if (!match) {
                return interaction.reply({ content: `No event found with the name **${name}**.`, ephemeral: true });
            }

            try {
                await match.delete();
                await interaction.reply({ content: `Event **${match.name}** has been cancelled.` });
            } catch (err) {
                console.error(err);
                await interaction.reply({ content: 'Failed to cancel event. Check my permissions.', ephemeral: true });
            }
        }
    },
};
