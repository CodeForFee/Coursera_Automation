import React from 'react';
import ReactDOM from 'react-dom/client';
import { HeroUIProvider } from "@heroui/react";
import App from '../popup/App';
import '../index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HeroUIProvider>
      <div className="dark text-foreground bg-background h-full">
        <App />
      </div>
    </HeroUIProvider>
  </React.StrictMode>
);
