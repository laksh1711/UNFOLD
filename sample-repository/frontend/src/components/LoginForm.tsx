import { useState } from "react";
import { useAuthStore } from "../store/authStore";

export function LoginForm() {
  const login = useAuthStore((state) => state.login);
  const [email, setEmail] = useState("ada@helixboard.dev");
  const [password, setPassword] = useState("password123");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <input value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit">Sign in</button>
      {error ? <p>{error}</p> : null}
    </form>
  );
}
