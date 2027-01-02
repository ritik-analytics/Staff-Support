import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {applyTheme, loadTheme} from './lib/theme.ts';
import './index.css';

applyTheme(loadTheme());

createRoot(document.getElementById('root')!).render(<App />);
