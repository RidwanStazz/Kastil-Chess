import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CustomizationProvider } from './game/CustomizationContext.tsx';
import { LanguageProvider } from './i18n/LanguageContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <CustomizationProvider>
      <App />
    </CustomizationProvider>
  </LanguageProvider>
);
