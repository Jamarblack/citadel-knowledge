import { toast } from "sonner";
import HoldButton, { type HoldButtonProps } from "@/components/ui/HoldButton";

type Variant = "danger" | "emerald" | "blue";

// Light-UI presets (the dashboards are light, the stock HoldButton is dark)
const VARIANTS: Record<Variant, Pick<HoldButtonProps, "backgroundColor" | "fillColor" | "textColor" | "fillTextColor">> = {
  danger:  { backgroundColor: "#fef2f2", fillColor: "#dc2626", textColor: "#b91c1c", fillTextColor: "#ffffff" },
  emerald: { backgroundColor: "#ecfdf5", fillColor: "#059669", textColor: "#065f46", fillTextColor: "#ffffff" },
  blue:    { backgroundColor: "#eff6ff", fillColor: "#2563eb", textColor: "#1e3a8a", fillTextColor: "#ffffff" },
};

interface CitadelHoldButtonProps extends Omit<HoldButtonProps, "onHold" | "backgroundColor" | "fillColor" | "textColor" | "fillTextColor"> {
  onHold: () => void;
  variant?: Variant;
  hint?: string; // toast shown when someone only taps instead of holding
}

const CitadelHoldButton = ({
  variant = "danger",
  size = "sm",
  radius = 12,
  holdTime = 1500,
  resetAfter = 1000,
  doneLabel = "Done",
  hint = "Press and hold to confirm",
  onTap,
  ...rest
}: CitadelHoldButtonProps) => (
  <HoldButton
    {...VARIANTS[variant]}
    size={size}
    radius={radius}
    holdTime={holdTime}
    resetAfter={resetAfter}
    doneLabel={doneLabel}
    onTap={onTap ?? (() => toast.info(hint))}
    {...rest}
  />
);

export default CitadelHoldButton;