import { supabase, isSupabaseConfigured } from './config';

function assertConfigured() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.');
  }
}

export function subscribeToAuthState(callback) {
  if (!isSupabaseConfigured || !supabase) {
    callback(null);
    return () => {};
  }

  let active = true;
  supabase.auth.getSession().then(({ data }) => {
    if (active) callback(data?.session?.user ?? null);
  });

  const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ?? null);
  });

  return () => {
    active = false;
    subscription?.subscription?.unsubscribe();
  };
}

export async function signUpWithEmail({ email, password, displayName }) {
  assertConfigured();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        display_name: displayName?.trim() || email.split('@')[0],
      },
    },
  });
  if (error) throw error;
  return data;
}

export async function loginWithEmail({ email, password }) {
  assertConfigured();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data.user;
}

export async function logoutUser() {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function resetPassword(email) {
  assertConfigured();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/login`,
  });
  if (error) throw error;
}

export async function updateAuthMetadata({ displayName, photoURL }) {
  assertConfigured();
  const data = {};
  if (displayName !== undefined) data.display_name = displayName;
  if (photoURL !== undefined && (!photoURL || !photoURL.startsWith('data:'))) {
    data.photo_url = photoURL;
  }
  if (Object.keys(data).length === 0) return;
  const { error } = await supabase.auth.updateUser({ data });
  if (error) throw error;
}

export function getAuthErrorMessage(error) {
  const msg = String(error?.message || '');
  const lower = msg.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address from your inbox before signing in.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password should be at least 6 characters long.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return msg || 'Authentication failed. Please try again.';
}
