import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const requiredEnvVars = [
  ['VITE_SUPABASE_URL', supabaseUrl],
  ['VITE_SUPABASE_ANON_KEY', supabaseAnonKey],
];

export const missingSupabaseKeys = requiredEnvVars
  .filter(([, value]) => !value || String(value).includes('your_supabase') || String(value).includes('your-project-ref'))
  .map(([key]) => key);

export const isSupabaseConfigured = missingSupabaseKeys.length === 0;

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 12,
        },
      },
    })
  : null;
