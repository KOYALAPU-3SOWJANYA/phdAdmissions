import { useState, type ComponentType } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  BookOpenCheck,
  CalendarClock,
  ClipboardList,
  CreditCard,
  FileText,
  FolderUp,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  ListOrdered,
  LogOut,
  Megaphone,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  User as UserIcon,
  UserCog,
  Users,
  X,
  Building2,
  CalendarRange,
  Microscope,
} from "lucide-react";
import { useOverview, useUnreadCount } from "@/hooks/queries";
import { useAuth } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { PageTransition } from "./PageTransition";

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  end?: boolean;
  roles?: string[];
}

const APPLICANT_NAV: NavItem[] = [
  { to: "/applicant", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/applicant/profile", label: "My Profile", icon: UserIcon },
  { to: "/applicant/application?step=1", label: "Personal Information", icon: FileText },
  { to: "/applicant/application?step=3", label: "Academic Details", icon: GraduationCap },
  { to: "/applicant/application?step=4", label: "Research Details", icon: Microscope },
  { to: "/applicant/documents", label: "Document Upload", icon: FolderUp },
  { to: "/applicant/payments", label: "Payment History", icon: CreditCard },
  { to: "/applicant/status", label: "Application Status", icon: ListOrdered },
  { to: "/applicant/interview", label: "Interview Details", icon: CalendarClock },
  { to: "/applicant/notifications", label: "Notifications", icon: Bell },
  { to: "/applicant/helpdesk", label: "Helpdesk", icon: LifeBuoy },
];

const ADMIN_NAV: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/applications", label: "Applications", icon: ClipboardList },
  { to: "/admin/merit-list", label: "Merit List & Results", icon: ListOrdered },
  { to: "/admin/supervisors", label: "Supervisors", icon: UserCog },
  { to: "/admin/reports", label: "Reports", icon: BarChart3 },
  { to: "/admin/helpdesk", label: "Helpdesk", icon: LifeBuoy },
  { to: "/admin/cycles", label: "Admission Cycles", icon: CalendarRange, roles: ["super_admin"] },
  { to: "/admin/departments", label: "Departments", icon: Building2, roles: ["super_admin"] },
  { to: "/admin/programs", label: "PhD Programmes", icon: BookOpenCheck, roles: ["super_admin"] },
  { to: "/admin/announcements", label: "Announcements", icon: Megaphone, roles: ["super_admin"] },
  { to: "/admin/users", label: "Users & Roles", icon: Users, roles: ["super_admin"] },
  { to: "/admin/audit-logs", label: "Audit Logs", icon: ScrollText, roles: ["super_admin"] },
  { to: "/admin/settings", label: "Settings", icon: Settings, roles: ["super_admin"] },
  { to: "/admin/notifications", label: "Notifications", icon: Bell },
];

const FACULTY_NAV: NavItem[] = [
  { to: "/faculty", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/faculty/assignments", label: "Assigned Applicants", icon: ClipboardList },
  { to: "/faculty/profile", label: "My Profile", icon: UserIcon },
  { to: "/faculty/notifications", label: "Notifications", icon: Bell },
];

export function DashboardLayout({ area }: { area: "applicant" | "admin" | "faculty" }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { data: overview } = useOverview();
  const { data: unread } = useUnreadCount(Boolean(user));
  const [open, setOpen] = useState(false);

  const items = (area === "applicant" ? APPLICANT_NAV : area === "admin" ? ADMIN_NAV : FACULTY_NAV).filter(
    (i) => !i.roles || (user && i.roles.includes(user.role)),
  );
  const name = overview?.settings.university_name ?? "University";

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-navy text-navy-100">
      <div className="flex min-h-16 items-center border-b border-white/10 px-4 py-3">
        <Link to="/">
          <Logo name={name} light />
        </Link>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-all duration-200",
                isActive && !item.to.includes("?") ? "bg-white/10 font-medium text-white" : "text-navy-100/80 hover:bg-white/5 hover:text-white",
              )
            }
          >
            <item.icon className="h-4 w-4 shrink-0 text-gold" />
            <span className="flex-1">{item.label}</span>
            {item.label === "Notifications" && unread ? (
              <span className="rounded-full bg-gold px-1.5 text-[10px] font-semibold text-navy">{unread}</span>
            ) : null}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-navy-100/80 hover:bg-white/5 hover:text-white">
          <LogOut className="h-4 w-4 text-gold" /> Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b bg-white px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <span className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
              <ShieldCheck className="h-4 w-4 text-gold-700" /> {ROLE_LABEL[user?.role ?? ""] ?? ""} portal
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link to={`/${area}/notifications`} className="relative rounded-full p-2 hover:bg-muted" aria-label="Notifications">
              <Bell className="h-5 w-5 text-navy" />
              {unread ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </Link>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">{user?.full_name}</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-sm font-semibold text-gold">
              {user?.full_name?.[0]?.toUpperCase() ?? "?"}
            </div>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>
      </div>
    </div>
  );
}
