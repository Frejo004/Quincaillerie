import { useTheme } from "next-themes";
import { useIsMobile } from "@/hooks/useMobile";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  // Hors du menu et du bouton « Encaisser » : coin bas gauche, ou bandeau du haut sur mobile.
  const isMobile = useIsMobile();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position={isMobile ? "top-center" : "bottom-left"}
      visibleToasts={isMobile ? 1 : 3}
      mobileOffset={{ top: 0, left: 0, right: 0 }}
      offset={isMobile ? { top: 0 } : undefined}
      style={
        {
          "--normal-bg": "var(--c-ink)",
          "--normal-text": "#fff",
          "--normal-border": "var(--c-muted)",
          "--border-radius": "0px",
          fontFamily: "inherit",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
