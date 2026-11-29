import { useEffect, useMemo, useState } from 'react'
import { HERO_ALIASES, isSelectable } from '../lib/heroes'

const BASE = '/api'

export async function apiGet(path, signal) {
  const response = await fetch(`${BASE}${path}`, { signal })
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

export function useApi(path) {
  const [state, setState] = useState({ path: null, data: null, error: null })

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    apiGet(path, controller.signal)
      .then((data) => {
        if (active) setState({ path, data, error: null })
      })
      .catch((error) => {
        if (!active || error.name === 'AbortError') return
        setState({ path, data: null, error })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [path])

  const loading = state.path !== path
  return {
    data: loading ? null : state.data,
    error: loading ? null : state.error,
    loading,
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
