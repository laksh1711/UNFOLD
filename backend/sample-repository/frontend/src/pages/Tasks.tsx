import { useEffect, useState } from "react";
import { TaskCard } from "../components/TaskCard";
import { useTaskStore } from "../store/taskStore";

export function Tasks() {
  const items = useTaskStore((state) => state.items);
  const load = useTaskStore((state) => state.load);
  const add = useTaskStore((state) => state.add);
  const [title, setTitle] = useState("");

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main>
      <h1>Tasks</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          add(title);
          setTitle("");
        }}
      >
        <input value={title} onChange={(event) => setTitle(event.target.value)} />
        <button type="submit">Add</button>
      </form>
      {items.map((item) => (
        <TaskCard key={item.id} title={item.title} status={item.status} />
      ))}
    </main>
  );
}
