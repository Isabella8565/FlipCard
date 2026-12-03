// FlipCard - Main JavaScript
import { renderNavigation } from './components/navigation.js';
import { renderScanPage, renderContactsPage, renderFollowUpPage, renderEventsPage } from './pages/pages.js';
import { switchPage } from './components/page-flip.js';
import { playIntro } from './components/intro.js';
import { startEnglishDates } from './components/date-fields.js';

// Router for handling page navigation
class Router {
    constructor() {
        this.routes = {
            '/': renderScanPage,
            '/scan': renderScanPage,
            '/contacts': renderContactsPage,
            '/follow-up': renderFollowUpPage,
            '/events': renderEventsPage
        };
        
        this.currentPage = '/';
        this.init();
    }
    
    init() {
        // Initial render
        this.renderNavigation();
        
        // Pages live in the address after "#", for example index.html#/contacts, so a
        // static host (GitHub Pages) can serve every page from index.html and a refresh
        // keeps the page. An old address such as /contacts (from server.py) is turned
        // into /#/contacts.
        const fromHash = this.pathFromHash();
        const legacy = window.location.pathname.match(/\/(scan|contacts|follow-up|events)\/?$/);
        if (!fromHash && legacy) {
            const folder = window.location.pathname.slice(0, legacy.index + 1);
            window.history.replaceState({}, '', folder + '#/' + legacy[1]);
        }
        const initialPath = this.pathFromHash();
        if (this.routes[initialPath]) {
            this.navigateTo(initialPath, false);
        } else {
            // Default to scan page
            this.navigateTo('/scan', 'replace');
        }
        
        // Browser back/forward, or an address typed by hand
        window.addEventListener('hashchange', () => {
            const path = this.pathFromHash();
            if (this.routes[path]) this.navigateTo(path, false);
        });
    }
    
    // "#/contacts" -> "/contacts" ('' when there is no page in the address)
    pathFromHash() {
        const h = decodeURIComponent(window.location.hash.replace(/^#/, '')).replace(/(.)\/+$/, '$1');
        return h.startsWith('/') ? h : (h ? '/' + h : '');
    }
    
    renderNavigation() {
        const navElement = document.getElementById('nav');
        if (navElement) {
            renderNavigation(navElement, this.currentPage);
            
            // Add click handlers to nav links
            document.querySelectorAll('.nav-link').forEach(link => {
                link.addEventListener('click', (e) => {
                    e.preventDefault();
                    const path = link.getAttribute('data-path');
                    if (path) {
                        this.navigateTo(path);
                    }
                });
            });
        }
    }
    
    navigateTo(path, pushState = true) {
        if (this.routes[path]) {
            this.currentPage = path;
            
            // Update URL
            if (pushState === 'replace') {
                window.history.replaceState({}, '', '#' + path);
            } else if (pushState) {
                window.history.pushState({}, '', '#' + path);
            }
            
            // Update navigation
            this.renderNavigation();
            
            // Render page
            const contentElement = document.getElementById('page-content');
            if (contentElement) {
                const draw = () => {
                    contentElement.innerHTML = '';
                    this.routes[path](contentElement);
                };
                // Same rendering as before; after the first page, it fades in briefly
                if (this.hasRendered) switchPage(contentElement, draw); else draw();
                this.hasRendered = true;
            }
        }
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    try {
        const router = new Router();
        
        // Make router available globally for debugging
        window.router = router;
        // Date fields show MM/DD/YYYY in English (display only)
        startEnglishDates(document.getElementById('app'));
        // Opening animation (look only; the app is already running underneath)
        playIntro();
        
        console.log('FlipCard app initialized');
        console.log('Available pages: #/scan, #/contacts, #/follow-up, #/events');
    } catch (error) {
        console.error('Failed to initialize app:', error);
        document.documentElement.classList.remove('intro-pending');   // show the page (and the error)
        // Show error to user
        const contentElement = document.getElementById('page-content');
        if (contentElement) {
            contentElement.innerHTML = `
                <div style="color: red; padding: 20px; border: 2px solid red;">
                    <h2>Application Error</h2>
                    <p>Failed to initialize the application:</p>
                    <p><strong>${error.message}</strong></p>
                    <p>Please check the browser console for details and refresh the page.</p>
                </div>
            `;
        }
    }
});