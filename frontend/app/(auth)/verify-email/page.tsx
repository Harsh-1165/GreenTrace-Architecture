"use client";

import { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { AuthCard } from "../../../components/auth/AuthCard";
import { Button } from "../../../components/ui/button";
import { authApi } from "../../../lib/auth";

const schema = z.object({
  token: z.string().min(10)
});

export default function VerifyEmailPage() {
  const params = useSearchParams();
  const router = useRouter();
  const tokenParam = params.get("token");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<{ token: string }>({
    resolver: zodResolver(schema),
    defaultValues: tokenParam ? { token: tokenParam } : {}
  });

  const onSubmit = async (values: { token: string }) => {
    setError(null);
    setSuccess(null);
    try {
      await authApi.verifyEmail(values.token);
      setSuccess("Email verified. Redirecting to login...");
      setTimeout(() => router.push("/login"), 1200);
    } catch (err: any) {
      setError(err.message || "Verification failed");
    }
  };

  return (
    <AuthCard title="Verify your email" description="Paste the verification token sent to your inbox.">
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Token</label>
          <input className="input" {...register("token")} placeholder="verification token" />
          {errors.token && <p className="text-xs text-red-600">{errors.token.message}</p>}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {success && <p className="text-sm text-emerald-700 dark:text-emerald-300">{success}</p>}

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify email"}
        </Button>
      </form>
    </AuthCard>
  );
}

