import { create } from "zustand";
import { createTask, listTasks } from "../api/tasks";
import { useAuthStore } from "./authStore";

interface Task {
  id: string;
  title: string;
  status: string;
}

interface TaskState {
  items: Task[];
  load: () => Promise<void>;
  add: (title: string) => Promise<void>;
}

export const useTaskStore = create<TaskState>((set) => ({
  items: [],
  load: async () => {
    const token = useAuthStore.getState().token;
    if (!token) return;
    set({ items: await listTasks(token) });
  },
  add: async (title) => {
    const token = useAuthStore.getState().token;
    if (!token) return;
    const created = await createTask(token, title);
    set((state) => ({ items: [...state.items, created] }));
  },
}));
