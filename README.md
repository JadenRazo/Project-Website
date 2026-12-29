# jadenrazo.dev

The source of [jadenrazo.dev](https://jadenrazo.dev), the portfolio of Jaden Razo, a cloud and DevOps engineer. It holds a React website and the Go services behind it. The website is written so that claims about a project lead to a public repository, a film or a stated limit.

[![CI](https://github.com/JadenRazo/Project-Website/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JadenRazo/Project-Website/actions/workflows/ci.yml)
[![CodeQL](https://github.com/JadenRazo/Project-Website/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/JadenRazo/Project-Website/actions/workflows/codeql.yml)

[![The home page of jadenrazo.dev: marbles fall from a cloud named Requests into two machines named Task 1 and Task 2, beside the words "I build reliable cloud systems"](https://cdn.jsdelivr.net/gh/JadenRazo/Project-Website@78ea14650549dd001411fc1796a695b7937ba264/docs/home-page-2026-12-28.png)](https://jadenrazo.dev)

*The home page on 28 December 2026. Visitors can knock a machine out and watch the other one carry on.*

## At a glance

- The home page is finished during the build, so it can be read without JavaScript. The marble machines start afterwards.
- Six projects are shown as short films. No film is requested before a visitor presses Play.
- The website is published to Amazon S3 and CloudFront from the `live` branch only, with a short-lived sign-in and no stored cloud keys.
- The backend is eleven Go programs. Five of them are the services in `docker-compose.yml`.
- 21 older Go packages do not build. CI records them and fails when the list grows.

## Architecture

[![Visitors load pages through CloudFront from an S3 bucket with the home page, the React application and the project films. Page data goes through nginx to five Go services, which use PostgreSQL and Redis. Prometheus and Grafana collect metrics](https://cdn.jsdelivr.net/gh/JadenRazo/Project-Website@78ea14650549dd001411fc1796a695b7937ba264/docs/diagrams/architecture.png)](docs/diagrams/architecture.svg)

The picture shows what this repository contains. The live backend is deployed by hand and can differ from it.

| Part | What it does | Code |
| --- | --- | --- |
| Website | Home page, projects, blog, status, contact form, short links and the admin panel. React 18, TypeScript, Vite | [`frontend/`](frontend) |
| API | Sign-in, projects, blog, contact messages, service status, visitor and code statistics | [`backend/cmd/api`](backend/cmd/api) |
| Admin panel service | Content editing and service state for the owner | [`backend/cmd/devpanel`](backend/cmd/devpanel) |
| Short links | Creates links and counts clicks | [`backend/cmd/urlshortener`](backend/cmd/urlshortener) |
| Worker | Five timed jobs for visitor statistics | [`backend/cmd/worker`](backend/cmd/worker) |
| Messaging | An older chat service. No page of the website uses it any more | [`backend/cmd/messaging`](backend/cmd/messaging) |
| Shared packages | Sign-in, cache, status checks and database access for the services | [`backend/internal/`](backend/internal) |
| Editable texts | The words of the website, and the list of what the owner may change | [`raizhost/`](raizhost) |
| Example configuration | Containers, nginx, systemd, Prometheus and Grafana | [`docker-compose.yml`](docker-compose.yml), [`deploy/`](deploy), [`deployments/`](deployments) |
| WeenieSMP | A separate small website for a game server. CI builds it too | [`weeniesmp/`](weeniesmp) |

## Checks and publishing

[![Pull requests and main run Go, website, browser and security checks. A push to the live branch builds the website, saves the current home page, uploads new files, replaces the home page if nobody changed it, and clears the CDN. The backend is deployed by hand](https://cdn.jsdelivr.net/gh/JadenRazo/Project-Website@78ea14650549dd001411fc1796a695b7937ba264/docs/diagrams/delivery.png)](docs/diagrams/delivery.svg)

1. **Check.** Every pull request builds and vets all eleven Go programs, runs the Go tests with the race detector, checks and builds the website, and opens the built pages in Chromium. CodeQL scans the code on the same events and once a week.
2. **Release.** `main` publishes nothing. An approved release or a text edit goes to the `live` branch, which starts [`deploy-content.yml`](.github/workflows/deploy-content.yml).
3. **Upload.** The workflow keeps the current home page for 30 days, then uploads new files and leaves old ones in place, so a browser tab that is already open keeps working.
4. **Switch.** The home page is replaced only if it is still the copy that was saved. Otherwise the run stops.

The workflow changes only the website. It does not touch the Go services, DNS or a database.

## Problems solved

| Problem | What changed |
| --- | --- |
| `go build ./...` failed for a long time, and nothing reported it | [`build-ratchet.sh`](scripts/ci/build-ratchet.sh) compares the broken packages with a recorded list. A new broken package fails CI, and so does a repaired one that is still on the list |
| A release could overwrite a home page that changed while it was running | The upload names the exact version it replaces, and S3 refuses it if that version is gone |
| A React page is empty until its script arrives | The build writes the finished home page into `index.html`. A browser check opens it without JavaScript |
| Films are heavy for a phone | One player at a time, a separate phone version, and no video request before Play. [How it works](docs/project-films.md) |

## Run it yourself

The website needs Node.js 20 or newer. CI uses version 22.

```bash
cd frontend
npm ci
npm run dev
```

It opens on `http://localhost:3000` and sends `/api` to `localhost:8080`. Pages that need the API show their own fallback or an error without it.

API requests use the same address as the page. Set `VITE_API_URL` for a build, or `window._env_.REACT_APP_API_URL` in `frontend/public/env-config.js` at run time, to use another one.

The Go services need PostgreSQL, Redis and their own settings. Start from [`.env.example`](.env.example) and [`backend/.env.example`](backend/.env.example), and read the program you want to run first: each one needs different values.

Run the main checks:

```bash
cd frontend
npm ci
npm run type-check
npm run lint
npm run build

cd ../backend
go mod verify
go build -o /dev/null ./cmd/...
go vet ./cmd/...
go test -race ./internal/common/auth/... ./internal/performance/...

cd ..
scripts/ci/build-ratchet.sh
```

[`ci.yml`](.github/workflows/ci.yml) has the full list of Go test packages and the browser checks.

## Known limits

- `go build ./...` does not pass. Of the 21 broken packages, 15 belong to messaging, 3 are shared packages, 2 belong to short links and 1 is an old application package. None of them is used by the eleven programs.
- The repository holds several generations of code. Older pages stay so that old links keep working.
- This repository does not show how the live address passes API requests to the backend.
- A green check proves the checks above. It does not prove that the live site is up.
- No production credentials are committed, so a full local setup needs your own values.

## Documentation

- [Home page](docs/home-page.md): the marble machines, how the page is built and its checks.
- [Project films](docs/project-films.md): how the player behaves and how films are made.
- [Website editor](docs/website-editor.md) and [editable texts](docs/content-editor.md): what the owner can change without code.
- [Admin panel security](docs/devpanel-security.md) and [admin setup](docs/ADMIN_SETUP.md).
- [Development guide](docs/development-guide.md): older notes on ports and commands. The code wins where they differ.
- [Contributing](CONTRIBUTING.md) and [security policy](SECURITY.md).

The services handle contact messages, sign-in data and visitor statistics. Never commit real secrets, database contents or user data. Workflow actions are pinned to exact commits.

## License

[MIT](LICENSE) for original project code. Third-party dependencies and bundled assets keep their own licenses.
