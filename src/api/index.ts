import { currentYear } from '../lib/grades'
import { demoApi } from './demo'
import { supabaseApi } from './supabase'

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_KEY
export const api = url && key ? supabaseApi(url, key) : demoApi(currentYear())
