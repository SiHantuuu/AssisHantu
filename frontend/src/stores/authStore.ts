import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthState {
  token: string | null;
  username: string | null;
  email: string | null;
  displayName: string | null;
  photoUrl: string | null;
  isGoogleUser: boolean;
  hasPin: boolean;
  setAuth: (
    token: string,
    username: string,
    hasPin: boolean,
    profile?: {
      email?: string | null;
      displayName?: string | null;
      photoUrl?: string | null;
      isGoogleUser?: boolean;
    },
  ) => void;
  setHasPin: (hasPin: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      username: null,
      email: null,
      displayName: null,
      photoUrl: null,
      isGoogleUser: false,
      hasPin: false,
      setAuth: (token, username, hasPin, profile) =>
        set({
          token,
          username,
          hasPin,
          email: profile?.email ?? null,
          displayName: profile?.displayName ?? null,
          photoUrl: profile?.photoUrl ?? null,
          isGoogleUser: profile?.isGoogleUser ?? false,
        }),
      setHasPin: (hasPin) => set({ hasPin }),
      logout: () =>
        set({
          token: null,
          username: null,
          email: null,
          displayName: null,
          photoUrl: null,
          isGoogleUser: false,
          hasPin: false,
        }),
    }),
    {
      name: 'assisthantu-auth',
    },
  ),
);
