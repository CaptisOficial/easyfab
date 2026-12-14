"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface ModalDialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}

export function ModalDialog({
  open,
  title,
  onClose,
  children,
  footer,
  maxWidthClass = "max-w-xl",
}: ModalDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="modal-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className={`m-auto w-full ${maxWidthClass} rounded-sm border border-kmx-gray-300 bg-surface p-0 text-kmx-carbon shadow-xl backdrop:bg-black/60`}
    >
      <div className="flex items-center justify-between border-b border-kmx-gray-300 px-4 py-3">
        <h3 id="modal-dialog-title" className="text-sm font-bold">
          {title}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("modal.closeWithTitle", { title })}
          className="rounded-sm border border-kmx-gray-300 p-1 text-xs hover:border-kmx-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kmx-lime"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[75vh] overflow-y-auto p-4 text-sm">{children}</div>
      {footer ? (
        <div className="flex justify-end gap-2 border-t border-kmx-gray-300 bg-kmx-gray-50 px-4 py-3">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}
