import { createContext, useCallback, useEffect, useState } from 'react';
import {
  subscribeToAuthState,
  signUpWithEmail,
  loginWithEmail,
  logoutUser,
  resetPassword,
  updateAuthMetadata,
} from '../supabase/auth';
import { ensureUserProfile, updateUserProfileDoc } from '../supabase/db';
import { isSupabaseConfigured } from '../supabase/config';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [authError, setAuthError] = useState(null);

  const refreshProfile = useCallback(async (authUser) => {
    if (!authUser) {
      setProfile(null);
      return null;
    }
    const ensured = await ensureUserProfile(authUser);
    setProfile(ensured);
    return ensured;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return () => {};
    }

    const unsubAuth = subscribeToAuthState(async (supabaseUser) => {
      setAuthError(null);
      if (!supabaseUser) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setUser(supabaseUser);
      try {
        await refreshProfile(supabaseUser);
      } catch (err) {
        console.error('Failed to load user profile:', err);
        setAuthError(err.message);
      } finally {
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
    };
  }, [refreshProfile]);

  const signup = useCallback(async ({ email, password, displayName }) => {
    const result = await signUpWithEmail({ email, password, displayName });
    if (result?.user && result?.session) {
      const createdProfile = await ensureUserProfile(result.user, { displayName });
      setUser(result.user);
      setProfile(createdProfile);
    }
    return result;
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const loggedInUser = await loginWithEmail({ email, password });
    setUser(loggedInUser);
    await refreshProfile(loggedInUser);
    return loggedInUser;
  }, [refreshProfile]);

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setProfile(null);
  }, []);

  const sendResetEmail = useCallback(async (email) => {
    await resetPassword(email);
  }, []);

  const saveProfileUpdates = useCallback(
    async (updates) => {
      if (!user) return null;
      if (updates.displayName !== undefined || updates.photoURL !== undefined) {
        await updateAuthMetadata({
          displayName: updates.displayName,
          photoURL: updates.photoURL,
        });
      }
      const updated = await updateUserProfileDoc(user.id, updates);
      setProfile(updated);
      return updated;
    },
    [user]
  );

  const setProfileRoomId = useCallback((roomId) => {
    setProfile((prev) => (prev ? { ...prev, roomId } : prev));
  }, []);

  const value = {
    user: user
      ? {
          ...user,
          uid: user.id, // compatibility alias across components
          displayName: profile?.displayName || user.user_metadata?.display_name || user.email?.split('@')[0] || 'Student',
          photoURL: profile?.photoURL || user.user_metadata?.photo_url || '',
        }
      : null,
    profile,
    loading,
    authError,
    isConfigured: isSupabaseConfigured,
    signup,
    login,
    logout,
    sendResetEmail,
    saveProfileUpdates,
    refreshProfile,
    setProfileRoomId,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
