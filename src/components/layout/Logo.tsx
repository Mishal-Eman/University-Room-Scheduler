import React from "react";

interface LogoProps {
  className?: string;
  /** "full" = seal + UMSURA wordmark, "mark" = seal only */
  variant?: "full" | "mark";
}

const Logo: React.FC<LogoProps> = ({ className = "h-10", variant = "full" }) => (
  <img
    src={variant === "full" ? "/logo.png" : "/logo-mark.png"}
    alt="Universitas Muhammadiyah Surabaya"
    className={`${className} w-auto object-contain select-none`}
    draggable={false}
  />
);

export default Logo;
