// third-person-camera-standalone.js - Third person camera adapted for the current game

class ThirdPersonCamera {
    constructor(camera, character) {
        this.camera = camera;
        this.character = character;
        this.active = false;
        
        // Camera settings - Over shoulder view (adjusted for meter-sized characters)
        this.idealOffset = new THREE.Vector3(-2, 4.0, -4.0); // Positioned behind and above the character
        this.shiftX = 0; // Lateral shift amount (positive = right, negative = left)
        
        // Mouse rotation
        this.phi = 0; // Vertical rotation (0 is horizontal)
        this.theta = 0; // Horizontal rotation
        this.sensitivity = 1.5;
        this.minPhi = -Math.PI / 2; // Increased min (can look down further)
        this.maxPhi = Math.PI / 0.5;  // Increased max (can look up much further)
        
        // Mouse movement tracking
        this.mouseX = 0;
        this.mouseY = 0;
        
        this.setupMouseControls();
        this.setupUI();
    }
    
    setupUI() {
        // Add crosshair if it doesn't exist
        if (!document.getElementById('crosshair')) {
            const crosshair = document.createElement('div');
            crosshair.id = 'crosshair';
            crosshair.innerHTML = '+';
            crosshair.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                color: white;
                font-size: 24px;
                font-weight: bold;
                text-shadow: 2px 2px 4px rgba(0,0,0,0.5);
                pointer-events: none;
                display: none;
                z-index: 1000;
            `;
            document.body.appendChild(crosshair);
        }
        
        // Add pointer lock notice if it doesn't exist
        if (!document.getElementById('pointerLockNotice')) {
            const notice = document.createElement('div');
            notice.id = 'pointerLockNotice';
            notice.innerHTML = 'Click to enable mouse look. Press ESC to release cursor.';
            notice.style.cssText = `
                position: fixed;
                top: 50px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(0,0,0,0.7);
                color: white;
                padding: 10px 20px;
                border-radius: 5px;
                font-family: Arial, sans-serif;
                font-size: 14px;
                z-index: 1000;
                opacity: 0;
                transition: opacity 0.3s;
                pointer-events: none;
            `;
            document.body.appendChild(notice);
            
            // Add show class style
            const style = document.createElement('style');
            style.textContent = `
                #pointerLockNotice.show {
                    opacity: 1;
                }
            `;
            document.head.appendChild(style);
        }
        
        this.crosshair = document.getElementById('crosshair');
        this.notice = document.getElementById('pointerLockNotice');
    }
    
    setupMouseControls() {
        // Mouse move handler
        document.addEventListener('mousemove', (e) => {
            if (document.pointerLockElement && this.active) {
                const movementX = e.movementX || e.mozMovementX || e.webkitMovementX || 0;
                const movementY = e.movementY || e.mozMovementY || e.webkitMovementY || 0;
                
                this.mouseX = movementX;
                this.mouseY = movementY;
            }
        });
        
        // Click to enable pointer lock
        document.addEventListener('click', (e) => {
            if (!document.pointerLockElement && this.active) {
                this.enablePointerLock();
            }
        });
        
        // Pointer lock change handler
        document.addEventListener('pointerlockchange', () => {
            this.handlePointerLockChange();
        });
        
        document.addEventListener('mozpointerlockchange', () => {
            this.handlePointerLockChange();
        });
        
        // Pointer lock error handler
        document.addEventListener('pointerlockerror', () => {
            console.warn('Pointer lock failed');
        });
        
        // Reset camera with R key
        document.addEventListener('keydown', (e) => {
            if (e.code === 'KeyR' && this.active) {
                this.resetCamera();
            }
        });
    }
    
    handlePointerLockChange() {
        if (document.pointerLockElement === document.body) {
            // Pointer lock enabled
            if (this.crosshair && this.active) {
                this.crosshair.style.display = 'block';
            }
            if (this.notice) {
                this.notice.classList.remove('show');
            }
        } else {
            // Pointer lock disabled
            if (this.crosshair) {
                this.crosshair.style.display = 'none';
            }
            if (this.active) {
                this.showNotice();
            }
        }
    }
    
    enablePointerLock() {
        if (this.active && !document.pointerLockElement) {
            document.body.requestPointerLock = 
                document.body.requestPointerLock ||
                document.body.mozRequestPointerLock ||
                document.body.webkitRequestPointerLock;
            
            if (document.body.requestPointerLock) {
                document.body.requestPointerLock();
            }
        }
    }
    
    calculateIdealOffset() {
        const idealOffset = new THREE.Vector3();
        const radius = Math.abs(this.idealOffset.z);
        
        // Calculate spherical offset based on mouse rotation
        idealOffset.x = radius * Math.sin(this.theta) * Math.cos(this.phi) + this.idealOffset.x * Math.cos(this.theta);
        idealOffset.y = this.idealOffset.y + radius * Math.sin(this.phi);
        idealOffset.z = radius * Math.cos(this.theta) * Math.cos(this.phi) - this.idealOffset.x * Math.sin(this.theta);

        // Apply lateral shift
        idealOffset.x += this.shiftX;

        // Add to character position - Check for different position access methods
        let charPosition = null;
        if (this.character) {
            if (this.character.controls && this.character.controls.position) {
                // Use character controls position (for your character system)
                charPosition = this.character.controls.position;
            } else if (this.character.position) {
                // Use direct position property (fallback)
                charPosition = this.character.position;
            }
        }
        
        if (charPosition) {
            idealOffset.add(charPosition);
        }
        
        // Ensure camera doesn't go below ground
        idealOffset.y = Math.max(idealOffset.y, 0.1); // Higher minimum since character is full scale
        
        return idealOffset;
    }
    
    calculateIdealLookat() {
        // Look at character's head/eye level
        let charPosition = null;
        if (this.character) {
            if (this.character.controls && this.character.controls.position) {
                // Use character controls position (for your character system)
                charPosition = this.character.controls.position.clone();
            } else if (this.character.position) {
                // Use direct position property (fallback)
                charPosition = this.character.position.clone();
            }
        }
        
        if (!charPosition) {
            charPosition = new THREE.Vector3(0, 0, 0); // Default fallback
        }
        
        charPosition.y += 1.8; // Approximate eye level for a human character
        
        // Add small forward offset based on camera angle
        const forwardOffset = new THREE.Vector3(
            1.5 * Math.sin(this.theta),
            0,
            1.5 * Math.cos(this.theta)
        );
        charPosition.add(forwardOffset);
        
        return charPosition;
    }
    
    update(deltaTime) {
        if (!this.active || !this.character) return;
        
        // Update rotation based on mouse movement
        const rotationSpeed = this.sensitivity * 0.003;
        this.theta -= this.mouseX * rotationSpeed;
        this.phi = Math.max(this.minPhi, Math.min(this.maxPhi, 
            this.phi + this.mouseY * rotationSpeed));
        
        // Reset mouse movement
        this.mouseX = 0;
        this.mouseY = 0;
        
        const idealOffset = this.calculateIdealOffset();
        const idealLookat = this.calculateIdealLookat();
        
        // Direct camera positioning - no smoothing
        this.camera.position.copy(idealOffset);
        this.camera.lookAt(idealLookat);
        
        // Update character rotation to match camera
        if (this.character.userData && this.character.userData.updateRotation) {
            this.character.userData.updateRotation(this.theta);
        }
    }
    
    // Get camera forward direction (for character movement)
    getForwardVector() {
        const forward = new THREE.Vector3();
        this.camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();
        return forward;
    }
    
    // Get camera right direction (for character movement)
    getRightVector() {
        const forward = new THREE.Vector3();
        this.camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();
        const right = new THREE.Vector3();
        right.crossVectors(forward, new THREE.Vector3(0, 1, 0));
        return right;
    }
    
    // Get current camera angle
    getCameraAngle() {
        return this.theta;
    }
    
    // Reset camera to behind character
    resetCamera() {
        this.theta = 0;
        this.phi = 0;
        this.shiftX = 0;
    }
    
    // Rotate camera directly (for controller/joystick)
    rotateCamera(deltaX, deltaY) {
        this.theta -= deltaX;
        this.phi = Math.max(this.minPhi, Math.min(this.maxPhi, this.phi + deltaY));
    }

    // Shift camera laterally (positive = right, negative = left)
    shiftCamera(amount) {
        this.shiftX = amount;
    }
    
    showNotice() {
        if (this.notice && !document.pointerLockElement) {
            this.notice.classList.add('show');
            setTimeout(() => {
                this.notice.classList.remove('show');
            }, 3000);
        }
    }
    
    // Enable/disable the third person camera
    setActive(active) {
        this.active = active;
        if (active) {
            this.showNotice();
            // Position camera behind character initially
            if (this.character) {
                // Ensure camera offset and lookat use the correct character position
                const offset = this.calculateIdealOffset();
                const lookat = this.calculateIdealLookat();
                this.camera.position.copy(offset);
                this.camera.lookAt(lookat);
            }
            // Enable on next click
            setTimeout(() => {
                const enableOnClick = () => {
                    this.enablePointerLock();
                    document.removeEventListener('click', enableOnClick);
                };
                document.addEventListener('click', enableOnClick);
            }, 100);
        } else {
            // Exit pointer lock
            if (document.pointerLockElement) {
                document.exitPointerLock();
            }
            if (this.crosshair) {
                this.crosshair.style.display = 'none';
            }
        }
    }
    
    // Attach to a character mesh
    attachToCharacter(character) {
        this.character = character;
    }
}

// Export for use in game
window.ThirdPersonCamera = ThirdPersonCamera;

console.log('✅ Third person camera system loaded');
