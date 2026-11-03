import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, Compass, X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAppStore } from "../../store/useAppStore";

type GuideId = "chat" | "syllabus" | "dashboard" | "graph-details";
type GuideStatus = "completed" | "skipped";

interface GuideStep {
  title: string;
  description: string;
  target: string;
}

interface GuideDefinition {
  id: GuideId;
  label: string;
  steps: GuideStep[];
}

interface TargetBounds {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

interface ActiveGuide {
  id: GuideId;
  locationKey: string;
}

interface MeasuredTarget {
  step: GuideStep;
  bounds: TargetBounds | null;
}

const STORAGE_KEY = "unfold:guide-status:v1";
const GUIDES: Record<GuideId, GuideDefinition> = {
  chat: {
    id: "chat",
    label: "AI Chat",
    steps: [
      {
        title: "AI Chat",
        description: "Ask questions about the repository you imported. Answers are generated from its analysis and selected source context.",
        target: "chat-panel",
      },
      {
        title: "Ask a question",
        description: "Type a question about files, dependencies, or architecture here, then press Enter or Send.",
        target: "chat-input",
      },
      {
        title: "Repository context",
        description: "Unfold retrieves relevant analyzed files and snippets for your question. Secret-like values are redacted before AI context is sent.",
        target: "chat-context",
      },
      {
        title: "Read the response",
        description: "Responses can explain repository structure and cite file paths. They describe static analysis, not proven runtime behavior.",
        target: "chat-messages",
      },
      {
        title: "Explore further",
        description: "Ask a follow-up question to investigate another part of the repository. Earlier messages are included as conversation context.",
        target: "chat-input",
      },
    ],
  },
  syllabus: {
    id: "syllabus",
    label: "Syllabus",
    steps: [
      {
        title: "Repository learning roadmap",
        description: "This syllabus organizes analyzed repository files into a suggested order for exploring the codebase.",
        target: "syllabus-intro",
      },
      {
        title: "Learning modules",
        description: "Each section is derived from actual analyzed paths, symbols, and imports, and lists files related to that topic.",
        target: "syllabus-modules",
      },
      {
        title: "Track your progress",
        description: "Use the progress bar and completion controls to keep track of the sections you have marked complete.",
        target: "syllabus-progress",
      },
      {
        title: "Explore a file",
        description: "Select a file link in a section to open that file in the code explorer.",
        target: "syllabus-file",
      },
    ],
  },
  dashboard: {
    id: "dashboard",
    label: "Repository Dashboard",
    steps: [
      {
        title: "Repository overview",
        description: "This dashboard summarizes the repository that has already been analyzed; it is separate from the upload and landing page.",
        target: "dashboard-intro",
      },
      {
        title: "Repository statistics",
        description: "These cards show the file count, analyzed files, detected internal dependencies, and languages found.",
        target: "dashboard-stats",
      },
      {
        title: "Architecture insights",
        description: "Explore the architecture summary, detected technologies, and the repository's language breakdown.",
        target: "dashboard-insights",
      },
      {
        title: "Move around Unfold",
        description: "Use the header tabs to open the Dashboard, Syllabus, or Graph. Chat is available from the same header.",
        target: "app-navigation",
      },
    ],
  },
  "graph-details": {
    id: "graph-details",
    label: "Graph Component Details",
    steps: [
      {
        title: "Selected file",
        description: "The panel header identifies the selected node by its file name and repository-relative path.",
        target: "details-file",
      },
      {
        title: "File statistics",
        description: "Review the file type, lines of code, detected imports, and graph rank.",
        target: "details-stats",
      },
      {
        title: "Imports and relationships",
        description: "These lists show detected internal imports, dependents, and external dependencies. They are static relationships.",
        target: "details-imports",
      },
      {
        title: "Detected exports",
        description: "The analyzer lists functions, classes, and other exports when it can identify them.",
        target: "details-exports",
      },
      {
        title: "AI summary",
        description: "Generate an optional Gemma explanation for this file. It uses selected repository context and requires configured AI access.",
        target: "details-summary",
      },
      {
        title: "Open the source",
        description: "Open the read-only code viewer to inspect the actual source for this file.",
        target: "details-code-viewer",
      },
    ],
  },
};

function readStatuses(): Partial<Record<GuideId, GuideStatus>> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        ([id, status]) =>
          id in GUIDES && (status === "completed" || status === "skipped"),
      ),
    ) as Partial<Record<GuideId, GuideStatus>>;
  } catch {
    return {};
  }
}

export function GuideButton() {
  const { pathname, key: locationKey } = useLocation();
  const chatOpen = useAppStore((state) => state.chatOpen);
  const selectedFileId = useAppStore((state) => state.selectedFileId);
  const selectedFile = useAppStore((state) => state.selectedFile);
  const [menuLocationKey, setMenuLocationKey] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<ActiveGuide | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [statuses, setStatuses] = useState(readStatuses);
  const [notice, setNotice] = useState("");
  const [measuredTarget, setMeasuredTarget] = useState<MeasuredTarget | null>(null);
  const menuOpen = menuLocationKey === locationKey;

  const availableGuides = useMemo(() => {
    const guides: GuideDefinition[] = [];
    if (chatOpen) guides.push(GUIDES.chat);
    if (pathname.endsWith("/syllabus")) guides.push(GUIDES.syllabus);
    if (pathname.endsWith("/dashboard")) guides.push(GUIDES.dashboard);
    if (
      pathname.endsWith("/graph") &&
      selectedFileId &&
      selectedFile?.id === selectedFileId
    ) {
      guides.push(GUIDES["graph-details"]);
    }
    return guides;
  }, [chatOpen, pathname, selectedFile?.id, selectedFileId]);

  const activeGuide =
    activeRun?.locationKey === locationKey ? GUIDES[activeRun.id] : null;
  const step = activeGuide?.steps[stepIndex] ?? null;
  const targetBounds =
    step && measuredTarget?.step === step ? measuredTarget.bounds : null;

  const finishGuide = useCallback((status: GuideStatus) => {
    if (activeGuide) {
      const updated = { ...statuses, [activeGuide.id]: status };
      setStatuses(updated);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        setNotice("Guide progress could not be saved in this browser.");
      }
    }
    setActiveRun(null);
    setMeasuredTarget(null);
  }, [activeGuide, statuses]);

  function startGuide(id: GuideId) {
    setNotice("");
    setMenuLocationKey(null);
    setStepIndex(0);
    setMeasuredTarget(null);
    setActiveRun({ id, locationKey });
  }

  function openGuideMenu() {
    setNotice("");
    if (availableGuides.length === 0) {
      setMenuLocationKey(null);
      setNotice("No guide available for this section yet.");
      return;
    }
    if (availableGuides.length === 1) {
      startGuide(availableGuides[0].id);
      return;
    }
    setMenuLocationKey((current) => current === locationKey ? null : locationKey);
  }

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!step) return;
    let observer: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;
    let target: Element | null = null;

    const updateBounds = () => {
      if (!target) return;
      const rect = target.getBoundingClientRect();
      setMeasuredTarget({
        step,
        bounds: {
          top: rect.top,
          left: rect.left,
          right: rect.right,
          bottom: rect.bottom,
        },
      });
    };

    const connectTarget = () => {
      const candidate = document.querySelector(`[data-guide-target="${step.target}"]`);
      if (!candidate) {
        return false;
      }
      target = candidate;
      target.classList.add("unfold-guide-highlight");
      target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      updateBounds();
      observer = new ResizeObserver(updateBounds);
      observer.observe(target);
      window.addEventListener("resize", updateBounds);
      document.addEventListener("scroll", updateBounds, true);
      return true;
    };

    if (!connectTarget()) {
      mutationObserver = new MutationObserver(() => {
        if (connectTarget()) mutationObserver?.disconnect();
      });
      mutationObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["class", "data-guide-target", "style"],
        childList: true,
        subtree: true,
      });
    }

    return () => {
      mutationObserver?.disconnect();
      target?.classList.remove("unfold-guide-highlight");
      observer?.disconnect();
      window.removeEventListener("resize", updateBounds);
      document.removeEventListener("scroll", updateBounds, true);
    };
  }, [step]);

  useEffect(() => {
    if (!activeGuide) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (isEditing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        finishGuide("skipped");
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (stepIndex === activeGuide.steps.length - 1) finishGuide("completed");
        else setStepIndex((current) => current + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setStepIndex((current) => Math.max(0, current - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeGuide, finishGuide, stepIndex]);

  const popupStyle = getPopupStyle(targetBounds);

  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup={availableGuides.length > 1 ? "menu" : undefined}
        aria-expanded={menuOpen}
        onClick={openGuideMenu}
        className="flex items-center gap-1.5 rounded-md border border-[#A78BFA66] bg-[#A78BFA]/10 px-2 py-1.5 text-[11px] font-medium text-[#C4B5FD] transition hover:border-[#A78BFA] hover:bg-[#A78BFA]/20 active:scale-[0.98] sm:px-2.5 sm:text-[12px]"
      >
        <Compass size={14} />
        Guide
      </button>
      {menuOpen ? (
        <div
          role="menu"
          aria-label="Choose a guide"
          className="absolute right-0 top-full z-[120] mt-2 w-56 overflow-hidden rounded-lg border border-[#393047] bg-[#14151B] p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.55)]"
        >
          <p className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-[#666978]">Choose a guide</p>
          {availableGuides.map((guide) => (
            <button
              key={guide.id}
              type="button"
              role="menuitem"
              onClick={() => startGuide(guide.id)}
              className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-[12px] text-[#E8E9F0] hover:bg-[#A78BFA]/10 hover:text-[#C4B5FD]"
            >
              <span>{guide.label}</span>
              {statuses[guide.id] ? (
                <span className="flex items-center gap-1 text-[10px] text-[#9294A3]">
                  <Check size={11} /> {statuses[guide.id]}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="absolute right-0 top-full z-[120] mt-2 w-64 rounded-lg border border-[#393047] bg-[#14151B] px-3 py-2 text-[11px] text-[#C9CBD6] shadow-lg">
          {notice}
        </div>
      ) : null}
      {activeGuide && step
        ? createPortal(
            <div className="fixed inset-0 z-[100]">
              {targetBounds ? (
                <>
                  <div className="guide-shade" style={{ top: 0, left: 0, right: 0, height: Math.max(0, targetBounds.top - 8) }} />
                  <div className="guide-shade" style={{ top: Math.max(0, targetBounds.top - 8), left: 0, width: Math.max(0, targetBounds.left - 8), height: targetBounds.bottom - targetBounds.top + 16 }} />
                  <div className="guide-shade" style={{ top: Math.max(0, targetBounds.top - 8), left: targetBounds.right + 8, right: 0, height: targetBounds.bottom - targetBounds.top + 16 }} />
                  <div className="guide-shade" style={{ top: targetBounds.bottom + 8, left: 0, right: 0, bottom: 0 }} />
                  <div
                    className="fixed z-[101] cursor-default"
                    aria-hidden="true"
                    style={{
                      top: Math.max(0, targetBounds.top - 6),
                      left: Math.max(0, targetBounds.left - 6),
                      width: Math.min(window.innerWidth, targetBounds.right + 6) - Math.max(0, targetBounds.left - 6),
                      height: Math.min(window.innerHeight, targetBounds.bottom + 6) - Math.max(0, targetBounds.top - 6),
                    }}
                  />
                </>
              ) : (
                <div className="guide-shade inset-0" />
              )}
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="guide-step-title"
                className="guide-card fixed z-[110] flex max-h-[min(70vh,560px)] w-[min(420px,calc(100vw-32px))] flex-col overflow-y-auto rounded-2xl border border-[#A78BFA55] bg-[#14151B] p-4 shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:p-5"
                style={popupStyle}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A78BFA]">
                      Step {stepIndex + 1} of {activeGuide.steps.length} · {activeGuide.label}
                    </p>
                    <h2 id="guide-step-title" className="mt-2 text-base font-semibold text-[#E8E9F0]">
                      {step.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Close tour"
                    onClick={() => finishGuide("skipped")}
                    className="rounded-md p-1 text-[#9294A3] transition hover:bg-[#20212B] hover:text-white"
                  >
                    <X size={16} />
                  </button>
                </div>
                <p className="mt-2 text-[12px] leading-5 text-[#B6B8C5]">{step.description}</p>
                {!targetBounds ? (
                  <p role="status" className="mt-3 rounded-lg border border-[#FBBF2440] bg-[#FBBF2410] px-3 py-2 text-[11px] leading-4 text-[#FBBF24]">
                    This item is not available in the current view. Continue to the next step or close the guide.
                  </p>
                ) : null}
                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5" aria-label={`Step ${stepIndex + 1} of ${activeGuide.steps.length}`}>
                    {activeGuide.steps.map((item, index) => (
                      <span
                        key={item.title}
                        className={`h-1.5 rounded-full transition-all ${index === stepIndex ? "w-5 bg-[#A78BFA]" : "w-1.5 bg-[#4B4C59]"}`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => finishGuide("skipped")}
                      className="rounded-md px-2 py-1.5 text-[11px] text-[#9294A3] hover:text-white"
                    >
                      Skip tour
                    </button>
                    <button
                      type="button"
                      disabled={stepIndex === 0}
                      onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
                      className="flex items-center gap-1 rounded-md border border-[#393A47] px-2 py-1.5 text-[11px] text-[#C9CBD6] hover:border-[#A78BFA66] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowLeft size={12} /> Back
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (stepIndex === activeGuide.steps.length - 1) finishGuide("completed");
                        else setStepIndex((current) => current + 1);
                      }}
                      className="flex items-center gap-1 rounded-md bg-[#A78BFA] px-3 py-1.5 text-[11px] font-medium text-[#090A0D] transition hover:bg-[#B9A4FC]"
                    >
                      {stepIndex === activeGuide.steps.length - 1 ? "Finish" : "Next"}
                      {stepIndex === activeGuide.steps.length - 1 ? <Check size={12} /> : <ArrowRight size={12} />}
                    </button>
                  </div>
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function getPopupStyle(bounds: TargetBounds | null): CSSProperties {
  if (window.innerWidth < 760 || !bounds) {
    if (!bounds) return { left: 16, right: 16, bottom: 16 };
    if (bounds.top > window.innerHeight * 0.55) {
      return { left: 16, right: 16, bottom: window.innerHeight - bounds.top + 16 };
    }
    return {
      left: 16,
      right: 16,
      top: Math.min(bounds.bottom + 16, window.innerHeight * 0.3),
    };
  }
  const width = Math.min(420, window.innerWidth - 32);
  const gap = 18;
  let left = bounds.right + gap;
  if (left + width > window.innerWidth - 16) left = bounds.left - width - gap;
  if (left < 16 || left + width > window.innerWidth - 16) left = (window.innerWidth - width) / 2;
  const top = Math.max(16, Math.min(bounds.top, window.innerHeight - 360));
  return { left, top };
}
