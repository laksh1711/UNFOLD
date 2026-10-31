import { create } from "zustand";
import { currentUserRequest, loginRequest } from "../api/auth";

interface AuthState {
  token: string | null;
  user: { id: string; email: string; name: string } | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  hydrate: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  login: async (email, password) => {
    const result = await loginRequest(email, password);
    set({ token: result.token, user: result.user });
  },
  logout: () => set({ token: null, user: null }),
  hydrate: async () => {
    const token = get().token;
    if (!token) return;
    const user = await currentUserRequest(token);
    set({ user });
  },
}));
