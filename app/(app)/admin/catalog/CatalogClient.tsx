'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import SearchableSelect, { type SelectOption } from '@/components/SearchableSelect'
import ProductThumb from '@/components/ProductThumb'
import { useToast } from '@/components/ui/Toast'
import { GAMES } from '@/lib/cardGames'

type Tab = 'sets' | 'products' | 'retailers' | 'stores'

interface Set { id: string; name: string; set_type: string; sort_order: number; is_active: boolean; game?: string }
interface Product { id: string; name: string; set_id: string; is_active: boolean; image_url: string | null }
interface Retailer { id: string; name: string }
interface Store { id: string; region: string; city: string; neighborhood: string | null; label: string; address: string | null; latitude: number | null; longitude: number | null; is_active: boolean; retailer_id: string }

const SET_TYPES = ['standard', 'special', 'special-collections', 'tins']

export default function CatalogClient({
  sets, products, retailers, stores,
}: {
  sets: Set[]; products: Product[]; retailers: Retailer[]; stores: Store[]
}) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [tab, setTab] = useState<Tab>('sets')
  // Sets and products, one card game at a time ('all' for every game).
  const [gameTab, setGameTab] = useState<string>('all')
  const toast = useToast()

  // Set form state
  const [setName, setSetName] = useState('')
  const [setType, setSetType] = useState('standard')
  const [setSortOrder, setSetSortOrder] = useState(0)
  const [setGame, setSetGame] = useState('pokemon')

  // Product form state
  const [productName, setProductName] = useState('')
  const [productSetId, setProductSetId] = useState<string | null>(null)
  const [productImageUrl, setProductImageUrl] = useState('')

  // Product edit state
  const [editingProductId, setEditingProductId] = useState<string | null>(null)
  const [editProductName, setEditProductName] = useState('')
  const [editProductImageUrl, setEditProductImageUrl] = useState('')
  const [savingProduct, setSavingProduct] = useState(false)

  // Retailer form state
  const [retailerName, setRetailerName] = useState('')

  // Store form state
  const [storeRegion, setStoreRegion] = useState('')
  const [storeCity, setStoreCity] = useState('')
  const [storeNeighborhood, setStoreNeighborhood] = useState('')
  const [storeLabel, setStoreLabel] = useState('')
  const [storeAddress, setStoreAddress] = useState('')
  const [storeLat, setStoreLat] = useState('')
  const [storeLng, setStoreLng] = useState('')
  const [storeRetailerId, setStoreRetailerId] = useState<string | null>(null)

  const showToast = (msg: string) => toast.show(msg)

  async function addSet() {
    if (!setName.trim()) return
    const supabase = createClient()
    const { error } = await supabase.from('sets').insert({ name: setName.trim(), set_type: setType, sort_order: setSortOrder, game: setGame })
    if (error) { showToast('Failed to add set.'); return }
    showToast('Set added.')
    setSetName('')
    startTransition(() => router.refresh())
  }

  async function toggleSet(id: string, current: boolean) {
    const supabase = createClient()
    await supabase.from('sets').update({ is_active: !current }).eq('id', id)
    startTransition(() => router.refresh())
  }

  async function addProduct() {
    if (!productName.trim() || !productSetId) return
    const supabase = createClient()
    const { error } = await supabase.from('products').insert({
      name: productName.trim(),
      set_id: productSetId,
      image_url: productImageUrl.trim() || null,
    })
    if (error) { showToast('Failed to add product.'); return }
    showToast('Product added.')
    setProductName('')
    setProductImageUrl('')
    startTransition(() => router.refresh())
  }

  function startEditProduct(p: Product) {
    setEditingProductId(p.id)
    setEditProductName(p.name)
    setEditProductImageUrl(p.image_url ?? '')
  }

  function cancelEditProduct() {
    setEditingProductId(null)
    setEditProductName('')
    setEditProductImageUrl('')
  }

  async function saveProductName() {
    if (!editingProductId || !editProductName.trim()) return
    setSavingProduct(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('products')
      .update({ name: editProductName.trim(), image_url: editProductImageUrl.trim() || null })
      .eq('id', editingProductId)
    setSavingProduct(false)
    if (error) { showToast('Failed to save product.'); return }
    showToast('Product saved.')
    setEditingProductId(null)
    setEditProductName('')
    setEditProductImageUrl('')
    startTransition(() => router.refresh())
  }

  async function addRetailer() {
    if (!retailerName.trim()) return
    const supabase = createClient()
    const { error } = await supabase.from('retailers').insert({ name: retailerName.trim() })
    if (error) { showToast('Failed to add retailer.'); return }
    showToast('Retailer added.')
    setRetailerName('')
    startTransition(() => router.refresh())
  }

  async function addStore() {
    if (!storeRegion.trim() || !storeCity.trim() || !storeLabel.trim() || !storeRetailerId) return
    const supabase = createClient()
    const { error } = await supabase.from('store_locations').insert({
      region: storeRegion.trim(),
      city: storeCity.trim(),
      neighborhood: storeNeighborhood || null,
      label: storeLabel.trim(),
      address: storeAddress || null,
      latitude: storeLat ? parseFloat(storeLat) : null,
      longitude: storeLng ? parseFloat(storeLng) : null,
      retailer_id: storeRetailerId,
    })
    if (error) { showToast('Failed to add store.'); return }
    showToast('Store added.')
    setStoreRegion(''); setStoreCity(''); setStoreNeighborhood('')
    setStoreLabel(''); setStoreAddress(''); setStoreLat(''); setStoreLng('')
    startTransition(() => router.refresh())
  }

  const setOptions: SelectOption[] = sets.map((s) => ({ id: s.id, label: s.name }))
  const retailerOptions: SelectOption[] = retailers.map((r) => ({ id: r.id, label: r.name }))

  const gameOfSet = (id: string) => sets.find((x) => x.id === id)?.game ?? 'pokemon'
  // The games that have a set, each with how many; the add-set form's game follows the tab.
  const gameTabs = [
    { id: 'all', label: 'All', count: tab === 'products' ? products.length : sets.length },
    ...GAMES.filter((g) => sets.some((x) => (x.game ?? 'pokemon') === g.id)).map((g) => ({
      id: g.id,
      label: g.label,
      count: tab === 'products' ? products.filter((p) => gameOfSet(p.set_id) === g.id).length : sets.filter((x) => (x.game ?? 'pokemon') === g.id).length,
    })),
  ]
  const shownSets = gameTab === 'all' ? sets : sets.filter((x) => (x.game ?? 'pokemon') === gameTab)
  const shownProducts = gameTab === 'all' ? products : products.filter((p) => gameOfSet(p.set_id) === gameTab)
  function pickGame(id: string) {
    setGameTab(id)
    if (id !== 'all') setSetGame(id)
  }
  const gameFilter = gameTabs.length > 2 && (
    <div role="tablist" aria-label="Card game" className="flex gap-1 overflow-x-auto -mx-1 px-1 pb-0.5">
      {gameTabs.map((g) => (
        <button key={g.id} role="tab" aria-selected={gameTab === g.id} onClick={() => pickGame(g.id)}
          className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
            gameTab === g.id ? 'bg-ink text-white border-ink' : 'bg-card border-card-border text-ink hover:border-ink/20'
          }`}>
          {g.label}
          <span className={`ml-1 ${gameTab === g.id ? 'opacity-70' : 'text-muted'}`}>{g.count}</span>
        </button>
      ))}
    </div>
  )

  const tabs: { id: Tab; label: string }[] = [
    { id: 'sets', label: 'Sets' },
    { id: 'products', label: 'Products' },
    { id: 'retailers', label: 'Retailers' },
    { id: 'stores', label: 'Stores' },
  ]

  return (
    <div className="space-y-4">

      <div className="flex gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              tab === t.id ? 'bg-ink text-white' : 'bg-card border border-card-border text-ink hover:border-ink/20'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'sets' && (
        <div className="space-y-4">
          {gameFilter}
          <div className="bg-card border border-card-border rounded-2xl p-4 space-y-3">
            <h3 className="font-semibold text-sm">Add set</h3>
            <input value={setName} onChange={(e) => setSetName(e.target.value)} placeholder="Set name" className="input-field" />
            <select value={setGame} onChange={(e) => setSetGame(e.target.value)} className="input-field" aria-label="Card game">
              {GAMES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
            <select value={setType} onChange={(e) => setSetType(e.target.value)} className="input-field">
              {SET_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input type="number" value={setSortOrder} onChange={(e) => setSetSortOrder(Number(e.target.value))} placeholder="Sort order" className="input-field" />
            <button onClick={addSet} className="btn-primary w-full">Add set</button>
          </div>
          <ul className="space-y-2">
            {shownSets.map((s) => (
              <li key={s.id} className="bg-card border border-card-border rounded-xl px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{s.name}</p>
                  <p className="font-mono text-xs text-muted">{GAMES.find((g) => g.id === (s.game ?? 'pokemon'))?.label} · {s.set_type}</p>
                </div>
                <button onClick={() => toggleSet(s.id, s.is_active)} className={`text-xs font-medium px-3 py-1 rounded-lg border transition-colors ${s.is_active ? 'text-ok border-ok/30 hover:bg-ok/10' : 'text-muted border-card-border hover:text-ink'}`}>
                  {s.is_active ? 'Active' : 'Inactive'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-4">
          {gameFilter}
          <div className="bg-card border border-card-border rounded-2xl p-4 space-y-3">
            <h3 className="font-semibold text-sm">Add product</h3>
            <SearchableSelect label="Set" options={setOptions} value={productSetId} onChange={setProductSetId} placeholder="Pick a set…" />
            <input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Product name" className="input-field" />
            <div className="flex items-center gap-2">
              <ProductThumb key={productImageUrl} src={productImageUrl.trim() || null} className="w-11 h-11" />
              <input
                value={productImageUrl}
                onChange={(e) => setProductImageUrl(e.target.value)}
                placeholder="Image URL (optional)"
                className="input-field"
              />
            </div>
            <button onClick={addProduct} className="btn-primary w-full">Add product</button>
          </div>
          <ul className="space-y-2">
            {shownProducts.map((p) => {
              const set = sets.find((s) => s.id === p.set_id)
              const isEditing = editingProductId === p.id
              return (
                <li key={p.id} className="bg-card border border-card-border rounded-xl px-4 py-3">
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        value={editProductName}
                        onChange={(e) => setEditProductName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveProductName()
                          if (e.key === 'Escape') cancelEditProduct()
                        }}
                        autoFocus
                        className="input-field"
                      />
                      <div className="flex items-center gap-2">
                        <ProductThumb key={editProductImageUrl} src={editProductImageUrl.trim() || null} className="w-11 h-11" />
                        <input
                          value={editProductImageUrl}
                          onChange={(e) => setEditProductImageUrl(e.target.value)}
                          placeholder="Image URL (optional)"
                          className="input-field"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={saveProductName}
                          disabled={!editProductName.trim() || savingProduct}
                          className="btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Save
                        </button>
                        <button
                          onClick={cancelEditProduct}
                          disabled={savingProduct}
                          className="flex-1 text-sm font-medium text-muted border border-card-border rounded-xl py-2.5 hover:text-ink transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <ProductThumb src={p.image_url} className="w-10 h-10" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{p.name}</p>
                        <p className="font-mono text-xs text-muted">{set?.name ?? p.set_id}</p>
                      </div>
                      <button
                        onClick={() => startEditProduct(p)}
                        className="shrink-0 text-xs font-medium text-muted hover:text-ink underline underline-offset-2 transition-colors"
                      >
                        Edit
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {tab === 'retailers' && (
        <div className="space-y-4">
          <div className="bg-card border border-card-border rounded-2xl p-4 space-y-3">
            <h3 className="font-semibold text-sm">Add retailer</h3>
            <input value={retailerName} onChange={(e) => setRetailerName(e.target.value)} placeholder="Retailer name" className="input-field" />
            <button onClick={addRetailer} className="btn-primary w-full">Add retailer</button>
          </div>
          <ul className="space-y-2">
            {retailers.map((r) => (
              <li key={r.id} className="bg-card border border-card-border rounded-xl px-4 py-3">
                <p className="text-sm font-medium">{r.name}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'stores' && (
        <div className="space-y-4">
          <div className="bg-card border border-card-border rounded-2xl p-4 space-y-3">
            <h3 className="font-semibold text-sm">Add store</h3>
            <SearchableSelect label="Retailer" options={retailerOptions} value={storeRetailerId} onChange={setStoreRetailerId} placeholder="Pick a retailer…" />
            <div className="flex gap-2">
              <input value={storeRegion} onChange={(e) => setStoreRegion(e.target.value)} placeholder="Region" className="input-field flex-1" />
              <input value={storeCity} onChange={(e) => setStoreCity(e.target.value)} placeholder="City" className="input-field flex-1" />
            </div>
            <input value={storeNeighborhood} onChange={(e) => setStoreNeighborhood(e.target.value)} placeholder="Neighborhood (optional)" className="input-field" />
            <input value={storeLabel} onChange={(e) => setStoreLabel(e.target.value)} placeholder="Label (e.g. Costco #1234)" className="input-field" />
            <input value={storeAddress} onChange={(e) => setStoreAddress(e.target.value)} placeholder="Address (optional)" className="input-field" />
            <div className="flex gap-2">
              <input value={storeLat} onChange={(e) => setStoreLat(e.target.value)} placeholder="Lat" className="input-field flex-1" />
              <input value={storeLng} onChange={(e) => setStoreLng(e.target.value)} placeholder="Long" className="input-field flex-1" />
            </div>
            <button onClick={addStore} className="btn-primary w-full">Add store</button>
          </div>
          <ul className="space-y-2">
            {stores.map((s) => {
              const retailer = retailers.find((r) => r.id === s.retailer_id)
              return (
                <li key={s.id} className="bg-card border border-card-border rounded-xl px-4 py-3">
                  <p className="text-sm font-medium">{retailer?.name} — {s.label}</p>
                  <p className="font-mono text-xs text-muted">{s.region} · {s.city}{s.address ? ` · ${s.address}` : ''}</p>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <style>{`
        .input-field {
          width: 100%;
          background: #EEF1F6;
          border: 1px solid #E2E6EE;
          border-radius: 0.75rem;
          padding: 0.625rem 0.75rem;
          font-size: 0.875rem;
          outline: none;
        }
        .input-field:focus {
          border-color: #F6A609;
          box-shadow: 0 0 0 2px rgba(246,166,9,0.2);
        }
        .btn-primary {
          background: #F6A609;
          color: white;
          font-weight: 600;
          border-radius: 0.75rem;
          padding: 0.625rem 1rem;
          font-size: 0.875rem;
          transition: opacity 0.15s;
        }
        .btn-primary:hover { opacity: 0.9; }
        .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
      `}</style>
    </div>
  )
}
