"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, RefreshCw } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface ConflictBannerProps {
  message?: string;
  draftText?: string;
  onReload: () => void;
  onDismiss?: () => void;
}

export function ConflictBanner({
  message,
  draftText,
  onReload,
  onDismiss,
}: ConflictBannerProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!draftText) return;
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  return (
    <div
      role="alert"
      className="mb-4 rounded-sm border border-l-4 border-kmx-amber bg-kmx-amber-tint p-4 text-kmx-carbon"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            size={18}
            className="mt-0.5 shrink-0 text-kmx-amber"
            aria-hidden="true"
          />
          <div className="space-y-1 text-xs">
            <p className="text-sm font-bold">{t("conflict.title")}</p>
            <p>{message || t("conflict.description")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {draftText ? (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-sm border border-kmx-gray-300 bg-surface px-3 py-1.5 text-xs font-semibold hover:border-kmx-carbon"
            >
              {copied ? (
                <>
                  <Check size={14} aria-hidden="true" />
                  <span>{t("conflict.copied")}</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
                  <span>{t("conflict.copyDraft")}</span>
                </>
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onReload}
            className="btn-primary inline-flex items-center gap-1.5"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{t("conflict.reload")}</span>
          </button>
          {onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-sm border border-kmx-gray-300 bg-surface px-2.5 py-1.5 text-xs font-semibold hover:border-kmx-carbon"
            >
              {t("common.close")}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
