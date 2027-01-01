const paths = {
  people: "M9 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6 M2 21v-2q0-6 7-6t7 6v2M16 4q5 3 0 6m2 4q4 1 4 6",
  clock: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20 M12 6v6l4 2",
  note: "M9 17V5l11-2v12M9 9l11-2M9 18a3 2.5 0 1 0-6 0 3 2.5 0 1 0 6 0M20 16a3 2.5 0 1 0-6 0 3 2.5 0 1 0 6 0",
  pause: "M8 5v14M16 5v14",
  external: "M5 19 19 5M6 5h13v13",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="1.1em"
      height="1.1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "pause" ? 4 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
