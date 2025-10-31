// Mobile Controls Module - Joystick controls for movement, camera, and jump
class MobileControls {
    constructor() {
        this.enabled = false;
        this.controls = null;
        this.fullscreenRequested = false;
        
        // Virtual joystick states
        this.movementJoystick = { x: 0, y: 0, active: false };
        this.cameraJoystick = { x: 0, y: 0, active: false };
        this.jumpPressed = false;
        
        // Check if mobile
        if (this.detectMobile()) {
            this.setupControls();
            this.setupFullscreen();
        }
    }
    
    detectMobile() {
        return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
               ('ontouchstart' in window) ||
               (navigator.maxTouchPoints > 0);
    }
    
    setupFullscreen() {
        // Request fullscreen on first touch to hide URL bar
        const requestFullscreen = () => {
            if (!this.fullscreenRequested) {
                this.fullscreenRequested = true;
                
                // Request fullscreen
                const element = document.documentElement;
                if (element.requestFullscreen) {
                    element.requestFullscreen().catch(err => {
                        console.log('Fullscreen request failed:', err);
                    });
                } else if (element.webkitRequestFullscreen) {
                    element.webkitRequestFullscreen();
                } else if (element.mozRequestFullScreen) {
                    element.mozRequestFullScreen();
                } else if (element.msRequestFullscreen) {
                    element.msRequestFullscreen();
                }
                
                // Also try to hide address bar by scrolling
                window.scrollTo(0, 1);
                
                // Remove the listener after first use
                document.removeEventListener('touchstart', requestFullscreen);
            }
        };
        
        // Trigger on first touch
        document.addEventListener('touchstart', requestFullscreen, { once: true });
        
        // Also handle orientation changes to maintain fullscreen
        window.addEventListener('orientationchange', () => {
            setTimeout(() => {
                window.scrollTo(0, 1);
            }, 100);
        });
    }
    
    setupControls() {
        this.enabled = true;
        
        // Create controls container
        const container = document.createElement('div');
        container.id = 'mobile-controls-container';
        container.style.cssText = `
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
            height: 200px;
            pointer-events: none;
            z-index: 1000;
            user-select: none;
            -webkit-user-select: none;
            -webkit-touch-callout: none;
        `;
        
        // Movement joystick (left side)
        const movementJoystick = this.createJoystick('movement', 'left');
        container.appendChild(movementJoystick.container);
        
        // Camera joystick (right side)
        const cameraJoystick = this.createJoystick('camera', 'right');
        container.appendChild(cameraJoystick.container);
        
        // Jump button
        const jumpButton = document.createElement('div');
        jumpButton.style.cssText = `
            position: absolute;
            right: 20px;
            top: 10px;
            width: 70px;
            height: 70px;
            background: rgba(255, 255, 255, 0.3);
            border: 2px solid rgba(255, 255, 255, 0.5);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            font-weight: bold;
            color: white;
            pointer-events: auto;
            touch-action: none;
        `;
        jumpButton.textContent = 'JUMP';
        
        // Jump button events
        jumpButton.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.jumpPressed = true;
            jumpButton.style.background = 'rgba(255, 255, 255, 0.5)';
        });
        
        jumpButton.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.jumpPressed = false;
            jumpButton.style.background = 'rgba(255, 255, 255, 0.3)';
        });
        
        container.appendChild(jumpButton);
        
        // Add to page
        document.body.appendChild(container);
        this.controls = container;
    }
    
    createJoystick(type, side) {
        const container = document.createElement('div');
        container.style.cssText = `
            position: absolute;
            ${side}: 20px;
            bottom: 20px;
            width: 120px;
            height: 120px;
            pointer-events: auto;
            touch-action: none;
        `;
        
        // Joystick base
        const base = document.createElement('div');
        base.style.cssText = `
            position: absolute;
            width: 100%;
            height: 100%;
            background: rgba(255, 255, 255, 0.2);
            border: 2px solid rgba(255, 255, 255, 0.4);
            border-radius: 50%;
        `;
        
        // Joystick stick
        const stick = document.createElement('div');
        stick.style.cssText = `
            position: absolute;
            top: 50%;
            left: 50%;
            width: 40px;
            height: 40px;
            margin: -20px 0 0 -20px;
            background: rgba(255, 255, 255, 0.5);
            border: 2px solid rgba(255, 255, 255, 0.7);
            border-radius: 50%;
            transition: none;
        `;
        
        // Add label
        const label = document.createElement('div');
        label.style.cssText = `
            position: absolute;
            top: -25px;
            left: 0;
            right: 0;
            text-align: center;
            color: white;
            font-size: 12px;
            text-transform: uppercase;
            opacity: 0.7;
        `;
        label.textContent = type === 'movement' ? 'MOVE' : 'CAMERA';
        
        container.appendChild(base);
        container.appendChild(stick);
        container.appendChild(label);
        
        // Touch handling
        let touchId = null;
        const radius = 50;
        const joystickData = type === 'movement' ? this.movementJoystick : this.cameraJoystick;
        
        const handleTouch = (e, isEnd = false) => {
            e.preventDefault();
            
            if (isEnd) {
                stick.style.transform = 'translate(0, 0)';
                joystickData.x = 0;
                joystickData.y = 0;
                joystickData.active = false;
                touchId = null;
                return;
            }
            
            let touch = null;
            for (let i = 0; i < e.touches.length; i++) {
                if (touchId === null || e.touches[i].identifier === touchId) {
                    touch = e.touches[i];
                    touchId = touch.identifier;
                    break;
                }
            }
            
            if (!touch) return;
            
            const rect = base.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            
            let deltaX = touch.clientX - centerX;
            let deltaY = touch.clientY - centerY;
            
            const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
            
            if (distance > radius) {
                deltaX = (deltaX / distance) * radius;
                deltaY = (deltaY / distance) * radius;
            }
            
            stick.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
            
            // Normalize to -1 to 1
            joystickData.x = deltaX / radius;
            // For camera joystick, don't invert Y (user expects up to look up)
            // For movement joystick, invert Y for game coordinates
            if (type === 'camera') {
                joystickData.y = deltaY / radius; // Don't invert for camera
            } else {
                joystickData.y = -deltaY / radius; // Invert for movement
            }
            joystickData.active = true;
        };
        
        container.addEventListener('touchstart', (e) => handleTouch(e));
        container.addEventListener('touchmove', (e) => handleTouch(e));
        container.addEventListener('touchend', (e) => handleTouch(e, true));
        container.addEventListener('touchcancel', (e) => handleTouch(e, true));
        
        return { container, base, stick };
    }
    
    // Get current input states
    getMovement() {
        return {
            forward: this.movementJoystick.y > 0.3,
            backward: this.movementJoystick.y < -0.3,
            left: this.movementJoystick.x < -0.3,
            right: this.movementJoystick.x > 0.3,
            x: this.movementJoystick.x,
            y: this.movementJoystick.y
        };
    }
    
    getCamera() {
        return {
            x: this.cameraJoystick.x,
            y: this.cameraJoystick.y,
            active: this.cameraJoystick.active
        };
    }
    
    getJump() {
        return this.jumpPressed;
    }
    
    isEnabled() {
        return this.enabled;
    }
    
    // Cleanup
    destroy() {
        if (this.controls) {
            this.controls.remove();
            this.controls = null;
        }
    }
}

// Export for use
window.MobileControls = MobileControls;
