import { useEffect, useState } from "react";
import { Eye, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  exitImpersonation,
  getImpersonation,
  type ImpersonationFlag,
} from "@/lib/impersonation";

// Fixed banner shown on every authenticated page while an admin is
// viewing a user's account in support mode. Auto-exits at the
// 30-minute mark. Renders nothing for normal users.
export function ImpersonationBanner() {
  const [flag, setFlag] = useState<ImpersonationFlag | null>(null);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const current = getImpersonation();
    setFlag(current);
    if (!current) return;
    const msLeft = current.expiresAt - Date.now();
    const timer = window.setTimeout(
      () => {
        exitImpersonation();
      },
      Math.max(0, msLeft),
    );
    return () => window.clearTimeout(timer);
  }, []);

  if (!flag) return null;

  return (
    <div className="fixed inset-x-0 top-0 z-[100] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-500 px-4 py-2 text-sm font-medium text-amber-950 shadow">
      <span className="inline-flex items-center gap-1.5">
        <Eye className="h-4 w-4" />
        Estás viendo la cuenta de {flag.targetEmail} (modo soporte)
      </span>
      <Button
        size="sm"
        variant="outline"
        className="h-7 border-amber-950/40 bg-transparent text-amber-950 hover:bg-amber-950/10"
        disabled={exiting}
        onClick={async () => {
          setExiting(true);
          await exitImpersonation();
        }}
      >
        <LogOut className="mr-1 h-3.5 w-3.5" />
        Salir
      </Button>
    </div>
  );
}
