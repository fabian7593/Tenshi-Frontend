import {
  BarChart3,
  Building2,
  Coins,
  CreditCard,
  Receipt,
  Home,
  LayoutDashboard,
  Briefcase,
  Menu,
  Palette,
  Settings,
  ScrollText,
  ShieldCheck,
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
  user: User,
  users: Users,
  shield: ShieldCheck,
  scroll: ScrollText,
  settings: Settings,
  tag: Tag,
  card: CreditCard,
  receipt: Receipt,
  coins: Coins,
  chart: BarChart3,
  palette: Palette,
  briefcase: Briefcase,
};

export function iconFor(name: string): LucideIcon {
  return icons[name] ?? Menu;
}
