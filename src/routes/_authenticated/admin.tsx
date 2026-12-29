import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Command, LogOut, Menu, Moon, Sun, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useTheme } from "@/hooks/use-theme";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { AdminPageSkeleton } from "@/components/admin/admin-page-skeleton";
import { AdminCommand } from "@/components/admin/admin-command";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin Panel | CVAI" },
      { name: "robots", content: "noindex" },
    ],
  }),
  // Runs on every admin navigation. Keep it cheap: the parent
  // _authenticated route already validated the user with getUser(),
  // so read the session locally here (no network) and cache the
  // has_role result for a few minutes instead of paying two extra
  // sequential Supabase round trips per click. RLS and the
  // server-side assertAdmin checks still enforce real access.
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) throw redirect({ to: "/auth" });
    const cached = adminRoleCache;
    if (cached && cached.userId === user.id && Date.now() - cached.at < ADMIN_ROLE_CACHE_MS) {
      return;
    }
    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: user.id,
      _role: "admin",
    });
    if (!isAdmin) throw redirect({ to: "/panel" });
    adminRoleCache = { userId: user.id, at: Date.now() };
  },
  pendingComponent: AdminPending,
  pendingMs: 150,
  component: AdminLayout,
});

const ADMIN_ROLE_CACHE_MS = 5 * 60 * 1000;
let adminRoleCache: { userId: string; at: number } | null = null;

/** First entry into /admin, before the layout itself has mounted. */
function AdminPending() {
  return (
    <div className="min-h-screen bg-background p-6 text-foreground">
      <div className="mx-auto max-w-6xl">
        <AdminPageSkeleton />
      </div>
    </div>
  );
}

function AdminLayout() {
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isNavigating = useRouterState({ select: (s) => s.isLoading });
  const [showSkeleton, setShowSkeleton] = useState(false);

  // Show the skeleton only if navigation takes a moment, so fast
  // page switches don't flash it.
  useEffect(() => {
    if (!isNavigating) {
      setShowSkeleton(false);
      return;
    }
    const t = setTimeout(() => setShowSkeleton(true), 120);
    return () => clearTimeout(t);
  }, [isNavigating]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function handleSignOut() {
    await supabase.auth.signOut();
    toast.success("Signed out");
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      <div className="hidden md:block">
        <AdminSidebar />
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 p-0">
          <AdminSidebar onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <button
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted"
            >
              <Command className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search…</span>
              <kbd className="hidden rounded bg-background px-1.5 text-[10px] font-medium sm:inline">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <Link to="/">
              <Button variant="ghost" size="sm" className="gap-1.5">
                <ExternalLink className="h-4 w-4" />
                <span className="hidden sm:inline">View site</span>
              </Button>
            </Link>
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-6xl">
            {showSkeleton ? <AdminPageSkeleton /> : <Outlet />}
          </div>
        </main>
      </div>

      <AdminCommand open={cmdOpen} onOpenChange={setCmdOpen} />
    </div>
  );
}