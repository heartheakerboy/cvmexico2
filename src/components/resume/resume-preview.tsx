import { useEffect, useRef, useState } from "react";
import type { Design, Layout, ResumeDoc } from "@/lib/resume/types";
import { ResumePaper } from "./resume-paper";

const PAPER_PX_WIDTH = { a4: 794, letter: 816 }; // ~96dpi

type Props = {
  templateId: string;
  doc: ResumeDoc;
  design: Design;
  layout: Layout;
  paperRef?: React.Ref<HTMLDivElement>;
};

// Auto-fits the physical page to the available width using a CSS transform.
export function ResumePreview({ templateId, doc, design, layout, paperRef }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [innerH, setInnerH] = useState(0);
  const baseWidth = PAPER_PX_WIDTH[design.paper];

  // Fit the page to the available width AND to the viewport height, so the
  // whole A4 page is visible without scrolling the page itself. The old
  // width-only fit left the paper's bottom edge below the fold while the
  // sticky preview column stayed pinned (cv.$id.tsx).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const widthScale = el.clientWidth / baseWidth;
      const heightScale = innerH > 0 ? Math.max(0.2, (window.innerHeight - 170) / innerH) : 1;
      setScale(Math.min(1, widthScale, heightScale));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [baseWidth, innerH]);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const update = () => setInnerH(el.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  });

  return (
    <div ref={wrapRef} style={{ width: "100%" }}>
      <div style={{ height: innerH * scale }}>
        <div
          ref={innerRef}
          style={{
            width: baseWidth,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          <div style={{ boxShadow: "0 10px 40px -12px rgba(0,0,0,0.25)", borderRadius: 4, overflow: "hidden" }}>
            <ResumePaper ref={paperRef} templateId={templateId} doc={doc} design={design} layout={layout} />
          </div>
        </div>
      </div>
    </div>
  );
}