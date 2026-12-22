/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LIVE_KEYS, NOT_LIVE } from './realtimeKeys'

const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n)
  return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : []
})

describe('rechargement en direct', () => {
  it('n’oublie aucune donnée de l’appli : chaque clé est soit suivie, soit écartée exprès', () => {
    const used = new Set(walk('src').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/queryKey: \['([^']+)'/g)].map((m) => m[1])))
    const live = new Set(Object.values(LIVE_KEYS).flat())
    expect([...used].filter((k) => !live.has(k) && !NOT_LIVE.includes(k))).toEqual([])
  })
})
