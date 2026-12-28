"use client";

import { Activity, Clock, Languages, ShieldCheck } from "lucide-react";
import { ContentBoard } from "./KineticText";
import { useLanguage } from "./LanguageProvider";
import { SkillAgentPanel } from "./SkillAgentPanel";

/** Homepage "Ask OffBook" interactive Q&A section (#assistant). */
export function SkillAgentSection() {
  const { lang, t } = useLanguage();
  const a = t.assistant;
  const badges =
    lang === "zh"
      ? [
          { icon: Clock, text: "秒级解答" },
          { icon: Activity, text: "实时 BNB 网络数据" },
          { icon: Languages, text: "支持中文 / English" },
          { icon: ShieldCheck, text: "无需连接钱包" },
        ]
      : [
          { icon: Clock, text: "Instant answers" },
          { icon: Activity, text: "Live BNB Chain data" },
          { icon: Languages, text: "English / 中文" },
          { icon: ShieldCheck, text: "No wallet needed" },
        ];

  return (
    <ContentBoard id="assistant" chapter={a.chapter} label={a.label} tone="warm">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-8">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">{a.title}</h2>
          <p className="mt-3 text-base leading-[1.7] text-muted sm:text-[17px]">{a.subtitle}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {badges.map((b) => {
              const Icon = b.icon;
              return (
                <span
                  key={b.text}
                  className="num inline-flex items-center gap-1.5 rounded-full border border-line bg-panel/70 px-3 py-1.5 text-xs font-medium text-muted"
                >
                  <Icon className="h-3.5 w-3.5 text-emerald" />
                  {b.text}
                </span>
              );
            })}
          </div>
        </div>
        <SkillAgentPanel variant="section" />
      </div>
    </ContentBoard>
  );
}
