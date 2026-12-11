import { useEffect, useRef, useState } from "react";
import StatusMark, { type StatusMarkProps } from "@/components/ui/StatusMark";

type Theme = "emerald" | "blue" | "red";

// Ring + label colour per portal. "done" is always green, "failed" always red.
const THEME_COLOR: Record<Theme, string> = {
  emerald: "#047857", // Head Teacher / Primary
  blue: "#1d4ed8",    // Principal / Secondary
  red: "#b91c1c",     // Student portal
};

interface CitadelStatusProps extends Omit<StatusMarkProps, "doneColor" | "errorColor" | "color"> {
  theme?: Theme;
  color?: string; // override the ring/label colour (e.g. orange for "Pending")
}

const CitadelStatus = ({ theme = "emerald", color, size = 18, fontSize = 14, strike = false, ...rest }: CitadelStatusProps) => (
  <StatusMark
    color={color ?? THEME_COLOR[theme]}
    doneColor="#16a34a"
    errorColor="#dc2626"
    size={size}
    fontSize={fontSize}
    strike={strike}
    {...rest}
  />
);

export default CitadelStatus;

// ---------------------------------------------------------------------------
// Small "Saving… / Saved / Failed" indicator for buttons and forms
// ---------------------------------------------------------------------------

export type ActionState = "idle" | "running" | "done" | "failed";

/**
 * const save = useActionStatus();
 * save.start()   -> spinner
 * save.succeed() -> tick, then back to idle after resetMs
 * save.fail()    -> cross, then back to idle
 */
export function useActionStatus(resetMs = 2500) {
  const [status, setStatus] = useState<ActionState>("idle");
  const timer = useRef<number | undefined>(undefined);

  const clear = () => window.clearTimeout(timer.current);
  const start = () => { clear(); setStatus("running"); };
  const succeed = () => { clear(); setStatus("done"); timer.current = window.setTimeout(() => setStatus("idle"), resetMs); };
  const fail = () => { clear(); setStatus("failed"); timer.current = window.setTimeout(() => setStatus("idle"), resetMs * 1.6); };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { status, start, succeed, fail };
}

interface InlineStatusProps {
  state: ActionState;
  theme?: Theme;
  labels?: Partial<Record<Exclude<ActionState, "idle">, string>>;
}

export const InlineStatus = ({ state, theme = "emerald", labels }: InlineStatusProps) => {
  if (state === "idle") return null;
  const text = { running: "Saving…", done: "Saved", failed: "Failed", ...labels }[state];
  return <CitadelStatus theme={theme} size={16} fontSize={13} status={state} label={text} />;
};