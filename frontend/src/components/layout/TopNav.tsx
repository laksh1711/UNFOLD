import { ArrowLeft, BookOpen, GitBranch, LayoutDashboard, MessageSquare, Network, Waypoints } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAppStore } from "../../store/useAppStore";
import { GuideButton } from "../guide/GuideSystem";

export function TopNav({ repoId }: { repoId: string }) {
  const repo = useAppStore((s) => s.repo);
  const currentRepo = repo?.id === repoId ? repo : null;
  const setChatOpen = useAppStore((s) => s.setChatOpen);
  const navigate = useNavigate();

  const tab = (to: string, label: string, Icon: typeof Network) => (
    <NavLink
      to={to}
      aria-label={label}
      title={label}
      className={({ isActive }) =>
        `flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] sm:px-3 sm:text-[13px] ${isActive ? "bg-[#191A22] text-white" : "text-[#9294A3] hover:text-white"}`
      }
    >
      <Icon size={14} />
      <span className="hidden sm:inline">{label}</span>
    </NavLink>
  );

  return (
    <header data-guide-target="app-navigation" className="flex h-14 items-center justify-between border-b border-[#292A35] bg-[#101116] px-3">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={() => navigate("/")}
          className="rounded-md border border-[#292A35] p-1.5 text-[#9294A3] hover:text-white"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="flex items-center gap-2">
          <Waypoints size={16} className="text-[#A78BFA]" />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium">            {currentRepo?.name || "Repository"}</div>
            <div className="truncate font-mono text-[10px] text-[#666978]">
              {currentRepo?.owner || "local"}/{currentRepo?.name || "—"}
            </div>
          </div>
        </div>
      </div>
      <nav className="flex items-center gap-0.5 sm:gap-1">
        {tab(`/r/${repoId}/dashboard`, "Dashboard", LayoutDashboard)}
        {tab(`/r/${repoId}/syllabus`, "Syllabus", BookOpen)}
        {tab(`/r/${repoId}/graph`, "Graph", Network)}
      </nav>
      <div className="flex items-center gap-2">
        <NavLink
          to="/repositories"
          aria-label="Repositories"
          title="Repositories"
          className="flex items-center gap-1 rounded-md px-2 py-1.5 text-[13px] text-[#9294A3] hover:text-white"
        >
          <GitBranch size={14} />
          <span className="hidden sm:inline">Repositories</span>
        </NavLink>
        <button
          aria-label="Open Unfold AI chat"
          title="Chat"
          onClick={() => setChatOpen(true)}
          className="flex items-center gap-1 rounded-md bg-[#A78BFA]/15 px-2 py-1.5 text-[13px] text-[#A78BFA]"
        >
          <MessageSquare size={14} />
          <span className="hidden sm:inline">Chat</span>
        </button>
        <GuideButton />
      </div>
    </header>
  );
}
