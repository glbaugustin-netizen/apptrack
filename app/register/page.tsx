"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/auth.store";
import { GoogleButton } from "@/components/auth/GoogleButton";

export default function RegisterPage() {
  const router = useRouter();
  const register = useAuthStore((s) => s.register);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(email, password, name || undefined);
      router.push("/habits");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("email-already-in-use")) setError("Cet email est déjà utilisé");
      else if (msg.includes("weak-password")) setError("Mot de passe trop court (6 caractères minimum)");
      else setError("Erreur lors de l'inscription. Réessaie.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "var(--color-background-tertiary)" }}>
      <div style={{ width: "100%", maxWidth: 360, background: "var(--color-background-primary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-xl)", padding: 32, display: "flex", flexDirection: "column", gap: 20 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
            <i className="ti ti-layout-dashboard" style={{ fontSize: 22, color: "#7F77DD" }} />
            <span style={{ fontSize: 16, fontWeight: 600, color: "var(--color-text-primary)" }}>Productivity</span>
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: "var(--color-text-primary)", marginBottom: 4 }}>Créer un compte</h1>
          <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Commencez à tracker votre productivité</p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)" }}>Prénom (optionnel)</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Votre prénom"
              style={{ padding: "9px 12px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", fontSize: 13, background: "var(--color-background-primary)", color: "var(--color-text-primary)", outline: "none" }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)" }}>Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="vous@exemple.com"
              style={{ padding: "9px 12px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", fontSize: 13, background: "var(--color-background-primary)", color: "var(--color-text-primary)", outline: "none" }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <label style={{ fontSize: 12, fontWeight: 500, color: "var(--color-text-secondary)" }}>Mot de passe</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="6 caractères minimum"
              style={{ padding: "9px 12px", border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)", fontSize: 13, background: "var(--color-background-primary)", color: "var(--color-text-primary)", outline: "none" }} />
          </div>

          {error && (
            <div style={{ padding: "8px 12px", background: "var(--color-background-danger)", color: "var(--color-text-danger)", borderRadius: "var(--border-radius-md)", fontSize: 12 }}>
              {error}
            </div>
          )}

          <button type="submit" disabled={loading}
            style={{ padding: "10px 0", background: "#7F77DD", color: "#fff", border: "none", borderRadius: "var(--border-radius-md)", fontSize: 14, fontWeight: 500, cursor: loading ? "not-allowed" : "pointer", opacity: loading ? 0.7 : 1, marginTop: 4 }}>
            {loading ? "Création…" : "Créer mon compte"}
          </button>
        </form>

        <GoogleButton />

        <p style={{ fontSize: 12, color: "var(--color-text-secondary)", textAlign: "center" }}>
          Déjà un compte ?{" "}
          <Link href="/login" style={{ color: "#7F77DD", textDecoration: "none", fontWeight: 500 }}>Se connecter</Link>
        </p>
      </div>
    </div>
  );
}
