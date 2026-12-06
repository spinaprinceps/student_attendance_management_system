import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ErrorState, Loading } from "../src/components/ui/Feedback";

it("announces loading and useful errors accessibly", () => {
  const view = render(<Loading />);
  expect(screen.getByRole("status")).toHaveAccessibleName("Loading");
  view.rerender(<ErrorState error={new Error("Connection failed")} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Connection failed");
});
