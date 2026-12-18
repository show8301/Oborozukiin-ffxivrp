import type { ServiceCode } from './services';
export type MenuCategory = { id: string; name: string; sortOrder: number; version: number };
export type MenuKind = 'GENERAL' | 'RP_LIGHT' | 'RP_MEDIUM' | 'RP_HEAVY';
export type PublicMenuItem = {
  id: string; categoryId: string; name: string; description: string; price: number;
  serviceCode?: ServiceCode | null; unitLabel: string; isAppointment: boolean; kind: MenuKind; unitMinutes: number | null; isActive: boolean; imageId: string | null;
  isLimited: boolean; isRecommended: boolean;
};
export type MenuItem = PublicMenuItem & {
  showImage: boolean; sortOrder: number; isPublic: boolean; gameItemName: string; internalNote: string; version: number;
};
export type PublicMenu = { categories: { id: string; name: string; items: PublicMenuItem[] }[] };
export type ManagedMenu = { categories: MenuCategory[]; items: MenuItem[] };
