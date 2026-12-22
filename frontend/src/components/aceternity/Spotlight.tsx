import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Aceternity-inspired diagonal SVG Spotlight beam.
 */
export function Spotlight({
  className,
  fill = "rgba(99, 102, 241, 0.28)",
}: {
  className?: string;
  fill?: string;
}) {
  return (
    <motion.svg
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      className={cn("pointer-events-none absolute z-0 h-[140%] w-[138%] lg:w-[84%]", className)}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 3787 2842"
      fill="none"
      aria-hidden="true"
    >
      <g filter="url(#spotlight-blur)">
        <ellipse
          cx="1924.71"
          cy="273.501"
          rx="1924.71"
          ry="273.501"
          transform="matrix(-0.822377 -0.568943 -0.568943 0.822377 3631.88 2291.09)"
          fill={fill}
        />
      </g>
      <defs>
        <filter
          id="spotlight-blur"
          x="0.860352"
          y="0.838989"
          width="3785.16"
          height="2840.26"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feFlood floodOpacity="0" result="BackgroundImageFix" />
          <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
          <feGaussianBlur stdDeviation="151" result="effect1_foregroundBlur" />
        </filter>
      </defs>
    </motion.svg>
  );
}

/**
 * Aceternity-inspired animated SVG Grid Beams.
 */
export function BackgroundBeams({ className }: { className?: string }) {
  const paths = [
    "M-50 180 C 240 40, 480 280, 820 120 C 1100 10, 1280 220, 1520 90",
    "M-80 340 C 260 220, 560 440, 920 260 C 1180 140, 1340 320, 1560 210",
    "M-40 500 C 310 380, 620 560, 960 400 C 1220 290, 1380 450, 1580 360",
  ];

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden="true">
      <svg className="h-full w-full opacity-55" viewBox="0 0 1440 600" fill="none" preserveAspectRatio="none">
        {paths.map((d, i) => (
          <g key={d}>
            <path d={d} stroke="rgba(148, 163, 184, 0.08)" strokeWidth="1.2" />
            <motion.path
              d={d}
              stroke={`url(#beam-grad-${i})`}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="220 1200"
              initial={{ strokeDashoffset: 0 }}
              animate={{ strokeDashoffset: -1420 }}
              transition={{
                duration: 7 + i * 2.2,
                repeat: Infinity,
                ease: "linear",
                delay: i * 1.1,
              }}
            />
          </g>
        ))}
        <defs>
          <linearGradient id="beam-grad-0" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#06B6D4" stopOpacity="0" />
            <stop offset="50%" stopColor="#06B6D4" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="beam-grad-1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366F1" stopOpacity="0" />
            <stop offset="50%" stopColor="#818CF8" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="beam-grad-2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0" />
            <stop offset="50%" stopColor="#22D3EE" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
