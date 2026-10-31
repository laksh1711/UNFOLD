import { Link } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { initials } from "../utils/format";

export function Navbar() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  return (
    <header>
      <strong>HelixBoard</strong>
      <nav>
        <Link to="/dashboard">Dashboard</Link>
        <Link to="/tasks">Tasks</Link>
      </nav>
      <span>{user ? initials(user.name) : "?"}</span>
      <button onClick={logout}>Log out</button>
    </header>
  );
}
