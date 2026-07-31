import { isCloudMode } from '../lib/config'
import { localStore } from './localStore'
import { supabaseStore } from './supabaseStore'
import type { Store } from './types'

export function getStore(): Store {
  return isCloudMode() ? supabaseStore : localStore
}

export type { Store }
