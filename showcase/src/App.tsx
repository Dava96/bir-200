import { lazy, Suspense, useCallback, useState } from 'react';
import { Modal, TextInput } from '@mantine/core';
import { Comparison } from './Comparison';
import { Intro } from './Intro';
import { media, project } from './showcaseData';
import { useDemoSession } from './useDemoSession';

const Cinematic = lazy(async () => ({ default: (await import('./Cinematic')).Cinematic }));

export function App() {
  const [intro, setIntro] = useState(
    () =>
      !location.hash && !location.search && !matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [focusOpening, setFocusOpening] = useState(false);
  const session = useDemoSession();
  const finishIntro = useCallback(() => {
    setFocusOpening(true);
    setIntro(false);
  }, []);

  return (
    <>
      {intro ? <Intro onFinish={finishIntro} onSkip={finishIntro} /> : null}
      <div inert={intro} className="site" id="top">
        <Modal
          opened={Boolean(session.shareURL)}
          onClose={session.closeShare}
          title="Share this demo patch"
          centered
        >
          <TextInput
            label="Demo link"
            value={session.shareURL}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          <p className="share-help">
            This link opens the edited patch in the browser demo. Use Copy Patch in BIR-200 to share
            desktop patch data.
          </p>
        </Modal>
        <main>
          <Suspense fallback={<div className="cinematic-placeholder" />}>
            <Cinematic intro={intro} focusOpening={focusOpening} session={session} />
          </Suspense>
          <section className="film-section" id="film" aria-labelledby="film-title">
            <div className="site-width film-layout">
              <div className="film-copy">
                <h2 id="film-title">From pedal to desktop.</h2>
                <p>
                  See how BIR-200 edits cabinets, writes patches over USB and shares tones in chat.
                </p>
                <span className="film-meta">1:21 · English captions</span>
                <div className="film-links">
                  <a href={project + '/releases/latest'}>Download BIR-200 ↗</a>
                  <a href="#comparison-title">Compare the apps ↓</a>
                </div>
              </div>
              <video
                controls
                playsInline
                preload="none"
                width={1920}
                height={1080}
                poster={media('editorial-poster.webp')}
                aria-label="BIR-200 Editor and BOSS IR Loader editorial comparison"
              >
                <source src={media('editorial.mp4')} type="video/mp4" />
                <track kind="captions" src={media('editorial.vtt')} srcLang="en" label="English" />
              </video>
            </div>
            <Comparison />
          </section>
        </main>
        <footer className="site-width site-footer">
          <strong>BIR-200 Editor</strong>
          <span>An independent project. Unaffiliated with BOSS or Roland.</span>
          <a href={project}>View source ↗</a>
        </footer>
      </div>
    </>
  );
}
