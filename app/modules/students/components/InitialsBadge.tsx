import { getInitials } from "../utils/format";

/** Initials circle of the detail panels, in the tone of the status. Always one line: wide letters (MM, WM) are drawn smaller. */
export function InitialsBadge({ name, tone }: { name: string; tone?: string }) {
  const initials = getInitials(name);
  const wide = (initials.match(/[MW]/g)?.length ?? 0) > 1;
  return (
    // `p-0!`: `.institutional-status` brings the side padding of the status pills, which leaves no room for two letters.
    <span data-tone={tone}
      className={`institutional-status grid size-14 shrink-0 place-items-center p-0! font-bold whitespace-nowrap ${wide ? "text-base" : "text-xl"}`}>
      {initials}
    </span>
  );
}
