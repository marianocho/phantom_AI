import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import PhantomCore from "@/components/PhantomCore";

describe("<PhantomCore />", () => {
  it("renderiza um canvas para o wireframe + svg dos anéis orbitais", () => {
    const { container } = render(<PhantomCore size={200} />);
    expect(container.querySelector("canvas")).not.toBeNull();
    const rings = container.querySelectorAll("svg circle");
    expect(rings.length).toBeGreaterThanOrEqual(2);
  });

  it("respeita o tamanho passado e marca como decorativo", () => {
    const { container } = render(<PhantomCore size={140} />);
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.style.width).toBe("140px");
    expect(wrapper.style.height).toBe("140px");
    expect(wrapper.getAttribute("aria-hidden")).not.toBeNull();
  });
});
