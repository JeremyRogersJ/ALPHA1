// crosshair.js - Crosshair system using Lab City 04 CSS approach

// Create the crosshair and make it available globally
window.crosshair = null;

// Initialize after DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    // Get the existing crosshair element from the HTML
    window.crosshair = {
        element: document.getElementById('crosshair'),
        
        show: function() {
            if (this.element) {
                this.element.style.display = 'block';
            }
            return this;
        },
        
        hide: function() {
            if (this.element) {
                this.element.style.display = 'none';
            }
            return this;
        },
        
        toggle: function() {
            if (this.element) {
                this.element.style.display = this.element.style.display === 'none' ? 'block' : 'none';
            }
            return this;
        },
        
        setStyle: function(style) {
            if (this.element) {
                Object.assign(this.element.style, style);
            }
            return this;
        }
    };
    
    console.log('🎯 Crosshair system ready');
});

// Also add a keyboard toggle (press 'X' to toggle crosshair visibility)
document.addEventListener('keydown', function(event) {
    if (event.code === 'KeyX' && window.crosshair) {
        window.crosshair.toggle();
        console.log('🎯 Crosshair toggled');
    }
});