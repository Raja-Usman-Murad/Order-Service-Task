/**
 * Minimal order form: catalog from GET /products, UUID Idempotency-Key, POST /orders.
 */
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'

type Product = {
  id: string
  name: string
  price: number
  stock: number
}

type OrderResult = {
  id: string
  userId: string
  total: number
  status: string
  items: Array<{ productId: string; quantity: number; price: number }>
}

function newKey(): string {
  return crypto.randomUUID()
}

export default function App() {
  const [products, setProducts] = useState<Product[]>([])
  const [qty, setQty] = useState<Record<string, number>>({})
  const [userId, setUserId] = useState('demo-user')
  const [idempotencyKey, setIdempotencyKey] = useState(newKey)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<OrderResult | null>(null)
  const [httpStatus, setHttpStatus] = useState<number | null>(null)

  useEffect(() => {
    void fetch('/products')
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load products (${res.status})`)
        return res.json() as Promise<{ products: Product[] }>
      })
      .then((body) => setProducts(body.products))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load products')
      })
  }, [])

  const selected = useMemo(
    () =>
      products
        .map((p) => ({ product: p, quantity: qty[p.id] ?? 0 }))
        .filter((row) => row.quantity >= 1),
    [products, qty],
  )

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setOrder(null)
    setHttpStatus(null)

    if (selected.length === 0) {
      setError('Pick at least one product with quantity ≥ 1')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
          'X-User-Id': userId || 'demo-user',
        },
        body: JSON.stringify({
          items: selected.map(({ product, quantity }) => ({
            productId: product.id,
            quantity,
          })),
        }),
      })
      const body = (await res.json()) as { order?: OrderResult; error?: string }
      setHttpStatus(res.status)
      if (!res.ok || !body.order) {
        setError(body.error ?? `Request failed (${res.status})`)
        return
      }
      setOrder(body.order)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="page">
      <header>
        <p className="eyebrow">Order service</p>
        <h1>Counter</h1>
        <p className="lede">
          Prices and stock come from the server. Submit sends a client-generated
          UUID as <code>Idempotency-Key</code> — reuse it to retry safely.
        </p>
      </header>

      <form onSubmit={onSubmit}>
        <label>
          User id
          <input
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            autoComplete="off"
          />
        </label>

        <fieldset>
          <legend>Catalog</legend>
          {products.length === 0 && <p className="muted">No products loaded.</p>}
          {products.map((p) => (
            <label key={p.id} className="row">
              <span>
                <strong>{p.name}</strong>
                <span className="muted">
                  {' '}
                  ${p.price.toFixed(2)} · stock {p.stock}
                </span>
              </span>
              <input
                type="number"
                min={0}
                max={p.stock}
                value={qty[p.id] ?? 0}
                onChange={(e) =>
                  setQty((prev) => ({
                    ...prev,
                    [p.id]: Number(e.target.value),
                  }))
                }
              />
            </label>
          ))}
        </fieldset>

        <div className="key-row">
          <label className="grow">
            Idempotency key
            <input value={idempotencyKey} readOnly />
          </label>
          <button type="button" onClick={() => setIdempotencyKey(newKey())}>
            New key
          </button>
        </div>

        <button type="submit" disabled={loading}>
          {loading ? 'Placing…' : 'Place order'}
        </button>
      </form>

      {error && (
        <p className="banner error" role="alert">
          {httpStatus ? `${httpStatus}: ` : ''}
          {error}
        </p>
      )}

      {order && (
        <section className="banner ok">
          <p>
            {httpStatus === 200 ? 'Replayed existing order' : 'Order confirmed'}{' '}
            · total <strong>${order.total.toFixed(2)}</strong> · {order.status}
          </p>
          <p className="muted">id {order.id}</p>
        </section>
      )}
    </main>
  )
}
