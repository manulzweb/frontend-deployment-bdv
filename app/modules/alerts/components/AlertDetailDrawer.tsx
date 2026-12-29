import { useState } from "react";
import { X } from "lucide-react";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import { useIsDesktop } from "~/modules/students/hooks/useMediaQuery";
import { formatAlertType, type AlertItem } from "../schemas/alertSchemas";
import { AlertFollowUp } from "./AlertFollowUp";

interface AlertDetailDrawerProps {
  isOpen: boolean;
  alert: AlertItem | null;
  onClose: () => void;
  onChanged: (updatedAlert?: AlertItem) => void;
}

export function AlertDetailDrawer({
  isOpen,
  alert,
  onClose,
  onChanged,
}: AlertDetailDrawerProps) {
  const isDesktop = useIsDesktop();
  const [busy, setBusy] = useState(false);

  return (
    <Drawer
      side={isDesktop ? "right" : "bottom"}
      open={isOpen}
      dismissible={!busy}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DrawerBackdrop className="modal-backdrop" />
      <DrawerContent
        initialFocus="content"
        className={
          isDesktop
            ? "flex h-dvh max-h-dvh w-[620px] max-w-full flex-col gap-0 overflow-hidden rounded-l-[24px] border border-line bg-surface p-0 text-ink shadow-[var(--shadow-float)]"
            : "flex max-h-[92dvh] w-full max-w-none flex-col gap-0 overflow-hidden rounded-t-[28px] border-0 bg-surface p-0 text-ink shadow-[var(--shadow-float)] sm:max-w-2xl"
        }
        {...(isDesktop ? { "data-drawer-no-drag": "" } : {})}
      >
        {!isDesktop && <span aria-hidden className="sheet-grabber shrink-0" />}
        {alert && (
          <>
            <div className="flex min-h-[65px] shrink-0 items-center justify-between border-b border-line px-4 sm:px-[22px]">
              <div className="min-w-0 pr-2">
                <DrawerTitle className="font-display truncate text-xl font-bold text-ink">
                  {alert.studentName}
                </DrawerTitle>
                <DrawerDescription className="truncate text-xs text-muted">
                  {alert.iesName} · {formatAlertType(alert.alertType)}
                </DrawerDescription>
              </div>
              <DrawerClose
                type="button"
                disabled={busy}
                aria-label="Cerrar detalle"
                className="student-detail-close grid size-11 shrink-0 place-items-center rounded-[10px] border border-line text-muted hover:bg-surface-2"
              >
                <X size={16} aria-hidden />
              </DrawerClose>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(24px+var(--safe-bottom))] sm:px-[22px]">
              <AlertFollowUp
                key={alert.id}
                initialAlert={alert}
                busy={busy}
                setBusy={setBusy}
                onChanged={onChanged}
              />
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
