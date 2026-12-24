import { PATHS } from "@/lib/routes";
import {
  ActivityIcon,
  BellIcon,
  BadgeCheckIcon,
  FolderKanbanIcon,
  LayoutDashboardIcon,
  LineChartIcon,
  SettingsIcon,
  ShieldAlertIcon,
  type LucideIcon,
} from "lucide-react";

export type AppNavHref =
  | (typeof PATHS)["dashboard"]
  | (typeof PATHS)["projects"]
  | (typeof PATHS)["findings"]
  | (typeof PATHS)["approvals"]
  | (typeof PATHS)["activity"]
  | (typeof PATHS)["notifications"]
  | (typeof PATHS)["reports"]
  | (typeof PATHS)["settings"];

export type AppNavItem = {
  href: AppNavHref;
  label: string;
  icon: LucideIcon;
};

export type AppNavGroup = {
  id: string;
  label: string;
  items: AppNavItem[];
};

export const APP_NAV_GROUPS: AppNavGroup[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { href: PATHS.dashboard, label: "Overview", icon: LayoutDashboardIcon },
      { href: PATHS.projects, label: "Projects", icon: FolderKanbanIcon },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    items: [
      { href: PATHS.findings, label: "Findings", icon: ShieldAlertIcon },
      { href: PATHS.approvals, label: "Approvals", icon: BadgeCheckIcon },
      { href: PATHS.activity, label: "Activity", icon: ActivityIcon },
      { href: PATHS.notifications, label: "Notifications", icon: BellIcon },
      { href: PATHS.reports, label: "Reports", icon: LineChartIcon },
    ],
  },
  {
    id: "management",
    label: "Management",
    items: [{ href: PATHS.settings, label: "Settings", icon: SettingsIcon }],
  },
];

export const APP_NAV_ITEMS: AppNavItem[] = APP_NAV_GROUPS.flatMap((group) => group.items);

export function isNavActive(pathname: string, href: AppNavHref): boolean {
  if (href === PATHS.dashboard) {
    return pathname === PATHS.dashboard;
  }
  if (href === PATHS.projects) {
    return pathname === PATHS.projects || pathname.startsWith(`${PATHS.projects}/`);
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
