import { useLocation } from "react-router-dom";
import { MessageCircle } from "lucide-react";

export function WhatsAppFloat() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/platform/")) return null;

  return (
    <a
      id="wa-float"
      href={`https://wa.me/919982385483?text=${encodeURIComponent("Hi, I need help with ScantoAutoPrint.")}`}
      target="_blank"
      rel="noopener noreferrer"
      title="Need help? Chat on WhatsApp (9982385483)"
      aria-label="Chat on WhatsApp for help: 9982385483"
      className="noprint fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-elevated transition-all hover:bg-emerald-700 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
    >
      <MessageCircle className="h-4 w-4" aria-hidden="true" />
      <span>Help · WhatsApp</span>
    </a>
  );
}
