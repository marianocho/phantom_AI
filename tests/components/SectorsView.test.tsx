import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import SectorsView from "@/components/SectorsView";
import { SECTORS } from "@/lib/sectors";

describe("<SectorsView />", () => {
  it("renderiza um card por setor com codinome + role + nome + tagline", () => {
    render(<SectorsView />);
    for (const s of SECTORS) {
      expect(screen.getByRole("heading", { name: s.codename })).toBeInTheDocument();
      expect(screen.getByText(s.role)).toBeInTheDocument();
      expect(screen.getByText(s.name)).toBeInTheDocument();
      expect(screen.getByText(s.tagline)).toBeInTheDocument();
    }
  });

  it("cada card é um link pra rota correta do setor", () => {
    render(<SectorsView />);
    for (const s of SECTORS) {
      const link = screen.getByRole("link", { name: new RegExp(`${s.name}.*${s.role}`, "i") });
      expect(link).toHaveAttribute("href", s.href);
    }
  });

  it("renderiza um título de seção e descreve a equipe", () => {
    render(<SectorsView />);
    expect(screen.getByRole("heading", { name: /a equipe/i })).toBeInTheDocument();
    expect(screen.getByText(/04 ramos/i)).toBeInTheDocument();
  });

  it("exibe contador 01-04 numerando os setores", () => {
    render(<SectorsView />);
    for (let i = 1; i <= SECTORS.length; i++) {
      expect(screen.getByText(String(i).padStart(2, "0"))).toBeInTheDocument();
    }
  });
});
