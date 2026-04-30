require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');
const handleDM = require('./handlers/dmHandler');
const handleServer = require('./handlers/serverHandler');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.DirectMessages,
        GatewayIntentBits.MessageContent,
    ],
    partials: [Partials.Channel, Partials.Message, Partials.User],
});

client.commands = new Collection();

const commandsPath = path.join(__dirname, 'commands');
for (const file of fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'))) {
    const command = require(path.join(commandsPath, file));
    if ('data' in command && 'execute' in command) {
        client.commands.set(command.data.name, command);
    }
}

client.once('ready', () => {
    console.log(`Logged in as ${client.user.tag}`);
    console.log(`Loaded ${client.commands.size} command(s)`);
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    try {
        await command.execute(interaction, client);
    } catch (error) {
        console.error(error);
        const msg = { content: 'Something went wrong running that command.', ephemeral: true };
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp(msg);
        } else {
            await interaction.reply(msg);
        }
    }
});

client.on('messageCreate', message => {
    if (message.guild) handleServer(message, client);
});

client.on('raw', async packet => {
    if (packet.t !== 'MESSAGE_CREATE') return;
    if (packet.d.guild_id) return;

    try {
        const channel = await client.channels.fetch(packet.d.channel_id);
        const message = await channel.messages.fetch(packet.d.id);
        handleDM(message, client);
    } catch (err) {
        console.error('Raw DM handler error:', err);
    }
});


client.login(process.env.DISCORD_TOKEN);
