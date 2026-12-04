import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import SectorIcon from "@/components/SectorIcon";
import type { Sector } from "@/lib/sectors";

const ICONS: Sector["icon"][] = ["atlas", "aurora", "echo", "vault"];

describe("<SectorIcon />", () => {
  it.each(ICONS)("renderiza um <svg> aria-hidden para '%s'", (icon) => {
    const { container } = render(<SectorIcon icon={icon} className="h-5 w-5" />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("aria-hidden")).not.toBeNull();
    expect(svg?.getAttribute("class")).toContain("h-5");
  });

  it("não compartilha o mesmo path entre ícones diferentes", () => {
    const sigs = new Set<string>();
    for (const icon of ICONS) {
      const { container } = render(<SectorIcon icon={icon} />);
      sigs.add(container.innerHTML);
    }
    expect(sigs.size).toBe(ICONS.length);
  });
});
