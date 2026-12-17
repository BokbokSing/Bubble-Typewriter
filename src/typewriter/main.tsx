import './compat';
import { createRoot } from 'react-dom/client';
import { Typewriter } from './Typewriter';
import './typewriter.css';

createRoot(document.getElementById('root')!).render(<Typewriter />);
