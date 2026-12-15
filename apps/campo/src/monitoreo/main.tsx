import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Monitoreo } from './Monitoreo';
import '../index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Monitoreo />
  </StrictMode>,
);
