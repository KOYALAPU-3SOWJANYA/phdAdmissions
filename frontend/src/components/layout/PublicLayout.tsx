import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { PageTransition } from "./PageTransition";
import { Mail, MapPin, Menu, Phone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOverview } from "@/hooks/queries";
import { useAuth } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/constants";
import { Logo } from "./Logo";

const NAV = [
  { to: "/#programmes", label: "Programmes" },
  { to: "/#eligibility", label: "Eligibility" },
  { to: "/#procedure", label: "Procedure" },
  { to: "/#dates", label: "Important Dates" },
  { to: "/#faq", label: "FAQ" },
  { to: "/#contact", label: "Contact" },
];

export function PublicLayout() {
  const { user } = useAuth();
  const { data } = useOverview();
  const [open, setOpen] = useState(false);
  const name = data?.settings.university_name ?? "University";
  const s = data?.settings ?? {};

  return (
    <div className="flex min-h-screen flex-col">
      <div className="hidden bg-navy-900 text-xs text-navy-100 md:block">
        <div className="container flex h-8 items-center justify-between">
          <span>{data?.cycle ? `${data.cycle.name} · Applications ${data.is_open ? "open" : "closed"}` : "PhD Admissions Portal"}</span>
          <span className="flex gap-4">
            {s.contact_email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" /> {s.contact_email}</span>}
            {s.contact_phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {s.contact_phone}</span>}
          </span>
        </div>
      </div>
      <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
        <div className="container flex min-h-16 items-center justify-between gap-4 py-2">
          <Link to="/" aria-label="Home" className="min-w-0 max-w-[60%] lg:max-w-[340px]">
            <Logo name={name} />
          </Link>
          <nav className="hidden items-center gap-5 lg:flex">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} className="text-sm font-medium text-foreground/80 transition-colors hover:text-navy">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hidden items-center gap-2 sm:flex">
            {user ? (
              <Button asChild>
                <Link to={ROLE_HOME[user.role]}>Go to dashboard</Link>
              </Button>
            ) : (
              <>
                <Button variant="outline" asChild>
                  <NavLink to="/login">Applicant Login</NavLink>
                </Button>
                <Button variant="gold" asChild>
                  <NavLink to="/register">Register Now</NavLink>
                </Button>
              </>
            )}
          </div>
          <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen((v) => !v)} aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <div className="border-t bg-white lg:hidden">
            <div className="container flex flex-col gap-1 py-3">
              {NAV.map((n) => (
                <Link key={n.to} to={n.to} onClick={() => setOpen(false)} className="rounded px-2 py-2 text-sm hover:bg-muted">
                  {n.label}
                </Link>
              ))}
              <div className="mt-2 flex gap-2">
                {user ? (
                  <Button asChild className="flex-1"><Link to={ROLE_HOME[user.role]}>Dashboard</Link></Button>
                ) : (
                  <>
                    <Button variant="outline" asChild className="flex-1"><Link to="/login">Login</Link></Button>
                    <Button variant="gold" asChild className="flex-1"><Link to="/register">Register</Link></Button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>
      <main className="flex-1">
        <PageTransition>
          <Outlet />
        </PageTransition>
      </main>
      <footer className="bg-navy-900 text-navy-100">
        <div className="container grid gap-8 py-10 md:grid-cols-3">
          <div className="space-y-3">
            <Logo name={name} light />
            <p className="text-sm leading-relaxed text-navy-100/80">
              The official online portal for doctoral admissions. Apply, upload documents, pay fees and follow your application from registration to enrollment.
            </p>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">Quick links</p>
            <ul className="space-y-2 text-sm">
              <li><Link to="/register" className="hover:text-gold">Register</Link></li>
              <li><Link to="/login" className="hover:text-gold">Applicant login</Link></li>
              <li><Link to="/#eligibility" className="hover:text-gold">Eligibility criteria</Link></li>
              <li><Link to="/#faq" className="hover:text-gold">Frequently asked questions</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">Admissions office</p>
            <ul className="space-y-2 text-sm">
              {s.address && <li className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {s.address}</li>}
              {s.contact_email && <li className="flex gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {s.contact_email}</li>}
              {s.contact_phone && <li className="flex gap-2"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {s.contact_phone}</li>}
              {s.office_hours && <li className="text-navy-100/70">{s.office_hours}</li>}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-navy-100/60">
          © {new Date().getFullYear()} {name}. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
