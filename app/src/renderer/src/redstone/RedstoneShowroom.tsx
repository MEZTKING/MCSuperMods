/**
 * The Redstone showroom (ADR 0138; plan `docs/PLAN-game-studio.md` section 6d, F4 and F5): a view
 * of its own, loaded lazily like the Modpack Studio, reached from Help > **Redstone showroom**,
 * Home's row **Learn**, the palette and search. B901 made this file as an empty stub that nothing
 * imports, so the showroom is not reachable; B907 fills it (the cards, the detail with the
 * contraption running live, and the three buttons) and B911 wires it in.
 *
 * @packageDocumentation
 */

/** What the app hands the showroom. */
export interface RedstoneShowroomProps {
  /** Closes the view. */
  readonly onClose: () => void;
}

/** The Redstone showroom: renders nothing until B907. */
export default function RedstoneShowroom(_props: RedstoneShowroomProps): null {
  return null;
}
