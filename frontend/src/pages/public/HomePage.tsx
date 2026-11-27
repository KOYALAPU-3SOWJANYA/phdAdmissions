import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  FileUp,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/common";
import { useOverview } from "@/hooks/queries";
import { errorMessage } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/utils";

const PROCEDURE = [
  { icon: UserPlus, title: "Register", text: "Create an account with your email and mobile number, then verify the email with the OTP." },
  { icon: ClipboardCheck, title: "Fill the application", text: "Complete the nine step form. Save it as a draft and come back any time before the deadline." },
  { icon: FileUp, title: "Upload documents", text: "Upload certificates, ID proof, photo and research proposal as PDF, JPG or PNG files." },
  { icon: CreditCard, title: "Pay the fee", text: "Pay the application fee online and download your receipt instantly." },
  { icon: BadgeCheck, title: "Verification & exam", text: "The admission office verifies documents, eligibility and entrance exam scores." },
  { icon: Users, title: "Proposal & interview", text: "Faculty evaluate your research proposal and you attend an interview with the panel." },
  { icon: GraduationCap, title: "Decision & enrollment", text: "Download the admission letter, pay the admission fee and receive your enrollment number." },
];

const FAQS = [
  {
    q: "Can I save my application and finish it later?",
    a: "Yes. Every step is saved as a draft when you click Save or Next. You can log in again and continue until the last date.",
  },
  {
    q: "Which file formats can I upload?",
    a: "PDF, JPG and PNG files up to 5 MB each. Your photograph and signature must be images (JPG or PNG).",
  },
  {
    q: "Can I edit my application after final submission?",
    a: "No. A submitted application is locked. If the admission office finds a problem, they can unlock it for correction and you will be notified.",
  },
  {
    q: "I hold NET JRF. Do I need to take the entrance test?",
    a: "Candidates with a valid NET JRF can claim an exemption in the Entrance Exam step. The exemption is verified by the admission office.",
  },
  {
    q: "How do I know the status of my application?",
    a: "Your dashboard shows a progress tracker from registration to enrollment, and you receive email and portal notifications at every stage.",
  },
  {
    q: "What if my payment fails or money is deducted twice?",
    a: "Payments are confirmed only after the gateway verifies them. If an amount was deducted but not reflected, raise a ticket in the Helpdesk with the transaction ID.",
  },
];

export default function HomePage() {
  const { data, isLoading, error, refetch } = useOverview();
  if (isLoading) return <LoadingState />;
  if (error || !data) return <div className="container py-10"><ErrorState message={errorMessage(error)} onRetry={() => refetch()} /></div>;

  const { cycle, is_open, announcements, departments, programs, settings } = data;
  const fees = programs.length ? programs[0] : null;

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-navy text-white">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "28px 28px" }} />
        <div className="container relative grid gap-10 py-16 md:grid-cols-5 md:py-20">
          <div className="md:col-span-3">
            <p className="section-eyebrow text-gold">{settings.university_name}</p>
            <h1 className="mt-3 font-serif text-4xl font-semibold leading-tight md:text-5xl">
              PhD Admissions {cycle?.academic_year?.replace("-", "–") ?? ""}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-navy-100">
              {cycle?.description ?? "Apply online for doctoral programmes across all departments."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg" variant="gold" asChild>
                <Link to="/register">
                  Register Now <ArrowRight />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10" asChild>
                <Link to="/login">Applicant Login</Link>
              </Button>
            </div>
            {cycle && (
              <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
                <Badge variant={is_open ? "success" : "danger"} className="px-3 py-1 text-xs">
                  {is_open ? "Applications open" : "Applications closed"}
                </Badge>
                <span className="text-navy-100">Last date to apply: <b className="text-white">{formatDate(cycle.end_date)}</b></span>
              </div>
            )}
          </div>
          <Card className="border-white/10 bg-white/5 text-white shadow-none backdrop-blur md:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-white"><BellRing className="h-4 w-4 text-gold" /> Admission notifications</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {announcements.length === 0 && <p className="text-sm text-navy-100">No notifications yet.</p>}
              {announcements.slice(0, 4).map((a) => (
                <div key={a.id} className="border-b border-white/10 pb-3 last:border-0 last:pb-0">
                  <p className="text-xs text-gold-100">{formatDate(a.publish_date)}</p>
                  <p className="text-sm font-medium">{a.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-navy-100/80">{a.body}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Quick facts */}
      <section className="border-b bg-white">
        <div className="container grid grid-cols-2 gap-4 py-6 md:grid-cols-4">
          {[
            { label: "Departments", value: departments.length },
            { label: "PhD programmes", value: programs.length },
            { label: "Total seats", value: programs.reduce((s, p) => s + p.total_seats, 0) },
            { label: "Application fee", value: fees ? `${formatMoney(fees.application_fee)} / ${formatMoney(fees.reserved_application_fee)}` : "-" },
          ].map((f) => (
            <div key={f.label} className="text-center">
              <p className="text-2xl font-semibold text-navy">{f.value}</p>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{f.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Programmes */}
      <section id="programmes" className="container scroll-mt-20 py-14">
        <p className="section-eyebrow">Departments & research areas</p>
        <h2 className="mt-2 font-serif text-3xl font-semibold text-navy">Available PhD programmes</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((d) => {
            const deptPrograms = programs.filter((p) => p.department_id === d.id);
            return (
              <Card key={d.id} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-gold-700" />
                    <CardTitle>{d.name}</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {d.research_areas.map((r) => (
                      <Badge key={r} variant="muted">{r}</Badge>
                    ))}
                  </div>
                  <div className="mt-auto space-y-1.5 border-t pt-3 text-sm">
                    {deptPrograms.length === 0 && <p className="text-muted-foreground">No programmes in the current cycle.</p>}
                    {deptPrograms.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2">
                        <span>{p.mode === "full_time" ? "Full time" : "Part time"}</span>
                        <span className="text-muted-foreground">{p.total_seats} seats</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Eligibility */}
      <section id="eligibility" className="scroll-mt-20 bg-white py-14">
        <div className="container grid gap-10 md:grid-cols-2">
          <div>
            <p className="section-eyebrow">Who can apply</p>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-navy">Eligibility criteria</h2>
            <ul className="mt-6 space-y-3">
              {(cycle?.eligibility_criteria ?? "Eligibility criteria will be announced soon.")
                .split("\n")
                .filter(Boolean)
                .map((line) => (
                  <li key={line} className="flex gap-3 text-sm leading-relaxed">
                    <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" />
                    {line}
                  </li>
                ))}
            </ul>
          </div>
          <Card className="bg-navy-50/50">
            <CardHeader>
              <CardTitle>Fee structure</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {fees ? (
                <>
                  <div className="flex justify-between border-b pb-2"><span>Application fee (General)</span><b>{formatMoney(fees.application_fee)}</b></div>
                  <div className="flex justify-between border-b pb-2"><span>Application fee (SC / ST / OBC / EWS)</span><b>{formatMoney(fees.reserved_application_fee)}</b></div>
                  <div className="flex justify-between"><span>Admission fee (after selection)</span><b>from {formatMoney(Math.min(...programs.map((p) => Number(p.admission_fee))))}</b></div>
                  <p className="pt-2 text-xs text-muted-foreground">Fees are configured per programme by the university and shown before payment.</p>
                </>
              ) : (
                <p className="text-muted-foreground">Fees will be published with the admission notification.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Procedure */}
      <section id="procedure" className="container scroll-mt-20 py-14">
        <p className="section-eyebrow">Step by step</p>
        <h2 className="mt-2 font-serif text-3xl font-semibold text-navy">Admission procedure</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PROCEDURE.map((p, i) => (
            <li key={p.title} className="rounded-lg border bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-sm font-semibold text-gold">{i + 1}</span>
                <p.icon className="h-5 w-5 text-navy" />
              </div>
              <p className="mt-3 font-semibold text-navy">{p.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{p.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Dates */}
      <section id="dates" className="scroll-mt-20 bg-white py-14">
        <div className="container">
          <p className="section-eyebrow">Calendar</p>
          <h2 className="mt-2 font-serif text-3xl font-semibold text-navy">Important dates</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(cycle?.important_dates ?? []).map((d) => (
              <div key={d.label} className="flex items-center gap-4 rounded-lg border p-4">
                <div className="flex h-12 w-12 flex-col items-center justify-center rounded-md bg-gold-50 text-gold-700">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-medium">{d.label}</p>
                  <p className="text-sm text-muted-foreground">{formatDate(d.date)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="container scroll-mt-20 py-14">
        <p className="section-eyebrow">Help</p>
        <h2 className="mt-2 font-serif text-3xl font-semibold text-navy">Frequently asked questions</h2>
        <div className="mt-8 divide-y rounded-lg border bg-white">
          {FAQS.map((f) => (
            <details key={f.q} className="group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-navy">
                {f.q}
                <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="scroll-mt-20 bg-gold-50 py-14">
        <div className="container grid items-center gap-8 md:grid-cols-2">
          <div>
            <p className="section-eyebrow">Get in touch</p>
            <h2 className="mt-2 font-serif text-3xl font-semibold text-navy">Contact the admissions office</h2>
            <p className="mt-3 text-sm text-muted-foreground">{settings.office_hours}</p>
          </div>
          <div className="space-y-3 text-sm">
            <p className="flex gap-3"><MapPin className="h-5 w-5 shrink-0 text-navy" /> {settings.address}</p>
            <p className="flex gap-3"><Mail className="h-5 w-5 shrink-0 text-navy" /> {settings.contact_email}</p>
            <p className="flex gap-3"><Phone className="h-5 w-5 shrink-0 text-navy" /> {settings.contact_phone}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
