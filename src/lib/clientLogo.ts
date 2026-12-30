import { supabase } from './supabase'

/** URL publica del logo de un cliente (bucket client-logos); null si no tiene, para mostrar iniciales. */
export function clientLogoUrl(logoPath: string | null | undefined): string | null {
  if (!logoPath) return null
  return supabase.storage.from('client-logos').getPublicUrl(logoPath).data.publicUrl
}
