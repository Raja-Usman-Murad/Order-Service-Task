# Order counter (optional)

Vite + React client for the order service. See the root README for API setup.

```bash
# from repo root: docker compose up, migrate, seed, npm run dev
cd frontend && npm install && npm run dev
```

The Vite proxy forwards `/products` and `/orders` to `http://localhost:3000`.
