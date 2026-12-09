import 'react-native-url-polyfill/auto';
import './auth-storage';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

// Server-side web rendering has no localStorage; sessions only persist on the client.
const authStorage = typeof localStorage === 'undefined' ? undefined : localStorage;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        storage: authStorage,
        persistSession: authStorage !== undefined,
        autoRefreshToken: authStorage !== undefined,
        detectSessionInUrl: false,
      },
    })
  : null;
