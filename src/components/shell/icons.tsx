import {
  BarChart3,
  BookOpen,
  Bell,
  Bot,
  Building2,
  Clock,
  Coins,
  Cpu,
  CreditCard,
  Receipt,
  History,
  Home,
  LayoutDashboard,
  Briefcase,
  ClipboardList,
  Menu,
  MessagesSquare,
  Palette,
  Settings,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Tag,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";

/** Icons by the name that `nav.ts` entries use. An unknown name falls back to a menu icon. */
const icons: Record<string, LucideIcon> = {
  home: Home,
  building: Building2,
  layout: LayoutDashboard,
  clock: Clock,
  user: User,
  users: Users,
  shield: ShieldCheck,
  scroll: ScrollText,
  settings: Settings,
  tag: Tag,
  card: CreditCard,
  receipt: Receipt,
  coins: Coins,
  // What each AI model spends
  cpu: Cpu,
  bell: Bell,
  chart: BarChart3,
  palette: Palette,
  briefcase: Briefcase,
  // The AI: the chat and the settings of the company
  sparkles: Sparkles,
  chat: MessagesSquare,
  // What the AI reads: the sources and the instructions
  book: BookOpen,
  // The agents and their runs (step 5)
  bot: Bot,
  history: History,
  // The tasks in cards (step 5c)
  clipboard: ClipboardList,
};

export function iconFor(name: string): LucideIcon {
  return icons[name] ?? Menu;
}
