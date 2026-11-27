'use client'

import { useSyncExternalStore } from 'react'
import Launcher from '@/components/launcher'
import AdminApp from '@/components/admin/admin-app'

/* Roteador por hash: / → lançador · /#/admin → painel administrativo. */

function subscribeHash(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

function getRouteSnapshot(): 'admin' | 'home' {
  return window.location.hash.startsWith('#/admin') ? 'admin' : 'home'
}

function getRouteServer(): 'admin' | 'home' {
  return 'home'
}

export default function Home() {
  const route = useSyncExternalStore(subscribeHash, getRouteSnapshot, getRouteServer)

  if (route === 'admin') return <AdminApp />

  return (
    <Launcher />
  )
}
