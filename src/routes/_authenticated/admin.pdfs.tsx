import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  FileText, Users, CalendarDays, Search, Loader2, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { getPdfReport } from "@/lib/pdf-report.functions";

export const Route = createFileRoute("/_authenticated/admin/pdfs")({
  component: PdfsPage,
});

const num = (n: number) => n.toLocaleString("en-US");
const dt = (s: string | null) =>
  s ? new Date(s).toLocaleString("en-US", { dateStyle: "short", timeStyle: "short" }) : "—";

function Kpi({ icon: Icon, label, value, sub }: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" />
        <span className="text-xs">{label}</span>
      </div>
      <p className="mt-1 font-display text-2xl font-semibold">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

type SortKey = "count" | "recent" | "name";

function PdfsPage() {
  const fetchReport = useServerFn(getPdfReport);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("count");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-pdf-report", from, to, debouncedSearch],
    queryFn: () =>
      fetchReport({
        data: {
          from: from || undefined,
          to: to || undefined,
          search: debouncedSearch || undefined,
        },
      }),
  });

  const perUser = useMemo(() => {
    const rows = [...(data?.perUser ?? [])];
    if (sort === "count") rows.sort((a, b) => b.count - a.count);
    if (sort === "recent") rows.sort((a, b) => b.lastGenerated.localeCompare(a.lastGenerated));
    if (sort === "name") rows.sort((a, b) => a.name.localeCompare(b.name, "en-US"));
    return rows;
  }, [data, sort]);

  const hasFilters = from !== "" || to !== "" || search !== "";
  const clearFilters = () => {
    setFrom("");
    setTo("");
    setSearch("");
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <FileText className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold">Generated PDFs</h1>
          <p className="text-sm text-muted-foreground">Who generated each PDF and how many each user has generated.</p>
        </div>
      </header>

      {isLoading ? (
        <div className="flex items-center justify-center py-24 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : error || !data ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Could not load the data.
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Kpi icon={FileText} label="Total PDFs" value={num(data.totals.total)} sub="In the selected period" />
            <Kpi icon={Users} label="Users who generated" value={num(data.totals.users)} sub="With at least one PDF" />
            <Kpi icon={CalendarDays} label="Generated today" value={num(data.totals.today)} sub="In the selected period" />
          </div>

          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label className="text-xs">Search user, email, CV or template</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="E.g. maria@email.com"
                  className="pl-8"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">From</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">To</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Sort by</Label>
              <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="count">Most PDFs</SelectItem>
                  <SelectItem value="recent">Most recent</SelectItem>
                  <SelectItem value="name">Name (A–Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {hasFilters && (
              <Button variant="outline" onClick={clearFilters}>
                <X className="h-4 w-4" /> Clear
              </Button>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-4 font-display text-base font-semibold">PDFs per user</h2>
            {perUser.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {data.totals.total === 0
                  ? "No PDF has been generated yet."
                  : "No results for these filters."}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead className="text-right">PDFs</TableHead>
                    <TableHead>Last PDF</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {perUser.map((u) => (
                    <TableRow key={u.userId}>
                      <TableCell>
                        <p className="font-medium">{u.name}</p>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.plan.toLowerCase() === "pro" ? "default" : "secondary"}>
                          {u.plan}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold">{num(u.count)}</TableCell>
                      <TableCell>{dt(u.lastGenerated)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-4 font-display text-base font-semibold">Recent generations</h2>
            {data.recent.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No generations in this period.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>CV</TableHead>
                    <TableHead>Template</TableHead>
                    <TableHead>Plan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recent.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap">{dt(r.createdAt)}</TableCell>
                      <TableCell>
                        <p className="font-medium">{r.name}</p>
                        <p className="text-xs text-muted-foreground">{r.email}</p>
                      </TableCell>
                      <TableCell>{r.cvTitle}</TableCell>
                      <TableCell>{r.templateName}</TableCell>
                      <TableCell>
                        <Badge variant={r.plan.toLowerCase() === "pro" ? "default" : "secondary"}>
                          {r.plan}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
