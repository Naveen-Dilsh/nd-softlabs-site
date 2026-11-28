"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls,
  type PanInfo,
} from "motion/react";
import { testimonials } from "@/lib/content";
import { PILL_SHADOW } from "@/lib/shadows";
import Eyebrow from "./Eyebrow";

/**
 * "What clients say": a row of client cards that slides along by one card
 * every 5s. One card (plus the next one peeking in) on
 * phones, two side by side from 810px.
 *
 *   card     the project's screenshot fading into white, the client's logo
 *            sitting on its edge, the one-line result, the quote (with the
 *            orange quote marks the project pages use), then the client and a
 *            round arrow. The whole card links to the case study
 *   order    each review appears once. After the last one the row slides
 *            back to the first, rather than looping round to repeat it. When
 *            every card already fits (two reviews on a wide screen) nothing
 *            moves and there are no dots
 *   input    drag/swipe the row (it follows the finger, stretching a little
 *            past either end, then settles on the nearest card in the swipe's
 *            direction), or tap a dot. Hovering,
 *            touching or focusing it pauses the autoplay, and so does
 *            scrolling it away
 *
 * Drafts (`approved: false`) only render in dev, so a review never goes live
 * before the client has signed off on it.
 */

const expoOut = [0.16, 1, 0.3, 1] as const;
const RING = "shadow-[0_0_0_8px_rgba(255,255,255,0.25),12px_16px_16px_0_rgba(0,0,0,0.1)]";
const ROTATE_MS = 5000;
const SWIPE = 50;

const items = testimonials.items.filter((t) => t.approved || process.env.NODE_ENV !== "production");
type Item = (typeof items)[number];

function MaskLine({ children, delay = 0, muted = false }: { children: string; delay?: number; muted?: boolean }) {
  const reduce = useReducedMotion();
  return (
    // The mask watches the viewport, not the line: the line starts fully
    // clipped, so it would never count as visible itself.
    <motion.span
      className={`block overflow-hidden ${muted ? "text-black/50" : ""}`}
      initial={reduce ? false : "hidden"}
      whileInView="shown"
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
    >
      <motion.span
        className="block"
        variants={{ hidden: { y: "105%" }, shown: { y: "0%" } }}
        transition={{ duration: 1, delay, ease: expoOut }}
      >
        {children}
      </motion.span>
    </motion.span>
  );
}

function Card({ t }: { t: Item }) {
  return (
    <li
      className={`w-[85%] shrink-0 list-none rounded-3xl bg-white/50 p-2.5 min-[810px]:w-[calc(50%-16px)] ${RING}`}
    >
      <Link
        href={`/work/${t.project}`}
        draggable={false}
        className="group font-display flex h-full flex-col overflow-hidden rounded-2xl bg-white text-black"
      >
        <div className="relative aspect-[16/7] overflow-hidden">
          <img
            src={t.image}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="size-full object-cover object-top transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent from-30% to-white" />
        </div>

        <figure className="m-0 flex flex-1 flex-col gap-5 px-6 pb-6 min-[810px]:px-8 min-[810px]:pb-8">
          <img
            src={t.logo}
            alt=""
            draggable={false}
            className="relative -mt-10 size-16 rounded-full bg-white object-cover ring-[6px] ring-white"
          />
          <p className="flex items-start gap-2 text-[13px] text-black/60">
            <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
            {t.highlight}
          </p>
          <blockquote className="m-0 flex-1 text-[17px] leading-[1.6] tracking-[-0.015em] min-[810px]:text-[19px]">
            <span className="text-[var(--accent)]">“</span>
            {t.quote}
            <span className="text-[var(--accent)]">”</span>
          </blockquote>
          <figcaption className="flex items-center justify-between gap-4 border-t border-black/5 pt-5">
            <span className="grid min-w-0 leading-tight">
              <span className="text-[15px] font-medium">{t.name}</span>
              <span className="text-[13px] text-black/50">{t.role}</span>
            </span>
            <span className="flex shrink-0 items-center gap-3 text-[14px]">
              <span className="hidden min-[480px]:inline">Case study</span>
              <span
                className="grid size-10 place-items-center rounded-full bg-black text-white transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-45"
                style={{ boxShadow: PILL_SHADOW }}
              >
                <svg viewBox="0 0 256 256" className="size-4 fill-current" aria-hidden>
                  <path d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z" />
                </svg>
              </span>
            </span>
          </figcaption>
        </figure>
      </Link>
    </li>
  );
}

export default function Testimonials() {
  const reduce = useReducedMotion();
  const n = items.length;

  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const inView = useInView(root, { amount: 0.3 });
  const x = useMotionValue(0);
  /** Index of the first card in view. */
  const pos = useRef(0);
  const sliding = useRef<AnimationPlaybackControls | null>(null);
  /** Where a drag started, so it can settle relative to that card. */
  const dragFrom = useRef(0);
  const [active, setActive] = useState(0);
  /** Last position the row can reach: 0 when every card already fits. */
  const [last, setLast] = useState(0);
  const [stepPx, setStepPx] = useState(0);
  const [paused, setPaused] = useState(false);
  /** Set by a swipe, so the click that ends it doesn't open the card. */
  const swiped = useRef(false);
  const moves = last > 0;

  /** Measure the card spacing and how far the row can go at this width. */
  const measure = useCallback(() => {
    const el = track.current;
    const card = el?.children[0] as HTMLElement | undefined;
    if (!el || !card) return { step: 0, last: 0 };
    const gap = parseFloat(getComputedStyle(el).columnGap || "0");
    const step = card.offsetWidth + gap;
    // n cards fill n * step - gap; the +2 absorbs sub-pixel rounding.
    const perView = Math.max(1, Math.floor((el.clientWidth + gap + 2) / step));
    return { step, last: Math.max(0, n - perView) };
  }, [n]);

  const go = useCallback(
    (to: number) => {
      const m = measure();
      const i = Math.max(0, Math.min(m.last, to));
      sliding.current?.stop();
      pos.current = i;
      setActive(i);
      sliding.current = animate(x, -i * m.step, { duration: reduce ? 0 : 0.8, ease: expoOut });
    },
    [measure, reduce, x],
  );

  // Measure once mounted, and again whenever the width changes. Only the
  // width: phones fire "resize" whenever the address bar slides in or out
  // while scrolling, and re-aligning then made the row jump.
  useLayoutEffect(() => {
    const apply = () => {
      const m = measure();
      setStepPx(m.step);
      setLast(m.last);
      pos.current = Math.min(pos.current, m.last);
      setActive(pos.current);
      sliding.current?.stop();
      x.set(-pos.current * m.step);
    };
    apply();
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      apply();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [measure, x]);

  // Next card every 5s; after the last one, back to the first.
  useEffect(() => {
    if (!moves || reduce || paused || !inView) return;
    const id = setInterval(() => go(pos.current >= last ? 0 : pos.current + 1), ROTATE_MS);
    return () => clearInterval(id);
  }, [moves, last, reduce, paused, inView, go]);

  const onDragStart = () => {
    sliding.current?.stop();
    dragFrom.current = pos.current;
    swiped.current = true;
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const swipe = info.offset.x + info.velocity.x * 0.2;
    if (swipe < -SWIPE) go(dragFrom.current + 1);
    else if (swipe > SWIPE) go(dragFrom.current - 1);
    else go(dragFrom.current);
  };

  if (n === 0) return null;
  return (
    <section
      ref={root}
      id="testimonials"
      aria-labelledby="testimonials-title"
      className="relative overflow-x-clip px-6 min-[810px]:px-12 min-[1440px]:px-[120px]"
    >
      <div className="mx-auto max-w-[1200px] py-10 min-[810px]:py-14 min-[1440px]:py-[100px]">
        <div className="mb-8 flex flex-col items-center gap-2.5 min-[810px]:mb-12">
          <Eyebrow>{testimonials.eyebrow}</Eyebrow>
          <h2
            id="testimonials-title"
            className="font-display text-center text-[28px] leading-[1.4] tracking-[-0.04em] min-[810px]:text-[40px]"
          >
            <MaskLine>{testimonials.heading[0]}</MaskLine>
            <MaskLine delay={0.08} muted>
              {testimonials.heading[1]}
            </MaskLine>
          </h2>
        </div>

        <motion.div
          initial={reduce ? false : { opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.9, ease: expoOut }}
          aria-roledescription="carousel"
          aria-label="Client reviews"
          onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPaused(false)}
          onTouchStart={() => setPaused(true)}
          onTouchEnd={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          {/* Room above and below so the cards' ring and shadow aren't clipped */}
          <div
            className="-mx-6 -my-6 overflow-hidden px-6 py-6 min-[810px]:-mx-4 min-[810px]:px-4"
            onPointerDown={() => (swiped.current = false)}
            onClickCapture={(e) => {
              if (swiped.current) {
                e.preventDefault();
                swiped.current = false;
              }
            }}
          >
            <motion.ul
              ref={track}
              className={`m-0 flex items-stretch gap-4 p-0 min-[810px]:gap-8 ${
                moves ? "cursor-grab active:cursor-grabbing" : ""
              }`}
              style={{ x }}
              // Follows the finger sideways; vertical swipes still scroll the page.
              drag={moves ? "x" : false}
              dragConstraints={{ left: -last * stepPx, right: 0 }}
              dragElastic={0.15}
              dragMomentum={false}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
            >
              {items.map((t) => (
                <Card key={t.name} t={t} />
              ))}
            </motion.ul>
          </div>

          {moves && (
            <div className="mt-8 flex justify-center gap-2">
              {Array.from({ length: last + 1 }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Review ${i + 1} of ${n}`}
                  aria-current={i === active}
                  className={`h-1.5 rounded-full transition-[width,background-color] duration-500 ${
                    i === active ? "w-8 bg-black" : "w-1.5 bg-black/20 hover:bg-black/40"
                  }`}
                />
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </section>
  );
}
