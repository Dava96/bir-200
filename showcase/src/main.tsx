import '@mantine/core/styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DisplayProvider } from '../../frontend/src/app/displayPreferences';
import { App } from './App';
import '../../frontend/node_modules/@fontsource-variable/inter/index.css';
import '../../frontend/node_modules/@fontsource/ibm-plex-mono/latin-400.css';
import '../../frontend/node_modules/@fontsource/ibm-plex-mono/latin-600.css';
import './site.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DisplayProvider>
      <App />
    </DisplayProvider>
  </StrictMode>
);
