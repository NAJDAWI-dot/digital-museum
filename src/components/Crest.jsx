import React, { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import './Crest.css';

// What each room's crest holds, drawn on a 48-unit field.
const SIGNS = {
  arch: <path d="M14 36V22a10 10 0 0 1 20 0v14M18 36V22a6 6 0 0 1 12 0v14M11 36h26" />,
  gear: (
    <>
      <circle cx="24" cy="24" r="5" />
      <circle cx="24" cy="24" r="9.5" />
      <path d="M24 10.5v4M24 33.5v4M10.5 24h4M33.5 24h4M14.5 14.5l2.8 2.8M30.7 30.7l2.8 2.8M33.5 14.5l-2.8 2.8M17.3 30.7l-2.8 2.8" />
    </>
  ),
  code: <path d="M19 17l-7 7 7 7M29 17l7 7-7 7M26 14l-4 20" />,
  road: <path d="M24 11l3.2 9.8L37 24l-9.8 3.2L24 37l-3.2-9.8L11 24l9.8-3.2zM24 19v10M19 24h10" />,
  hands: <path d="M24 35S12 28.5 12 20.5A6 6 0 0 1 24 18a6 6 0 0 1 12 2.5C36 28.5 24 35 24 35zM24 18v17" />,
  quill: <path d="M34 12C24 13 17 20 15 33M34 12c0 9-6 16-17 16M13 37h22" />,
};

/* The ornament over a room's title: a fan of rays, the room's sign, and a line
   reaching out across the wall. It draws itself as the visitor arrives. */
export default function Crest({ sign, centered = false }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, margin: '0px 0px -12% 0px' });
  return (
    <div ref={ref} className={`crest ${centered ? 'crest--centered' : ''} ${seen ? 'is-drawn' : ''}`} aria-hidden="true">
      {centered && <i className="crest-line crest-line--back" />}
      <svg viewBox="0 0 88 60" width="88" height="60" fill="none">
        <g className="crest-rays">
          {Array.from({ length: 11 }, (_, i) => {
            const a = Math.PI * (1 - i / 10);
            const long = i % 2 ? 36 : 42;
            const x = Math.cos(a), y = -Math.sin(a);
            return (
              <motion.line
                key={i}
                x1={44 + x * 25} y1={46 + y * 25} x2={44 + x * long} y2={46 + y * long}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={seen ? { pathLength: 1, opacity: 1 } : undefined}
                transition={{ duration: 0.7, delay: 0.35 + Math.abs(i - 5) * 0.06, ease: [0.16, 1, 0.3, 1] }}
              />
            );
          })}
        </g>
        <path className="crest-draw" pathLength="1" d="M22 46a22 22 0 0 1 44 0M17 46h54M28 51h32M36 56h16" />
        <g className="crest-sign" transform="translate(26 16.5) scale(.75)">{SIGNS[sign]}</g>
      </svg>
      <i className="crest-line" />
    </div>
  );
}
