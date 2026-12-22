import { useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Aceternity UI CardSpotlight: Cursor-following radial glow + crisp glass border.
 */
export function CardSpotlight({
  children,
  className,
  glowColor = "rgba(99, 102, 241, 0.18)",
}: {
  children: React.ReactNode;
  className?: string;
  glowColor?: string;
}) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "relative overflow-hidden rounded-3xl border border-slate-800/90 bg-slate-900/75 p-6 backdrop-blur-sm transition-colors hover:border-indigo-500/40 sm:p-7",
        className
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-3xl transition-opacity duration-300"
        style={{
          opacity: hovered ? 1 : 0,
          background: `radial-gradient(420px circle at ${pos.x}px ${pos.y}px, ${glowColor}, transparent 65%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/**
 * Aceternity UI MovingBorder CTA button wrapper.
 */
export function MovingBorderFrame({
  children,
  className,
  containerClassName,
}: {
  children: React.ReactNode;
  className?: string;
  containerClassName?: string;
}) {
  return (
    <div
      className={cn(
        "relative inline-flex overflow-hidden rounded-2xl p-[1.5px] shadow-[0_0_28px_-6px_rgba(99,102,241,0.55)]",
        containerClassName
      )}
    >
      <motion.div
        aria-hidden="true"
        animate={{ rotate: 360 }}
        transition={{ duration: 4.5, repeat: Infinity, ease: "linear" }}
        className="absolute inset-[-150%] bg-[conic-gradient(from_90deg_at_50%_50%,#06B6D4_0%,#6366F1_35%,#10B981_65%,#06B6D4_100%)]"
      />
      <div className={cn("relative z-10 rounded-[14.5px] bg-[#060B19]", className)}>{children}</div>
    </div>
  );
}

/**
 * Aceternity UI HoverEffect grid with shared layoutId glowing backdrop.
 */
export function HoverEffectGrid<T extends { id: string }>({
  items,
  renderItem,
  className,
}: {
  items: T[];
  renderItem: (item: T, hovered: boolean) => React.ReactNode;
  className?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <div className={cn("grid gap-4 md:grid-cols-3", className)}>
      {items.map((item, idx) => (
        <div
          key={item.id}
          onMouseEnter={() => setHoveredIdx(idx)}
          onMouseLeave={() => setHoveredIdx(null)}
          className="relative p-2"
        >
          {hoveredIdx === idx && (
            <motion.span
              layoutId="aceternity-hover-bg"
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="absolute inset-0 rounded-3xl bg-gradient-to-br from-indigo-500/20 via-cyan-500/15 to-emerald-500/15 border border-indigo-400/30"
            />
          )}
          <div className="relative z-10 h-full">{renderItem(item, hoveredIdx === idx)}</div>
        </div>
      ))}
    </div>
  );
}
