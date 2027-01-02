import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { HERO_ALIASES, isSelectable } from '../lib/heroes'

const BASE = '/api'

const RefreshContext = createContext({ version: 0, refresh: () => {} })

export function RefreshProvider({ children }) {
  const [version, setVersion] = useState(0)
  const refresh = useCallback(() => setVersion((current) => current + 1), [])
  const value = useMemo(() => ({ version, refresh }), [version, refresh])
  return createElement(RefreshContext.Provider, { value }, children)
}

export function useRefresh() {
  return useContext(RefreshContext)
}

async function parseResponse(response) {
  if (!response.ok) {
    let detail = ''
    try {
      const body = await response.json()
      detail = body.detail ?? ''
    } catch {
      detail = response.statusText
    }
    throw new Error(`${response.status} ${detail}`.trim())
  }
  return response.json()
}

export async function apiGet(path, signal) {
  const response = await fetch(`${BASE}${path}`, { signal })
  return parseResponse(response)
}

export async function apiPost(path, body) {
  const options = { method: 'POST' }
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' }
    options.body = JSON.stringify(body)
  }
  const response = await fetch(`${BASE}${path}`, options)
  return parseResponse(response)
}

export function useApi(path) {
  const { version } = useRefresh()
  const [state, setState] = useState({ path: null, version: -1, data: null, error: null })

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    apiGet(path, controller.signal)
      .then((data) => {
        if (active) setState({ path, version, data, error: null })
      })
      .catch((error) => {
        if (!active || error.name === 'AbortError') return
        setState({ path, version, data: null, error })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [path, version])

  const loading = state.path !== path
  const refreshing = !loading && state.version !== version
  return {
    data: loading ? null : state.data,
    error: loading ? null : state.error,
    loading,
    refreshing,
  }
}

const assetCache = new Map()

function useAsset(path) {
  const [state, setState] = useState({ path: null, data: null })

  useEffect(() => {
    if (assetCache.has(path)) return
    let active = true
    apiGet(path)
      .then((value) => {
        assetCache.set(path, value)
        if (active) setState({ path, data: value })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [path])

  if (assetCache.has(path)) return assetCache.get(path)
  return state.path === path ? state.data : null
}

export function useHeroes() {
  const heroes = useAsset('/assets/heroes')
  return useMemo(() => {
    if (!heroes) return { heroes: [], selectable: [], byId: new Map() }
    const byId = new Map(heroes.map((hero) => [hero.id, hero]))
    for (const [oldId, newId] of Object.entries(HERO_ALIASES)) {
      const target = byId.get(newId)
      if (target) byId.set(Number(oldId), target)
    }
    return {
      heroes,
      selectable: heroes.filter(isSelectable),
      byId,
    }
  }, [heroes])
}

export function useRanks() {
  const ranks = useAsset('/assets/ranks')
  return ranks ?? []
}
