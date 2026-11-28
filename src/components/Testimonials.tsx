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
 * every 5s and loops forever. One card (plus the next one peeking in) on
 * phones, two side by side from 810px.
 *
 *   card     the project's screenshot fading into white, the client's logo
 *            sitting on its edge, the one-line result, the quote (with the
 *            orange quote marks the project pages use), then the client and a
 *            round arrow. The whole card links to the case study
 *   loop     the reviews are laid out three times over and the row rests on
 *            the middle set, so there's always a card on either side. After
 *            each slide it jumps (invisibly) back into the middle set, so it
 *            never runs out or rewinds
 *   input    drag/swipe the row (it follows the finger, then settles on the
 *            nearest card in the swipe's direction), or tap a dot. Hovering,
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

function Card({ t, hidden }: { t: Item; hidden: boolean }) {
  return (
    <li
      aria-hidden={hidden || undefined}
      className={`w-[85%] shrink-0 list-none rounded-3xl bg-white/50 p-2.5 min-[810px]:w-[calc(50%-16px)] ${RING}`}
    >
      <Link
        href={`/work/${t.project}`}
        tabIndex={hidden ? -1 : undefined}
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
  const loops = n > 1;
  const row = loops ? [...items, ...items, ...items] : items;

  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const inView = useInView(root, { amount: 0.3 });
  const x = useMotionValue(0);
  /** Card index along the tripled row; within the middle set at rest. */
  const pos = useRef(0);
  const sliding = useRef<AnimationPlaybackControls | null>(null);
  /** Where a drag started, so it can settle relative to that card. */
  const dragFrom = useRef(0);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  /** Set by a swipe, so the click that ends it doesn't open the card. */
  const swiped = useRef(false);

  /** Distance from one card to the next: card width plus the gap. */
  const step = useCallback(() => {
    const el = track.current;
    const card = el?.children[0] as HTMLElement | undefined;
    if (!el || !card) return 0;
    return card.offsetWidth + parseFloat(getComputedStyle(el).columnGap || "0");
  }, []);

  /** Line the row up on `pos` without animating. */
  const snap = useCallback(() => x.set(-pos.current * step()), [step, x]);

  const go = useCallback(
    (to: number) => {
      if (!loops) return;
      sliding.current?.stop();
      pos.current = to;
      setActive(((to % n) + n) % n);
      const slide = animate(x, -to * step(), { duration: reduce ? 0 : 0.8, ease: expoOut });
      sliding.current = slide;
      slide.then(() => {
        // Stopped by a drag or a newer slide: that one settles the row.
        if (sliding.current !== slide) return;
        // Slid out of the middle set: jump to the identical card inside it.
        if (pos.current >= 2 * n) pos.current -= n;
        else if (pos.current < n) pos.current += n;
        snap();
      });
    },
    [loops, n, reduce, step, snap, x],
  );

  // Start on the middle set. It shows exactly what the server rendered (the
  // sets are identical), but now there's a copy to the left as well.
  useLayoutEffect(() => {
    if (!loops) return;
    pos.current = n;
    snap();
  }, [loops, n, snap]);

  useEffect(() => {
    if (!loops || reduce || paused || !inView) return;
    const id = setInterval(() => go(pos.current + 1), ROTATE_MS);
    return () => clearInterval(id);
  }, [loops, reduce, paused, inView, go]);

  // Card widths are fluid: line the row up again when the width changes.
  // Only the width: phones fire "resize" whenever the address bar slides in
  // or out while scrolling, and re-aligning then made the row jump.
  useEffect(() => {
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      sliding.current?.stop();
      snap();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [snap]);

  const onDragStart = () => {
    sliding.current?.stop();
    sliding.current = null;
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
                loops ? "cursor-grab active:cursor-grabbing" : ""
              }`}
              style={{ x }}
              // Follows the finger sideways; vertical swipes still scroll the page.
              drag={loops ? "x" : false}
              dragMomentum={false}
              dragElastic={0}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
            >
              {row.map((t, i) => (
                <Card key={`${t.name}-${i}`} t={t} hidden={loops && (i < n || i >= 2 * n)} />
              ))}
            </motion.ul>
          </div>

          {loops && (
            <div className="mt-8 flex justify-center gap-2">
              {items.map((t, i) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => go(n + i)}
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
