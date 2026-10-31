import { api } from "./client";

export function listTasks(token: string) {
  return api("/tasks", { method: "GET" }, token);
}

export function createTask(token: string, title: string) {
  return api("/tasks", { method: "POST", body: JSON.stringify({ title }) }, token);
}
