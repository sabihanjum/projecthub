# ProjectHub

ProjectHub is a lightweight project and task management platform built for the Full Stack Engineer assignment. It includes a FastAPI REST API, a responsive React client, PostgreSQL persistence, JWT authentication with logout revocation, centralized policy-based authorization, Docker Compose, database migrations, and automated tests.

## Separate repositories

- [Backend API](https://github.com/sabihanjum/projecthub-backend)
- [Frontend client](https://github.com/sabihanjum/projecthub-frontend)

Each repository is independently buildable and includes its own CI workflow and Render Blueprint. This original repository remains the combined full-stack version.

## Architecture

```text
React (Vite) :5173
      | Bearer JWT / REST
FastAPI :8000 ── SQLAlchemy ── PostgreSQL :5432
      | Alembic migrations
```

- `backend/app/main.py` exposes versioned-by-prefix REST resources and maps requests to persistence.
- `backend/app/schemas.py` validates input and shapes API responses.
- `backend/app/policies.py` centralizes authorization (`authorize(user, action, resource)`); no roles are used.
- `backend/app/auth.py` hashes passwords with Argon2 and issues signed JWTs. Persisted token IDs allow logout revocation.
- `backend/app/models.py` defines normalized users, projects, project membership, tasks, and token records.
- `frontend/src` provides login/registration, workspace dashboard, project editing, member management, task search/filter/pagination, and status updates.

## Run with Docker

1. Copy `.env.example` to `.env` and set a unique `SECRET_KEY` and `POSTGRES_PASSWORD`.
2. From the repository root run:

   ```sh
   docker compose up --build
   ```

3. Open the client at <http://localhost:5173>, API docs at <http://localhost:8000/docs>, or health at <http://localhost:8000/health>.

The backend runs Alembic migrations before starting. PostgreSQL data is stored in the `postgres_data` named volume.

## Deploy to Render

The root `render.yaml` defines a free web service for FastAPI, a free static site for React, and a free PostgreSQL database. To deploy:

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint**, connect the GitHub repository, and apply the `render.yaml` blueprint.
3. Wait for the database, API, and static site deployments to complete. The blueprint generates a JWT secret and wires the API/database and frontend/API URLs.
4. Open the static site's `onrender.com` URL and register an account.

Render free web services sleep after inactivity and can take time to wake up. Render's free PostgreSQL offering is time-limited (currently 30 days); check Render's current plan terms before relying on it for durable data. Upgrade the database/service plans for persistent production use.

## Local development

### Backend

```sh
cd backend
python -m venv .venv
# Activate .venv using the command for your shell
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

By default, the backend uses `sqlite:///./projecthub.db`. Set `DATABASE_URL` to use another supported SQLAlchemy URL. Copy the root `.env.example` to `.env` to configure the local `SECRET_KEY`; set `CORS_ORIGINS` to a comma-separated list when the client origin differs.

### Frontend

```sh
cd frontend
npm install
npm run dev
```

The client uses `VITE_API_URL` or defaults to `http://localhost:8000`.

## Environment variables

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | SQLAlchemy database URL | `sqlite:///./projecthub.db` |
| `SECRET_KEY` | JWT signing secret; use a high-entropy secret in deployments | development-only value |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT lifetime | `60` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins | `http://localhost:5173` |
| `POSTGRES_PASSWORD` | Compose PostgreSQL password | local-only fallback |
| `VITE_API_URL` | API base URL compiled into the frontend | `http://localhost:8000` |

## Authorization policies

The authorization layer enforces:

- Project visibility for project members and owners.
- Project update and deletion for the owner only.
- Task creation for project members.
- Task updates for the task creator or assignee.
- Task deletion for the project owner while the task is `Todo`.
- Task completion only when the task has an assignee, non-empty title, and description.

The project owner is also included in project membership. A task assignee must be a project member. Project members can view all tasks in that project; task edit rights remain limited by the task-update policy.

## API overview

All application endpoints are under `/api`. Protected routes require `Authorization: Bearer <access_token>`.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Register and receive an access token |
| `POST` | `/api/auth/login` | Authenticate and receive an access token |
| `POST` | `/api/auth/logout` | Revoke the current token |
| `GET` | `/api/auth/me` | Current authenticated user |
| `GET/POST` | `/api/projects` | List visible projects / create a project |
| `GET/PATCH/DELETE` | `/api/projects/{id}` | View, update, or delete a project |
| `POST` | `/api/projects/{id}/members` | Add an existing member by email |
| `DELETE` | `/api/projects/{id}/members/{member_id}` | Remove a project member |
| `GET/POST` | `/api/projects/{id}/tasks` | Filter/paginate tasks / create a task |
| `GET/PATCH/DELETE` | `/api/tasks/{id}` | View, update, or delete a task |
| `GET` | `/api/dashboard` | User project and task totals |

Task listing accepts `search`, `status`, `priority`, `page`, and `page_size` query parameters. Allowed task statuses: `Todo`, `In Progress`, `Completed`; priorities: `Low`, `Medium`, `High`. FastAPI provides interactive OpenAPI documentation at `/docs`.

Successful deletions and logout return `204`; validation failures return `422`, missing resources `404`, unauthenticated requests `401`, and policy denials `403`.

## Database migrations

Alembic migration files live in `backend/migrations/versions`. Apply migrations with `cd backend && alembic upgrade head`; generate future revisions with `alembic revision --autogenerate -m "describe change"` and review generated operations before applying.

## Testing

```sh
cd backend
pytest
```

Tests cover registration and token revocation, project visibility/ownership, member task creation, task completion validation, filtering/pagination, and owner-only task deletion.

## Assumptions and trade-offs

- SQLite is supported for local development; PostgreSQL is used by Compose.
- Logout revokes the active access token in the database, so protected requests consult token state. Refresh tokens, email delivery, attachments, and realtime collaboration are out of scope.
- “Active project” means a project containing at least one non-completed task. “Pending task” counts `Todo` tasks; in-progress tasks are excluded from that dashboard count.
- Completing a task requires a non-empty description in addition to the required title and an assignee.
- Members are existing registered users; invitations do not create accounts or send email.
- Database access uses SQLAlchemy models and Alembic migrations; the initial schema keeps membership as a normalized many-to-many association.
