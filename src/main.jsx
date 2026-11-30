import React from 'react';
import ReactDOM from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import App from './App.jsx';
import { PortfolioDataProvider } from './context/PortfolioDataContext';

import './styles/base.css';
import './styles/layout.css';
import './styles/sections.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HelmetProvider>
      <PortfolioDataProvider>
        <App />
      </PortfolioDataProvider>
    </HelmetProvider>
  </React.StrictMode>,
);
