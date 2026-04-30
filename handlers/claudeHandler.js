const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

module.exports = async function handleClaude(userMessage) {
    const response = await client.messages.create({
        model: 'claude-haiku-4-5',
        max_tokens: 1024,
        system: [
            {
                type: 'text',
                text: 'You are a helpful assistant integrated into a Discord bot. Keep responses concise and friendly.',
                cache_control: { type: 'ephemeral' },
            },
        ],
        messages: [{ role: 'user', content: userMessage }],
    });

    return response.content[0].text;
};
