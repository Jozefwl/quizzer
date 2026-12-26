/**
 * Flat hills, trees and two colleagues with an opinion. Colours come from the theme.
 * Everything stands in the right half: the left one is behind the device preview,
 * and a phone shows only the right part.
 */
export function Landscape() {
  return (
    <svg className="landscape" viewBox="0 0 1440 300" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <path className="hill-far" d="M0 150C180 70 330 90 520 140S900 60 1100 110s250 30 340 0v190H0Z" />
      <path className="hill-mid" d="M0 210c200-70 420-40 640 0s420-60 800-20v110H0Z" />
      <g className="tree"><path className="trunk" d="M842 252v-66" /><ellipse cx="842" cy="158" rx="26" ry="42" /></g>
      <g className="tree"><path className="trunk" d="M896 254v-40" /><ellipse cx="896" cy="194" rx="18" ry="30" /></g>
      <g className="tree"><path className="trunk" d="M1296 214v-70" /><ellipse cx="1296" cy="112" rx="28" ry="46" /></g>
      <g className="tree"><path className="trunk" d="M1238 216v-38" /><circle cx="1238" cy="158" r="24" /></g>
      <path className="hill-near" d="M0 262c260-50 520-30 760-6s460-10 680-20v64H0Z" />
      <g className="person">
        <path className="leg" d="M1070 252l-6-44M1090 252l4-44" />
        <path className="body-a" d="M1056 212c-4-34 4-54 24-54s28 20 24 54Z" />
        <path className="arm" d="M1098 172c16-2 24-12 28-28" />
        <circle className="skin" cx="1080" cy="142" r="11" />
        <path className="bubble" d="M1112 92h52a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8h-32l-12 10v-10h-8a8 8 0 0 1-8-8v-20a8 8 0 0 1 8-8Z" />
        <path className="bubble-line" d="M1116 104h42M1116 115h26" />
      </g>
      <g className="person">
        <path className="leg" d="M998 256l2-46M1018 256l6-46" />
        <path className="body-b" d="M986 214c-6-36 4-58 24-58s30 22 24 58Z" />
        <path className="arm" d="M992 176c-14 4-22 14-22 28" />
        <circle className="skin" cx="1010" cy="139" r="11" />
        <rect className="device" x="960" y="196" width="14" height="22" rx="3" />
      </g>
    </svg>
  );
}
