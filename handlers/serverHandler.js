const OWNER_ID = '200180647153762305';

module.exports = async function handleServer(message, client) {
    if (message.author.bot) return;
    if (message.author.id !== OWNER_ID) return;
    if (message.channel.id !== process.env.GENERAL_CHANNEL_ID) return;

    const content = message.content.trim();
    if (!content.startsWith('!')) return;

    const args = content.slice(1).split(/\s+/);
    const cmd = args.shift().toLowerCase();

    if (cmd === 'dm') {
        const targetId = args[0];
        const text = args.slice(1).join(' ');
        const attachments = [...message.attachments.values()].map(a => a.url);

        if (!targetId || (!text && attachments.length === 0)) {
            return message.reply('Usage: `!dm <userID> <message>` (text, image, or gif required)');
        }

        try {
            const target = await client.users.fetch(targetId);
            await target.send({ content: text || undefined, files: attachments });
            await message.reply(`Message sent to **${target.tag}**.`);

            const owner = await client.users.fetch(OWNER_ID);
            const timestamp = new Date().toLocaleString();
            const logLines = [
                `**📋 DM Log — ${timestamp}**`,
                `**To:** ${target.tag} (${target.id})`,
                text ? `**Message:** ${text}` : null,
                attachments.length > 0 ? `**Attachments:**\n${attachments.join('\n')}` : null,
            ].filter(Boolean).join('\n');
            await owner.send(logLines);
        } catch (err) {
            console.error(err);
            await message.reply('Failed to send DM. The user may have DMs disabled or the ID is invalid.');
        }
    }
};
