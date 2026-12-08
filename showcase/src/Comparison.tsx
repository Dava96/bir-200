import { project } from './showcaseData';

const capabilities = [
  {
    label: 'Edit a patch over USB MIDI',
    detail: 'Change amp, cabinet and effect settings.',
    loader: false,
  },
  {
    label: 'See the signal chain',
    detail: 'Follow both cabinet paths as you edit.',
    loader: false,
  },
  {
    label: 'Write individual patches',
    detail: 'Save edits to the pedal’s memory over USB.',
    loader: false,
  },
  {
    label: 'Copy and share one patch',
    detail: 'Send it as text, with optional user IRs.',
    loader: false,
  },
  {
    label: 'Import or export patch sets',
    detail: 'Transfer selected patches between libraries.',
    loader: false,
  },
  { label: 'Load cabinet IRs from WAV', loader: true },
  { label: 'Back up the pedal to an ALB file', loader: true },
  { label: 'Restore a full ALB backup', loader: true },
] as const;

function Availability({ supported }: { supported: boolean }) {
  return (
    <span className="availability" data-supported={supported}>
      <svg
        width="17"
        height="17"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={supported ? 'm3.25 8 3.2 3.15 6.3-6.3' : 'm4.5 4.5 7 7m0-7-7 7'} />
      </svg>
      {supported ? 'Yes' : 'No'}
    </span>
  );
}

export function Comparison() {
  return (
    <section className="site-width comparison" aria-labelledby="comparison-title">
      <h2 id="comparison-title">What each desktop app can do</h2>
      <table aria-labelledby="comparison-title">
        <colgroup>
          <col className="comparison-feature" />
          <col className="comparison-product" />
          <col className="comparison-product" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Feature</th>
            <th scope="col">
              BOSS IR Loader <span className="comparison-detail">Official</span>
            </th>
            <th scope="col">
              BIR-200 Editor <span className="comparison-detail">Unofficial</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {capabilities.map((feature) => (
            <tr key={feature.label}>
              <th scope="row">
                {feature.label}
                {'detail' in feature ? (
                  <span className="comparison-detail">{feature.detail}</span>
                ) : null}
              </th>
              <td>
                <Availability supported={feature.loader} />
              </td>
              <td>
                <Availability supported />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">
              Full USB backup time
              <span className="comparison-detail">128 patch slots and 59 populated user IRs.</span>
            </th>
            <td>5 min 2 sec</td>
            <td>36 sec</td>
          </tr>
          <tr>
            <th scope="row">
              Full USB restore time
              <span className="comparison-detail">The same .alb already matched the pedal.</span>
            </th>
            <td>About 2 min 50 sec</td>
            <td>About 1 min 15 sec</td>
          </tr>
        </tfoot>
      </table>
      <p className="comparison-note">
        One timed run shown per app on the same IR-200 and Windows PC. Backup timing ends when the
        .alb is saved. Restore timing includes each app’s reload, and BIR-200 only writes
        differences.
      </p>
      <p className="comparison-note">
        The IR-200’s front-panel controls also support patch editing directly on the pedal.
      </p>
      <p className="sources">
        <a href="https://support.roland.com/hc/en-us/articles/20708510108443-IR-200-How-to-back-up-Memory-patches-and-restore-them-to-your-IR-200">
          BOSS IR Loader guide ↗
        </a>
        <a href={project + '#edit-a-connected-pedal'}>BIR-200 documentation ↗</a>
      </p>
    </section>
  );
}
