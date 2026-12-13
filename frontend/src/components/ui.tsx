import { ArrowDown, ArrowLeft, ArrowRight, CircleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useLanguage } from "../i18n/context";

function DirectionalArrow({ back = false }: { back?: boolean }) {
  const { language } = useLanguage();
  const pointsLeft = back ? language === "en" : language === "ar";
  const Arrow = pointsLeft ? ArrowLeft : ArrowRight;
  return <Arrow size={18} aria-hidden="true" />;
}

export function ActionLink({
  to,
  children,
  variant = "primary",
  icon = "forward",
  className = "",
  state,
}: {
  to: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "outline";
  icon?: "forward" | "back" | "down" | "none";
  className?: string;
  state?: { fromWelcome: boolean };
}) {
  return (
    <Link
      to={to}
      state={state}
      className={`button button--${variant} ${className}`}
    >
      {icon === "back" && <DirectionalArrow back />}
      {children}
      {icon === "forward" && <DirectionalArrow />}
      {icon === "down" && <ArrowDown size={16} aria-hidden="true" />}
    </Link>
  );
}

export function SectionHeading({
  label,
  title,
  body,
}: {
  label: string;
  title: string;
  body?: string;
}) {
  return (
    <div className="section-heading">
      <p className="eyebrow">{label}</p>
      <h2>{title}</h2>
      {body && <p className="section-description">{body}</p>}
    </div>
  );
}

export function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="icon-tile">
      <Icon size={23} strokeWidth={1.6} aria-hidden="true" />
    </span>
  );
}

export function LoadingIndicator() {
  return (
    <div
      className="route-loading"
      role="progressbar"
      aria-label="جارٍ التحميل / Loading"
    />
  );
}

export function PreviewState({
  icon = CircleAlert,
  title,
  body,
}: {
  icon?: LucideIcon;
  title: string;
  body: string;
}) {
  return (
    <div className="preview-state">
      <IconTile icon={icon} />
      <h1>{title}</h1>
      <p>{body}</p>
    </div>
  );
}
