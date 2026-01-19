"use client";

import { motion } from "framer-motion";
import { BarChart2, Leaf, ShoppingBag, Users } from "lucide-react";
import { Button } from "../../components/ui/button";

const cards = [
  {
    title: "Active listings",
    value: "128",
    icon: <ShoppingBag className="h-4 w-4 text-emerald-600" />,
    desc: "Products currently live in marketplace."
  },
  {
    title: "Advisory requests",
    value: "42",
    icon: <Leaf className="h-4 w-4 text-emerald-600" />,
    desc: "Open crop advisory questions awaiting responses."
  },
  {
    title: "Customers",
    value: "3.2K",
    icon: <Users className="h-4 w-4 text-emerald-600" />,
    desc: "Total verified buyers and farmers."
  },
  {
    title: "Revenue (MTD)",
    value: "₹12.4L",
    icon: <BarChart2 className="h-4 w-4 text-emerald-600" />,
    desc: "Gross merchandise value this month."
  }
];

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50 to-white dark:from-slate-950 dark:to-slate-950">
      <header className="border-b border-border/60 bg-white/80 backdrop-blur dark:bg-slate-950/80">
        <div className="container flex h-14 items-center justify-between">
          <div className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-primary" />
            <span className="text-sm font-semibold">GreenTrace Dashboard</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <Button variant="outline" size="sm">
              Create product
            </Button>
            <Button size="sm">Ask expert</Button>
          </div>
        </div>
      </header>

      <main className="container py-10 space-y-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome back 👋</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">Here is a quick snapshot of your marketplace.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {cards.map((c, i) => (
            <motion.div
              key={c.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="rounded-xl border border-border bg-white/70 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="flex items-center justify-between">
                <div className="text-xs text-slate-500 dark:text-slate-400">{c.title}</div>
                {c.icon}
              </div>
              <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{c.value}</div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{c.desc}</p>
            </motion.div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="rounded-xl border border-border bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-2"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Recent activity</h2>
              <Button variant="ghost" size="sm" className="text-xs">
                View all
              </Button>
            </div>
            <ul className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <li>✅ Order GT-2024-001234 confirmed.</li>
              <li>🧑‍🌾 Farmer Anita added new product: Organic Onions.</li>
              <li>💬 Expert replied to Question #Q-2024-000456.</li>
              <li>⭐ New review on Tomatoes: 4.8 stars.</li>
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="rounded-xl border border-border bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/70"
          >
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-3">Get support</h2>
            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <p>Need help with onboarding, products, or payments?</p>
              <Button size="sm" className="w-full">
                Contact support
              </Button>
              <Button size="sm" variant="outline" className="w-full">
                View guides
              </Button>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}

