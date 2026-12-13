"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useAuthStore } from "@/lib/store/auth.store";

/** Message clair pour chaque erreur Firebase de la connexion Google ; null = rien à afficher. */
function googleError(code: string): string | null {
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
    case "auth/user-cancelled":
      return null; // fenêtre fermée : ce n'est pas une erreur
    case "auth/account-exists-with-different-credential":
      return "Un compte existe déjà avec cet e-mail : connecte-toi avec ton e-mail et ton mot de passe.";
    case "auth/unauthorized-domain":
      return `Ce site n'est pas autorisé pour la connexion Google : ajoute « ${typeof window !== "undefined" ? window.location.hostname : "l'adresse du site"} » dans Firebase → Authentication → Paramètres → Domaines autorisés.`;
    case "auth/operation-not-allowed":
      return "La connexion Google n'est pas activée dans Firebase.";
    case "auth/network-request-failed":
      return "Pas de connexion internet. Réessaie.";
    default:
      return "La connexion avec Google a échoué. Réessaie.";
  }
}

/** Logo « G » de Google (couleurs officielles). */
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** « ou » + bouton « Continuer avec Google », pour les pages de connexion et d'inscription. */
export function GoogleButton() {
  const router = useRouter();
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Déjà connecté (ou retour de la redirection Google sur téléphone) : direction l'app
  useEffect(() => onAuthStateChanged(auth, (user) => { if (user) router.replace("/habits"); }), [router]);

  async function handleClick() {
    setError("");
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      const msg = googleError((err as { code?: string }).code ?? "");
      if (msg) setError(msg);
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "var(--color-text-tertiary)" }}>
        <span style={{ flex: 1, height: "0.5px", background: "var(--color-border-tertiary)" }} />
        ou
        <span style={{ flex: 1, height: "0.5px", background: "var(--color-border-tertiary)" }} />
      </div>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
          padding: "9px 0", borderRadius: "var(--border-radius-md)",
          border: "0.5px solid var(--color-border-secondary)",
          background: "var(--color-background-primary)", color: "var(--color-text-primary)",
          fontSize: 14, fontWeight: 500, cursor: loading ? "not-allowed" : "pointer", opacity: loading ? 0.7 : 1,
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--color-background-secondary)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = "var(--color-background-primary)"; }}
      >
        <GoogleLogo />
        {loading ? "Connexion…" : "Continuer avec Google"}
      </button>
      {error && (
        <div style={{ padding: "8px 12px", background: "var(--color-background-danger)", color: "var(--color-text-danger)", borderRadius: "var(--border-radius-md)", fontSize: 12, lineHeight: 1.5 }}>
          {error}
        </div>
      )}
    </div>
  );
}
