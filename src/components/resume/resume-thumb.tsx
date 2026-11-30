import { useEffect, useRef, useState } from "react";
import { ResumePaper } from "./resume-paper";
import { getSampleDoc } from "@/lib/resume/sample";
import { defaultLayout, makeDefaultDesign } from "@/lib/resume/types";

// Live miniature of a template using sample data, scaled to fill its card.
export function ResumeThumb({ templateId, accent }: { templateId: string; accent: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.2);
  const [isInView, setIsInView] = useState(false);
  const baseWidth = 794;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    
    const update = () => setScale(el.clientWidth / baseWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);

    // Setup intersection observer to lazy-render template content
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" } // start loading 200px before coming into view
    );
    io.observe(el);

    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const design = makeDefaultDesign(accent);
  return (
    <div ref={boxRef} style={{ width: "100%", height: "100%", minHeight: "150px", overflow: "hidden", background: "#fff" }}>
      {isInView ? (
        <div style={{ width: baseWidth, transform: `scale(${scale})`, transformOrigin: "top left", pointerEvents: "none" }}>
          <ResumePaper templateId={templateId} doc={getSampleDoc(templateId)} design={design} layout={defaultLayout} />
        </div>
      ) : (
        <div className="h-full w-full animate-pulse bg-muted p-4">
  <div className="h-5 w-2/3 rounded bg-muted-foreground/30" />
  <div className="mt-3 h-3 w-full rounded bg-muted-foreground/20" />
  <div className="mt-2 h-3 w-11/12 rounded bg-muted-foreground/20" />
  <div className="mt-2 h-3 w-9/12 rounded bg-muted-foreground/20" />
        </div>
      )}
    </div>
  );
}