import { API_URL } from "./api";

export type Role = "farmer" | "expert" | "consumer";

export interface RegisterPayload {
  role: Role;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
  confirmPassword: string;
  location?: {
    state?: string;
    district?: string;
    village?: string;
  };
  farmer?: {
    experienceYears?: number;
    farmSize?: number;
    cropTypes?: string[];
  };
  expert?: {
    experienceYears?: number;
    specializations?: string[];
    credentials?: string;
  };
  consumer?: {
    interests?: string[];
  };
  termsAccepted: boolean;
}

async function request<T>(path: string, body: unknown) {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.message) || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const authApi = {
  register: (payload: RegisterPayload) =>
    request<{ data: { accessToken?: string } }>("/auth/register", payload),
  login: (email: string, password: string) =>
    request<{ data: { accessToken: string } }>("/auth/login", { email, password }),
  forgotPassword: (email: string) =>
    request<{ message: string }>("/auth/forgot-password", { email }),
  resetPassword: (token: string, newPassword: string) =>
    request<{ message: string }>("/auth/reset-password", { token, newPassword }),
  verifyEmail: (token: string) =>
    request<{ message: string }>("/auth/verify-email", { token })
};

