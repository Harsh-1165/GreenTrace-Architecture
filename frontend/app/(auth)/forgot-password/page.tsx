"use client";

import { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "../../../components/ui/button";
import { AuthCard } from "../../../components/auth/AuthCard";
import { authApi } from "../../../lib/auth";
import { Loader2 } from "lucide-react";

const requestSchema = z.object({
  email: z.string().email()
});

const resetSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8),
  confirm: z.string().min(8)
});

export default function ForgotPasswordPage() {
  const params = useSearchParams();
  const router = useRouter();
  const tokenParam = params.get("token");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(tokenParam ? resetSchema : requestSchema),
    defaultValues: tokenParam ? { token: tokenParam } : {}
  });

  const onSubmit = async (values: any) => {
    setError(null);
    setSuccess(null);
    try {
      if (tokenParam || values.token) {
        if (values.newPassword !== values.confirm) {
          setError("Passwords do not match");
          return;
        }
        await authApi.resetPassword(values.token, values.newPassword);
        setSuccess("Password updated. Redirecting to login...");
        setTimeout(() => router.push("/login"), 1200);
      } else {
        await authApi.forgotPassword(values.email);
        setSuccess("Reset link sent. Check your email.");
      }
    } catch (err: any) {
      setError(err.message || "Request failed");
    }
  };

  const isReset = Boolean(tokenParam);

  return (
    <AuthCard
      title={isReset ? "Reset password" : "Forgot password"}
      description={isReset ? "Set a new password for your account." : "Enter your email to receive a reset link."}
    >
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        {isReset ? (
          <>
            <Field label="Token" error={(errors as any).token?.message}>
              <input className="input" {...register("token")} />
            </Field>
            <Field label="New password" error={(errors as any).newPassword?.message}>
              <input type="password" className="input" {...register("newPassword")} />
            </Field>
            <Field label="Confirm password" error={(errors as any).confirm?.message}>
              <input type="password" className="input" {...register("confirm")} />
            </Field>
          </>
        ) : (
          <Field label="Email" error={(errors as any).email?.message}>
            <input type="email" className="input" {...register("email")} placeholder="you@example.com" />
          </Field>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
        {success && <p className="text-sm text-emerald-700 dark:text-emerald-300">{success}</p>}

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : isReset ? "Update password" : "Send reset link"}
        </Button>
      </form>
    </AuthCard>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</label>
      {children}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

