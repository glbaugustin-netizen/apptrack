import { create } from "zustand";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  type User,
} from "firebase/auth";
import { auth } from "@/lib/firebase";

interface AuthState {
  user: User | null;
  loading: boolean;
  init: (onUser: (uid: string | null) => void) => () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  /** Connexion (ou création du compte) avec Google. */
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,

  init: (onUser) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      set({ user, loading: false });
      onUser(user?.uid ?? null);
    });
    return unsub;
  },

  login: async (email, password) => {
    await signInWithEmailAndPassword(auth, email, password);
  },

  register: async (email, password, name) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (name) await updateProfile(cred.user, { displayName: name });
  },

  loginWithGoogle: async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string }).code ?? "";
      // Fenêtre bloquée (fréquent sur téléphone) : on passe par une redirection vers Google
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-environment") {
        await signInWithRedirect(auth, provider);
        return;
      }
      throw err;
    }
  },

  logout: async () => {
    await signOut(auth);
    set({ user: null });
  },
}));
