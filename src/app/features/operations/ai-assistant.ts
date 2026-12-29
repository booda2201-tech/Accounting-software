import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideAlertTriangle,
  LucideBot,
  LucideScanLine,
  LucideSend,
  LucideSparkles,
} from '@lucide/angular';
import { Workspace, ui } from '../../shared/workspace';
import { OcrScanner } from '../../shared/components/ocr-scanner';
import { income, ledger, status } from '../../core/services/ledger';

interface ChatMsg {
  role: 'ai' | 'user';
  text: string;
  metric?: string;
  link?: { label: string; route: string };
}

@Component({
  standalone: true,
  imports: [...ui, RouterLink, OcrScanner, LucideAlertTriangle, LucideBot, LucideScanLine, LucideSend, LucideSparkles],
  templateUrl: './ai-assistant.html',
  styles: [
    `
      .ai-alerts {
        display: grid;
        gap: 14px;
        grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
      }
      .ai-alert {
        position: relative;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 18px 20px;
        border-radius: 16px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        box-shadow: var(--card-shadow);
        transition:
          transform 0.24s var(--ease-out),
          box-shadow 0.24s var(--ease-out),
          border-color 0.2s;
      }
      .ai-alert::before {
        content: '';
        position: absolute;
        inset: 0 0 auto 0;
        height: 3px;
        background: var(--badge-amber-ink);
        opacity: 0.9;
      }
      .ai-alert.is-warn::before {
        background: var(--badge-danger-ink);
      }
      .ai-alert:hover {
        transform: translateY(-2px);
        box-shadow: var(--card-shadow-hover);
      }
      .ai-alert.is-warn:hover {
        border-color: var(--badge-danger-border);
      }
      .ai-alert.is-amber:hover {
        border-color: var(--badge-amber-border);
      }
      .ai-alert h3 {
        margin: 0;
        font-size: 14px;
        font-weight: 700;
        line-height: 1.45;
        color: var(--text-primary);
      }
      .ai-alert p {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.55;
        color: var(--text-muted);
      }
      .ai-alert-cta {
        margin-top: auto;
        padding-top: 4px;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--accent);
        text-decoration: none;
        width: fit-content;
      }
      .ai-alert-cta:hover {
        text-decoration: underline;
      }
      .ai-chat-panel {
        display: flex;
        flex-direction: column;
        padding: 0;
        overflow: hidden;
      }
      .ai-chat-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 18px 22px;
        border-bottom: 1px solid var(--border-subtle);
        background: var(--bg-surface-subtle);
      }
      .ai-chat-title {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }
      .ai-chat-title h2 {
        margin: 0;
        font-size: 15.5px;
        font-weight: 700;
      }
      .ai-chat-title small {
        display: block;
        margin-top: 2px;
        font-size: 12px;
        color: var(--text-muted);
      }
      .ai-bot-badge {
        width: 38px;
        height: 38px;
        flex: none;
        border-radius: 12px;
        display: grid;
        place-items: center;
        background: var(--gold-tint);
        color: var(--accent);
        border: 1px solid var(--focus-ring);
      }
      .ai-messages {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-height: 220px;
        max-height: 420px;
        overflow-y: auto;
        padding: 20px 22px;
      }
      .ai-msg {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        max-width: min(740px, 88%);
      }
      .ai-msg.is-ai {
        align-self: flex-start;
      }
      .ai-msg.is-user {
        align-self: flex-end;
        flex-direction: row-reverse;
      }
      .ai-msg-avatar {
        width: 30px;
        height: 30px;
        flex: none;
        border-radius: 10px;
        display: grid;
        place-items: center;
        background: var(--gold-tint);
        color: var(--accent);
        border: 1px solid var(--focus-ring);
        margin-top: 2px;
      }
      .ai-msg-bubble {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 13px 16px;
        border-radius: 14px;
        background: var(--bg-surface-subtle);
        border: 1px solid var(--border-subtle);
      }
      .ai-msg.is-ai .ai-msg-bubble {
        border-start-start-radius: 4px;
        border-color: color-mix(in srgb, var(--accent) 26%, var(--border-subtle));
      }
      .ai-msg.is-user .ai-msg-bubble {
        border-start-end-radius: 4px;
        background: var(--primary-bg);
        color: var(--primary-ink);
        border-color: transparent;
      }
      .ai-msg-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .ai-msg-sender {
        font-size: 11.5px;
        font-weight: 700;
        color: var(--accent);
      }
      .ai-msg.is-user .ai-msg-sender {
        color: inherit;
        opacity: 0.78;
      }
      .ai-msg-bubble p {
        margin: 0;
        font-size: 13.5px;
        line-height: 1.65;
      }
      .ai-msg-link {
        align-self: flex-start;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 5px 11px;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 600;
        text-decoration: none;
        background: var(--bg-surface);
        border: 1px solid var(--border-strong);
        color: var(--text-primary);
        transition:
          border-color 0.16s,
          color 0.16s;
      }
      .ai-msg-link:hover {
        border-color: var(--focus-ring);
        color: var(--accent);
      }
      .ai-composer-area {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px 22px 20px;
        border-top: 1px solid var(--border-subtle);
        background: var(--bg-surface-subtle);
      }
      .ai-suggestions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .ai-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 9999px;
        font-size: 12px;
        font-weight: 500;
        background: var(--bg-surface);
        color: var(--text-secondary);
        border: 1px solid var(--border-strong);
        transition:
          border-color 0.16s,
          color 0.16s,
          background-color 0.16s;
      }
      .ai-chip svg {
        color: var(--accent);
      }
      .ai-chip:hover {
        color: var(--accent);
        border-color: var(--focus-ring);
        background: var(--gold-tint);
      }
      .ai-composer {
        display: flex;
        align-items: stretch;
        gap: 10px;
      }
      .ai-composer input {
        flex: 1;
        height: 44px;
        padding: 0 14px;
        border-radius: 11px;
        background: var(--bg-surface);
      }
      .ai-composer .primary-btn {
        height: 44px;
        padding: 0 20px;
        border-radius: 11px;
      }
      @media (max-width: 640px) {
        .ai-msg {
          max-width: 100%;
        }
        .ai-composer {
          flex-direction: column;
        }
      }
    `,
  ],
})
export class AiAssistant extends Workspace {
  readonly ocrOpen = signal(false);
  readonly prompt = signal('');
  readonly suggestions = [
    'مين أكتر العملاء المتأخرين؟',
    'هل السيولة تكفي مرتبات وشيكات الشهر؟',
    'حلّل هامش الربح والمصروفات',
    'توقع التدفق النقدي الشهر الجاي',
  ];
  readonly messages = signal<ChatMsg[]>([
    {
      role: 'ai',
      text: 'أهلاً بك! أنا مساعد ميزان المالي الذكي (CFO Copilot). أحلل أرقام شركتك اللحظية مباشرة من الأستاذ العام، اسألني أي سؤال أو اختر من الاقتراحات بالأسفل.',
    },
  ]);

  // Live Anomaly & Risk Alerts computed from real tenant data
  readonly alerts = computed(() => {
    const b = this.book();
    const out: { tone: 'warn' | 'amber'; title: string; detail: string; route: string; cta: string }[] = [];
    const overdue = b.invoices.filter((d) => d.kind === 'sale' && status(d) === 'متأخرة');
    if (overdue.length) {
      out.push({
        tone: 'warn',
        title: `تأخر تحصيل ${overdue.length} فواتير عملاء`,
        detail: `إجمالي متأخرات بقيمة ${this.moneyFull(this.sum(overdue.map((d) => d.total - d.paid)))}.`,
        route: '/sales/invoices',
        cta: 'متابعة التحصيل',
      });
    }
    const bounced = b.cheques.filter((c) => c.status === 'مرتد');
    if (bounced.length) {
      out.push({
        tone: 'warn',
        title: `${bounced.length} شيك مرتد يحتاج إجراء قانوني/تحصيلي`,
        detail: `أبرزهم: ${bounced[0].party} (${this.moneyFull(bounced[0].amount)}).`,
        route: '/treasury',
        cta: 'إدارة الشيكات',
      });
    }
    const nearExpiry = b.products.filter((p) => p.expiryDate && p.expiryDate <= '2027-02-28');
    if (nearExpiry.length) {
      out.push({
        tone: 'amber',
        title: `${nearExpiry.length} تشغيلات قريبة من انتهاء الصلاحية`,
        detail: `مثال: ${nearExpiry[0].name} (دفعة ${nearExpiry[0].batchNo}).`,
        route: '/inventory',
        cta: 'فحص المخزون',
      });
    }
    const invalidEta = b.etaSubmissions.filter((x) => x.status === 'مرفوضة');
    if (invalidEta.length && this.pack().eInvoicingProvider !== 'NONE') {
      const prov = this.pack().eInvoicingProvider;
      out.push({
        tone: 'amber',
        title: `${invalidEta.length} مستند مرفوض من منظومة (${prov})`,
        detail: 'يحتاج تحديث الرقم الضريبي وإعادة الإرسال.',
        route: '/tax/eta-hub',
        cta: `فتح مركز ${prov}`,
      });
    }
    return out;
  });

  ask(text?: string) {
    const q = (text ?? this.prompt()).trim();
    if (!q) return;
    this.prompt.set('');
    const reply = this.answerQuery(q);
    this.messages.update((list) => [...list, { role: 'user', text: q }, reply]);
  }

  private answerQuery(q: string): ChatMsg {
    const b = this.book();
    const accs = this.t.accounts();
    const cash = accs.find((a) => a.id === 'cash')?.balance ?? 0;
    const bank = accs.find((a) => a.id === 'bank')?.balance ?? 0;
    const bank2 = accs.find((a) => a.id === 'bank2')?.balance ?? 0;
    const totalLiq = this.sum([cash, bank, bank2]);
    const rows = ledger(b.accounts, this.t.entries(), '2026-01-01', '2026-12-31', '', this.decimals());
    const pnl = income(rows, this.decimals());

    if (/متأخر|عملاء|تحصيل/.test(q)) {
      const overdue = b.invoices
        .filter((d) => d.kind === 'sale' && status(d) === 'متأخرة')
        .map((d) => ({
          name: b.parties.find((p) => p.id === d.partyId)?.name ?? '—',
          rem: this.round(d.total - d.paid),
        }))
        .sort((a, c) => c.rem - a.rem);
      const total = this.sum(overdue.map((x) => x.rem));
      const top = overdue.slice(0, 3).map((x) => `${x.name} (${this.moneyFull(x.rem)})`).join(' · ');
      return {
        role: 'ai',
        text: overdue.length
          ? `يوجد ${overdue.length} فواتير متأخرة بإجمالي ${this.moneyFull(total)}. أعلى العملاء تأخراً: ${top}. أنصح بإرسال تذكير واتساب فوري.`
          : 'ممتاز! لا توجد فواتير مبيعات متأخرة حالياً.',
        metric: this.moneyFull(total),
        link: { label: 'عرض فواتير المبيعات', route: '/sales/invoices' },
      };
    }

    if (/سيول|مرتب|شيك|يكفي/.test(q)) {
      const payrollNeed = this.sum(this.engine.previewPayrollLines().map((l) => l.netSalary));
      const outCheques = this.sum(b.cheques.filter((c) => c.direction === 'outgoing' && c.status === 'صادر').map((c) => c.amount));
      const needed = this.round(payrollNeed + outCheques);
      const surplus = this.round(totalLiq - needed);
      return {
        role: 'ai',
        text: `السيولة المتاحة (${this.moneyFull(totalLiq)}) مقابل التزامات الشهر (رواتب ${this.moneyFull(payrollNeed)} + شيكات صادرة ${this.moneyFull(outCheques)} = ${this.moneyFull(needed)}). النتيجة: ${surplus >= 0 ? 'تغطية آمنة بفائض' : 'عجز متوقع بقيمة'} ${this.moneyFull(Math.abs(surplus))}.`,
        metric: this.moneyFull(surplus),
        link: { label: 'الانتقال إلى الخزينة', route: '/treasury' },
      };
    }

    if (/ربح|هامش|مصروف/.test(q)) {
      return {
        role: 'ai',
        text: `إيرادات السنة حتى الآن ${this.moneyFull(pnl.revenue)} مقابل مصروفات ${this.moneyFull(pnl.costs)}، بصافي ربح ${this.moneyFull(pnl.profit)} وهامش ربح صافي ${pnl.margin}%.`,
        metric: `${pnl.margin}%`,
        link: { label: 'فتح قائمة الدخل والتقارير', route: '/reports' },
      };
    }

    const forecast = this.round((pnl.profit / 12) * 0.92);
    return {
      role: 'ai',
      text: `بناءً على متوسط إيرادات الأشهر الأخيرة (${this.moneyFull(this.round(pnl.revenue / 12))}/شهر) والسيولة الحالية (${this.moneyFull(totalLiq)})، أتوقع تدفقاً نقدياً صافياً موجباً الشهر القادم يقارب ${this.moneyFull(forecast)} بعد تغطية الالتزامات الجارية.`,
      metric: this.moneyFull(forecast),
      link: { label: 'عرض لوحة التحكم', route: '/dashboard' },
    };
  }
}
