import * as React from "react";

type LogoMarkProps = React.SVGProps<SVGSVGElement>;

export const LogoMark = ({ className, ...props }: LogoMarkProps) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    className={className}
    {...props}
  >
    <defs>
      <radialGradient id="g" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="currentColor" stopOpacity="1" />
        <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="9" opacity="0.18" fill="url(#g)" />
    <path d="M3 12a9 9 0 0 1 9-9" opacity="0.6" />
    <path d="M21 12a9 9 0 0 1-9 9" opacity="0.6" />
    <path d="M6 12c0-3.314 2.686-6 6-6s6 2.686 6 6" opacity="0.9" />
    <path d="M7.5 12c0-2.485 2.015-4.5 4.5-4.5s4.5 2.015 4.5 4.5" />
    <circle cx="12" cy="12" r="1.6" />
    <path d="M12 3v4" opacity="0.9" />
    <path d="M21 12h-4" opacity="0.9" />
    <path d="M12 21v-4" opacity="0.9" />
    <path d="M3 12h4" opacity="0.9" />
  </svg>
);

export default LogoMark;
