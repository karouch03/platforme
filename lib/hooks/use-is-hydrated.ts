'use client'
// lib/hooks/use-is-hydrated.ts
// Détecte l'hydratation client sans setState dans useEffect (compatible React 19 Compiler)
import { useSyncExternalStore } from 'react'

const emptySubscribe = () => () => {}

export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
}
