"use client";

import { motion } from "framer-motion";
import { ArrowRight, Leaf, LineChart, ShieldCheck, Users } from "lucide-react";
import { Button } from "../ui/button";
import { ThemeToggle } from "../theme-toggle";

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6, delay }
});

export function Homepage() {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-emerald-50/60 dark:from-slate-950 dark:to-slate-950">
      <header className="border-b border-border/60 bg-white/80 dark:bg-slate-950/80 backdrop-blur">
        <nav className="container flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Leaf className="h-6 w-6 text-primary" aria-hidden />
            <span className="text-lg font-semibold tracking-tight">GreenTrace</span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm font-medium">
            <a href="#features" className="hover:text-primary">Features</a>
            <a href="#stats" className="hover:text-primary">Statistics</a>
            <a href="#testimonials" className="hover:text-primary">Testimonials</a>
            <a href="#faq" className="hover:text-primary">FAQ</a>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Button variant="outline" size="sm" asChild>
              <a href="/login">Sign in</a>
            </Button>
            <Button size="sm" asChild className="hidden sm:inline-flex">
              <a href="/register">
                Get started
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </a>
            </Button>
          </div>
        </nav>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="container py-12 md:py-20 grid gap-10 md:grid-cols-2 items-center">
          <motion.div {...fadeUp(0)}>
            <p className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200 mb-4">
              Trusted farm-to-fork marketplace
            </p>
            <h1 className="text-3xl md:text-5xl font-semibold tracking-tight mb-4">
              Grow smarter. <span className="text-primary">Sell better.</span> Earn more.
            </h1>
            <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 mb-6 max-w-xl">
              GreenTrace connects farmers, experts, and buyers with real-time mandi prices,
              verified crop advisory, and transparent transactions across the agricultural value chain.
            </p>
            <div className="flex flex-wrap gap-3 mb-6">
              <Button size="lg" asChild>
                <a href="/marketplace">
                  Explore marketplace
                  <ArrowRight className="ml-2 h-4 w-4" />
                </a>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <a href="/advisory">Ask an expert</a>
              </Button>
            </div>
            <div className="flex flex-wrap gap-6 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Escrow-backed payments
              </div>
              <div className="flex items-center gap-2">
                <LineChart className="h-4 w-4 text-emerald-600" />
                Live mandi price tracking
              </div>
            </div>
          </motion.div>

          <motion.div
            {...fadeUp(0.1)}
            className="relative rounded-2xl border border-emerald-100 bg-white/60 dark:bg-slate-900/70 dark:border-emerald-900 p-6 shadow-sm"
          >
            <div className="grid gap-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-100">
                  Real-time mandi snapshot
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200">
                  Live
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                {["Tomato", "Wheat", "Onion"].map((crop, idx) => (
                  <div
                    key={crop}
                    className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-950/40"
                  >
                    <p className="font-semibold text-slate-800 dark:text-slate-50">{crop}</p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Modal price</p>
                    <p className="mt-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                      ₹{(idx + 1) * 1200}/qtl
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-xl bg-slate-900 px-4 py-3 text-xs text-slate-100 dark:bg-black/80">
                <p className="font-semibold">Today&apos;s insight</p>
                <p className="mt-1 text-[11px] text-slate-300">
                  Tomato prices are trending up 3.2% in Pune, while wheat remains stable across most mandis.
                </p>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Features */}
        <section id="features" className="bg-white dark:bg-slate-950 border-y border-border/60">
          <div className="container py-12 md:py-16">
            <motion.div {...fadeUp(0)}>
              <h2 className="text-2xl md:text-3xl font-semibold tracking-tight mb-2">Why GreenTrace?</h2>
              <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 max-w-2xl">
                Built for farmers, experts, and buyers to simplify discovery, pricing, and advisory in one trusted platform.
              </p>
            </motion.div>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {[
                {
                  icon: <Leaf className="h-5 w-5 text-emerald-600" />,
                  title: "Verified farm produce",
                  desc: "Organic and conventional products directly from verified farmers with transparent quality grades."
                },
                {
                  icon: <LineChart className="h-5 w-5 text-emerald-600" />,
                  title: "Live mandi prices",
                  desc: "Track real-time price movements and trends across mandis for smarter selling and buying decisions."
                },
                {
                  icon: <Users className="h-5 w-5 text-emerald-600" />,
                  title: "Expert crop advisory",
                  desc: "Talk to certified agronomists for disease diagnosis, nutrition planning, and yield optimization."
                },
                {
                  icon: <ShieldCheck className="h-5 w-5 text-emerald-600" />,
                  title: "Secure transactions",
                  desc: "Escrow-backed payments and order tracking to protect both farmers and buyers."
                },
                {
                  icon: <ArrowRight className="h-5 w-5 text-emerald-600" />,
                  title: "End-to-end visibility",
                  desc: "From sowing to sale, capture insights on prices, weather, and advisory in one dashboard."
                },
                {
                  icon: <Leaf className="h-5 w-5 text-emerald-600" />,
                  title: "Built for Bharat",
                  desc: "Optimized for low-bandwidth rural networks with vernacular support on the roadmap."
                }
              ].map((f, i) => (
                <motion.div
                  key={f.title}
                  {...fadeUp(0.05 * (i + 1))}
                  className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-slate-900/60"
                >
                  <div className="flex items-center gap-2 mb-2">
                    {f.icon}
                    <h3 className="font-semibold text-sm md:text-base">{f.title}</h3>
                  </div>
                  <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300">{f.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Stats */}
        <section id="stats" className="container py-12 md:py-16">
          <motion.div {...fadeUp(0)}>
            <h2 className="text-2xl font-semibold tracking-tight mb-2">Impact at scale</h2>
            <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 max-w-xl">
              GreenTrace is designed to support millions of farmers and buyers with reliable infrastructure.
            </p>
          </motion.div>
          <div className="mt-8 grid gap-6 md:grid-cols-4 text-center">
            {[
              { label: "Active farmers", value: "12K+" },
              { label: "Listed products", value: "38K+" },
              { label: "Advisory sessions", value: "24K+" },
              { label: "GMV processed", value: "₹48Cr+" }
            ].map((s, i) => (
              <motion.div
                key={s.label}
                {...fadeUp(0.05 * (i + 1))}
                className="rounded-2xl border border-emerald-100 bg-white/70 px-4 py-6 text-sm dark:border-slate-800 dark:bg-slate-900/70"
              >
                <p className="text-xl md:text-2xl font-semibold text-emerald-700 dark:text-emerald-300">{s.value}</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{s.label}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Testimonials */}
        <section id="testimonials" className="bg-emerald-950 text-slate-50">
          <div className="container py-12 md:py-16">
            <motion.div {...fadeUp(0)}>
              <h2 className="text-2xl md:text-3xl font-semibold tracking-tight mb-2">Voices from the farm</h2>
              <p className="text-sm md:text-base text-emerald-100 max-w-2xl">
                Farmers, buyers, and experts using GreenTrace to build a more resilient agri-supply chain.
              </p>
            </motion.div>
            <div className="mt-8 grid gap-6 md:grid-cols-3 text-sm">
              {[
                {
                  name: "Ramesh Patil",
                  role: "Farmer, Maharashtra",
                  quote:
                    "With real-time mandi prices, I decide the right day and market to sell. My income has become more predictable."
                },
                {
                  name: "Anita Verma",
                  role: "Organic buyer, Bengaluru",
                  quote:
                    "I can source directly from certified farmers with full traceability. The quality has been consistently high."
                },
                {
                  name: "Dr. K. Sharma",
                  role: "Agricultural expert",
                  quote:
                    "GreenTrace lets me reach farmers at scale and share tailored advisory with pictures and field data."
                }
              ].map((t, i) => (
                <motion.figure
                  key={t.name}
                  {...fadeUp(0.05 * (i + 1))}
                  className="rounded-2xl border border-emerald-800 bg-slate-950/40 p-5"
                >
                  <p className="text-xs md:text-sm leading-relaxed mb-4">&ldquo;{t.quote}&rdquo;</p>
                  <figcaption className="text-xs text-emerald-100">
                    <span className="font-semibold">{t.name}</span>
                    <span className="block text-[11px] opacity-80">{t.role}</span>
                  </figcaption>
                </motion.figure>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="container py-12 md:py-16">
          <motion.div {...fadeUp(0)}>
            <h2 className="text-2xl font-semibold tracking-tight mb-4">Frequently asked questions</h2>
          </motion.div>
          <div className="grid gap-4 md:grid-cols-2 text-sm">
            {[
              {
                q: "Is GreenTrace free for farmers?",
                a: "Yes. Farmers can list products and access mandi prices for free. Premium services may be introduced later."
              },
              {
                q: "How are payments handled?",
                a: "Payments are processed via secure gateways with escrow-style protection until delivery is confirmed."
              },
              {
                q: "Can I access GreenTrace on low internet?",
                a: "The platform is optimized for low bandwidth and works on 3G/4G connections with graceful fallbacks."
              },
              {
                q: "How do I talk to an expert?",
                a: "Create a crop advisory question from your dashboard. Experts will respond via chat and calls where enabled."
              }
            ].map((item, i) => (
              <motion.div
                key={item.q}
                {...fadeUp(0.05 * (i + 1))}
                className="rounded-2xl border border-border/70 bg-white/70 p-4 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <p className="font-semibold mb-2">{item.q}</p>
                <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300">{item.a}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Newsletter */}
        <section className="border-t border-border/60 bg-slate-50 dark:bg-slate-950">
          <div className="container py-10 md:py-12 flex flex-col md:flex-row items-center gap-6">
            <motion.div {...fadeUp(0)}>
              <h2 className="text-xl md:text-2xl font-semibold tracking-tight mb-1">Stay ahead of the market</h2>
              <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300 max-w-lg">
                Receive weekly mandi trends, crop advisory highlights, and platform updates directly in your inbox.
              </p>
            </motion.div>
            <motion.form
              {...fadeUp(0.05)}
              className="flex w-full md:w-auto max-w-md items-center gap-2"
              onSubmit={(e) => e.preventDefault()}
              aria-label="Newsletter signup form"
            >
              <input
                type="email"
                required
                className="flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary dark:bg-slate-900 dark:border-slate-700"
                placeholder="you@example.com"
                aria-label="Email address"
              />
              <Button type="submit" size="sm">
                Subscribe
              </Button>
            </motion.form>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60 bg-white dark:bg-slate-950">
        <div className="container py-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
          <p>© {new Date().getFullYear()} GreenTrace. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4">
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a href="https://twitter.com" aria-label="Twitter" rel="noreferrer">
              Twitter
            </a>
            <a href="https://linkedin.com" aria-label="LinkedIn" rel="noreferrer">
              LinkedIn
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

