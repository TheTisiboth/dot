# Rules quiz

The day before each training, at its time, the bot posts a quiz poll on the rules of Ultimate to the rules chat: also when
the training is cancelled, falls in a break, or is not announced. Only the quiz's own switch (Settings) stops it.
Voters see the right option as soon as they vote; a while later (Settings, on the panel) it replies
with the answer, explanation and rule link, behind a spoiler.

The bot keeps each poll's votes: how many, and how many picked the right option, never who. The panel's
overview shows them for the last question asked, and its Stats page how the team does over time (Quiz tab): the
share of right votes per quiz, its trend over the last 10 quizzes (from 5 quizzes on), the voters, the rate per
level, and the questions missed the most (at least 3 voters). Rates count votes, not quizzes, and votes cast after
the answer too. A poll posted before version 2.5.0 is left out until its votes are recovered.

- Indoor (EUF) questions in winter, outdoor ones in summer.
- The least-asked questions come first, counted from the quiz history; the difficulty
  changes from one question to the next when possible.
- "Every other question is a hand signal" (Settings) alternates hand signals and the rest, each with its own round.
- `/quiz_preview [id]` shows a question and its answer in the current chat; without an id, the
  one the scheduler would pick.

## Votes of older polls

In the admin chat:

1. `/quiz_votes` reads the votes of the newest poll that has none stored, and replies with the question, how many voted
   and how many were right. Compare with the poll in the rules chat.
2. If it matches, `/quiz_votes all` does the others, a few seconds each, and counts those that failed, like a deleted
   poll. Sent again, it tries only these.

Nothing is posted and the polls stay open: later votes count too. Telegram has no call to read a poll, so the bot edits
the buttons under it, which returns it: each poll read ends up with the `🚩 Flag this question` button.

## Practice

In a private chat, `/quiz` sends a random question of the next training's mode, with its answer.
Buttons: `Another`, `Indoor`, `Outdoor`, `Signals`. One question every 5 s per chat. Practice
never reads or posts in the rules chat, so the rotation is unchanged.

## Flagging a question

Each poll has a `🚩 Flag this question` button. The bot asks why (wrong answer, unclear, typo, something else),
then thanks and links to the question on the panel, when there is one. Only the person tapping sees this: it is one
of Telegram's ephemeral messages, which may disappear when the app restarts, and the 🚩 can be tapped again. Anyone
who sees the poll can flag it, once per question: flagging again replaces the reason.

The panel counts the flags in the Quiz table, filters on them, and lists the reasons on the question's page, never who
flagged. The overview links to the flagged questions, and to the last question asked, with whether its answer went out. An applied edit, archive or unarchive clears the question's flags.
Whoever flagged a question can remove their own flag on its page, never someone else's; the audit log does not record it.

## Editing questions

Once the bank is in the database, it is edited from the admin panel's Quiz pages: new question, edit,
archive, unarchive. The panel holds each question to the poll limits the bot posts within. The bot gives a new question
its id (`q_` and 8 characters, shown in the table and on the question's page). A trainer's or an admin's changes apply at once. A user's become requests: the trainer chat is told of each (unless turned off
in Settings), and any trainer or admin reviews it on the panel's Quiz requests page. Until it is reviewed, a
request lists the fields it changes, old and new; a new question lists them all. A rejection
carries the reason the requester reads. The owner also gets a DM with Approve and Reject (they must have
started the bot in private once; `/quiz_requests` there lists the waiting ones). A notice that fails is
reported in the admin chat. A request made on a question changed since is
rejected at approval. Questions are archived, never deleted: the quiz does not pick an archived question until
it is unarchived, and its id stays in the quiz history. Each applied change adds an audit entry.

## Adding questions to the fixture

The fixture seeds an empty bank only. It lives in `src/quiz/data/`, one `QuizBatch` file per source
document (`source` with `title` and `url`, then `questions`); a new file joins `QUIZ_BATCHES` in `index.ts`.

```ts
{
  id: 'in_01',               // [a-z0-9_] only, never renamed once posted
  difficulty: 'easy',        // easy | medium | hard
  modes: INDOOR_ONLY,        // ALL_MODES, OUTDOOR_ONLY or INDOOR_ONLY
  ref: '9.5.1',              // Optional: WFDF rule number, linked on urules.org
  question: 'What is the standard size of an indoor field (EUF)?',
  answer: '40 × 20 metres',
  wrong: ['100 × 37 metres', '60 × 30 metres', '30 × 15 metres'],  // Shuffled with the answer
  explanation: 'Indoors (EUF), the field is 40 × 20 metres...',     // Optional
  image: 'assets/signals/01-foul.png',  // Optional: photo sent before the poll
  answerImage: 'assets/...png'          // Optional: photo sent with the answer
}
```

The bot remembers asked questions by id: never rename one once posted. `npm test` checks the bank
against Telegram's poll limits; `/quiz_preview <id>` shows a new question.

Hand-signal images in `assets/signals/` are cropped from the WFDF Hand Signals PDF.

**Sources and licence.** Questions are adapted from the
[WFDF Rules of Ultimate 2025-2028](https://rules.wfdf.sport/) and related WFDF rules documents,
© World Flying Disc Federation, licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Indoor questions are adapted from the
[EUF Indoor Rules Appendix](https://www.ultimatefederation.eu/rules-of-ultimate).
