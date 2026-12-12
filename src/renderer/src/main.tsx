import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { openDocument } from './store/fileActions';
import './styles.css';

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>,
);

void window.desktopApi.takeLaunchFile().then((id) => {
    if (id !== null)
        void openDocument(id);
});
