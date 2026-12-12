import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './brand/vahedchi-shell.css';
import { vahedchiLandingPreview } from './brand/vahedchi-preview';
import { brandIdentity,brandCopy } from './brand/brand-identity';

// A synthetic preview is not an installable production app.
if(vahedchiLandingPreview){
  document.title=brandCopy(document.title);
  for(const name of ['application-name','apple-mobile-web-app-title'])document.querySelector('meta[name="'+name+'"]')?.setAttribute('content',brandIdentity.name);
  document.querySelector('link[rel="icon"]')?.setAttribute('href',import.meta.env.BASE_URL+brandIdentity.icon);
  document.querySelector('link[rel="manifest"]')?.remove();
  document.documentElement.dataset.brandPreview='vahedchi';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
