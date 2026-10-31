import { Navigate } from "react-router-dom";
import { LoginForm } from "../components/LoginForm";
import { useAuthStore } from "../store/authStore";

export function Login() {
  const token = useAuthStore((state) => state.token);
  if (token) return <Navigate to="/dashboard" />;
  return (
    <main>
      <h1>Sign in to HelixBoard</h1>
      <LoginForm />
    </main>
  );
}
