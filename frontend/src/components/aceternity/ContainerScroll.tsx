import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";

/**
 * Aceternity UI ContainerScroll: 3D perspective scroll-driven device showcase.
 */
export function ContainerScroll({
  titleComponent,
  children,
}: {
  titleComponent?: React.ReactNode;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "center center"],
  });

  const rotate = useTransform(scrollYProgress, [0, 1], [16, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.95, 1]);
  const translate = useTransform(scrollYProgress, [0, 1], [28, 0]);

  return (
    <div ref={containerRef} className="relative flex flex-col items-center justify-center pt-6 pb-8">
      {titleComponent && <div className="mb-6 w-full max-w-5xl text-center">{titleComponent}</div>}
      <div className="w-full max-w-5xl" style={{ perspective: "1200px" }}>
        <motion.div
          style={{
            rotateX: rotate,
            scale,
            y: translate,
          }}
          className="mx-auto w-full rounded-[28px] border border-slate-700/80 bg-slate-900/90 p-2.5 shadow-[0_25px_70px_-15px_rgba(79,70,229,0.35)] backdrop-blur-md sm:p-4"
        >
          <div className="overflow-hidden rounded-[20px] border border-slate-800 bg-[#030712]">{children}</div>
        </motion.div>
      </div>
    </div>
  );
}
