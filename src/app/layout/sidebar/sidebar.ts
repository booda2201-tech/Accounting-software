import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { I18nService } from '../../core/services/i18n.service';
import {
  LucideBanknote,
  LucideBarChart3,
  LucideBookOpenText,
  LucideCalculator,
  LucideChevronDown,
  LucideClipboardList,
  LucideCrown,
  LucideFileCheck2,
  LucideFileMinus2,
  LucideFilePlus2,
  LucideFolderTree,
  LucideGlobe,
  LucideHandCoins,
  LucideHardDrive,
  LucideHistory,
  LucideLandmark,
  LucideLayoutDashboard,
  LucideLock,
  LucideMonitor,
  LucidePackage,
  LucidePanelRightClose,
  LucidePanelRightOpen,
  LucidePieChart,
  LucideQrCode,
  LucideReceipt,
  LucideReceiptText,
  LucideRepeat,
  LucideScale,
  LucideSettings,
  LucideShieldCheck,
  LucideShoppingBag,
  LucideSlidersHorizontal,
  LucideSparkles,
  LucideStore,
  LucideTarget,
  LucideTruck,
  LucideUsers,
  LucideWallet,
  LucideWrench,
} from '@lucide/angular';
import { Dropdown, DropdownOption } from '../dropdown';

export type NavIcon =
  | 'dashboard'
  | 'accounts'
  | 'centers'
  | 'journal'
  | 'budgets'
  | 'recurring'
  | 'closing'
  | 'sales'
  | 'quotes'
  | 'creditNotes'
  | 'customers'
  | 'purchases'
  | 'orders'
  | 'debitNotes'
  | 'vendors'
  | 'treasury'
  | 'expenses'
  | 'custody'
  | 'reconciliation'
  | 'payroll'
  | 'inventory'
  | 'assets'
  | 'reports'
  | 'eta'
  | 'ai'
  | 'pos'
  | 'users'
  | 'audit'
  | 'settings'
  | 'currencies'
  | 'serviceDesk';

export interface NavItem {
  label: string;
  route: string;
  icon: NavIcon;
  badge?: number;
  badgeTone?: 'rose' | 'amber';
  badgeTitle?: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    Dropdown,
    LucideBanknote,
    LucideBarChart3,
    LucideBookOpenText,
    LucideCalculator,
    LucideChevronDown,
    LucideClipboardList,
    LucideCrown,
    LucideFileCheck2,
    LucideFileMinus2,
    LucideFilePlus2,
    LucideFolderTree,
    LucideGlobe,
    LucideHandCoins,
    LucideHardDrive,
    LucideHistory,
    LucideLandmark,
    LucideLayoutDashboard,
    LucideLock,
    LucideMonitor,
    LucidePackage,
    LucidePanelRightClose,
    LucidePanelRightOpen,
    LucidePieChart,
    LucideQrCode,
    LucideReceipt,
    LucideReceiptText,
    LucideRepeat,
    LucideScale,
    LucideSettings,
    LucideShieldCheck,
    LucideShoppingBag,
    LucideSlidersHorizontal,
    LucideSparkles,
    LucideStore,
    LucideTarget,
    LucideTruck,
    LucideUsers,
    LucideWallet,
    LucideWrench,
  ],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
})
export class Sidebar {
  private static readonly STORAGE_KEY = 'mizan-sidebar-open-groups';
  private readonly router = inject(Router);
  readonly i18n = inject(I18nService);
  readonly groups = input.required<NavGroup[]>();
  readonly companies = input.required<DropdownOption[]>();
  readonly selectedTenantId = input.required<string>();
  readonly collapsed = input(false);
  readonly tenantChanged = output<string>();
  readonly toggleCollapse = output<void>();
  readonly navigated = output<void>();

  readonly openGroups = signal<Set<string>>(this.readStoredGroups());
  readonly currentUrl = signal(this.router.url.split('?')[0]);

  constructor() {
    this.router.events
      .pipe(
        filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((ev) => this.currentUrl.set(ev.urlAfterRedirects.split('?')[0]));

    effect(() => {
      const groups = this.groups();
      const url = this.currentUrl();
      untracked(() => {
        const match = groups.find(
          (g) => this.isCollapsible(g) && g.items.some((i) => this.routeMatches(url, i.route)),
        );
        if (!match) return;
        const key = this.groupKey(match);
        if (!this.openGroups().has(key)) {
          const next = new Set(this.openGroups());
          next.add(key);
          this.openGroups.set(next);
          this.persistGroups(next);
        }
      });
    });
  }

  groupKey = (g: NavGroup) => g.items[0]?.route ?? g.title;
  groupIcon(g: NavGroup): 'finance' | 'commerce' | 'operations' | 'management' {
    const r = g.items[0]?.route ?? '';
    if (r.startsWith('/accounting')) return 'finance';
    if (r.startsWith('/sales') || r.startsWith('/purchases')) return 'commerce';
    if (/^\/(expenses|treasury|payroll|inventory|fixed-assets)/.test(r)) return 'operations';
    return 'management';
  }
  isCollapsible = (g: NavGroup) => g.items.length > 1;
  isOpen = (g: NavGroup) => !this.isCollapsible(g) || this.openGroups().has(this.groupKey(g));
  groupHasActive = (g: NavGroup) => {
    const url = this.currentUrl();
    return g.items.some((i) => this.routeMatches(url, i.route));
  };
  groupBadgeTotal = (g: NavGroup) =>
    g.items.reduce((acc, i) => acc + (i.badge && i.badge > 0 ? i.badge : 0), 0);
  groupBadgeTone = (g: NavGroup): 'rose' | 'amber' =>
    g.items.some((i) => i.badge && i.badge > 0 && i.badgeTone === 'rose') ? 'rose' : 'amber';

  toggleGroup(g: NavGroup) {
    const key = this.groupKey(g);
    const next = new Set(this.openGroups());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.openGroups.set(next);
    this.persistGroups(next);
  }

  private routeMatches(url: string, route: string): boolean {
    return url === route || url.startsWith(route + '/');
  }

  private readStoredGroups(): Set<string> {
    try {
      const raw = localStorage.getItem(Sidebar.STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((k) => typeof k === 'string')) : new Set();
    } catch {
      return new Set();
    }
  }

  private persistGroups(set: Set<string>) {
    try {
      localStorage.setItem(Sidebar.STORAGE_KEY, JSON.stringify(Array.from(set)));
    } catch {
      // ignore storage quota errors
    }
  }
}
