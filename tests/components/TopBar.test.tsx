import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import TopBar from "@/components/TopBar";

describe("<TopBar />", () => {
  it("renderiza a marca Phantom como link pra raiz", () => {
    render(<TopBar />);
    const brand = screen.getByRole("link", { name: /phantom/i });
    expect(brand).toHaveAttribute("href", "/");
  });

  it("possui link Início pra raiz e não expõe nav de Setores", () => {
    render(<TopBar />);
    expect(screen.getByRole("link", { name: /início/i })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("link", { name: /setores/i })).toBeNull();
  });

  it("exibe indicador de status 'online'", () => {
    render(<TopBar />);
    expect(screen.getByText(/online/i)).toBeInTheDocument();
  });
});
