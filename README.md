# Order Service

Production-oriented order creation API built with **Node.js**, **Express**, **TypeScript**, **Sequelize**, and **MySQL**.

It focuses on three hard problems that show up in real checkout systems:

1. **Stock safety under concurrency** — pessimistic row locks so two buyers cannot claim the last unit
2. **Safe client retries** — mandatory UUID `Idempotency-Key` so timeouts do not double-charge stock
3. **Post-commit notifications** — queue abstraction (in-memory or BullMQ) that never fires for rolled-back orders

Validation at the HTTP boundary uses **zod**. Money math runs in integer cents. Controllers stay thin; locking, transactions, and idempotency live in the service layer.

---

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js ≥ 20 |
| API | Express + TypeScript |
| ORM | Sequelize 6 (typed models) |
| DB | MySQL 8 |
| Validation | zod |
| Queue | In-memory (default) or BullMQ + Redis |
| Tests | Jest + Supertest against a real MySQL DB |
| Optional UI | Vite + React |

---

## Quick start

Local MySQL on `:3306` is common, so Compose publishes MySQL on **3307**. Redis stays on `6379`.

```bash
cp .env.example .env
docker compose up -d
npm install
npm run migrate
npm run seed
npm run dev
```

API: `http://localhost:3000`

| Script | What it does |
|---|---|
| `npm run migrate` | `sequelize.sync({ alter: true })` + non-negative stock `CHECK` |
| `npm run seed` | Upserts three catalog products with stable UUIDs |
| `npm run dev` | Hot-reload API via `tsx watch` |
| `npm test` | Jest (`--runInBand`) against `orders_test` |
| `npm run build` / `npm start` | Compile to `dist/` and run |

### Environment

Copy from `.env.example`. Do not commit real credentials.

| Variable | Notes |
|---|---|
| `DB_*` | MySQL connection (default user/password `orders` / `orders`, port **3307**) |
| `QUEUE_DRIVER` | `memory` (default) or `bullmq` — read only in `src/container.ts` |
| `REDIS_HOST` / `REDIS_PORT` | Required when `QUEUE_DRIVER=bullmq` |

Compose also creates the `orders_test` database used by Jest (`docker/mysql-init.sql`).

---

## API

### `GET /health`

```json
{ "status": "ok" }
```

### `GET /products`

Returns the catalog (name ascending). Prices are numbers; stock is the live count.

```json
{
  "products": [
    { "id": "...", "name": "Espresso Blend", "price": 12.5, "stock": 20 }
  ]
}
```

### `POST /orders`

Creates a confirmed order: decrements stock, persists line items, enqueues a notification after commit.

**Headers**

| Header | Required | Notes |
|---|---|---|
| `Idempotency-Key` | Yes | UUID. Missing → 400. Client must generate one per logical checkout. |
| `X-User-Id` | No | Buyer id. Defaults to `demo-user` if omitted. |
| `Content-Type` | Yes | `application/json` |

**Body**

```json
{
  "items": [
    { "productId": "11111111-1111-4111-8111-111111111111", "quantity": 2 }
  ]
}
```

- `items` must be non-empty
- `quantity` must be an integer ≥ 1
- Duplicate `productId` values are rejected (not merged)
- Clients never send a price; the server uses catalog prices only

**Example**

```bash
curl -s -X POST http://localhost:3000/orders \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 11111111-1111-4111-8111-111111111111' \
  -H 'X-User-Id: alice' \
  -d '{"items":[{"productId":"11111111-1111-4111-8111-111111111111","quantity":2}]}'
```

**Status codes**

| Code | When |
|---|---|
| `201` | New order created |
| `200` | Same `Idempotency-Key` already produced a `CONFIRMED` order (replay) |
| `400` | Validation failure (missing/invalid key, bad body, duplicate product ids) |
| `404` | Unknown product id |
| `409` | Insufficient stock, in-progress retry (`PENDING`), or failed prior attempt with that key |

Response shape:

```json
{
  "order": {
    "id": "...",
    "userId": "alice",
    "total": 25,
    "status": "CONFIRMED",
    "items": [{ "productId": "...", "quantity": 2, "price": 12.5 }]
  }
}
```

---

## Seed catalog

`npm run seed` upserts:

| Product | UUID | Price | Stock |
|---|---|---|---|
| Espresso Blend | `11111111-1111-4111-8111-111111111111` | 12.50 | 20 |
| Ceramic Mug | `22222222-2222-4222-8222-222222222222` | 18.00 | 8 |
| Last Croissant | `33333333-3333-4333-8333-333333333333` | 4.25 | 1 |

IDs are stable so curl examples and the frontend can hardcode them. “Last Croissant” is useful for manual race demos.

---

## Concurrency strategy (Option A vs Option B)

**Implemented: Option A — pessimistic row locking** (`SELECT ... FOR UPDATE` via Sequelize `lock: transaction.LOCK.UPDATE`).

Two checkouts racing for the last unit cannot both read `stock = 1`: the second transaction blocks on the row until the first commits, then sees `stock = 0` and returns 409. Locks are acquired in **sorted product-id order** to avoid deadlocks when carts overlap on different items. Unrelated products are not locked, so disjoint catalogs still run in parallel.

Checkout transactions use **READ COMMITTED** so that after unblocking from `FOR UPDATE` the service observes the sibling’s committed order/stock. MySQL’s default REPEATABLE READ would keep a pre-wait snapshot for non-locking reads and could hide the winning order from the idempotency re-check.

**Option B — optimistic locking** is not used at runtime, but a `version` column is still incremented on every stock mutation so a compare-and-swap approach remains available:

```sql
UPDATE ... SET stock = stock - ?, version = version + 1
WHERE id = ? AND version = ? AND stock >= ?
```

If `affectedRows === 0`, retry a bounded number of times or fail 409. Better under **low contention / read-heavy** catalogs; under a last-item rush most writers abort and retry, amplifying load.

| Prefer | When |
|---|---|
| A (this repo) | Lost updates on stock are unacceptable; hot SKUs / flash sales expected |
| B | Most SKUs are low-contention; you want less lock-wait on reads |

Proof: `test/orders.concurrency.spec.ts` — 10 parallel `POST /orders` against `stock = 1` → exactly one `201`, stock never negative.

Defense in depth: migrate also adds `CHECK (stock >= 0)` on `products`.

---

## Idempotency strategy

A client retry after a timeout must not create a second order or decrement stock twice.

1. **Pre-check** — if an order with this key already exists and is `CONFIRMED`, return it with **200** and skip business logic. If `PENDING`, return **409** (“request already in progress”).
2. **In-transaction re-check** — after acquiring product row locks, look up the key again. A concurrent twin may have committed while this request waited on `FOR UPDATE`; without this step we would see `stock = 0` and incorrectly 409 the *same* logical order.
3. **Unique index on `orders.idempotencyKey`** — actual source of truth. Two retries that both pass the pre-check can race on `INSERT`; `ER_DUP_ENTRY` is caught and the winner is re-fetched instead of returning 500.

Missing header → 400. The key must be a UUID.

---

## Notification queue

`OrdersService` depends only on `NotificationQueue` (`src/notification/notification-queue.interface.ts`). Business logic never imports BullMQ or Redis.

`src/container.ts` (composition root) reads `QUEUE_DRIVER` and wires:

| Driver | Behavior |
|---|---|
| `memory` (default) | In-process array + `setImmediate` worker; used by tests and `.env.example` |
| `bullmq` | Redis-backed queue; set `QUEUE_DRIVER=bullmq` with Redis up |

Enqueue runs **strictly after commit**. A rolled-back order never notifies. If enqueue fails after commit, the order still stands; the error is logged so a successful purchase does not become a 500.

### Retries and duplicate-send prevention

**BullMQ:** `attempts: 5`, exponential backoff starting at 1s. `jobId` is the `orderId`, so a second enqueue of the same order is a no-op.

**Worker-side:** both drivers treat `orderId` as a deterministic notification key and record “already notified” before the mocked send. Re-delivery after a mid-processing crash does not double-notify. (In production this would typically be Redis `SETNX` or a `notifications_sent` table.)

---

## Optional frontend

```bash
cd frontend && npm install && npm run dev
```

Vite proxies `/products` and `/orders` to `http://localhost:3000`. The page loads the catalog, lets you pick quantities, generates a UUID for `Idempotency-Key`, and posts the order.

---

## Project layout

```
src/
  config/           # env + Sequelize
  models/           # Product, Order, OrderItem
  dto/              # zod CreateOrder schema
  errors/           # typed HTTP errors (400 / 404 / 409)
  notification/     # interface + memory + BullMQ
  orders/           # controller, service, repository
  products/         # catalog list endpoint
  middleware/       # async wrapper + error mapper
  utils/            # integer-cent money helpers
  container.ts      # composition root (QUEUE_DRIVER)
  app.ts / server.ts
  migrate.ts / seed.ts
test/               # concurrency, idempotency, validation, happy-path
frontend/           # optional Vite + React client
docker/             # MySQL init (orders_test grants)
```

**Boundary rules**

- Controllers: HTTP + validation only
- Service: transactions, locking, idempotency, stock math
- Models: schema only
- Queue selection: composition root only

---

## Tests

```bash
npm test
```

Specs hit a real MySQL (`orders_test`), not mocks for the critical paths:

| Spec | Covers |
|---|---|
| `orders.concurrency.spec.ts` | Last-item race under pessimistic locking |
| `orders.idempotency.spec.ts` | Replay, unique-key races, in-progress conflicts |
| `orders.validation.spec.ts` | Headers, body shape, duplicate product ids |
| `orders.happy-path.spec.ts` | Successful create + notification enqueue |
