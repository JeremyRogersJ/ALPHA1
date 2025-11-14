// player-camera-view.js - Picture-in-picture view of the player
function createPlayerCameraView(scene, mainCamera, renderer) {
    const playerCameraSystem = {
        // Player camera setup
        playerCamera: null,
        playerCameraHelper: null,
        mainCameraHelper: null,
        
        // Viewport settings for picture-in-picture
        viewport: {
            x: 0.7,      // 70% from left
            y: 0.02,     // 2% from bottom
            width: 0.28, // 28% of screen width
            height: 0.28 // 28% of screen height
        },
        
        // State
        isEnabled: true,
        showHelpers: false, // Start with helpers hidden until game starts
        
        // Initialize the system
        init: function() {
            // Create player camera with wider FOV for better culling
            this.playerCamera = new THREE.PerspectiveCamera(
                85, // Even wider FOV for better overhead view
                1,  // Aspect ratio (will be updated)
                0.1,
                1000 // Longer far plane to match building render distance
            );
            
            // Position camera to look at player from behind and above
            this.playerCamera.position.set(10, 10, 10);
            this.playerCamera.lookAt(0, 0, 0);
            
            // Add camera to scene (so helpers work)
            scene.add(this.playerCamera);
            
            // Create camera helper for main camera
            this.mainCameraHelper = new THREE.CameraHelper(mainCamera);
            this.mainCameraHelper.visible = this.showHelpers;
            scene.add(this.mainCameraHelper);
            
            // Create helper for player camera (optional)
            this.playerCameraHelper = new THREE.CameraHelper(this.playerCamera);
            this.playerCameraHelper.visible = false; // Usually don't want to see this
            scene.add(this.playerCameraHelper);
            
            return this;
        },
        
        // Update player camera to follow character
        update: function(character) {
            if (!this.isEnabled || !character || !character.controls) return;
            
            const charPos = character.controls.position;
            
            // Update player camera position (orbit around character)
            const time = Date.now() * 0.0003; // Slower rotation
            const radius = 25; // Further out for better view
            const height = 25; // Much higher up for better overview
            
            this.playerCamera.position.x = charPos.x + Math.cos(time) * radius;
            this.playerCamera.position.y = charPos.y + height;
            this.playerCamera.position.z = charPos.z + Math.sin(time) * radius;
            
            // Always look at character
            this.playerCamera.lookAt(
                charPos.x,
                charPos.y + 1, // Look at character's chest level
                charPos.z
            );
            
            // Update main camera helper
            if (this.mainCameraHelper) {
                this.mainCameraHelper.update();
                this.mainCameraHelper.visible = this.showHelpers && this.isEnabled;
            }
            
            // Update player camera helper
            if (this.playerCameraHelper) {
                this.playerCameraHelper.update();
            }
        },
        
        // Render the player camera view
        render: function(renderer, scene) {
            if (!this.isEnabled) return;
            
            // Store original values
            const originalAspect = this.playerCamera.aspect;
            
            // Calculate pixel values for viewport
            const width = window.innerWidth;
            const height = window.innerHeight;
            const pipWidth = Math.floor(width * this.viewport.width);
            const pipHeight = Math.floor(height * this.viewport.height);
            const pipX = Math.floor(width * this.viewport.x);
            const pipY = Math.floor(height * this.viewport.y);
            
            // Update camera aspect ratio
            this.playerCamera.aspect = pipWidth / pipHeight;
            this.playerCamera.updateProjectionMatrix();
            
            // Set viewport and scissor for PiP rendering
            renderer.setViewport(pipX, pipY, pipWidth, pipHeight);
            renderer.setScissor(pipX, pipY, pipWidth, pipHeight);
            renderer.setScissorTest(true);
            
            // Clear and render from player camera
            renderer.setClearColor(0x000000, 1);
            renderer.clear();
            renderer.render(scene, this.playerCamera);
            
            // Reset viewport and scissor
            renderer.setViewport(0, 0, width, height);
            renderer.setScissorTest(false);
            
            // Restore camera aspect
            this.playerCamera.aspect = originalAspect;
            this.playerCamera.updateProjectionMatrix();
        },
        
        // Toggle player camera view
        toggle: function() {
            this.isEnabled = !this.isEnabled;
            
            // Also toggle main camera helper
            if (this.mainCameraHelper) {
                this.mainCameraHelper.visible = this.showHelpers && this.isEnabled;
            }
        },
        
        // Toggle camera helpers
        toggleHelpers: function() {
            this.showHelpers = !this.showHelpers;
            if (this.mainCameraHelper) {
                this.mainCameraHelper.visible = this.showHelpers && this.isEnabled;
            }
            if (this.playerCameraHelper) {
                this.playerCameraHelper.visible = false; // Keep this hidden
            }
            return this.showHelpers;
        },
        
        // Set viewport size
        setViewportSize: function(width, height) {
            this.viewport.width = Math.max(0.1, Math.min(0.5, width));
            this.viewport.height = Math.max(0.1, Math.min(0.5, height));
        },
        
        // Set viewport position
        setViewportPosition: function(x, y) {
            this.viewport.x = Math.max(0, Math.min(1 - this.viewport.width, x));
            this.viewport.y = Math.max(0, Math.min(1 - this.viewport.height, y));
        },
        
        // Get the player camera (for external use)
        getPlayerCamera: function() {
            return this.playerCamera;
        }
    };
    
    return playerCameraSystem.init();
}

// Export globally
window.createPlayerCameraView = createPlayerCameraView;