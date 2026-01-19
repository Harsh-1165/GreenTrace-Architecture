// Default to backend on port 5000 (6000 is blocked by browsers as an unsafe port)
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";

export async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {})
    },
    cache: "no-store"
  });
  if (!res.ok) {
    throw new Error(`Failed request to ${path}: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

