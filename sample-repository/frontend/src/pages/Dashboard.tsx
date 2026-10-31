import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { useTaskStore } from "../store/taskStore";

export function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const hydrate = useAuthStore((state) => state.hydrate);
  const items = useTaskStore((state) => state.items);
  const load = useTaskStore((state) => state.load);

  useEffect(() => {
    hydrate();
    load();
  }, [hydrate, load]);

  return (
    <main>
      <h1>Welcome {user?.name}</h1>
      <p>{items.length} tasks assigned</p>
      <Link to="/tasks">Open tasks</Link>
    </main>
  );
}
