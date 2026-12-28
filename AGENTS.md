# Rules for agents

Read [DESIGN.md](DESIGN.md) first. Commands are in [README.md](README.md).

## Work

- Test first: write a failing test, see it fail, then write the code. Run both test suites before a commit.
- After a change of the game or of the look, run `npm run screenshots` and look at the pictures.
- ESM JavaScript, no TypeScript, Node 24. Exact versions in `package.json`. A new package needs a good reason.
- Comments explain *why*, in plain English.
- Commits: `Frontend - change`, `Backend - change`, `K8s - change`, `Docs - change`. Do not push, the owner does.

## Must stay true

- No points and no leaderboards. Only the question type `correct` has a right answer.
- The right answer (`correctId`) stays on the server until the time runs out. Only the author's editor gets it earlier. Not the phones, not the big screen, not the shared link.
- No secret in git. `MONGODB_URI` and `JWT_SECRET` live only in the Kubernetes secret `quizzer-secrets`. The GitHub runner manifest does not belong here either.
- The server decides about time and votes. Never trust the clock or the state of a browser.
- Someone else's quiz or game answers 404, never 403.
- Player names go only to the creator of the game.
- Every visible text is in `frontend/src/i18n`, in English and in Slovak. A test compares both files.
- The backend has one replica and `RollingUpdate`. During an update two run at once, so a game must survive that: every move is a conditional update in MongoDB and `engine.sync()` picks up moves made by the other one.
- Question pictures are only `https` links. Nothing is uploaded.
- Every page except the phone voting screen has the footer "Design by Waldhauser".

## Where things are

| Path | What |
|---|---|
| `backend/src/services/gameEngine.js` | phases and timers of a game |
| `backend/src/realtime.js` | WebSocket events |
| `backend/src/services/answerService.js` | accepting votes |
| `frontend/src/lib/gameSocket.js` | connection to a game |
| `frontend/src/pages/HostGame.jsx`, `Play.jsx` | big screen, phone |
| `k8s/` | manifests watched by ArgoCD |
