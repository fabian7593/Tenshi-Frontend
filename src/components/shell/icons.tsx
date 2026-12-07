import {
  Building2,
  CreditCard,
  Receipt,
  Home,
  LayoutDashboard,
  Menu,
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
};

export function iconFor(name: string): LucideIcon {
  return icons[name] ?? Menu;
}
