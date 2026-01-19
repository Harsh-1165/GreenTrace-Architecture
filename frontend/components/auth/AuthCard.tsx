import { ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "../utils";

export function AuthCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="w-full max-w-xl rounded-2xl border border-border/70 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/70"
    >
      <div className="mb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{description}</p>}
      </div>
      {children}
    </motion.div>
  );
}

export function PasswordStrength({ value }: { value: string }) {
  const score = getStrength(value);
  const labels = ["Weak", "Fair", "Good", "Strong"];
  const colors = ["bg-red-400", "bg-yellow-400", "bg-amber-500", "bg-emerald-500"];
  const pct = ((score + 1) / 4) * 100;
  return (
    <div className="mt-1">
      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800">
        <div className={cn("h-1.5 rounded-full", colors[score])} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{labels[score]}</p>
    </div>
  );
}

function getStrength(pwd: string) {
  let s = 0;
  if (pwd.length >= 8) s++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) s++;
  if (/[0-9]/.test(pwd)) s++;
  if (/[^A-Za-z0-9]/.test(pwd)) s++;
  return Math.min(s, 3);
}

