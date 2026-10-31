import { api } from "./client";

export function loginRequest(email: string, password: string) {
  return api("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function currentUserRequest(token: string) {
  return api("/auth/me", { method: "GET" }, token);
}
