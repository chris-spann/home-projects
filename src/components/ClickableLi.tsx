"use client";
// <li> that opens `href` when clicked anywhere (except on its own links/buttons/selects).
// Lets server-rendered lists get whole-row navigation without becoming client components.
import { useRowLink } from "@/components/useRowLink";

export default function ClickableLi({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { rowProps } = useRowLink();
  return (
    <li {...rowProps(href)} className={`cursor-pointer ${className ?? ""}`}>
      {children}
    </li>
  );
}
