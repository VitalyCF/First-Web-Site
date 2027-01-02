// The registration marks and detector rings echo the grooves of Side A.
// This is original decorative artwork, independent of any research content.
export const physicsProject = {
  id: 'physics',
  title: 'Physics research',
  topic: 'In progress',
  html: `<figure class="sd-physics">
    <svg viewBox="0 0 640 390" fill="none" aria-hidden="true">
      <defs>
        <pattern id="sd-paper-dots" x="0" y="3" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle r="1.2" fill="currentColor" opacity=".22" cx="8" cy="8"/>
        </pattern>
        <clipPath id="sd-chamber"><circle r="171"/></clipPath>
        <path id="sd-spiral" d="M0 0C71 -3 106 -61 75 -95C45 -127 1 -87 24 -62C44 -41 69 -67 51 -79C39 -86 32 -71 41 -68"/>
        <path id="sd-track" pathLength="100" d="M0 0C83 -10 171 38 139 93C104 153 38 91 73 59C99 35 128 62 111 82C99 96 81 82 92 71"/>
      </defs>
      <rect x="2" y="2" width="636" height="386" fill="url(#sd-paper-dots)"/>
      <g transform="translate(320 195)" stroke="currentColor">
        <path opacity=".6" d="M-320 -185h20m-10 -10v20M320 -185h-20m10 -10v20M-320 185h20m-10 -10v20M320 185h-20m10 -10v20"/>
        <circle r="181" opacity=".36"/>
        <circle r="176" stroke-dasharray="1 5.14" stroke-width="4" opacity=".62"/>
        <circle r="171" fill="currentColor"/>
        <path d="M-320 0H320M0 -195V195" opacity=".4"/>
        <g clip-path="url(#sd-chamber)" stroke="var(--paper)">
          <g opacity=".17">
            <circle r="163"/><circle r="146"/><circle r="112"/><circle r="79"/><circle r="39"/>
            <path d="M-172 0H172M0 -172V172M-130 -130L130 130M130 -130L-130 130"/>
          </g>
          <circle r="151" stroke-dasharray="1 6.9" opacity=".5" stroke-width="4"/>
          <g opacity=".55" stroke-dasharray="1 4" stroke-linecap="round" stroke-width="1.6">
            <use href="#sd-spiral" transform="rotate(71) scale(1.34)"/>
            <use href="#sd-spiral" transform="rotate(188) scale(1.13)"/>
            <use href="#sd-spiral" transform="rotate(317) scale(.73)"/>
            <path d="M0 0Q-128 -68 -186 -24M0 0Q-56 58 -191 46M0 0Q10 169 34 172M0 0Q42 105 13 182M0 0Q90 -49 138 -113"/>
          </g>
          <path d="M0 0Q-144 19 -186 -31M0 0Q-128 36 -168 128M0 0Q92 120 68 171M0 0Q63 -72 162 -111M0 0Q74 -64 170 -79"/>
          <g stroke-width="1.8">
            <use href="#sd-spiral"/>
            <use href="#sd-spiral" transform="rotate(56) scale(.6)"/>
            <use href="#sd-spiral" transform="rotate(140) scale(.84)"/>
            <use href="#sd-spiral" transform="rotate(200) scale(1 -1)"/>
            <use href="#sd-spiral" transform="rotate(251) scale(1.35)"/>
          </g>
          <use href="#sd-track" stroke="var(--accent)" stroke-width="3"/>
          <use href="#sd-track" class="sd-trace" stroke-linecap="round" stroke-width="7" stroke-dasharray=".1 100"/>
          <circle r="10" stroke="none" fill="var(--accent)"/>
          <circle r="4" stroke="none" fill="var(--paper)"/>
        </g>
      </g>
    </svg>
    <figcaption>Under construction</figcaption>
  </figure>`,
};
