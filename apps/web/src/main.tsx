import { createRoot } from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/ToastProvider';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Meterix root element is missing.');

createRoot(root).render(
  <ToastProvider><App /></ToastProvider>,
);
