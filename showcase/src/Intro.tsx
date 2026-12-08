import { useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { introLCDFrameAt, lcdFadeSeconds, lcdRollSeconds } from './lcdSequence';
import { nameLCDHeight, nameLCDWidth, paintNameLCD } from './nameLCD';
import { media as asset } from './showcaseData';
import './pedal.css';

export function Intro({ onFinish, onSkip }: { onFinish: () => void; onSkip: () => void }) {
  const overlay = useRef<HTMLDivElement>(null);
  const display = useRef<HTMLCanvasElement>(null);
  const soundtrack = useRef<HTMLAudioElement>(null);
  const animation = useRef<gsap.core.Timeline>(null);
  const [soundOn, setSoundOn] = useState(false);

  useLayoutEffect(() => {
    const host = overlay.current;
    const ctx = display.current?.getContext('2d');
    const audio = soundtrack.current;
    if (!host || !ctx || !audio) {
      onFinish();
      return;
    }
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const playhead = { seconds: 0 };
      function paint() {
        if (ctx) paintNameLCD(ctx, introLCDFrameAt(playhead.seconds));
      }

      paint();
      const timeline = gsap.timeline({ onComplete: onFinish });
      animation.current = timeline;
      timeline.to(playhead, {
        seconds: lcdRollSeconds,
        duration: lcdRollSeconds,
        ease: 'none',
        onUpdate: paint,
      });
      timeline.to(host, { opacity: 0, duration: lcdFadeSeconds, ease: 'power2.inOut' });

      // When sound is enabled, the media clock drives the LCD so buffering cannot shift a click.
      const syncToSound = () => {
        if (timeline.paused() && !audio.ended) {
          timeline.time(Math.min(audio.currentTime, lcdRollSeconds));
        }
      };
      gsap.ticker.add(syncToSound);
      return () => {
        gsap.ticker.remove(syncToSound);
        audio.pause();
        animation.current = null;
      };
    });
    media.add('(prefers-reduced-motion: reduce)', onFinish);
    return () => media.revert();
  }, [onFinish]);

  function toggleSound() {
    const audio = soundtrack.current;
    if (!audio) return;
    if (audio.paused) {
      audio.currentTime = 0;
      audio.muted = false;
      void audio.play().catch(() => setSoundOn(false));
      return;
    }
    audio.muted = !audio.muted;
    setSoundOn(!audio.muted);
  }

  return (
    <div className="intro" ref={overlay} aria-label="Why be limited to such a small screen?">
      <div className="pedal-boot-lcd" aria-hidden="true">
        <canvas ref={display} width={nameLCDWidth} height={nameLCDHeight} />
      </div>
      <audio
        ref={soundtrack}
        src={asset('lcd-detents.mp3')}
        preload="auto"
        onPlaying={() => {
          animation.current?.pause(soundtrack.current?.currentTime ?? 0);
          setSoundOn(!soundtrack.current?.muted);
        }}
        onEnded={() => animation.current?.play(lcdRollSeconds)}
        onError={() => {
          animation.current?.play();
          setSoundOn(false);
        }}
      />
      <div className="intro-controls">
        <button type="button" onClick={toggleSound}>
          {soundOn ? 'Mute intro' : 'Play intro with sound'}
        </button>
        <button type="button" onClick={onSkip}>
          Skip intro <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}
