// title-screen.js - Modern minimalist title screen system for 3D city visualization

function createTitleScreen(scene, camera, renderer) {
    // Title screen system object
    const titleScreenSystem = {
        // State
        isActive: true,
        buildingsLoaded: false,
        characterLoaded: false,
        assetsReady: false,
        
        // UI Elements
        titleOverlay: null,
        startButton: null,
        loadingText: null,
        loadingBar: null,
        loadingBarFill: null,
        
        // Camera animation settings
        cameraAnimation: {
            startPosition: new THREE.Vector3(0, 200, 300),
            targetPosition: new THREE.Vector3(0, 100, 150),
            lookAtTarget: new THREE.Vector3(0, 0, 0),
            rotationRadius: 250,
            rotationSpeed: 0.2,
            elevationSpeed: 0.1,
            time: 0
        },
        
        // Original camera state for restoration
        originalCameraState: {
            position: new THREE.Vector3(),
            rotation: new THREE.Euler(),
            fov: 75
        },
        
        // Initialize the title screen
        init: function() {
            console.log("Initializing title screen...");
            
            // Store original camera state
            this.originalCameraState.position.copy(camera.position);
            this.originalCameraState.rotation.copy(camera.rotation);
            this.originalCameraState.fov = camera.fov;
            
            // Set initial camera position for cinematic view
            camera.position.copy(this.cameraAnimation.startPosition);
            camera.lookAt(this.cameraAnimation.lookAtTarget);
            
            // Create UI overlay
            this.createTitleUI();
            
            // Hide game UI elements initially
            this.hideGameUI();
            
            return this;
        },
        
        // Create the title screen UI
        createTitleUI: function() {
            // Create overlay container
            this.titleOverlay = document.createElement('div');
            this.titleOverlay.id = 'title-screen-overlay';
            this.titleOverlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: #000000;
                display: flex;
                flex-direction: column;
                justify-content: flex-start;
                align-items: flex-start;
                z-index: 1000;
                transition: opacity 1s ease-out;
                padding: 10% 0 0 10%;
                overflow: hidden;
            `;
            
            // Create title
            const titleContainer = document.createElement('div');
            titleContainer.style.cssText = `
                display: flex;
                flex-direction: column;
                align-items: flex-start;
                animation: titleFadeIn 1.5s ease-out;
            `;
            
            const title1 = document.createElement('h1');
            title1.textContent = 'MORPH';
            title1.style.cssText = `
                font-family: 'Arial', sans-serif;
                font-size: 120px;
                font-weight: 900;
                color: white;
                line-height: 0.9;
                margin: 0;
                letter-spacing: -2px;
            `;
            
            const title2 = document.createElement('h1');
            title2.textContent = 'CITY';
            title2.style.cssText = `
                font-family: 'Arial', sans-serif;
                font-size: 120px;
                font-weight: 900;
                color: white;
                line-height: 0.9;
                margin: 0;
                letter-spacing: -2px;
            `;
            
            
            // Create loading text
            this.loadingText = document.createElement('div');
            this.loadingText.textContent = 'LOADING';
            this.loadingText.style.cssText = `
                font-family: 'Courier New', monospace;
                font-size: 36px;
                font-weight: bold;
                color: white;
                letter-spacing: 5px;
                margin-bottom: 20px;
            `;
            
            // Create start button (initially hidden)
            this.startButton = document.createElement('button');
            this.startButton.textContent = 'START';
            this.startButton.style.cssText = `
                font-family: 'Courier New', monospace;
                font-size: 36px;
                font-weight: bold;
                color: white;
                background: none;
                border: none;
                cursor: pointer;
                letter-spacing: 5px;
                display: none;
                animation: pulse 2s infinite;
            `;
            
            // Create container for start button - centered for better visual hierarchy
            const centerButtonContainer = document.createElement('div');
            centerButtonContainer.style.cssText = `
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
            `;
            
            // Create container for loading text - moved to top right for secondary visibility
            const loadingTextContainer = document.createElement('div');
            loadingTextContainer.style.cssText = `
                position: absolute;
                top: 15%;
                right: 10%;
                display: flex;
                flex-direction: column;
                align-items: flex-end;
            `;
            
            // Add loading text to its container
            loadingTextContainer.appendChild(this.loadingText);
            
            // Add start button to center container
            centerButtonContainer.appendChild(this.startButton);
            
            // Add hover effect
            this.startButton.addEventListener('mouseenter', () => {
                this.startButton.style.textShadow = '0 0 10px rgba(255,255,255,0.8)';
            });
            
            this.startButton.addEventListener('mouseleave', () => {
                this.startButton.style.textShadow = 'none';
            });
            
            // Add click handler
            this.startButton.addEventListener('click', () => {
                this.startExploring();
            });
            
            // Create loading bar container
            this.loadingBar = document.createElement('div');
            this.loadingBar.style.cssText = `
                position: absolute;
                bottom: 10%;
                left: 5%;
                width: 90%;
                height: 20px;
                background: rgba(255, 255, 255, 0.2);
                border-radius: 3px;
                overflow: hidden;
                z-index: 1001;
                box-shadow: 0 0 10px rgba(255, 0, 0, 0.3);
            `;
            
            // Create loading bar fill
            this.loadingBarFill = document.createElement('div');
            this.loadingBarFill.style.cssText = `
                width: 0%;
                height: 100%;
                background: #ff0000;
                transition: width 0.5s ease;
                box-shadow: 0 0 15px rgba(255, 0, 0, 0.7);
            `;
            
            // Create logo in top right
            const logo = document.createElement('div');
            logo.style.cssText = `
                position: absolute;
                top: 5%;
                right: 5%;
                font-size: 24px;
                color: white;
                font-weight: bold;
            `;
            
            // Create simple MW logo
            const logoText = document.createElement('div');
            logoText.innerHTML = 'M<br>W';
            logoText.style.cssText = `
                line-height: 0.8;
                letter-spacing: -2px;
            `;
            logo.appendChild(logoText);
            
            // Add CSS animation keyframes
            const style = document.createElement('style');
            style.textContent = `
                @keyframes titleFadeIn {
                    from {
                        opacity: 0;
                        transform: translateX(-50px);
                    }
                    to {
                        opacity: 1;
                        transform: translateX(0);
                    }
                }
                
                @keyframes pulse {
                    0% { opacity: 0.7; }
                    50% { opacity: 1; }
                    100% { opacity: 0.7; }
                }
                
                @keyframes loadingBarAnimation {
                    0% { width: 0%; }
                    100% { width: 100%; }
                }
            `;
            document.head.appendChild(style);
            
            // Assemble UI with improved layout - start button centered, loading text repositioned
            titleContainer.appendChild(title1);
            titleContainer.appendChild(title2);
            
            this.loadingBar.appendChild(this.loadingBarFill);
            
            this.titleOverlay.appendChild(titleContainer);
            this.titleOverlay.appendChild(loadingTextContainer);  // Loading text now in top right
            this.titleOverlay.appendChild(centerButtonContainer);  // Start button now in center
            this.titleOverlay.appendChild(this.loadingBar);
            this.titleOverlay.appendChild(logo);
            
            document.body.appendChild(this.titleOverlay);
            
            // Initial load (when title screen starts)
           setTimeout(() => {
        if (this.loadingBarFill) {
            this.loadingBarFill.style.width = '10%';
        }
    }, 100);


            setTimeout(() => {
        if (this.loadingBarFill) {
            this.loadingBarFill.style.width = '30%';
        }
    }, 500);



            // When character loads (in updateCharacterLoadingStatus)
            this.loadingBarFill.style.width = '60%';

            // When buildings finish loading (in updateLoadingStatus)
            this.loadingBarFill.style.width = '90%';

            // When everything is ready
            this.loadingBarFill.style.width = '100%';
        },
        
        // Hide game UI elements during title screen
        hideGameUI: function() {
            const elementsToHide = [
                'info', 'controls-info', 'character-info', 
                'fly-toggle', 'pixelation-toggle', 'debug-overlay'
            ];
            
            elementsToHide.forEach(id => {
                const element = document.getElementById(id);
                if (element) {
                    element.style.display = 'none';
                }
            });
            
            // Also hide GUI controls if they exist
            if (window.gui && window.gui.domElement) {
                window.gui.domElement.style.display = 'none';
            }
        },
        
        // Show game UI elements after title screen
        // Update showGameUI method in title-screen.js:
showGameUI: function() {
    const elementsToShow = [
        'info', 'controls-info', 'character-info',
        'fly-toggle', 'pixelation-toggle'
    ];
    
    elementsToShow.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.style.display = 'block';
        }
    });
    
    // Show GUI controls if they exist
    if (window.guiContainer) {
        // Show stats
        if (window.guiContainer.stats && window.guiContainer.stats.dom) {
            window.guiContainer.stats.dom.style.display = 'block';
        }
        // Show GUI
        if (window.guiContainer.gui && window.guiContainer.gui.domElement) {
            window.guiContainer.gui.domElement.style.display = 'block';
        }
    }
    
    // Show navigation system
    if (window.navigationSystem && !window.navigationSystem.isActive) {
        window.navigationSystem.toggle(); // This will show it
    }
},
        
        // Update cinematic camera movement
        updateCinematicCamera: function(delta) {
            if (!this.isActive) return;
            
            // Update time
            this.cameraAnimation.time += delta;
            
            // Calculate rotation around the city
            const rotationAngle = this.cameraAnimation.time * this.cameraAnimation.rotationSpeed;
            const radius = this.cameraAnimation.rotationRadius;
            
            // Calculate camera position with circular motion
            const x = Math.sin(rotationAngle) * radius;
            const z = Math.cos(rotationAngle) * radius;
            
            // Add vertical oscillation
            const elevationOffset = Math.sin(this.cameraAnimation.time * this.cameraAnimation.elevationSpeed) * 50;
            const y = this.cameraAnimation.startPosition.y + elevationOffset;
            
            // Update camera position
            camera.position.set(x, y, z);
            
            // Look at city center with slight offset for interest
            const lookAtOffset = new THREE.Vector3(
                Math.sin(rotationAngle * 0.5) * 50,
                0,
                Math.cos(rotationAngle * 0.5) * 50
            );
            camera.lookAt(this.cameraAnimation.lookAtTarget.clone().add(lookAtOffset));
        },
        
        // Update loading status when buildings are loaded
        updateLoadingStatus: function() {
            this.buildingsLoaded = true;
            
            // Update loading bar to 90% when buildings are loaded
            if (this.loadingBarFill) {
                this.loadingBarFill.style.width = '90%';
            }
            
            this.checkAssetsReady();
        },
        
        // Check if all assets are ready
        checkAssetsReady: function() {
            if (this.buildingsLoaded && this.characterLoaded) {
            this.assetsReady = true;

                
                // Complete loading bar animation
                if (this.loadingBarFill) {
                    this.loadingBarFill.style.width = '100%';
                    
                    // Wait for loading bar to complete before showing start button
                    setTimeout(() => {
                        // Update UI
                        if (this.loadingText && this.startButton) {
                            this.loadingText.style.display = 'none';
                            this.startButton.style.display = 'block';
                            
                            // Add pulsing animation to button
                            this.startButton.style.animation = 'pulse 2s infinite';
                        }
                    }, 500);
                }
            }
        },
        
        // Add new method to update character loading status:
    updateCharacterLoadingStatus: function() {
        this.characterLoaded = true;
        
        // Update loading bar to 60% when character loads
        if (this.loadingBarFill) {
            this.loadingBarFill.style.width = '60%';
        }
        
        this.checkAssetsReady();
    },
    
    // Modify updateLoadingStatus for buildings:
    updateLoadingStatus: function() {
        this.buildingsLoaded = true;
        
        // Update loading bar to 90% when buildings are loaded
        if (this.loadingBarFill) {
            this.loadingBarFill.style.width = '90%';
        }
        
        this.checkAssetsReady();
    },


        // Start the game when user clicks button
        startExploring: function() {
            console.log("Starting exploration...");
            
            // Disable title screen
            this.isActive = false;

            // Immediately position camera on character
        if (character && character.controls && camera && orbitControls) {
            // Position camera behind character
            const offset = new THREE.Vector3(0, 5, -10);
            camera.position.copy(character.controls.position).add(offset);
            orbitControls.target.copy(character.controls.position).add(new THREE.Vector3(0, 1, 0));
            orbitControls.update();
            
            // Make character visible
            if (character.group) {
                character.group.visible = true;
            }
        }
            
            // Fade out overlay
            this.titleOverlay.style.opacity = '0';
            
            // After fade completes, remove overlay and setup game
            setTimeout(() => {
                // Remove title overlay
                if (this.titleOverlay.parentNode) {
                    this.titleOverlay.parentNode.removeChild(this.titleOverlay);
                }
                
                // Show game UI
                this.showGameUI();
                
                // Set game started flag
                if (typeof gameStarted !== 'undefined') {
                    gameStarted = true;
                }
                
                // Buildings now appear immediately without fading - fadeInBuildings() call removed
                               
            }, 1000); // Wait for fade animation
        },
        
        // Skip title screen (for development)
        skipTitleScreen: function() {
            this.buildingsLoaded = true;
            this.checkAssetsReady();
            this.startExploring();
        }
    };
    
    return titleScreenSystem.init();
}

// Make it globally available
window.createTitleScreen = createTitleScreen;