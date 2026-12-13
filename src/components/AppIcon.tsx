import {
  Archive, ArrowDownLeft, ArrowLeft, ArrowUpRight, Banknote, Bell, Building2, CalendarDays,
  CalendarPlus, ChartNoAxesColumn, CheckCircle, CircleAlert, CircleX,
  CreditCard, Download, Eye, EyeOff, FileDown, FilePenLine, FilePlus, History,
  FileSpreadsheet, FileText, House, Info, KeyRound, Layers, Lock, LogOut, Mail, MapPin,
  Monitor, Moon, MoveRight, Palette, Paintbrush, Pencil, Printer, Receipt, Smartphone,
  ReceiptText, RefreshCw, RotateCcw, Save, Search, Send, Settings, Shield,
  ShieldCheck, Tags, TrendingDown, TrendingUp, Type, Upload, UserCheck,
  UserMinus, UserPlus, UserRound, UserRoundCog, UserRoundX, Users, Wallet, Trash2,
  X,
} from "lucide-react";
import type { LucideIcon, LucideProps } from "lucide-react";

const icons: Record<string, LucideIcon> = {
  archive: Archive, "arrow-down-left": ArrowDownLeft, "arrow-left": ArrowLeft, "building-2": Building2,
  "arrow-up-right": ArrowUpRight, banknote: Banknote, bell: Bell, "calendar-days": CalendarDays,
  "calendar-plus": CalendarPlus, "chart-no-axes-column": ChartNoAxesColumn,
  "check-circle": CheckCircle, "circle-alert": CircleAlert, "x-circle": CircleX,
  "credit-card": CreditCard, download: Download, eye: Eye, "eye-off": EyeOff,
  "file-down": FileDown, "file-pen-line": FilePenLine, "file-plus": FilePlus,
  "file-spreadsheet": FileSpreadsheet, "file-text": FileText, house: House, history: History, info: Info, layers: Layers,
  "key-round": KeyRound, lock: Lock, "log-out": LogOut, mail: Mail,
  "map-pin": MapPin, monitor: Monitor, moon: Moon, "move-right": MoveRight,
  palette: Palette, paintbrush: Paintbrush, pencil: Pencil, printer: Printer,
  receipt: Receipt, "receipt-text": ReceiptText, "refresh-cw": RefreshCw,
  "rotate-ccw": RotateCcw, save: Save, search: Search, send: Send,
  settings: Settings, shield: Shield, "shield-check": ShieldCheck, tags: Tags,
  "trending-down": TrendingDown, "trending-up": TrendingUp, "trash-2": Trash2, type: Type,
  smartphone: Smartphone, upload: Upload, "user-check": UserCheck, "user-minus": UserMinus,
  "user-plus": UserPlus, "user-round": UserRound, "user-round-cog": UserRoundCog,
  "user-round-x": UserRoundX, users: Users, wallet: Wallet, x: X,
};

type Props = Omit<LucideProps, "ref"> & { name: keyof typeof icons | string };

export default function AppIcon({ name, size = 20, strokeWidth = 1.8, ...props }: Props) {
  const Icon = icons[name];
  if (!Icon) return null;
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" focusable="false" {...props} />;
}
