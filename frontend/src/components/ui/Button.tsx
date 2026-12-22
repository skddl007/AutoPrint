import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        primary:
          "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm hover:from-indigo-500 hover:to-blue-500 hover:-translate-y-px",
        secondary: "bg-slate-900 text-white shadow-sm hover:bg-slate-800 hover:-translate-y-px",
        outline:
          "border border-slate-200 bg-white text-slate-900 shadow-xs hover:bg-slate-50 hover:border-slate-300",
        darkOutline:
          "border border-slate-700/90 bg-slate-900/70 text-slate-100 hover:bg-slate-800 hover:border-indigo-400/50",
        ghost: "text-slate-700 hover:bg-slate-900/5 hover:text-slate-950",
        darkGhost: "text-slate-300 hover:bg-white/10 hover:text-white",
        danger: "bg-rose-600 text-white shadow-sm hover:bg-rose-700",
        dangerOutline: "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
        white: "bg-white text-slate-950 shadow-sm hover:bg-slate-100 hover:-translate-y-px",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-lg",
        md: "h-10 px-4 py-2",
        lg: "h-12 px-6 text-[15px]",
        icon: "h-9 w-9",
      },
      fullWidth: {
        true: "w-full",
        false: "",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
      fullWidth: false,
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, fullWidth, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";
