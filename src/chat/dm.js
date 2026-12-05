// Kleiner gemeinsamer Speicher für ungelesene Nachrichten und Hinweis-Fenster (ohne Zusatzbibliothek)
import { useSyncExternalStore } from 'react'
let state = { unread: 0, toast: null }
const subs = new Set(), listeners = new Set()
const set = p => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useDm = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, () => state)
export const setUnread = n => set({ unread: n })
export const showToast = t => set({ toast: t })
export const onIncoming = fn => { listeners.add(fn); return () => listeners.delete(fn) }
export const emitIncoming = m => listeners.forEach(f => f(m))
