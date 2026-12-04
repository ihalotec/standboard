import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ModeratorRoomPreview } from './features/moderator/ModeratorRoomPreview.tsx';
import './index.css';

const showModeratorPreview = location.pathname === '/labs/ai-moderator';
createRoot(document.getElementById('root')!).render(showModeratorPreview ? <ModeratorRoomPreview /> : <App />);
