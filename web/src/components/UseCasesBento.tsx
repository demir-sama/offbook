"use client";

import { ContentBoard, StaggerItem } from "./KineticText";
import { useLanguage } from "./LanguageProvider";
import { Badge, cx } from "./ui";

const COPY = {
  en: {
    chapter: "[04]",
    label: "Built For Everyday Life",
    title: "Real reasons people keep their loans private.",
    subtitle:
      "You don't need to be a crypto expert to care about financial privacy. OffBook is designed for anyone who wants spending power without turning their wallet into a public broadcast.",
    cards: [
      {
        tag: "Long-Term Holders",
        title: "Holders who need cash without selling",
        body: "Unlock spending power from your BNB without triggering a sale or showing the world your net worth.",
        highlight: "Keep your BNB upside",
        span: "md:col-span-7",
        tone: "emerald" as const,
      },
      {
        tag: "Teams & Founders",
        title: "Teams & founders managing a treasury",
        body: "Access runway privately without competitors or followers tracking every move.",
        highlight: "Quiet runway access",
        span: "md:col-span-5",
        tone: "gold" as const,
      },
      {
        tag: "Active Traders",
        title: "Active traders tired of getting hunted",
        body: "Stop automated bots from seeing your exact danger price and pushing the market against you.",
        highlight: "Zero public target",
        span: "md:col-span-5",
        tone: "gold" as const,
      },
      {
        tag: "Everyday Privacy",
        title: "Everyday users who value financial privacy",
        body: "Your bank doesn't broadcast your loan to the street. Your crypto wallet shouldn't either.",
        highlight: "Private by default",
        span: "md:col-span-7",
        tone: "emerald" as const,
      },
    ],
  },
  zh: {
    chapter: "[04]",
    label: "为真实生活而设计",
    title: "大家选择私密借款的 4 个真实理由。",
    subtitle:
      "注重财务隐私不需要成为密码学专家。OffBook 专为希望盘活资产、又不想把钱包变成公开账本的每一个人打造。",
    cards: [
      {
        tag: "长期持有者",
        title: "需要现金、但不想卖出 BNB 的持有者",
        body: "无需抛售手里的 BNB，也不必向全世界展示你的资产净值，就能轻松获得可用资金。",
        highlight: "保留 BNB 长期上涨空间",
        span: "md:col-span-7",
        tone: "emerald" as const,
      },
      {
        tag: "团队与创始人",
        title: "管理项目资金的团队与创始人",
        body: "私密获取运营周转资金，避免竞争对手或围观者追踪你的每一笔资金动向。",
        highlight: "安静获取运营现金流",
        span: "md:col-span-5",
        tone: "gold" as const,
      },
      {
        tag: "活跃交易者",
        title: "厌倦被机器人狙击的活跃交易者",
        body: "不再让自动机器人提前看到你的精确危险价位，避免在行情波动中被反向狙击。",
        highlight: "彻底隐藏强平靶点",
        span: "md:col-span-5",
        tone: "gold" as const,
      },
      {
        tag: "日常财务隐私",
        title: "重视财务隐私的每一位普通用户",
        body: "银行不会把你的贷款广播到大街上，你的加密钱包也本该如此安静与体面。",
        highlight: "默认私密，无需折腾",
        span: "md:col-span-7",
        tone: "emerald" as const,
      },
    ],
  },
} as const;

function BentoArtwork({ index }: { index: number }) {
  if (index === 0) {
    // Vault coin + quiet cash flow lines
    return (
      <svg viewBox="0 0 180 72" fill="none" className="h-16 w-40 shrink-0" aria-hidden="true">
        <rect x="6" y="10" width="52" height="52" rx="14" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
        <circle cx="32" cy="36" r="14" stroke="var(--emerald)" strokeWidth="1.8" fill="var(--emerald)" fillOpacity="0.12" />
        <path d="M27 36h10M32 31v10" stroke="var(--emerald)" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M68 36h34" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="4 4" />
        <rect x="110" y="18" width="64" height="36" rx="12" stroke="var(--gold)" strokeWidth="1.5" fill="var(--gold)" fillOpacity="0.1" />
        <rect x="122" y="30" width="24" height="4" rx="2" fill="var(--gold)" fillOpacity="0.7" />
        <rect x="122" y="39" width="40" height="4" rx="2" fill="currentColor" fillOpacity="0.25" />
      </svg>
    );
  }
  if (index === 1) {
    // Treasury bars shielded
    return (
      <svg viewBox="0 0 120 72" fill="none" className="h-16 w-28 shrink-0" aria-hidden="true">
        <rect x="12" y="38" width="16" height="24" rx="5" fill="currentColor" fillOpacity="0.14" />
        <rect x="36" y="26" width="16" height="36" rx="5" fill="var(--gold)" fillOpacity="0.32" />
        <rect x="60" y="16" width="16" height="46" rx="5" fill="var(--emerald)" fillOpacity="0.35" />
        <path
          d="M96 14l16 7v14c0 11-7 19-16 23-9-4-16-12-16-23V21l16-7Z"
          stroke="var(--gold)"
          strokeWidth="1.6"
          fill="var(--gold)"
          fillOpacity="0.12"
        />
        <path d="M91 34l3.5 3.5L102 30" stroke="var(--gold)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (index === 2) {
    // Radar blocked by shield
    return (
      <svg viewBox="0 0 120 72" fill="none" className="h-16 w-28 shrink-0" aria-hidden="true">
        <circle cx="38" cy="36" r="24" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.4" />
        <circle cx="38" cy="36" r="14" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.4" strokeDasharray="3 3" />
        <path d="M22 52L54 20" stroke="var(--crimson)" strokeOpacity="0.65" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="74" y="18" width="36" height="36" rx="12" stroke="var(--emerald)" strokeWidth="1.6" fill="var(--emerald)" fillOpacity="0.12" />
        <path d="M87 36v-3a5 5 0 0 1 10 0v3" stroke="var(--emerald)" strokeWidth="1.7" strokeLinecap="round" />
        <rect x="84" y="36" width="16" height="11" rx="3" fill="var(--emerald)" fillOpacity="0.4" />
      </svg>
    );
  }
  // Bank-grade private card
  return (
    <svg viewBox="0 0 180 72" fill="none" className="h-16 w-40 shrink-0" aria-hidden="true">
      <rect x="8" y="10" width="164" height="52" rx="16" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" fill="currentColor" fillOpacity="0.03" />
      <circle cx="34" cy="36" r="12" stroke="var(--emerald)" strokeWidth="1.6" fill="var(--emerald)" fillOpacity="0.14" />
      <path d="M30 36l3 3 6-6" stroke="var(--emerald)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="58" y="25" width="62" height="6" rx="3" fill="currentColor" fillOpacity="0.22" />
      <rect x="58" y="39" width="94" height="6" rx="3" fill="var(--emerald)" fillOpacity="0.26" />
    </svg>
  );
}

/**
 * Elevated asymmetrical Apple-style 4-card Bento Grid for everyday use cases.
 */
export function UseCasesBento() {
  const { lang } = useLanguage();
  const c = COPY[lang];

  return (
    <ContentBoard id="use-cases" chapter={c.chapter} label={c.label} tone="warm">
      <div className="max-w-3xl space-y-3">
        <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          {c.title}
        </h2>
        <p className="text-base leading-[1.7] text-muted sm:text-[17px]">
          {c.subtitle}
        </p>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-12">
        {c.cards.map((card, idx) => (
          <StaggerItem key={card.title} index={idx} className={card.span}>
            <div className="glass-inner glass-lift flex h-full flex-col justify-between rounded-[24px] p-5 sm:p-6">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <Badge tone={card.tone}>{card.tag}</Badge>
                  <div className="text-fg">
                    <BentoArtwork index={idx} />
                  </div>
                </div>
                <h3 className="display mt-4 text-xl font-semibold tracking-tight text-fg sm:text-[22px]">
                  {card.title}
                </h3>
                <p className="mt-2.5 text-sm leading-[1.7] text-muted sm:text-[15px]">
                  {card.body}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-line pt-3.5">
                <span
                  className={cx(
                    "num text-xs font-semibold uppercase tracking-[0.12em]",
                    card.tone === "emerald" ? "text-emerald" : "text-gold",
                  )}
                >
                  {card.highlight}
                </span>
                <span className="num text-[11px] text-faint">0{idx + 1}</span>
              </div>
            </div>
          </StaggerItem>
        ))}
      </div>
    </ContentBoard>
  );
}
