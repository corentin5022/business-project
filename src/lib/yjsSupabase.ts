import * as Y from 'yjs'
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

// Relie un document Yjs à Supabase Realtime (broadcast) : les modifications des autres membres
// arrivent en direct, fusionnées sans écrasement. L'état complet est sauvegardé séparément dans la base.
const toB64 = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s) }
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export { toB64, fromB64 }

export class SupabaseYProvider {
  readonly awareness: Awareness
  private channel: RealtimeChannel
  private ready = false
  private doc: Y.Doc

  constructor(doc: Y.Doc, room: string) {
    this.doc = doc
    this.awareness = new Awareness(doc)
    this.channel = supabase.channel('note:' + room, { config: { broadcast: { self: false } } })

    this.channel
      .on('broadcast', { event: 'u' }, ({ payload }) => Y.applyUpdate(this.doc, fromB64(payload.d), this))
      .on('broadcast', { event: 'a' }, ({ payload }) => applyAwarenessUpdate(this.awareness, fromB64(payload.d), 'remote'))
      // Un nouvel arrivant envoie son « état » : on lui renvoie ce qu'il lui manque + notre présence.
      .on('broadcast', { event: 'hello' }, ({ payload }) => {
        this.send('u', Y.encodeStateAsUpdate(this.doc, fromB64(payload.sv)))
        this.send('a', encodeAwarenessUpdate(this.awareness, [this.doc.clientID]))
      })
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        this.ready = true
        this.send('hello', Y.encodeStateVector(this.doc), 'sv')
        this.send('a', encodeAwarenessUpdate(this.awareness, [this.doc.clientID]))
      })

    this.doc.on('update', this.onDocUpdate)
    this.awareness.on('update', this.onAwarenessUpdate)
  }

  private send(event: 'u' | 'a' | 'hello', data: Uint8Array, key: 'd' | 'sv' = 'd') {
    if (!this.ready) return
    void this.channel.send({ type: 'broadcast', event, payload: { [key]: toB64(data) } })
  }

  private onDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin !== this) this.send('u', update)
  }

  private onAwarenessUpdate = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
    if (origin === 'remote') return
    this.send('a', encodeAwarenessUpdate(this.awareness, [...added, ...updated, ...removed]))
  }

  destroy() {
    this.doc.off('update', this.onDocUpdate)
    this.awareness.off('update', this.onAwarenessUpdate)
    removeAwarenessStates(this.awareness, [this.doc.clientID], 'local')
    this.send('a', encodeAwarenessUpdate(this.awareness, [this.doc.clientID]))
    this.awareness.destroy()
    void supabase.removeChannel(this.channel)
  }
}
