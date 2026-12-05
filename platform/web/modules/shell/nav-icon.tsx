/*

Author : Rajveer Sharma
Date : 14 Nov 2026
@ Nxtwave

*/

import {
  BookOpen,
  CircleHelp,
  CalendarCheck,
  CalendarPlus,
  ChartColumn,
  FileDown,
  FileUp,
  ClipboardList,
  History,
  House,
  IdCard,
  KeyRound,
  Megaphone,
  MessageCircle,
  NotebookPen,
  ShieldCheck,
  Radar,
  Shuffle,
  Ticket,
  Star,
  Trophy,
  Users,
  type LucideProps,
} from "lucide-react";
import type { NavIcon as NavIconName } from "@/common/lib/nav";

const ICONS = {
  home: House,
  students: Users,
  attendance: CalendarCheck,
  interactions: MessageCircle,
  tests: ClipboardList,
  contests: Trophy,
  curriculum: BookOpen,
  messages: Megaphone,
  staff: IdCard,
  analytics: ChartColumn,
  assignments: Shuffle,
  changelog: History,
  shield: ShieldCheck,
  studentkey: KeyRound,
  topk: Star,
  logany: NotebookPen,
  requests: Ticket,
  doubts: CircleHelp,
  import: FileUp,
  export: FileDown,
  extraclass: CalendarPlus,
  status: Radar,
} satisfies Record<NavIconName, React.ComponentType<LucideProps>>;

export function NavIcon({ name, ...props }: { name: NavIconName } & LucideProps) {
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" strokeWidth={1.8} {...props} />;
}
