import ThoughtLine from "@/components/ui/ThoughtLine";
import logo from "/school-logo.png";

type Theme = "emerald" | "blue" | "red";

// emerald = Head Teacher / Primary, blue = Principal / Secondary, red = Student portal
const THEMES: Record<Theme, string> = {
  emerald: "#064e3b",
  blue: "#1e3a8a",
  red: "#b91c1c", // Student portal
};

interface CitadelLoaderProps {
  label?: string;        // text while loading, e.g. "Loading results…"
  doneLabel?: string;    // text once working=false, e.g. "Loaded in"
  steps?: string[];      // optional trace; last step pulses while working, earlier ones get a tick
  theme?: Theme;
  working?: boolean;     // pass false to settle into the "done" state
  block?: boolean;       // true = centred with padding (use in place of page/tab content)
  fontSize?: number;
  showTimer?: boolean;
}

const CitadelLoader = ({
  label = "Loading…",
  doneLabel = "Loaded in",
  steps,
  theme = "emerald",
  working = true,
  block = false,
  fontSize = 15,
  showTimer = true,
}: CitadelLoaderProps) => {
  const line = (
    <ThoughtLine
      working={working}
      label={label}
      doneLabel={doneLabel}
      steps={steps}
      glyph={
        <img
          src={logo}
          alt=""
          draggable={false}
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      }
      color={THEMES[theme]}
      fontSize={fontSize}
      showTimer={showTimer}
      collapseOnSettle={false}
      breathPeriod={1.4}
    />
  );

  if (!block) return line;

  return (
    <div className="flex w-full items-center justify-center py-16" role="status" aria-live="polite">
      {line}
    </div>
  );
};

export default CitadelLoader;