import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Editor } from './Editor';
import { PedalScene, type PedalPose } from './PedalScene';
import { project } from './showcaseData';
import type { DemoSession } from './useDemoSession';

gsap.registerPlugin(ScrollTrigger);

const openingDisplay = {
  heading: '001   IR-200',
  line: 'Studio Clean',
  footer: 'AMP       CABINET      AMBIENCE',
};
const openingPose: PedalPose = {
  yaw: -0.32,
  pitch: -0.11,
  roll: -0.1,
  shiftX: 0,
  shiftY: -0.04,
  scale: 0.92,
};

export function Cinematic({
  intro,
  focusOpening,
  session,
}: {
  intro: boolean;
  focusOpening: boolean;
  session: DemoSession;
}) {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const hardware = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const headline = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const next = useRef<HTMLAnchorElement>(null);
  const pose = useRef({ ...openingPose });
  const workflow = new URLSearchParams(location.search).has('patch') ? 'sharing' : 'cabinets';

  useLayoutEffect(() => {
    if (intro) return;
    const media = gsap.matchMedia(section);
    const animate = () => {
      const stageElement = stage.current;
      const actualHardware = hardware.current;
      if (!stageElement || !actualHardware) return;
      gsap.fromTo(
        actualHardware,
        { opacity: 0, filter: 'brightness(0.12)' },
        {
          opacity: 1,
          filter: 'brightness(1)',
          duration: 1.25,
          ease: 'power2.out',
          clearProps: 'filter',
        }
      );
      gsap.fromTo(
        [headline.current, header.current],
        { opacity: 0, y: 13 },
        {
          opacity: 1,
          y: 0,
          duration: 0.76,
          stagger: 0.17,
          delay: 0.32,
          ease: 'power2.out',
          clearProps: 'transform',
        }
      );
      gsap.set(editor.current, { autoAlpha: 0, y: 60, scale: 0.94 });
      Object.assign(pose.current, openingPose);

      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: section.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.55,
          invalidateOnRefresh: true,
        },
      });
      timeline.to(
        pose.current,
        {
          yaw: 0.49,
          pitch: -0.23,
          roll: -0.13,
          shiftX: 0.57,
          shiftY: 0.04,
          scale: 0.78,
          duration: 0.76,
        },
        0.1
      );
      timeline.to(headline.current, { autoAlpha: 0, y: -38, duration: 0.31 }, 0.12);
      timeline.to(next.current, { autoAlpha: 0, duration: 0.2 }, 0.38);
      timeline.to(editor.current, { autoAlpha: 1, y: 0, scale: 1, duration: 0.4 }, 0.38);
      timeline.to(stageElement, { '--stage-illumination': 1.36, duration: 0.55 }, 0.3);
      return () => {
        Object.assign(pose.current, openingPose);
      };
    };
    media.add(
      '(prefers-reduced-motion: no-preference) and (width > 900px) and (height > 720px)',
      animate
    );
    return () => media.revert();
  }, [intro]);

  useLayoutEffect(() => {
    const chapter = location.hash.slice(1);
    if (
      chapter === 'top' ||
      chapter === 'demo' ||
      chapter === 'film' ||
      chapter === 'comparison-title'
    ) {
      document.getElementById(chapter)?.scrollIntoView({ behavior: 'instant' });
    }
  }, []);

  useLayoutEffect(() => {
    if (!intro && focusOpening) heading.current?.focus({ preventScroll: true });
  }, [intro, focusOpening]);

  return (
    <section ref={section} className="cinematic" aria-labelledby="opening-title">
      <div id="demo" className="cinema-demo-anchor" tabIndex={-1} />
      <div className="cinematic-stage" ref={stage} data-lcd-intro={intro || undefined}>
        <div className="cinema-hero">
          <header className="cinema-nav" ref={header}>
            <a className="wordmark" href="#top">
              BIR–200 <span>EDITOR</span>
            </a>
            <nav aria-label="Main navigation">
              <a href="#demo">Try the editor</a>
              <a href="#film">Demo video</a>
              <a href={project + '/releases/latest'} aria-label="Download BIR-200">
                Download ↗
              </a>
            </nav>
          </header>
          <div className="cinema-light" aria-hidden="true" />
          <div className="cinema-hardware" ref={hardware} aria-hidden="true">
            <PedalScene display={openingDisplay} pose={pose} />
          </div>
          <div className="cinema-headline" ref={headline}>
            <p>Unofficial editor for the BOSS IR-200</p>
            <h1 id="opening-title" ref={heading} tabIndex={-1}>
              Out of the
              <br />
              small screen.
            </h1>
          </div>
          <a className="cinema-next" href="#demo" ref={next}>
            Enter the demo <span aria-hidden="true">↓</span>
          </a>
        </div>
        <div className="cinema-editor" ref={editor}>
          <p>From the pedal to the signal chain</p>
          <Editor workflow={workflow} session={session} reveal />
        </div>
      </div>
    </section>
  );
}
