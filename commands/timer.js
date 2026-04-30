const { SlashCommandBuilder } = require('discord.js');

const MAX_MS = 24 * 60 * 60 * 1000; // 24 hours

module.exports = {
    data: new SlashCommandBuilder()
        .setName('timer')
        .setDescription('Set a countdown timer with an optional reminder message')
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Start a timer that pings you when it expires')
                .addStringOption(opt =>
                    opt.setName('title')
                        .setDescription('Title for this timer')
                        .setRequired(true))
                .addIntegerOption(opt =>
                    opt.setName('duration')
                        .setDescription('How long to wait')
                        .setRequired(true)
                        .setMinValue(1))
                .addStringOption(opt =>
                    opt.setName('unit')
                        .setDescription('Unit of time')
                        .setRequired(true)
                        .addChoices(
                            { name: 'Seconds', value: 'seconds' },
                            { name: 'Minutes', value: 'minutes' },
                            { name: 'Hours',   value: 'hours'   },
                        ))
                .addStringOption(opt =>
                    opt.setName('message')
                        .setDescription('Reminder message (optional)')
                        .setRequired(false))
        )
        .addSubcommand(sub =>
            sub.setName('help')
                .setDescription('Show timer usage examples')
        ),

    async execute(interaction) {
        const sub = interaction.options.getSubcommand();

        if (sub === 'set') {
            const duration = interaction.options.getInteger('duration');
            const unit     = interaction.options.getString('unit');
            const title    = interaction.options.getString('title');
            const message  = interaction.options.getString('message') ?? 'Your timer is up!';

            const multipliers = { seconds: 1_000, minutes: 60_000, hours: 3_600_000 };
            const ms = duration * multipliers[unit];

            if (ms > MAX_MS) {
                return interaction.reply({ content: 'Timers cannot exceed 24 hours.', ephemeral: true });
            }

            const fireAt = Math.floor((Date.now() + ms) / 1000);

            await interaction.reply({
                content: `**${title}** — Timer set! I'll ping you <t:${fireAt}:R>.\n> ${message}`,
            });

            setTimeout(async () => {
                try {
                    const sent = await interaction.followUp({
                        content: `${interaction.user} **${title} — Timer done!** ${message}`,
                    });
                    setTimeout(() => sent.delete().catch(() => {}), 2 * 60 * 60 * 1000);
                } catch (err) {
                    console.error('Timer followUp failed:', err);
                }
            }, ms);
        }

        if (sub === 'help') {
            await interaction.reply({
                ephemeral: true,
                content: [
                    '**Timer examples:**',
                    '`/timer set duration:10 unit:Minutes message:Take a break`',
                    '`/timer set duration:2 unit:Hours message:Check the oven`',
                    '`/timer set duration:30 unit:Seconds`',
                ].join('\n'),
            });
        }
    },
};
