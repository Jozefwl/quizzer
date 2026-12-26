# Quizzer

Live polls. A question is on the big screen, people scan a QR code and vote on their phones.
It is a poll, so there are no correct answers and no points.

Running at [quizzer.waldhauser.sk](https://quizzer.waldhauser.sk). How it works inside: [DESIGN.md](DESIGN.md).

## Run it on your computer

Needs Node.js 24.15 or newer. MongoDB is not needed, the development server starts its own in memory
(the first start downloads it, and all data is gone when it stops).

```sh
cd backend && npm ci && npm run dev      # http://localhost:5000
cd frontend && npm ci && npm run dev     # http://localhost:5173, open this one
```

| Command | Where | What it does |
|---|---|---|
| `npm test` | `backend`, `frontend` | all tests |
| `npm run build` | `frontend` | production build in `dist/` |
| `npm run screenshots` | `frontend` | plays a whole game in a real browser and renews the login page pictures; both dev servers must run, uses the installed Edge or Chrome |

## Import a quiz from JSON

```json
{
  "title": "Kubernetes warm-up",
  "description": "A quick poll before we start",
  "questions": [
    {
      "type": "single",
      "title": "How much experience do you have?",
      "options": ["None", "A little", "A year", "More"],
      "imageUrl": "https://example.com/picture.png",
      "answerSeconds": 20,
      "resultSeconds": 8
    },
    { "type": "yesno", "title": "Do you use Docker?" },
    { "type": "multiple", "title": "What do you know?", "options": ["Pod", "Service", "Ingress"] }
  ]
}
```

- `type`: `single` (2 to 4 options), `yesno` (options are given), `multiple` (2 to 8 options).
- `answerSeconds`: 5 to 600, default 20. `resultSeconds`: 3 to 120, default 8.
- `imageUrl`: optional, `https` only.

## Settings of the backend

| Variable | Meaning |
|---|---|
| `MONGODB_URI` | connection string with the name of the database, for example `.../quizzer?...`, required |
| `JWT_SECRET` | signs tokens, at least 32 characters, required |
| `PUBLIC_URL` | address used in share links, default `https://quizzer.waldhauser.sk` |
| `REGISTRATION_OPEN` | `false` stops new accounts |
| `PORT` | default 5000 |
| `TRUST_PROXY` | number of proxies in front, default 1. Limits on logins count by the address of the visitor, so it must be right |
| `SECURE_COOKIES` | `false` only for development without https |

## Deployment

1. In Harbor create the project `quizzer`. In GitHub add the secrets `HARBOR_USERNAME` and `HARBOR_PASSWORD`.
2. Point the DNS record `quizzer.waldhauser.sk` at the cluster.
3. Create the secret by hand. It must never be in git:

   ```sh
   kubectl -n apps create secret generic quizzer-secrets \
     --from-literal=MONGODB_URI='<connection string>' \
     --from-literal=JWT_SECRET="$(openssl rand -base64 48)"
   ```

4. Run the workflow *Build and Deploy* with both versions. It tests, builds and pushes the images and commits the new versions.
5. Once: `kubectl apply -f k8s/argocd-application.yaml`. From then on ArgoCD follows the `main` branch.

The network policy lets the backend out only to port 27017 and to DNS. A MongoDB on another port needs a change in `k8s/networkpolicy.yaml`.

---

Design by Waldhauser. The code was written by Claude, an AI agent made by Anthropic.
Something is broken? [Open an issue](https://github.com/Jozefwl/quizzer/issues).
