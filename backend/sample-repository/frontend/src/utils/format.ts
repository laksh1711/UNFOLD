export function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}
