"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthCard } from "../../../components/auth/AuthCard";
import { Button } from "../../../components/ui/button";
import { cn } from "../../../components/utils";
import { authApi } from "../../../lib/auth";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setError(null);
    try {
      await authApi.login(values.email, values.password);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Login failed");
    }
  };

  return (
    <AuthCard title="Welcome back" description="Sign in to access your dashboard.">
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Email</label>
          <div className="relative">
            <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="email"
              className={cn(
                "w-full rounded-md border border-border bg-white px-9 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary dark:bg-slate-900 dark:border-slate-800"
              )}
              placeholder="you@example.com"
              {...register("email")}
            />
          </div>
          {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Password</label>
          <div className="relative">
            <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type={showPassword ? "text" : "password"}
              className={cn(
                "w-full rounded-md border border-border bg-white px-9 py-2 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary dark:bg-slate-900 dark:border-slate-800"
              )}
              placeholder="••••••••"
              {...register("password")}
            />
            <button
              type="button"
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              onClick={() => setShowPassword((p) => !p)}
              aria-label="Toggle password visibility"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2">
            <input id="remember" type="checkbox" className="h-4 w-4 rounded border-slate-300 text-primary" />
            <label htmlFor="remember">Remember me</label>
          </div>
          <a href="/forgot-password" className="text-primary hover:underline">
            Forgot password?
          </a>
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign in"}
        </Button>

        <div className="text-center text-sm text-slate-600 dark:text-slate-300">
          Don&apos;t have an account?{" "}
          <a href="/register" className="text-primary hover:underline">
            Create one
          </a>
        </div>
      </form>
    </AuthCard>
  );
}

