import {
  BadgeCheck, Box, Bug, Contact, DatabaseBackup, Globe, HardDrive, Lock, Network, Printer, ScrollText,
  Server, Shield, ShieldCheck, Wifi,
} from 'lucide-react'

const CATEGORY_ICONS: Record<string, typeof Server> = {
  'Servers': Server,
  'NAS/Storage': HardDrive,
  'Remote Access': Wifi,
  'OA Devices': Printer,
  'Managed services': ShieldCheck,
  'Licenses': BadgeCheck,
  'Services': Globe,
  'VPN': Lock,
  'Firewall': Shield,
  'Antivirus': Bug,
  'Backup': DatabaseBackup,
  'Red': Network,
  'Warranty': ScrollText,
  'Contact': Contact,
  'Otro': Box,
}

export const categoryIcon = (category: string) => CATEGORY_ICONS[category] ?? Server

// Stored category names that predate the English UI. The stored value stays as is.
const CATEGORY_LABELS: Record<string, string> = {
  'Red': 'Network',
  'Otro': 'Other',
}

export const categoryLabel = (category: string) => CATEGORY_LABELS[category] ?? category

/** DOM id of a category section, used to jump to it. */
export const sectionDomId = (category: string) => `section-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
