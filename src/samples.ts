import type { Work } from "./catalog.ts";

function cover(title: string, sky: string, hills: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 430">
 <rect width="360" height="430" fill="${sky}"/>
 <circle cx="212" cy="222" r="81" fill="#ffdc90"/>
 <path fill="${hills}" d="M0 200L155 285 360 186V430H0Z"/>
 <path fill="#122843" d="M0 266L212 363 360 286V430H0Z"/>
 <path fill="none" stroke="#fff" d="M12 12H348V418H12Z"/>
 <text x="180" y="94" font-size="38" font-weight="bold" fill="white" text-anchor="middle">${title}</text>
 </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
export const samples: Work[] = [
  {
    id: "sea",
    title: "潮風の航路",
    players: "2〜4人",
    playTimeMin: 30,
    playTimeMax: 45,
    cover: cover("潮風の航路", "#2679a2", "#164d72"),
  },
  {
    id: "moon",
    title: "月夜の観測所",
    players: "1〜5人",
    playTimeMax: 25,
    cover: cover("月夜の観測所", "#4c4983", "#302f58"),
  },
  {
    id: "wood",
    title: "森の足あと",
    players: "3〜6人",
    playTimeMax: 10,
    cover: cover("森の足あと", "#227672", "#154955"),
  },
  { id: "town", title: "小さな街の郵便局", playTimeMax: null },
];
