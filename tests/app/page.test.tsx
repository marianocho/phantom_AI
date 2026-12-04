import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Home from "@/app/page";
import { SECTORS } from "@/lib/sectors";

vi.mock("@/components/ConstellationField", () => ({
  default: () => null,
}));
vi.mock("@/components/PhantomCore", () => ({
  default: () => <div data-testid="phantom-core" />,
}));

describe("<Home /> (landing)", () => {
  it("renderiza a seção Phantom com o título e o core", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: /^phantom$/i })).toBeInTheDocument();
    expect(screen.getByTestId("phantom-core")).toBeInTheDocument();
  });

  it("renderiza a seção Setores com todos os 4 setores juntos", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: /a equipe/i })).toBeInTheDocument();
    for (const s of SECTORS) {
      expect(screen.getByRole("heading", { name: s.codename })).toBeInTheDocument();
    }
  });

  it("cada setor é um link pra rota correta", () => {
    render(<Home />);
    for (const s of SECTORS) {
      const link = screen.getByRole("link", { name: new RegExp(s.name, "i") });
      expect(link).toHaveAttribute("href", s.href);
    }
  });

  it("landing fluída: sem container scroll-snap e sem nav lateral", () => {
    const { container } = render(<Home />);
    expect(container.querySelector(".scroll-stations")).toBeNull();
    expect(container.querySelector("section.station")).toBeNull();
    expect(container.querySelector('nav[aria-label="Estações da landing"]')).toBeNull();
  });
});
