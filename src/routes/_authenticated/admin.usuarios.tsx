import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search, Crown, Gift, ShieldCheck, MoreHorizontal, Loader2, Users, Eye } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/_authenticated/admin/usuarios")({
  component: UsersPage,
});

type UserRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  plan: string;
  pro_until: string | null;
  created_at: string;
  isAdmin: boolean;
};

const PAGE_SIZE = 10;

function UsersPage() {
  const [rows, setRows] = useState<UserRow[] | null>(null);
  const [query, setQuery] = useState("");
  const [planFilter, setPlanFilter] = useState<"all" | "free" | "pro">("all");
  const [page, setPage] = useState(0);
  const [impersonateTarget, setImpersonateTarget] = useState<UserRow | null>(null);
  const [impersonateReason, setImpersonateReason] = useState("");
  const [impersonating, setImpersonating] = useState(false);

  async function load() {
    const [{ data: profileRows, error: profilesError }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email, plan, pro_until, created_at").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    // Fall back if pro_until column does not exist yet (migration not run).
    let profiles = profileRows;
    if (!profiles && profilesError) {
      const { data: fallback } = await supabase
        .from("profiles")
        .select("id, full_name, email, plan, created_at")
        .order("created_at", { ascending: false });
      profiles = (fallback ?? []).map((p) => ({ ...p, pro_until: null }));
    }
    const adminIds = new Set((roles ?? []).filter((r) => r.role === "admin").map((r) => r.user_id));
    setRows(
      (profiles ?? []).map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        plan: p.plan,
        pro_until: p.pro_until ?? null,
        created_at: p.created_at,
        isAdmin: adminIds.has(p.id),
      })),
    );
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    if (!rows) return [];
    return rows.filter((r) => {
      const matchesPlan = planFilter === "all" || r.plan === planFilter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        (r.full_name ?? "").toLowerCase().includes(q) ||
        (r.email ?? "").toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q);
      return matchesPlan && matchesQuery;
    });
  }, [rows, query, planFilter]);

  const pageRows = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  async function setPlan(id: string, plan: "free" | "pro") {
    // Manual grants last 1 month: pro_until is the expiry the daily
    // expire-manual-pro job (and the account page) checks. Paid plans
    // keep pro_until null, so they are never expired by that job.
    const proUntil =
      plan === "pro"
        ? new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString()
        : null;
    const { error } = await supabase
      .from("profiles")
      .update({ plan, pro_until: proUntil })
      .eq("id", id);
    if (error) return toast.error("Could not update plan");
    toast.success(plan === "pro" ? "Premium enabled for 1 month" : "Premium removed");
    load();
  }

  async function setAdmin(id: string, makeAdmin: boolean) {
    if (makeAdmin) {
      const { error } = await supabase.from("user_roles").insert({ user_id: id, role: "admin" });
      if (error) return toast.error("Could not assign admin");
      toast.success("Admin role assigned");
    } else {
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", id)
        .eq("role", "admin");
      if (error) return toast.error("Could not remove admin");
      toast.success("Admin role removed");
    }
    load();
  }

  async function confirmImpersonate() {
    if (!impersonateTarget || impersonating) return;
    setImpersonating(true);
    try {
      const { beginImpersonation } = await import("@/lib/impersonation");
      // On success this hard-navigates to /panel as the target user.
      await beginImpersonation(impersonateTarget.id, impersonateReason || undefined);
    } catch (e) {
      setImpersonating(false);
      toast.error(e instanceof Error ? e.message : "Could not start impersonation");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-xl font-bold">Users</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {rows ? `${rows.length} registered users` : "Loading…"}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search by name, email or ID…"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
          {(["all", "free", "pro"] as const).map((f) => (
            <button
              key={f}
              onClick={() => {
                setPlanFilter(f);
                setPage(0);
              }}
              className={`rounded px-3 py-1 text-xs font-medium capitalize transition-colors ${
                planFilter === f
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {f === "all" ? "All" : f}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
        {!rows ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : pageRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Users className="h-8 w-8 text-muted-foreground/50" />
            <p className="mt-3 text-sm text-muted-foreground">No users found.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="font-medium">{u.full_name || "No name"}</div>
                    <div className="text-xs text-muted-foreground">{u.id.slice(0, 8)}…</div>
                  </TableCell>
                  <TableCell className="max-w-[260px] truncate text-sm" title={u.email ?? ""}>
                    {u.email ?? "—"}
                  </TableCell>
                  <TableCell>
                    {u.plan === "pro" ? (
                      <Badge className="gap-1 bg-primary/15 text-primary hover:bg-primary/15">
                        <Crown className="h-3 w-3" /> Pro
                        {u.pro_until
                          ? ` · until ${new Date(u.pro_until).toLocaleDateString("en-US")}`
                          : ""}
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="gap-1">
                        <Gift className="h-3 w-3" /> Free
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {u.isAdmin ? (
                      <Badge className="gap-1 bg-accent/15 text-accent hover:bg-accent/15">
                        <ShieldCheck className="h-3 w-3" /> Admin
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">User</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(u.created_at).toLocaleDateString("en-US")}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {!u.isAdmin && (
                          <>
                            <DropdownMenuItem
                              onClick={() => {
                                setImpersonateTarget(u);
                                setImpersonateReason("");
                              }}
                            >
                              <Eye className="mr-2 h-4 w-4" /> View as user
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                          </>
                        )}
                        {u.plan === "pro" ? (
                          <DropdownMenuItem onClick={() => setPlan(u.id, "free")}>
                            Remove Premium
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onClick={() => setPlan(u.id, "pro")}>
                            Give Premium (1 month)
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        {u.isAdmin ? (
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => setAdmin(u.id, false)}
                          >
                            Remove admin
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onClick={() => setAdmin(u.id, true)}>
                            Make admin
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {filtered.length > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {page + 1} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog
        open={!!impersonateTarget}
        onOpenChange={(open) => {
          if (!open && !impersonating) setImpersonateTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>View as user</DialogTitle>
            <DialogDescription>
              You will enter the account of{" "}
              <strong>{impersonateTarget?.email ?? "this user"}</strong> in
              support mode for up to 30 minutes. This access is recorded in
              the audit log. Password, payment and account-deletion actions
              are disabled while impersonating.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={impersonateReason}
            onChange={(e) => setImpersonateReason(e.target.value)}
            placeholder="Reason (optional, saved in audit log)"
          />
          <DialogFooter>
            <Button
              variant="outline"
              disabled={impersonating}
              onClick={() => setImpersonateTarget(null)}
            >
              Cancel
            </Button>
            <Button disabled={impersonating} onClick={confirmImpersonate}>
              {impersonating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Eye className="mr-2 h-4 w-4" /> Enter account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
