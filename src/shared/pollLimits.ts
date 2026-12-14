// Bot API sendPoll limits; a question past `question` goes in a message before the poll, up to `message`
export const POLL_LIMITS = { question: 300, option: 100, options: 10, message: 4096, caption: 1024 } as const
