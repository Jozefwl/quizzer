# Quizzer

[![Build and Deploy](https://img.shields.io/github/actions/workflow/status/Jozefwl/quizzer/build-deploy.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white)](https://github.com/Jozefwl/quizzer/actions/workflows/build-deploy.yml)
[![Backend tests](https://img.shields.io/github/actions/workflow/status/Jozefwl/quizzer/tests-backend.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=backend%20tests)](https://github.com/Jozefwl/quizzer/actions/workflows/tests-backend.yml)
[![Frontend tests](https://img.shields.io/github/actions/workflow/status/Jozefwl/quizzer/tests-frontend.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=frontend%20tests)](https://github.com/Jozefwl/quizzer/actions/workflows/tests-frontend.yml)
[![Release](https://img.shields.io/github/v/release/Jozefwl/quizzer?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Jozefwl/quizzer/releases)
[![react](https://img.shields.io/badge/react-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![vite](https://img.shields.io/badge/vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![node.js](https://img.shields.io/badge/node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![express](https://img.shields.io/badge/express-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![socket.io](https://img.shields.io/badge/socket.io-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](https://socket.io/)
[![mongodb](https://img.shields.io/badge/mongodb-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![docker](https://img.shields.io/badge/docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![kubernetes](https://img.shields.io/badge/kubernetes-326CE5?style=for-the-badge&logo=kubernetes&logoColor=white)](https://kubernetes.io/)
[![argo cd](https://img.shields.io/badge/argo%20cd-EF7B4D?style=for-the-badge&logo=argo&logoColor=white)](https://argo-cd.readthedocs.io/)

Live polls. A question is on the big screen, people scan a QR code and vote on their phones.
It is a poll, so there are no correct answers and no points.

Running at [quizzer.waldhauser.sk](https://quizzer.waldhauser.sk). How it works inside: [DESIGN.md](DESIGN.md).

## Get it

The repository and the images are public, no account is needed.

```sh
git clone https://github.com/Jozefwl/quizzer.git

docker pull harbor.waldoserver.top/quizzer/frontend:0.1.1   # listens on port 3000
docker pull harbor.waldoserver.top/quizzer/backend:0.1.1    # listens on port 5000
```

Every version has its commands in [Releases](https://github.com/Jozefwl/quizzer/releases).
Both images must be behind one domain: `/api`, `/socket.io` and `/s/` go to the backend, everything else to the frontend,
as in [k8s/ingress.yaml](k8s/ingress.yaml). The backend also needs the [settings](#settings-of-the-backend) below.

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
      "answerSeconds": 15,
      "resultSeconds": 8
    },
    { "type": "yesno", "title": "Do you use Docker?" },
    { "type": "multiple", "title": "What do you know?", "options": ["Pod", "Service", "Ingress"] }
  ]
}
```

- `type`: `single` (2 to 4 options), `yesno` (options are given), `multiple` (2 to 8 options).
- `answerSeconds`: 5 to 600, default 15. `resultSeconds`: 3 to 120, default 8.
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

## Is it running?

`GET /api/health` is public and needs no sign-in, so it suits a monitoring tool such as Uptime Kuma.
It answers `200 {"ok":true}` when the backend runs and is connected to MongoDB, otherwise `503`.

Kubernetes has its own two checks inside the cluster: `/healthz` (the process answers) and `/readyz` (MongoDB is connected).

## Deployment

1. In Harbor create the project `quizzer`. In GitHub add the secrets `HARBOR_USERNAME` and `HARBOR_PASSWORD`.
2. Point the DNS record `quizzer.waldhauser.sk` at the cluster.
3. Create the secret by hand. It must never be in git:

   ```sh
   kubectl -n apps create secret generic quizzer-secrets \
     --from-literal=MONGODB_URI='<connection string>' \
     --from-literal=JWT_SECRET="$(openssl rand -base64 48)"
   ```

4. Run the workflow *Build and Deploy*. It tests, raises the version of both images (0.1.4 to 0.1.5, or check *minor* or *major*),
   builds and pushes them, commits the new version and makes a GitHub release with the `docker pull` commands.
5. Once: `kubectl apply -f k8s/argocd-application.yaml`. From then on ArgoCD follows the `main` branch.

The network policy lets the backend out only to port 27017 and to DNS. A MongoDB on another port needs a change in `k8s/networkpolicy.yaml`.

---

Design by Waldhauser. The code was written by Claude, an AI agent made by Anthropic.
Something is broken? [Open an issue](https://github.com/Jozefwl/quizzer/issues).
