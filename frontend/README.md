# ProjectHub Frontend

Responsive React client for ProjectHub, built with Vite. It includes registration/login, dashboard, project/member management, and searchable/filterable task lists.

## Run locally

```powershell
npm ci
$env:VITE_API_URL = "http://localhost:8000"
npm run dev
```

Open <http://localhost:5173>. `VITE_API_URL` sets the API origin and defaults to `http://localhost:8000`.
To customize it locally, copy `.env.example` to `.env` and set `VITE_API_URL`.

## Build and audit

```powershell
npm ci
npm run build
npm audit
```

## Deploy on Render

Connect this repository to Render as a Blueprint and apply `render.yaml`. It creates a free static site. Configure `VITE_API_URL` in the Blueprint to match the deployed backend URL if its service name changes.
