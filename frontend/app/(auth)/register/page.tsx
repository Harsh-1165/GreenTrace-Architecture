"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { AuthCard, PasswordStrength } from "../../../components/auth/AuthCard";
import { Button } from "../../../components/ui/button";
import { cn } from "../../../components/utils";
import { authApi, Role } from "../../../lib/auth";

const baseSchema = z.object({
  role: z.enum(["farmer", "expert", "consumer"]),
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8, "Enter a valid phone").optional(),
  password: z.string().min(8),
  confirmPassword: z.string().min(8),
  state: z.string().min(2),
  district: z.string().min(2),
  village: z.string().min(1),
  terms: z.boolean().refine((v) => v, "You must accept the terms")
});

const farmerSchema = z.object({
  farmer_experience: z.coerce.number().min(0).optional(),
  farmer_farmSize: z.coerce.number().min(0).optional(),
  farmer_cropTypes: z.array(z.string()).optional()
});

const expertSchema = z.object({
  expert_experience: z.coerce.number().min(0).optional(),
  expert_specializations: z.array(z.string()).optional(),
  expert_credentials: z.string().optional()
});

const consumerSchema = z.object({
  consumer_interests: z.array(z.string()).optional()
});

const schema = baseSchema.and(
  z
    .discriminatedUnion("role", [
      z.object({ role: z.literal("farmer") }).merge(farmerSchema),
      z.object({ role: z.literal("expert") }).merge(expertSchema),
      z.object({ role: z.literal("consumer") }).merge(consumerSchema)
    ])
);

type FormValues = z.infer<typeof schema>;

const crops = ["Tomato", "Wheat", "Onion", "Rice", "Maize", "Cotton"];
const specs = ["Crop Management", "Pest Control", "Soil Health", "Irrigation", "Post-Harvest", "Organic Farming"];
const interests = ["Organic Produce", "Local Farms", "Bulk Buying", "Fresh Vegetables", "Fruits", "Grains"];

export default function RegisterPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { role: "farmer", farmer_cropTypes: [], expert_specializations: [], consumer_interests: [] }
  });

  const role = watch("role");
  const password = watch("password") || "";

  const toggleArray = (field: keyof FormValues, value: string) => {
    const arr = (watch(field) as string[]) || [];
    if (arr.includes(value)) setValue(field as any, arr.filter((v) => v !== value));
    else setValue(field as any, [...arr, value]);
  };

  const onSubmit = async (values: FormValues) => {
    setError(null);
    if (values.password !== values.confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    try {
      const [firstName, ...rest] = values.fullName.split(" ");
      const lastName = rest.join(" ") || firstName;
      await authApi.register({
        role: values.role as Role,
        firstName,
        lastName,
        email: values.email,
        phone: values.phone,
        password: values.password,
        confirmPassword: values.confirmPassword,
        location: { state: values.state, district: values.district, village: values.village },
        farmer:
          values.role === "farmer"
            ? {
                experienceYears: values.farmer_experience,
                farmSize: values.farmer_farmSize,
                cropTypes: values.farmer_cropTypes
              }
            : undefined,
        expert:
          values.role === "expert"
            ? {
                experienceYears: values.expert_experience,
                specializations: values.expert_specializations,
                credentials: values.expert_credentials
              }
            : undefined,
        consumer:
          values.role === "consumer"
            ? {
                interests: values.consumer_interests
              }
            : undefined,
        termsAccepted: values.terms
      });
      router.push("/verify-email");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    }
  };

  return (
    <AuthCard title="Create your GreenTrace account" description="Choose your role to get the right experience.">
      <div className="mb-4 flex flex-wrap gap-2 text-xs">
        {["farmer", "expert", "consumer"].map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setValue("role", r as Role)}
            className={cn(
              "rounded-full border px-3 py-1 capitalize",
              role === r
                ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/50"
                : "border-border text-slate-600 dark:text-slate-300"
            )}
          >
            {r}
          </button>
        ))}
      </div>

      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Full name" error={errors.fullName?.message}>
            <input {...register("fullName")} className="input" placeholder="John Doe" />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <input {...register("email")} type="email" className="input" placeholder="you@example.com" />
          </Field>
          <Field label="Phone" error={errors.phone?.message}>
            <input {...register("phone")} className="input" placeholder="+91-9876543210" />
          </Field>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Password</label>
            <div className="relative">
              <input
                {...register("password")}
                type={showPassword ? "text" : "password"}
                className="input pr-10"
                placeholder="••••••••"
              />
              <button
                type="button"
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                onClick={() => setShowPassword((p) => !p)}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <PasswordStrength value={password} />
            {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Confirm password</label>
            <div className="relative">
              <input
                {...register("confirmPassword")}
                type={showConfirm ? "text" : "password"}
                className="input pr-10"
                placeholder="••••••••"
              />
              <button
                type="button"
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                onClick={() => setShowConfirm((p) => !p)}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.confirmPassword && <p className="text-xs text-red-600">{errors.confirmPassword.message}</p>}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Field label="State" error={errors.state?.message}>
            <input {...register("state")} className="input" placeholder="Maharashtra" />
          </Field>
          <Field label="District" error={errors.district?.message}>
            <input {...register("district")} className="input" placeholder="Pune" />
          </Field>
          <Field label="Village" error={errors.village?.message}>
            <input {...register("village")} className="input" placeholder="Hinjewadi" />
          </Field>
        </div>

        {role === "farmer" && (
          <RoleSection title="Farmer details">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Farming experience (years)" error={errors.farmer_experience?.message}>
                <input type="number" {...register("farmer_experience")} className="input" placeholder="5" min={0} />
              </Field>
              <Field label="Farm size (acres)" error={errors.farmer_farmSize?.message}>
                <input type="number" {...register("farmer_farmSize")} className="input" placeholder="10" min={0} />
              </Field>
            </div>
            <MultiSelect
              label="Crop types"
              options={crops}
              value={(watch("farmer_cropTypes") as string[]) || []}
              onToggle={(v) => toggleArray("farmer_cropTypes", v)}
            />
          </RoleSection>
        )}

        {role === "expert" && (
          <RoleSection title="Expert details">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Professional experience (years)" error={errors.expert_experience?.message}>
                <input type="number" {...register("expert_experience")} className="input" placeholder="7" min={0} />
              </Field>
              <Field label="Credentials / certifications" error={errors.expert_credentials?.message}>
                <input {...register("expert_credentials")} className="input" placeholder="ICAR, BSc Agri..." />
              </Field>
            </div>
            <MultiSelect
              label="Specializations"
              options={specs}
              value={(watch("expert_specializations") as string[]) || []}
              onToggle={(v) => toggleArray("expert_specializations", v)}
            />
          </RoleSection>
        )}

        {role === "consumer" && (
          <RoleSection title="Consumer preferences">
            <MultiSelect
              label="Interests"
              options={interests}
              value={(watch("consumer_interests") as string[]) || []}
              onToggle={(v) => toggleArray("consumer_interests", v)}
            />
          </RoleSection>
        )}

        <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
          <input type="checkbox" {...register("terms")} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary" />
          <span>
            I agree to the{" "}
            <a href="/terms" className="text-primary underline-offset-4 hover:underline">
              terms & conditions
            </a>{" "}
            and{" "}
            <a href="/privacy" className="text-primary underline-offset-4 hover:underline">
              privacy policy
            </a>
            .
          </span>
        </div>
        {errors.terms && <p className="text-xs text-red-600">{errors.terms.message as string}</p>}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create account"}
        </Button>

        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
          <div className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            <span>Secure & verified onboarding</span>
          </div>
          <a href="/login" className="text-primary hover:underline">
            Already have an account?
          </a>
        </div>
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

function RoleSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/70 bg-white/60 p-4 dark:border-slate-800 dark:bg-slate-900/60">
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-3">{title}</p>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function MultiSelect({
  label,
  options,
  value,
  onToggle
}: {
  label: string;
  options: string[];
  value: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const active = value.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onToggle(opt)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs",
                active
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/40"
                  : "border-border text-slate-600 dark:text-slate-300"
              )}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}

