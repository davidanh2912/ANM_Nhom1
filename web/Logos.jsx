import React from "react";
import {
  faGithub,
  faFacebook,
  faSpotify,
  faLinkedin,
  faAmazon,
  faDiscord,
  faApple,
  faPaypal,
} from "@fortawesome/free-brands-svg-icons";
const icons = {
  github: [faGithub, "#18181c"],
  facebook: [faFacebook, "#1877f2"],
  spotify: [faSpotify, "#1ed760"],
  linkedin: [faLinkedin, "#0a66c2"],
  amazon: [faAmazon, "#10151c"],
  discord: [faDiscord, "#5865f2"],
  apple: [faApple, "#131415"],
  paypal: [faPaypal, "#003087"],
};
export function Logo({ record }) {
  let host;
  try {
    host = new URL(record.url).hostname.replace(/^www\./, "").split(".");
  } catch {
    host = [];
  }
  const key = host.length === 2 && host[1] === "com" ? host[0] : "";
  const [icon, color] = Object.hasOwn(icons, key) ? icons[key] : [];
  let svg;
  if (icon)
    svg = (
      <svg viewBox={"0 0 " + icon.icon[0] + " " + icon.icon[1]}>
        <path fill={color} d={icon.icon[4]} />
      </svg>
    );
  else if (key === "google")
    svg = (
      <svg viewBox="0 0 24 24">
        <path
          fill="#4285f4"
          d="M23.5 12.27c0-.85-.07-1.67-.21-2.45H12v4.64h6.44a5.5 5.5 0 0 1-2.39 3.58v3h3.86c2.26-2.09 3.59-5.16 3.59-8.77"
        />
        <path
          fill="#34a853"
          d="M12 24c3.24 0 5.96-1.07 7.94-2.94l-3.89-3.02c-1.08.72-2.46 1.15-4.05 1.15-3.13 0-5.78-2.1-6.73-4.95h-4v3.11A12 12 0 0 0 12 24"
        />
        <path
          fill="#fbbc05"
          d="M5.27 14.24a7.2 7.2 0 0 1 0-4.48V6.65h-4a12 12 0 0 0 0 10.7Z"
        />
        <path
          fill="#ea4335"
          d="M12 4.81c1.76 0 3.34.6 4.58 1.79L20 3.18A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.27 6.65l4 3.11C6.22 6.91 8.87 4.81 12 4.81"
        />
      </svg>
    );
  else if (key === "figma")
    svg = (
      <svg viewBox="0 0 30 30">
        <rect x="5" width="20" height="10" rx="5" fill="#ff7262" />
        <path fill="#f24e1e" d="M15 0v10h-5a5 5 0 0 1 0-10z" />
        <circle cx="20" cy="15" r="5" fill="#1abcfe" />
        <path fill="#a259ff" d="M15 10v10h-5a5 5 0 0 1 0-10z" />
        <path fill="#0acf83" d="M15 20v5a5 5 0 1 1-5-5z" />
      </svg>
    );
  else if (key === "netflix")
    svg = (
      <svg viewBox="0 0 32 32">
        <rect width="32" height="32" rx="7" fill="#101012" />
        <path fill="#b20710" d="M10 5h4.5v21L10 27zm7.5 0H22v22l-4.5-1z" />
        <path fill="#e50914" d="M10 5h4.5L22 27l-4.5-1Z" />
      </svg>
    );
  else if (key === "microsoft")
    svg = (
      <svg viewBox="0 0 21 21">
        <path fill="#f35325" d="M0 0h10v10H0z" />
        <path fill="#81bc06" d="M11 0h10v10H11z" />
        <path fill="#05a6f0" d="M0 11h10v10H0z" />
        <path fill="#ffba08" d="M11 11h10v10H11z" />
      </svg>
    );
  return (
    <span
      className={"service-icon " + (svg ? "" : "initial")}
      aria-hidden="true"
    >
      {svg || record.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
