import { CircleCheck, CircleX, Info, LoaderCircle, TriangleAlert } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useResolvedTheme } from "~/shared/theme/appearance";

export function Toaster(props: ToasterProps) {
  const theme = useResolvedTheme();
  return (
    <Sonner theme={theme} className="toaster group" closeButton
      icons={{
        success: <CircleCheck size={16} />,
        info: <Info size={16} />,
        warning: <TriangleAlert size={16} />,
        error: <CircleX size={16} />,
        loading: <LoaderCircle size={16} className="animate-spin" />,
      }}
      toastOptions={{ closeButtonAriaLabel: "Cerrar notificación" }}
      {...props}
    />
  );
}
