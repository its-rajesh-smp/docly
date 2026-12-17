"use client";
import { useState, useEffect } from "react";
import { Layers } from "lucide-react";
const links = { overview: "Overview", features: "Features", faq: "FAQ" };
export default function Nav({ app }) {
  const [active, set] = useState("overview");
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) set(e.target.id);
      },
      { rootMargin: "0px 0px -60% 0px" },
    );
    Object.keys(links).forEach((id) =>
      observer.observe(document.getElementById(id)),
    );
    return () => observer.disconnect();
  }, []);
  return (
    <nav>
      <a href="#overview" className="brand">
        <Layers />
        Docly
      </a>
      <div>
        {Object.entries(links).map(([id, label]) => (
          <a
            key={id}
            aria-current={active === id ? "location" : undefined}
            href={"#" + id}
          >
            {label}
          </a>
        ))}
      </div>
      <a className="button" href={app + "/sign-in"}>
        Sign in
      </a>
    </nav>
  );
}
