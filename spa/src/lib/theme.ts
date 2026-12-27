import { useLayoutEffect } from "react";

/** Residents: dark and calm. Committee: light and dense. The colours are in themes.css. */
export type Theme = "resident" | "committee";

/** Sets the theme of the whole page. The theme from before comes back when the component goes. */
export function useTheme(theme: Theme): void {
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    const previous = dataset.theme ?? "resident";
    dataset.theme = theme;
    return () => {
      dataset.theme = previous;
    };
  }, [theme]);
}
