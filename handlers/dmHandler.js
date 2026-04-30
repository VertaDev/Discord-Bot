const { ChannelType } = require('discord.js');
const fs = require('fs');
const path = require('path');

const PINS_PATH = path.join(__dirname, '..', 'data', 'pins.json');
const MAX_MS = 24 * 60 * 60 * 1000;

function loadPins() {
    if (!fs.existsSync(PINS_PATH)) return {};
    return JSON.parse(fs.readFileSync(PINS_PATH, 'utf8'));
}

function savePins(pins) {
    fs.writeFileSync(PINS_PATH, JSON.stringify(pins, null, 2));
}

function resolveChannel(str, guild) {
    const mentionMatch = /<#(\d+)>/.exec(str);
    if (mentionMatch) return guild.channels.cache.get(mentionMatch[1]) ?? null;
    const name = str.replace(/^#/, '').toLowerCase();
    return guild.channels.cache.find(c => c.name.toLowerCase() === name) ?? null;
}

async function isGuildMember(guild, userId) {
    try {
        await guild.members.fetch(userId);
        return true;
    } catch {
        return false;
    }
}

module.exports = async function handleDM(message, client) {
    if (message.author?.bot) return;
    if (message.partial) await message.fetch().catch(() => null);
    if (message.channel.partial) await message.channel.fetch().catch(() => null);
    if (message.channel.type !== ChannelType.DM) return;

    const guild = client.guilds.cache.get(process.env.GUILD_ID);
    if (!guild) return message.reply('Bot is not configured correctly (no guild found).');

    const isMember = await isGuildMember(guild, message.author.id);
    if (!isMember) return message.reply('You must be a member of the server to use this bot.');

    const content = message.content.trim();
    if (!content.startsWith('!')) return;

    const args = content.slice(1).split(/\s+/);
    const cmd = args.shift().toLowerCase();

    if (cmd === 'help') {
        return message.reply([
            '**Available DM commands:**',
            '`!timer <duration> <unit> <title>` — e.g. `!timer 10 minutes Check the oven`',
            '`!event <date> <time> <name>` — e.g. `!event 2026-05-10 18:00 Game Night`',
            '`!send #channel <message>` — e.g. `!send #general Hello everyone!`',
            '`!pin <label> #channel <content>` — creates a new pinned message',
            '`!update <label> <new content>` — edits an existing pinned message',
        ].join('\n'));
    }

    if (cmd === 'timer') {
        const duration = parseInt(args[0]);
        const unit = args[1]?.toLowerCase();
        const title = args.slice(2).join(' ');

        if (!duration || !unit || !title) {
            return message.reply('Usage: `!timer <duration> <unit> <title>`\nExample: `!timer 10 minutes Check the oven`');
        }

        const multipliers = { seconds: 1_000, minutes: 60_000, hours: 3_600_000 };
        if (!multipliers[unit]) {
            return message.reply('Unit must be `seconds`, `minutes`, or `hours`.');
        }

        const ms = duration * multipliers[unit];
        if (ms > MAX_MS) return message.reply('Timers cannot exceed 24 hours.');

        const fireAt = Math.floor((Date.now() + ms) / 1000);
        await message.reply(`**${title}** — Timer set! I'll ping you <t:${fireAt}:R>.`);

        setTimeout(async () => {
            try {
                const channel = await client.channels.fetch(process.env.GENERAL_CHANNEL_ID);
                const sent = await channel.send(`${message.author} **${title} — Timer done!**`);
                setTimeout(() => sent.delete().catch(() => {}), 2 * 60 * 60 * 1000);
            } catch (err) {
                console.error('DM timer fire failed:', err);
            }
        }, ms);
    }

    if (cmd === 'event') {
        const date = args[0];
        const time = args[1];
        const name = args.slice(2).join(' ');

        if (!date || !time || !name) {
            return message.reply('Usage: `!event <date> <time> <name>`\nExample: `!event 2026-05-10 18:00 Game Night`');
        }

        const startTime = new Date(`${date}T${time}:00`);
        if (isNaN(startTime.getTime())) {
            return message.reply('Invalid date/time. Use `YYYY-MM-DD` and `HH:MM`.');
        }
        if (startTime <= new Date()) {
            return message.reply('Event start time must be in the future.');
        }

        const endTime = new Date(startTime.getTime() + 2 * 60 * 60 * 1000);

        try {
            const event = await guild.scheduledEvents.create({
                name,
                scheduledStartTime: startTime,
                scheduledEndTime: endTime,
                privacyLevel: 2,
                entityType: 3,
                entityMetadata: { location: 'TBD' },
                description: `Created via DM by ${message.author.tag}`,
            });
            await message.reply(`Event **${event.name}** scheduled for <t:${Math.floor(startTime.getTime() / 1000)}:F>!`);
        } catch (err) {
            console.error(err);
            await message.reply('Failed to create event. Check bot permissions (Manage Events).');
        }
    }

    if (cmd === 'send') {
        const channel = resolveChannel(args[0], guild);
        const text = args.slice(1).join(' ');

        if (!channel || !text) {
            return message.reply('Usage: `!send #channel <message>`\nExample: `!send #general Hello everyone!`');
        }

        try {
            await channel.send(text);
            await message.reply(`Message sent to <#${channel.id}>!`);
        } catch (err) {
            console.error(err);
            await message.reply('Failed to send message. Check the channel and bot permissions.');
        }
    }

    if (cmd === 'pin') {
        const label = args[0]?.toLowerCase();
        const channel = resolveChannel(args[1], guild);
        const content = args.slice(2).join(' ');

        if (!label || !channel || !content) {
            return message.reply('Usage: `!pin <label> #channel <content>`\nExample: `!pin rules #rules No spamming!`');
        }

        const pins = loadPins();
        if (pins[label]) {
            return message.reply(`A pinned message with label **${label}** already exists. Use \`!update ${label} <new content>\` to edit it.`);
        }

        try {
            const sent = await channel.send(content);
            await sent.pin();

            pins[label] = { channelId: channel.id, messageId: sent.id };
            savePins(pins);

            await message.reply(`Pinned message **${label}** created in <#${channel.id}>!`);
        } catch (err) {
            console.error(err);
            await message.reply('Failed to create pinned message. Make sure the bot has Manage Messages permission.');
        }
    }

    if (cmd === 'update') {
        const label = args[0]?.toLowerCase();
        const content = args.slice(1).join(' ');

        if (!label || !content) {
            return message.reply('Usage: `!update <label> <new content>`\nExample: `!update rules No spamming! Updated.`');
        }

        const pins = loadPins();
        if (!pins[label]) {
            return message.reply(`No pinned message found with label **${label}**. Use \`!pin\` to create one first.`);
        }

        try {
            const channel = await client.channels.fetch(pins[label].channelId);
            const msg = await channel.messages.fetch(pins[label].messageId);
            await msg.edit(content);
            await message.reply(`Pinned message **${label}** updated!`);
        } catch (err) {
            console.error(err);
            await message.reply('Failed to update. The pinned message may have been deleted.');
        }
    }

    // --- CLAUDE AI INTEGRATION (currently disabled) ---
    // To enable: add your API key to .env, then uncomment the lines below.
    //
    // const handleClaude = require('./claudeHandler');
    //
    // if (cmd === 'claude') {
    //     const prompt = args.join(' ');
    //     if (!prompt) return message.reply('Usage: `!claude <your message>`');
    //     try {
    //         const response = await handleClaude(prompt);
    //         await message.reply(response);
    //     } catch (err) {
    //         console.error(err);
    //         await message.reply('Failed to get a response from Claude.');
    //     }
    // }
};
