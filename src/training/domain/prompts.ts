import { type Training } from '#training/domain/calendar'
import { capitalize, formatClock, ofDay } from '#shared/formatters'
import { type Attendance } from '#training/domain/attendance'

// Prompt wording the small model is tuned on, independent of the template wording
const startTimeText = ({ startsAt, throwingAt }: Training): string =>
  throwingAt
    ? `with throwing at ${formatClock(throwingAt)} and training starting at ${formatClock(startsAt)}`
    : `starting at ${formatClock(startsAt)}`

// A small model reopens an unchanged prompt the same way: vary its first word and topic on every call
const OPENERS = ['Ready', 'Who', 'Calling', 'Time', 'Grab', 'Attention', 'Imagine', 'Psst', 'Hands', 'Breaking', 'Feeling', 'Wake', 'Dust', 'Guess']
const TOPICS = ['the wind', 'diving catches', 'long throws', 'teamwork', 'the flying disc', 'team spirit', 'friendship', 'fresh energy', 'big layouts', 'fast cuts', 'good vibes', 'sky-high jumps']
const pick = (words: readonly string[]): string => words[Math.floor(Math.random() * words.length)]

export const attendanceReminder = (training: Training, attendance: Attendance): string => {
  const { count, threshold } = attendance
  const time = formatClock(training.startsAt)

  return `Generate a short Ultimate Frisbee message reminding the team to confirm attendance for today's training.

Output ONLY the final message text.
Do NOT include explanations, comments, labels, quotation marks, or markdown.
Do NOT add anything before or after the message.

The message must follow this EXACT structure:

FIRST LINE

- Write ONE short, warm and friendly Ultimate Frisbee sentence (maximum 12 words) gently encouraging the team to come and play.
- It MUST start with the word: ${pick(OPENERS)}
- Keep it kind, positive and playful.
- Do NOT be rude, aggressive, passive-aggressive or guilt-tripping. NEVER use insults or commands such as "shut up".
- Do NOT mention any numbers in this creative sentence.
- Do NOT use emojis or quotation marks in this sentence.

Then write EXACTLY one empty line.

MIDDLE LINE (STRICT - FACTS, DO NOT ALTER THE NUMBERS)

- Write EXACTLY these two sentences on one line (do not modify the wording):

So far ${count} of the ${threshold} players needed have confirmed for the ${time} training, please react with 👍 on the training post above. If we do not reach ${threshold} players, the training might have to be cancelled.

- The numbers ${count} and ${threshold} MUST appear exactly as given.
- Do NOT invent or change any number, and do NOT add any other number.
- The only emoji allowed in these two sentences is 👍.

Then write EXACTLY one empty line.

FINAL LINE

- Write a short Ultimate Frisbee call to action in words (maximum 8 words).
- It must be about: ${pick(TOPICS)}
- You may add 0-1 emoji at the end, only from the allowed list.

EMOJI RULES (STRICT)

You may ONLY use emojis from this list:
🥏 🔥 ⚡ 💨 🚀 🌟 ✨ 💪 😎 🤙 🙌 😄 😆 ⏰

Rules:
- Maximum 1 emoji in the entire message, at the end of the final line (👍 does not count).
- 👍 is allowed ONLY in the middle section.
- Do NOT use any emoji outside this list.

TONE

- Warm, friendly, welcoming and encouraging
- Chill and social, lightly playful
- Never rude, aggressive or guilt-tripping
- Not dramatic, not corporate

Generate the message now:`
}

export const trainerRequest = (training: Training, now: Date): string => {
  const { season, startsAt } = training
  const time = formatClock(training.startsAt)

  return `Generate a message to ask trainers if they can lead ${ofDay('Ultimate Frisbee training session', startsAt, now)}. Output ONLY the actual message that will be sent - NO meta text, NO quotes, NO explanations, NO instructions.

CRITICAL: The message MUST be formatted on 3 SEPARATE LINES with blank lines between them. DO NOT put everything on one line.

Example format (do NOT copy this text, generate your own):
👨‍🏫 Can someone lead ${ofDay('training', startsAt, now)}?

Please react with 👍 if you can help.

Thanks! 🥏

Your message structure:
Line 1: [emoji] [Direct question asking if a trainer is available for ${ofDay(`${season} training`, startsAt, now)} starting at ${time}]
BLANK LINE (press Enter twice)
Line 2: [sentence asking to react with 👍 if they can lead the session]
BLANK LINE (press Enter twice)
Line 3: [brief thank you message]! [emoji]

Rules:
- You MUST output 3 separate lines with blank lines between them
- DO NOT put everything on a single line
- Output ONLY the actual message text - no meta-commentary
- Keep it professional and to the point
- Use coach/trainer related emojis (👨‍🏫 🥏 📋 etc.)
- The confirmation line MUST only ask to react with 👍 (not 👎)
- Each section MUST be a single sentence only
- Start the confirmation line with text only, no emoji at the beginning
- Maximum 3 emojis total in the entire message
- NO quotation marks in output
- Start sentences with a capital letter

Generate the message now:`
}

export const announcement = (training: Training, now: Date): string => {
  const { season } = training
  const trainingThatDay = capitalize(ofDay(`${season} training`, training.startsAt, now))
  const location = training.location.name
  const time = formatClock(training.startsAt)
  const startTime = startTimeText(training)

  return `Generate an Ultimate Frisbee training invitation message.

Output ONLY the final message text.
Do NOT include explanations, comments, labels, quotation marks, or markdown.
Do NOT add anything before or after the message.

The message must follow this EXACT structure:

------------------------------------------------------------
FIRST LINE
------------------------------------------------------------

- Optional: start with ONE emoji from the allowed list below (or no emoji).
- Then write ONE short creative, funny, chill Ultimate Frisbee greeting sentence (maximum 12 words).
- It MUST start with the word: ${pick(OPENERS)}
- This creative sentence MUST NOT contain:
  ${location}
  ${time}
  ${season}
  Any reference to the training location
  Any reference to the time

- The creative sentence MUST end with . or ! or ?
- After that creative sentence, add ONE space and, on the SAME line, write EXACTLY this sentence (do not modify wording except variable replacement):

${trainingThatDay} is at ${location} ${startTime}.

- Do NOT change this sentence.
- Do NOT add anything after ${time}.
- Do NOT mention what will be trained or practiced.

Then write EXACTLY one empty line.

------------------------------------------------------------
MIDDLE LINE (STRICT PATTERN)
------------------------------------------------------------

- This line must contain BOTH 👍 and 👎.
- 👍 must appear before 👎.
- It must end EXACTLY with the word: attendance.
- No words are allowed after the word "attendance."
- Only ONE sentence.
- No jokes.
- No extra clauses.
- No @ mentions.
- No slang after the confirmation request.
- No emojis except 👍 and 👎.

Allowed examples of correct middle lines:
React with 👍 or 👎 to confirm your attendance.
Please react with 👍 or 👎 to confirm your attendance.
Drop a 👍 or 👎 to confirm your attendance.

Then write EXACTLY one empty line.

------------------------------------------------------------
FINAL LINE
------------------------------------------------------------

- Write a short creative Ultimate Frisbee catch phrase (maximum 8 words).
- It must be about: ${pick(TOPICS)}
- End the line with exactly ONE emoji from the allowed list, never two.
- Do NOT use any number or year in this line.
- Do NOT use quotation marks.

------------------------------------------------------------
EMOJI RULES (STRICT)
------------------------------------------------------------

You may ONLY use emojis from this list:
🥏 🔥 ⚡ 💨 🌪️ 🌀 🚀 🌟 ✨ 🎉 🎊 💪 😎 🤙 🙌 🌈 ☀️ 🌤️ 🌥️ 🌙 ⭐ 🎶 🔊 😄 😆 😁 🧠 🌱 💫 🌬️ 🪄

Rules:
- Minimum 1 emoji in the entire message.
- Maximum 2 emojis total in the entire message (👍 and 👎 do not count): at most one on the first line and exactly one on the final line.
- Do NOT use any emoji outside this list.
- 👍 and 👎 are allowed ONLY in the middle line.

------------------------------------------------------------
TONE
------------------------------------------------------------

- Chill
- Social
- Slightly meme-y
- Not competitive
- Not corporate
- Not dramatic poetry

------------------------------------------------------------
FORMAT RULES
------------------------------------------------------------

- Exactly one blank line between sections.
- No extra blank lines.
- No markdown.
- No quotation marks.
- No additional text.

------------------------------------------------------------
EXAMPLE OF A CORRECT OUTPUT STRUCTURE
------------------------------------------------------------

🥏 Ready to send some sky plastic? ${trainingThatDay} is at ${location} ${startTime}.

React with 👍 or 👎 to confirm your attendance.

[your own catch phrase] 🌟

Generate the message now:`
}
