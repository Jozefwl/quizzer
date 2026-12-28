# How Quizzer works

## The parts

```
big screen (creator) ─┐                      ┌─ frontend: finished files (React)
                      ├─ traefik ingress ────┤
phones (players) ─────┘                      └─ backend: Node.js ── MongoDB
```

- **Frontend** only shows things. It never decides whether a vote counts.
- **Backend** owns the game: the clock, the votes, the percentages.
- **MongoDB** remembers everything, so a restart of the backend does not end a game.

## WebSocket: why and how

A normal web request is like a letter. The browser asks, the server answers, done. The server cannot
write first. For a poll that is bad: when the next question starts, a hundred phones must learn about it at once.
They would have to ask "is it time yet?" every second.

A WebSocket is like a phone call. The browser calls once, the line stays open, and both sides can speak at any time.

One game looks like this:

1. The phone opens the line and shows its token. The server checks it and puts the phone into the "room" of its game.
2. The server sends `game:state`: which phase it is, the question, when it ends.
3. The person taps. The phone sends `answer:submit` and the server replies `accepted`, `updated`, `unchanged`, `too_late` or `invalid`.
4. The time ends. The server counts the votes and sends a new `game:state` to the whole room.

| Event | Direction | Meaning |
|---|---|---|
| `game:state` | server → all | everything needed to draw the screen |
| `game:progress` | server → creator | how many people are here and how many voted |
| `answer:submit` | phone → server | a vote, or a changed vote |
| `host:start`, `host:skip`, `host:end` | creator → server | controls |

**When the signal drops**, Socket.IO calls again by itself. The first thing it gets is the whole `game:state`,
so nothing has to be caught up on. This is why the state is always sent whole and not as small changes.

**The clock** is on the server. Every state carries the time on the server and the time when the phase ends.
A phone counts only the difference, so a phone with a wrong clock still shows the right seconds.
A vote is judged by the time it reached the server.

**Quick taps** of one phone wait in a line and are stored one after another. The last tap wins.

`host:skip` also says which phase the creator saw. If the clock moved the game a moment earlier,
the click does nothing instead of skipping the next question too.

## Tokens: who is who

A token is a ticket with a signature. The server writes "this is user 42, valid until 14:30" and signs it with
`JWT_SECRET`. Anybody can read the ticket, but nobody can change it without breaking the signature.
So the server knows who is asking without keeping a list of signed-in people.

| Token | Who | Lives | Where it is |
|---|---|---|---|
| access token | creator | 30 minutes | memory of the page |
| refresh token | creator | 30 days | cookie which JavaScript cannot read |
| player token | phone | one game | storage of the phone |

**Why two for a creator?** The access token is shown with every request, so it lives shortly: a stolen one is soon useless.
The refresh token is used only to get a new access token. The page does that by itself, so nobody is signed out in the
middle of a game. Every refresh token works once. When an old one shows up again, somebody may have copied it,
and that sign-in is cancelled.

**The player token** says "you are Jana from game X". After a reload the phone shows it and is still Jana,
with the same answer. It cannot do anything else.

**Passwords** are never stored. The database holds only a scrypt hash, a one-way result from which the password cannot be read.

## A game

```
lobby ──start──▶ question ──time──▶ result ──time──▶ question … ──▶ finished
```

- Questions are copied into the game at the start. Editing the quiz later does not change a running game.
- `quizRunning` becomes `false` at the end. After that nobody can join and no vote is accepted.
- Pressing Start again in the lobby brings the newest text of the quiz into the waiting game. After the first question it stays fixed.
- Percent = votes for the option / people who answered this question. With multiple choice the sum can pass 100 %.
- A question of the type `correct` has one right option. While people vote, the server sends the question without it, because anybody can read
  the messages in their browser. It comes with the results, and the phone then says right or wrong.
- Names are visible only to the creator: in the lobby, and at the answers in the final overview.
- The backend runs as one copy. During an update the new one starts before the old one stops, so two run for a moment.
  Both have timers, but a move is one conditional change in MongoDB, so only one of them succeeds.
  Every two seconds each one compares its timers with MongoDB and takes over what the other one moved.
  After a restart it reads running games from MongoDB and continues.

## Autosave

The editor saves a second after the last change. Until the server confirms it, a copy stays in the browser, so a lost network,
a closed tab or an expired sign-in does not lose the text. Every version of a quiz has a number. When the same quiz is open
in two windows, the second save has an old number, the server refuses it, and the person chooses which version stays.

## Look

- Light: white and green. Dark: black and green. All colours are in `frontend/src/styles/tokens.css`.
- One typeface, Inter Tight, large and tight in headings. It is served by us, no request goes to Google.
- Hills, trees and simple people only on the login page. Working screens stay calm.
- Result bars have one colour. Length carries the meaning, every bar has its percent and count.
- The phone is plain black and white: one question, big buttons, one line of status.
- Movement is short and stops completely when the person asked their system for less motion.
- The QR code is always black on white, otherwise some phones do not read it.
