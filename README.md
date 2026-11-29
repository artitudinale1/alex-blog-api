# Alex Blog API

Independent Node.js + TypeScript + GraphQL Yoga + MongoDB backend for the blog section of [alexgarulli.org.uk](https://www.alexgarulli.org.uk/).

**Status:** Public article queries, authenticated human editorial operations and a separately authorised publishing-agent workflow are implemented.

[Live blog](https://www.alexgarulli.org.uk/blog) · [Portfolio frontend](https://github.com/artitudinale1/alex-garulli-portfolio) · [Agentic Publishing Lab](https://github.com/artitudinale1/agentic-publishing-lab)

## Architecture and permissions

| Client | Read published posts | Read drafts | Create drafts | Update posts | Publish / unpublish |
| --- | --- | --- | --- | --- | --- |
| Anonymous | Yes | No | No | No | No |
| Human editor | Yes | Yes | Yes | Yes | Yes |
| Publishing agent | Yes | Yes | Yes | Drafts only | No |

The API separates model-driven draft creation from human publication. Agent writes are restricted at the database level using a draft-status filter, so an article cannot be changed by the agent after it is published. The API validates input and enforces unique slugs. The frontend handles image uploads; this API stores validated image URLs.

The service also exposes a `/health` endpoint. See [technical design](docs/TECHNICAL_DESIGN.md) for the full contract.

## Requirements

- Node.js 22+
- MongoDB Atlas database (or local MongoDB)

## Local setup

```bash
npm install
cp .env.example .env
# Add your own MongoDB URI to .env (never commit credentials)
npm run seed
npm run dev
```

Open `http://localhost:4000/graphql` and try:

```graphql
query {
  posts(limit: 10) { title slug category excerpt publishedAt }
}
```

Or `post(slug: "japanese-cats-and-katakana") { title contentMarkdown }`.

`npm run check` runs TypeScript and tests without requiring a database. `npm run seed` adds two idempotent demo posts for local development; do not seed a production database unintentionally.

## Scope

Anonymous clients can only read published posts. `posts` and `post` never return drafts, and the public `Post` type has no status field. Human editor operations require a short-lived token signed by the Next.js server after GitHub sign-in. A separate server-side agent credential permits draft reads, creation and draft-only updates, but never publication or unpublication. This API does not run a second OAuth flow. See [technical design](docs/TECHNICAL_DESIGN.md) and [decisions](docs/DECISIONS.md).

## Deployment

Render configuration is in `render.yaml`. `MONGODB_URI`, `EDITOR_AUTH_SECRET`, and `ADMIN_GITHUB_IDS` are entered in the Render dashboard and are not part of the repository. The editor secret must be the same value on the Next.js server. Public reads keep working when the editor variables are absent. For agent integration, configure `AGENT_API_SECRET` separately on the API and the agent server. It must be at least 32 characters and differ from `EDITOR_AUTH_SECRET`. It is sent only server-to-server using `X-Agent-Authorization: Bearer <secret>`. Instructions are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Security

Never commit `.env`, database credentials, real private data, or copyrighted images. Production requires `CORS_ORIGINS`. The service binds all interfaces so the host can reach it, and it listens only after MongoDB connects.
