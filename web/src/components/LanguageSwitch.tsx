"use client";

import { motion } from "motion/react";
import { APPLE_SPRING, APPLE_TAP_SPRING } from "@/lib/motion";
import { useLanguage } from "./LanguageProvider";
import { APP_I18N } from "@/lib/app-i18n";
import { useSound } from "./SoundProvider";
import { cx } from "./ui";

export function LanguageSwitch({
  layoutScope = "header",
  className,
}: {
  layoutScope?: string;
  className?: string;
}) {
  const { lang, setLang } = useLanguage();
  const sound = useSound();

  return (
    <div
      role="group"
      aria-label={APP_I18N[lang].a11y.languageSwitcher}
      className={cx(
        "glass-pill-track inline-flex min-h-[38px] items-center rounded-full border border-line p-0.5",
        className,
      )}
    >
      {(
        [
          { id: "en", label: "EN" },
          { id: "zh", label: "中文" },
        ] as const
      ).map((opt) => {
        const active = lang === opt.id;
        return (
          <motion.button
            key={opt.id}
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={APPLE_TAP_SPRING}
            data-sound="custom"
            onClick={() => {
              if (lang !== opt.id) sound.playToggle(opt.id === "en");
              setLang(opt.id);
            }}
            aria-pressed={active}
            className={cx(
              "relative inline-flex min-h-[32px] cursor-pointer items-center justify-center rounded-full px-2.5 text-xs font-semibold tracking-wide transition-colors",
              active ? "text-fg" : "text-muted hover:text-fg",
            )}
          >
            {active && (
              <motion.span
                layoutId={`lang-pill-${layoutScope}`}
                transition={APPLE_SPRING}
                className="glass-pill-active absolute inset-0 rounded-full"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
