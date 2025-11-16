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
        menuButtons: null,
        loadingText: null,
        loadingBar: null,
        loadingBarFill: null,
        menuButton: null,

        // Three.js starfield
        starfield: null,

        // Camera animation settings
        cameraAnimation: {
            startPosition: new THREE.Vector3(0, 200, 300),
            targetPosition: new THREE.Vector3(0, 100, 150),
            lookAtTarget: new THREE.Vector3(0, 0, 0),
            rotationRadius: 250,
            rotationSpeed: 0.2,
            elevationSpeed: 0.1,
            time: 0,
            zoomToSatellite: false,
            zoomProgress: 0,
            zoomDuration: 3, // 3 seconds to zoom to satellite
            zoomComplete: false
        },

        // City selection state
        citySelected: false,
        selectedCityData: null,

        // Character selection system
        characterSelection: null,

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
            this.originalCameraState.position.copy(window.camera.position);
            this.originalCameraState.rotation.copy(window.camera.rotation);
            this.originalCameraState.fov = window.camera.fov;

            // Initialize and activate globe immediately as landing page background
            if (typeof window.createGlobeView !== 'undefined') {
                window.globeView = window.createGlobeView(window.scene, window.camera, window.renderer);
                window.globeView.activate();
                console.log("🌍 Globe view activated as landing page background");
            }

            // Set initial camera position for globe view
            window.camera.position.set(0, 50, 200);
            window.camera.lookAt(0, 0, 0);

            // Create Three.js starfield background
            this.createStarfield();

            // Create UI overlay
            this.createTitleUI();

            // Hide game UI elements initially
            this.hideGameUI();

            // Set up menu button
            this.setupMenuButton();

            return this;
        },

        // Set up the menu button functionality
        setupMenuButton: function() {
            this.menuButton = document.getElementById('menu-button');
            if (this.menuButton) {
                this.menuButton.addEventListener('click', () => {
                    this.returnToMenu();
                });
                // Hide menu button during title screen
                this.menuButton.classList.remove('visible');
            }
        },

        // Return to the main menu
        returnToMenu: function() {
            console.log("Returning to main menu...");

            // Set game state
            window.gameStarted = false;
            this.isActive = true;

            // Hide menu button
            if (this.menuButton) {
                this.menuButton.classList.remove('visible');
            }

            // Hide game UI
            this.hideGameUI();

            // Clear the scene of game objects
            this.clearGameScene();

            // Reset renderer and scene
            if (window.renderer) {
                window.renderer.setClearColor(0x000000, 1);
            }
            if (window.scene) {
                window.scene.fog = null;
            }

            // Reset camera
            window.camera.position.set(0, 50, 200);
            window.camera.lookAt(0, 0, 0);

            // Recreate starfield
            this.createStarfield();

            // Recreate and activate globe view
            if (typeof window.createGlobeView !== 'undefined') {
                window.globeView = window.createGlobeView(window.scene, window.camera, window.renderer);
                window.globeView.activate();
            }

            // Recreate title UI
            this.createTitleUI();

            console.log("✅ Returned to main menu");
        },

        // Clear game objects from the scene
        clearGameScene: function() {
            if (!window.scene) return;

            console.log("🧹 Starting game scene cleanup...");

            // Dispose of sky system
            if (window.skySystem) {
                console.log("🌤️ Disposing sky system...");
                if (window.skySystem.sky && window.skySystem.sky.parent) {
                    window.scene.remove(window.skySystem.sky);
                }
                if (window.skySystem.sun) {
                    window.scene.remove(window.skySystem.sun);
                }
                window.skySystem = null;
            }

            // List of objects to remove
            const objectsToRemove = [];

            // Collect objects to remove (more comprehensive)
            window.scene.traverse((object) => {
                // Skip camera and lights that should stay
                if (object.isCamera || (object.isLight && !object.userData?.isGameLight)) {
                    return;
                }

                // Remove buildings
                if (object.name === 'buildings' || object.parent?.name === 'buildings') {
                    objectsToRemove.push(object);
                }
                // Remove ground/roads
                if (object.geometry?.type === 'PlaneGeometry' || object.name === 'ground') {
                    objectsToRemove.push(object);
                }
                // Remove character
                if (object.name === 'character' || object.userData?.isCharacter) {
                    objectsToRemove.push(object);
                }
                // Remove city blocks
                if (object.userData?.isCityBlock) {
                    objectsToRemove.push(object);
                }
                // Remove any mesh that's not part of title screen
                if (object.isMesh && !object.userData?.isTitleAsset) {
                    // Check if it's not globe, satellite, or stars
                    if (!object.parent?.userData?.isGlobe &&
                        object.name !== 'titleScreenStarfield' &&
                        object.parent?.name !== 'titleScreenStarfield') {
                        objectsToRemove.push(object);
                    }
                }
            });

            // Remove and dispose collected objects
            objectsToRemove.forEach(obj => {
                if (obj.parent) {
                    obj.parent.remove(obj);
                }

                // Dispose geometry
                if (obj.geometry) {
                    obj.geometry.dispose();
                }

                // Dispose materials and textures
                if (obj.material) {
                    const disposeMaterial = (mat) => {
                        // Dispose all textures in the material
                        Object.keys(mat).forEach(key => {
                            if (mat[key] && mat[key].isTexture) {
                                mat[key].dispose();
                            }
                        });
                        mat.dispose();
                    };

                    if (Array.isArray(obj.material)) {
                        obj.material.forEach(mat => disposeMaterial(mat));
                    } else {
                        disposeMaterial(obj.material);
                    }
                }
            });

            // Clear building system
            if (window.buildingSystem) {
                if (window.buildingSystem.buildingGroup) {
                    window.buildingSystem.buildingGroup.traverse((child) => {
                        if (child.geometry) child.geometry.dispose();
                        if (child.material) {
                            if (Array.isArray(child.material)) {
                                child.material.forEach(mat => mat.dispose());
                            } else {
                                child.material.dispose();
                            }
                        }
                    });
                }
                window.buildingSystem = null;
            }

            // Clear character
            if (window.character) {
                if (window.character.group) {
                    window.character.group.traverse((child) => {
                        if (child.geometry) child.geometry.dispose();
                        if (child.material) {
                            if (Array.isArray(child.material)) {
                                child.material.forEach(mat => mat.dispose());
                            } else {
                                child.material.dispose();
                            }
                        }
                    });
                    if (window.character.group.parent) {
                        window.character.group.parent.remove(window.character.group);
                    }
                }
                window.character = null;
            }

            // Clear navigation system
            if (window.navigationSystem) {
                window.navigationSystem = null;
            }

            // Clear road system
            if (window.roadSystem) {
                window.roadSystem = null;
            }

            // Clear character selection system
            if (this.characterSelection) {
                this.characterSelection.dispose();
                this.characterSelection = null;
            }

            // Reset city selection state
            this.citySelected = false;
            this.selectedCityData = null;
            this.cameraAnimation.zoomToSatellite = false;
            this.cameraAnimation.zoomComplete = false;
            this.cameraAnimation.time = 0;

            // Force garbage collection by nullifying references
            window.buildingGroup = null;
            window.cityBlockGenerator = null;

            console.log(`✅ Game scene cleared - removed ${objectsToRemove.length} objects`);
        },

        // Create Three.js starfield background
        createStarfield: function() {
            console.log("Creating Three.js starfield...");

            // Create starfield geometry with random positions
            const starCount = 5000; // Increased star count for better coverage
            const starGeometry = new THREE.BufferGeometry();
            const starPositions = new Float32Array(starCount * 3);
            const starColors = new Float32Array(starCount * 3);
            const starSizes = new Float32Array(starCount);

            for (let i = 0; i < starCount; i++) {
                const i3 = i * 3;

                // Random positions in a much larger sphere around origin
                // Using a very large radius so we never see the edges
                const radius = 2000 + Math.random() * 3000;
                const theta = Math.random() * Math.PI * 2;
                const phi = Math.random() * Math.PI;

                starPositions[i3] = radius * Math.sin(phi) * Math.cos(theta);
                starPositions[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
                starPositions[i3 + 2] = radius * Math.cos(phi);

                // Star colors - mostly white with occasional blue/yellow tint
                const colorChoice = Math.random();
                if (colorChoice > 0.95) {
                    // Blue star
                    starColors[i3] = 0.6;
                    starColors[i3 + 1] = 0.8;
                    starColors[i3 + 2] = 1.0;
                } else if (colorChoice > 0.90) {
                    // Yellow star
                    starColors[i3] = 1.0;
                    starColors[i3 + 1] = 0.9;
                    starColors[i3 + 2] = 0.6;
                } else {
                    // White star with slight variation
                    const brightness = 0.7 + Math.random() * 0.3;
                    starColors[i3] = brightness;
                    starColors[i3 + 1] = brightness;
                    starColors[i3 + 2] = brightness;
                }

                // Star sizes - larger to be visible at greater distances
                starSizes[i] = Math.random() * 3 + 1;
            }

            starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
            starGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
            starGeometry.setAttribute('size', new THREE.BufferAttribute(starSizes, 1));

            // Create star material
            const starMaterial = new THREE.PointsMaterial({
                size: 3,
                vertexColors: true,
                transparent: true,
                opacity: 0.9,
                sizeAttenuation: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });

            // Create starfield
            this.starfield = new THREE.Points(starGeometry, starMaterial);
            this.starfield.name = 'titleScreenStarfield';
            this.starfield.userData.isTitleAsset = true;

            // Position starfield at camera position initially
            if (window.camera) {
                this.starfield.position.copy(window.camera.position);
            }

            // Add to scene
            window.scene.add(this.starfield);

            console.log("✅ Three.js starfield created with", starCount, "stars");
        },

        // Remove the starfield from the scene
        removeStarfield: function() {
            if (this.starfield && this.starfield.parent) {
                window.scene.remove(this.starfield);
                if (this.starfield.geometry) {
                    this.starfield.geometry.dispose();
                }
                if (this.starfield.material) {
                    this.starfield.material.dispose();
                }
                this.starfield = null;
                console.log("✅ Starfield removed");
            }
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
                background: transparent;
                display: flex;
                flex-direction: column;
                justify-content: center;
                align-items: center;
                z-index: 1000;
                transition: all 1s ease-out;
                overflow: hidden;
                pointer-events: none;
            `;

            // Create title
            const titleContainer = document.createElement('div');
            titleContainer.style.cssText = `
                display: flex;
                flex-direction: column;
                align-items: center;
                margin-bottom: 50px;
                animation: titleFadeIn 1.5s ease-out;
                pointer-events: auto;
                position: relative;
                z-index: 1002;
            `;

            const title = document.createElement('h1');
            title.textContent = 'MORPHWORLD';
            title.style.cssText = `
                font-family: 'Arial', sans-serif;
                font-size: 100px;
                font-weight: 900;
                color: #ffffff;
                line-height: 0.9;
                margin: 0;
                letter-spacing: 5px;
                text-shadow: 0 0 20px rgba(0, 255, 255, 0.7);
                text-align: center;
            `;

            // Create menu container
            const menuContainer = document.createElement('div');
            menuContainer.id = 'title-menu';
            menuContainer.style.cssText = `
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 20px;
                z-index: 1001;
                pointer-events: auto;
                transition: transform 1s ease-out, opacity 1s ease-out;
                background: transparent;
                padding: 30px;
                border-radius: 15px;
            `;

            // Define menu items
            const menuItems = [
                { text: '1. CAMPAIGN', key: 'CAMPAIGN' },
                { text: '2. ARCADE', key: 'ARCADE' },
                { text: '3. SETTINGS', key: 'SETTINGS' },
                { text: '4. CREDITS', key: 'CREDITS' }
            ];

            // Create menu buttons
            this.menuButtons = {};
            menuItems.forEach(item => {
                const button = document.createElement('button');
                button.textContent = item.text;
                button.style.cssText = `
                    font-family: 'Courier New', monospace;
                    font-size: 32px;
                    font-weight: bold;
                    color: #ffffff;
                    background: rgba(0, 0, 0, 0.5);
                    border: 2px solid #00ffff;
                    border-radius: 5px;
                    padding: 15px 40px;
                    cursor: pointer;
                    letter-spacing: 3px;
                    margin: 5px 0;
                    transition: all 0.3s ease;
                    width: 350px;
                    text-align: center;
                `;

                // Add hover effect
                button.addEventListener('mouseenter', () => {
                    button.style.background = 'rgba(0, 255, 255, 0.2)';
                    button.style.textShadow = '0 0 15px rgba(0, 255, 255, 0.8)';
                    button.style.transform = 'scale(1.05)';
                });

                button.addEventListener('mouseleave', () => {
                    button.style.background = 'rgba(0, 0, 0, 0.5)';
                    button.style.textShadow = 'none';
                    button.style.transform = 'scale(1)';
                });

                // Add click handler
                button.addEventListener('click', () => {
                    this.handleMenuSelection(item.key);
                });

                this.menuButtons[item.key] = button;
                menuContainer.appendChild(button);
            });

            // Create loading bar container (initially hidden, shown during loading)
            this.loadingBar = document.createElement('div');
            this.loadingBar.style.cssText = `
                position: absolute;
                bottom: 20px;
                left: 50%;
                transform: translateX(-50%);
                width: 60%;
                height: 15px;
                background: rgba(255, 255, 255, 0.2);
                border-radius: 3px;
                overflow: hidden;
                z-index: 1001;
                box-shadow: 0 0 10px rgba(0, 255, 255, 0.3);
                display: none; /* Hidden initially, shown during loading */
            `;

            // Create loading bar fill
            this.loadingBarFill = document.createElement('div');
            this.loadingBarFill.style.cssText = `
                width: 0%;
                height: 100%;
                background: linear-gradient(90deg, #00ffff, #0088ff);
                transition: width 0.5s ease;
                box-shadow: 0 0 15px rgba(0, 255, 255, 0.7);
            `;

            this.loadingBar.appendChild(this.loadingBarFill);

            // Create loading text (initially hidden)
            this.loadingText = document.createElement('div');
            this.loadingText.textContent = 'LOADING';
            this.loadingText.style.cssText = `
                position: absolute;
                bottom: 45px;
                left: 50%;
                transform: translateX(-50%);
                font-family: 'Courier New', monospace;
                font-size: 24px;
                font-weight: bold;
                color: #00ffff;
                letter-spacing: 3px;
                display: none; /* Hidden initially, shown during loading */
            `;

            // Add CSS animation keyframes
            const style = document.createElement('style');
            style.textContent = `
                @keyframes titleFadeIn {
                    from {
                        opacity: 0;
                        transform: translateY(-50px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }

                @keyframes pulse {
                    0% { opacity: 0.7; }
                    50% { opacity: 1; }
                    100% { opacity: 0.7; }
                }

                @keyframes float {
                    0% { transform: translateY(0px); }
                    50% { transform: translateY(-10px); }
                    100% { transform: translateY(0px); }
                }
            `;
            document.head.appendChild(style);

            // Assemble UI
            titleContainer.appendChild(title);
            
            this.titleOverlay.appendChild(titleContainer);
            this.titleOverlay.appendChild(menuContainer);
            this.titleOverlay.appendChild(this.loadingText);
            this.titleOverlay.appendChild(this.loadingBar);

            document.body.appendChild(this.titleOverlay);
        },

        // Handle menu item selection
        handleMenuSelection: function(menuKey) {
            switch(menuKey) {
                case 'CAMPAIGN':
                    this.startCampaignMode();
                    break;
                case 'ARCADE':
                    this.startArcadeMode();
                    break;
                case 'SETTINGS':
                    this.openSettings();
                    break;
                case 'CREDITS':
                    this.showCredits();
                    break;
            }
        },

        // Start campaign mode
        startCampaignMode: function() {
            console.log("Starting campaign mode...");

            // Set flag to stop globe rotation but keep camera flying
            this.stopGlobeRotation = true;
            this.campaignModeActive = true; // Keep title screen active for camera animation

            // Stop globe rotation immediately
            if (window.globeView) {
                console.log("🛑 Stopping globe rotation...");
                window.globeView.autoRotate = false;
            }

            // Slide menu to the right
            const menuContainer = document.getElementById('title-menu');
            const titleContainer = this.titleOverlay.querySelector('div');

            if (menuContainer) {
                menuContainer.style.transform = 'translateX(100%)';
                menuContainer.style.opacity = '0';
            }

            if (titleContainer) {
                titleContainer.style.transform = 'translateX(100%)';
                titleContainer.style.opacity = '0';
            }

            // Animate camera zoom to get closer to globe
            if (window.camera) {
                const startPosition = window.camera.position.clone();
                const targetPosition = new THREE.Vector3(0, 30, 130); // Zoom in closer
                const startTime = Date.now();
                const duration = 1500; // 1.5 seconds

                const animateZoom = () => {
                    const elapsed = Date.now() - startTime;
                    const progress = Math.min(elapsed / duration, 1);
                    const easeProgress = 1 - Math.pow(1 - progress, 3); // Ease out cubic

                    window.camera.position.lerpVectors(startPosition, targetPosition, easeProgress);
                    window.camera.lookAt(0, 0, 0);

                    // Update starfield position to follow camera
                    if (this.starfield) {
                        this.starfield.position.copy(window.camera.position);
                    }

                    if (progress < 1) {
                        requestAnimationFrame(animateZoom);
                    } else {
                        // Enable city selection mode
                        console.log("Camera zoom complete. City selection enabled.");
                        if (window.globeView) {
                            window.globeView.enableCitySelection();
                        }
                    }
                };

                animateZoom();
            }
        },

        // Load selected city from globe view
        loadSelectedCity: function(cityData) {
            console.log(`Loading selected city: ${cityData.name}`);

            // Disable title screen
            this.isActive = false;

            // Fade out the title overlay completely
            if (this.titleOverlay) {
                this.titleOverlay.style.opacity = '0';
                setTimeout(() => {
                    if (this.titleOverlay && this.titleOverlay.parentNode) {
                        this.titleOverlay.parentNode.removeChild(this.titleOverlay);
                    }
                }, 1000);
            }

            // Remove the Three.js starfield
            this.removeStarfield();

            // Dispose globe view completely
            if (window.globeView) {
                if (typeof window.globeView.dispose === 'function') {
                    window.globeView.dispose();
                } else {
                    window.globeView.deactivate();
                }
                window.globeView = null;
            }

            // Initialize sky system for gameplay
            if (typeof window.initializeGameplaySky === 'function') {
                window.initializeGameplaySky();
            }

            // Load city with OSM data
            this.loadCityDataForLocation(cityData.lat, cityData.lng, cityData.name);

            // Set game started flag and enable helpers
            if (typeof window.gameStarted !== 'undefined') {
                window.gameStarted = true;
            }

            // Enable camera helpers now that game is starting
            this.enableCameraHelpers();

            // Show game UI
            setTimeout(() => {
                this.showGameUI();
            }, 1500);
        },

        // Start arcade mode (procedural city generation)
        startArcadeMode: function() {
            console.log("Starting arcade mode...");
            this.showLoadingScreen();
            // Use procedural city generation for arcade mode
            setTimeout(() => {
                this.startExploringProcedural();
            }, 1000);
        },

        // Open settings menu
        openSettings: function() {
            console.log("Opening settings menu...");
            // Create settings menu overlay
            this.createSettingsMenu();
        },

        // Show credits
        showCredits: function() {
            console.log("Showing credits...");
            this.createCreditsMenu();
        },

        // Show a loading screen transition
        showLoadingScreen: function() {
            // Show loading elements
            if (this.loadingText && this.loadingBar) {
                this.loadingText.style.display = 'block';
                this.loadingBar.style.display = 'block';
                
                // Animate loading bar
                this.animateLoadingBar(100);
            }
        },

        // Animate loading bar
        animateLoadingBar: function(targetPercentage) {
            let currentPercentage = 0;
            const interval = setInterval(() => {
                currentPercentage += 5;
                if (this.loadingBarFill) {
                    this.loadingBarFill.style.width = `${currentPercentage}%`;
                }
                
                if (currentPercentage >= targetPercentage) {
                    clearInterval(interval);
                }
            }, 50);
        },

        // Create globe view for campaign mode
        createGlobeView: function() {
            // Hide the title screen
            this.titleOverlay.style.display = 'none';
            
            // Create the globe view
            if (typeof window.createGlobeView !== 'undefined') {
                window.globeView = window.createGlobeView(window.scene, window.camera, window.renderer);
                window.globeView.activate();
                
                // Set up the game loop to update the globe view if it's active
                if (window.frustumCullingSystem && window.frustumCullingSystem.update) {
                    // Modify the update method to also update the globe view
                    const originalUpdate = window.frustumCullingSystem.update.bind(window.frustumCullingSystem);
                    window.frustumCullingSystem.update = function(delta) {
                        if (originalUpdate) originalUpdate.call(this, delta);
                        if (window.globeView && window.globeView.isActive) {
                            window.globeView.update(delta);
                        }
                    };
                    
                    // Modify the render method to handle globe view rendering
                    const originalRender = window.frustumCullingSystem.render;
                    window.frustumCullingSystem.render = () => {
                        if (window.globeView && window.globeView.isActive && window.globeView.globeGroup) {
                            // Render the globe view
                            window.renderer.render(window.scene, window.camera);
                        } else {
                            // Use the original rendering for city view
                            if (originalRender) originalRender();
                        }
                    };
                } else {
                    // If no frustum culling system, update the renderer directly
                    window.globeView.update = (delta) => {
                        if (window.globeView && window.globeView.isActive) {
                            // Animate the satellite orbit
                            if (window.globeView.satellite) {
                                // Rotate around the Y axis to simulate orbit
                                window.globeView.satellite.position.x = 150 * Math.cos(Date.now() * 0.001);
                                window.globeView.satellite.position.z = 150 * Math.sin(Date.now() * 0.001);
                                
                                // Keep the satellite oriented toward the Earth
                                window.globeView.satellite.lookAt(0, 0, 0);
                            }
                            
                            // Auto-rotate the globe slowly
                            window.globeView.globeGroup.rotation.y += 0.2 * delta;
                        }
                    };
                    
                    // Start monitoring for globe view updates
                    const updateLoop = () => {
                        if (window.globeView && window.globeView.isActive) {
                            window.globeView.update(0.016); // Approximate delta for 60fps
                            requestAnimationFrame(updateLoop);
                        }
                    };
                    updateLoop();
                }
            } else {
                // Fallback if globe view is not loaded
                console.error("Globe view not loaded. Transitioning to game.");
                this.startExploring();
            }
        },

        // Create settings menu
        createSettingsMenu: function() {
            // Hide current menu
            document.getElementById('title-menu').style.display = 'none';
            
            // Create settings overlay
            const settingsOverlay = document.createElement('div');
            settingsOverlay.id = 'settings-menu';
            settingsOverlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.9);
                display: flex;
                flex-direction: column;
                justify-content: center;
                align-items: center;
                z-index: 1002;
            `;

            const settingsTitle = document.createElement('h2');
            settingsTitle.textContent = 'SETTINGS';
            settingsTitle.style.cssText = `
                color: white;
                font-family: 'Arial', sans-serif;
                font-size: 48px;
                margin-bottom: 30px;
                text-shadow: 0 0 10px rgba(0, 255, 255, 0.7);
            `;

            const backButton = document.createElement('button');
            backButton.textContent = 'BACK';
            backButton.style.cssText = `
                font-family: 'Courier New', monospace;
                font-size: 24px;
                color: white;
                background: rgba(0, 0, 0, 0.5);
                border: 2px solid #00ffff;
                border-radius: 5px;
                padding: 10px 20px;
                cursor: pointer;
                margin-top: 20px;
            `;

            backButton.addEventListener('mouseenter', () => {
                backButton.style.background = 'rgba(0, 255, 255, 0.2)';
            });

            backButton.addEventListener('mouseleave', () => {
                backButton.style.background = 'rgba(0, 0, 0, 0.5)';
            });

            backButton.addEventListener('click', () => {
                settingsOverlay.remove();
                document.getElementById('title-menu').style.display = 'flex';
            });

            settingsOverlay.appendChild(settingsTitle);
            settingsOverlay.appendChild(backButton);
            document.body.appendChild(settingsOverlay);
        },

        // Create credits menu
        createCreditsMenu: function() {
            // Hide current menu
            document.getElementById('title-menu').style.display = 'none';
            
            // Create credits overlay
            const creditsOverlay = document.createElement('div');
            creditsOverlay.id = 'credits-menu';
            creditsOverlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.9);
                display: flex;
                flex-direction: column;
                justify-content: center;
                align-items: center;
                z-index: 1002;
                overflow-y: auto;
            `;

            const creditsTitle = document.createElement('h2');
            creditsTitle.textContent = 'CREDITS';
            creditsTitle.style.cssText = `
                color: white;
                font-family: 'Arial', sans-serif;
                font-size: 48px;
                margin-bottom: 30px;
                text-shadow: 0 0 10px rgba(0, 255, 255, 0.7);
            `;

            const creditsContent = document.createElement('div');
            creditsContent.style.cssText = `
                color: white;
                font-family: 'Courier New', monospace;
                font-size: 20px;
                text-align: center;
                max-width: 600px;
                line-height: 1.8;
            `;

            creditsContent.innerHTML = `
                <p>CREATED BY: DATA RUNNERS</p>
                <p>DEVELOPMENT TEAM:</p>
                <p>JEREMY WRIGHT - LEAD DEVELOPER</p>
                <p>THREE.JS - 3D ENGINE</p>
                <p>OPENDATA - MAP DATA</p>
                <p>VERSION: ALPHA 1.0</p>
            `;

            const backButton = document.createElement('button');
            backButton.textContent = 'BACK';
            backButton.style.cssText = `
                font-family: 'Courier New', monospace;
                font-size: 24px;
                color: white;
                background: rgba(0, 0, 0, 0.5);
                border: 2px solid #00ffff;
                border-radius: 5px;
                padding: 10px 20px;
                cursor: pointer;
                margin-top: 30px;
            `;

            backButton.addEventListener('mouseenter', () => {
                backButton.style.background = 'rgba(0, 255, 255, 0.2)';
            });

            backButton.addEventListener('mouseleave', () => {
                backButton.style.background = 'rgba(0, 0, 0, 0.5)';
            });

            backButton.addEventListener('click', () => {
                creditsOverlay.remove();
                document.getElementById('title-menu').style.display = 'flex';
            });

            creditsOverlay.appendChild(creditsTitle);
            creditsOverlay.appendChild(creditsContent);
            creditsOverlay.appendChild(backButton);
            document.body.appendChild(creditsOverlay);
        },

        // Hide game UI elements during title screen
        hideGameUI: function() {
            const elementsToHide = [
                'info', 'controls-info', 'character-info',
                'fly-toggle', 'pixelation-toggle', 'debug-overlay',
                'cullingDebugPanel'
            ];

            elementsToHide.forEach(id => {
                const element = document.getElementById(id);
                if (element) {
                    element.style.display = 'none';
                }
            });

            // Hide menu button
            if (this.menuButton) {
                this.menuButton.classList.remove('visible');
            }

            // Hide three-perf
            const threePerfContainer = document.getElementById('three-perf-container');
            if (threePerfContainer) {
                threePerfContainer.style.display = 'none';
            }

            // Also hide GUI controls if they exist
            if (window.gui && window.gui.domElement) {
                window.gui.domElement.style.display = 'none';
            }

            // Hide stats display
            if (window.guiContainer) {
                if (window.guiContainer.stats && window.guiContainer.stats.dom) {
                    window.guiContainer.stats.dom.style.display = 'none';
                }
            }
        },

        // Show game UI elements after title screen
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

            // Show menu button
            if (this.menuButton) {
                this.menuButton.classList.add('visible');
            }

            // Performance panels start hidden - can be toggled with H key
            // Don't show them automatically
            const cullingPanel = document.getElementById('cullingDebugPanel');
            if (cullingPanel) {
                cullingPanel.style.display = 'none';
            }

            // Hide three-perf initially - can be toggled with H key
            const threePerfContainer = document.getElementById('three-perf-container');
            if (threePerfContainer) {
                threePerfContainer.style.display = 'none';
            }

            // Show GUI controls if they exist
            if (window.guiContainer) {
                // Hide stats initially - can be toggled with H key
                if (window.guiContainer.stats && window.guiContainer.stats.dom) {
                    window.guiContainer.stats.dom.style.display = 'none';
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

            // Set up H key toggle for performance panels
            this.setupPerformanceToggle();
        },

        // Set up H key toggle for performance panels
        setupPerformanceToggle: function() {
            // Remove any existing listener to prevent duplicates
            if (this.performanceToggleHandler) {
                document.removeEventListener('keydown', this.performanceToggleHandler);
            }

            // Create the toggle handler
            this.performanceToggleHandler = (event) => {
                // Only toggle if in game (not in title screen)
                if (!this.isActive && event.key.toLowerCase() === 'h') {
                    console.log("Toggling performance panels with H key");

                    // Toggle culling debug panel
                    const cullingPanel = document.getElementById('cullingDebugPanel');
                    if (cullingPanel) {
                        const isVisible = cullingPanel.style.display !== 'none';
                        cullingPanel.style.display = isVisible ? 'none' : 'block';
                    }

                    // Toggle three-perf
                    const threePerfContainer = document.getElementById('three-perf-container');
                    if (threePerfContainer) {
                        const isVisible = threePerfContainer.style.display !== 'none';
                        threePerfContainer.style.display = isVisible ? 'none' : 'block';
                    }

                    // Toggle stats display
                    if (window.guiContainer && window.guiContainer.stats && window.guiContainer.stats.dom) {
                        const isVisible = window.guiContainer.stats.dom.style.display !== 'none';
                        window.guiContainer.stats.dom.style.display = isVisible ? 'none' : 'block';
                    }
                }
            };

            // Add the event listener
            document.addEventListener('keydown', this.performanceToggleHandler);
            console.log("✅ Performance panel toggle (H key) enabled");
        },

        // Enable camera helpers (only when game starts)
        enableCameraHelpers: function() {
            console.log("Enabling camera helpers...");

            // Enable frustum culling helper
            if (window.frustumCullingSystem && window.frustumCullingSystem.frustumHelper) {
                window.frustumCullingSystem.frustumHelper.visible = window.frustumCullingSystem.cullingSettings.showFrustum;
                console.log("Frustum helper enabled");
            }

            // Enable player camera helpers if they exist
            if (window.playerCameraView) {
                if (window.playerCameraView.mainCameraHelper) {
                    window.playerCameraView.mainCameraHelper.visible = window.playerCameraView.showHelpers;
                }
                console.log("Player camera helper enabled");
            }
        },

        // Update cinematic camera movement
        updateCinematicCamera: function(delta) {
            if (!this.isActive) return;

            // If character selection is active, don't move the camera
            if (this.characterSelection && this.characterSelection.isActive) {
                return;
            }

            // Update time
            this.cameraAnimation.time += delta;

            // Only start zoom to satellite AFTER city selection
            if (this.citySelected &&
                window.globeView && window.globeView.satellite &&
                !this.cameraAnimation.zoomToSatellite) {
                console.log("🎥 Starting zoom to satellite after city selection...");
                this.cameraAnimation.zoomToSatellite = true;
                this.cameraAnimation.zoomStartTime = this.cameraAnimation.time;
            }

            // If zooming to satellite
            if (this.cameraAnimation.zoomToSatellite && window.globeView && window.globeView.satellite) {
                const zoomElapsed = this.cameraAnimation.time - this.cameraAnimation.zoomStartTime;
                const zoomProgress = Math.min(zoomElapsed / this.cameraAnimation.zoomDuration, 1);
                const easeProgress = 1 - Math.pow(1 - zoomProgress, 3); // Ease out cubic

                // Get satellite position
                const satellitePos = window.globeView.satellite.position.clone();

                // Calculate camera position relative to satellite
                // Offset behind and above the satellite
                const offset = new THREE.Vector3(0, 20, 50);

                // Rotate offset to follow satellite's orbital path
                const angle = Math.atan2(satellitePos.z, satellitePos.x);
                const rotatedOffset = new THREE.Vector3(
                    offset.z * Math.cos(angle) - offset.x * Math.sin(angle),
                    offset.y,
                    offset.z * Math.sin(angle) + offset.x * Math.cos(angle)
                );

                const targetCameraPos = satellitePos.clone().add(rotatedOffset);

                // Fixed starting camera position
                const startPos = new THREE.Vector3(0, 50, 200);

                // Interpolate between fixed position and satellite follow
                window.camera.position.lerpVectors(startPos, targetCameraPos, easeProgress);

                // Look at satellite
                const lookTarget = new THREE.Vector3();
                lookTarget.lerpVectors(
                    this.cameraAnimation.lookAtTarget,
                    satellitePos,
                    easeProgress
                );
                window.camera.lookAt(lookTarget);

                // Slow down globe rotation during zoom (unless stopGlobeRotation flag is set)
                if (window.globeView && window.globeView.globeGroup && !this.stopGlobeRotation) {
                    const rotationSpeed = this.cameraAnimation.rotationSpeed * 0.3 * (1 - easeProgress * 0.8);
                    window.globeView.globeGroup.rotation.y += rotationSpeed * delta;
                }

                // Check if zoom is complete
                if (zoomProgress >= 1 && !this.cameraAnimation.zoomComplete) {
                    this.cameraAnimation.zoomComplete = true;
                    console.log("✅ Zoom to satellite complete - showing character selection");
                    this.showCharacterSelection();
                }

            } else {
                // Fixed camera position - rotate the globe instead
                window.camera.position.set(0, 50, 200);
                window.camera.lookAt(0, 10, 0);

                // Rotate the globe (unless stopGlobeRotation flag is set)
                if (window.globeView && window.globeView.globeGroup && !this.stopGlobeRotation) {
                    const rotationSpeed = this.cameraAnimation.rotationSpeed * 0.3; // Slower rotation
                    window.globeView.globeGroup.rotation.y += rotationSpeed * delta;
                }
            }

            // Make starfield follow camera position so edges are never visible
            if (this.starfield) {
                this.starfield.position.copy(window.camera.position);
            }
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

        // Load a selected city from the globe view
        loadSelectedCity: function(cityData) {
            console.log(`🌆 City selected: ${cityData.name}`);

            // Store selected city data and set flag
            this.selectedCityData = cityData;
            this.citySelected = true;

            // Hide the title menu overlay
            if (this.titleOverlay) {
                this.titleOverlay.style.display = 'none';
            }

            // Initialize character selection system if not already initialized
            if (!this.characterSelection && typeof window.createCharacterSelection === 'function') {
                this.characterSelection = window.createCharacterSelection(window.scene, window.camera, window.renderer);
                this.characterSelection.init();
            }

            // The satellite zoom will start automatically in updateCinematicCamera
            // After zoom completes, character selection will be shown
        },

        // Show character selection
        showCharacterSelection: function() {
            console.log("📺 Showing character selection");

            if (this.characterSelection) {
                this.characterSelection.show();
            } else {
                console.error("Character selection not initialized!");
                // Fallback: start game without character selection
                this.startGameWithCharacter(0);
            }
        },

        // Start game with selected character
        startGameWithCharacter: function(characterIndex) {
            console.log(`🎮 Starting game with character ${characterIndex}`);

            // Hide and clean up character selection
            if (this.characterSelection) {
                this.characterSelection.hide();
            }

            // Hide title screen elements
            this.isActive = false;
            if (this.titleOverlay) {
                this.titleOverlay.style.display = 'none';
            }

            // Hide city selection instructions
            const cityInstructions = document.getElementById('city-selection-instructions');
            if (cityInstructions) {
                cityInstructions.style.display = 'none';
            }

            // Clean up globe view completely
            if (window.globeView) {
                if (window.globeView.dispose) {
                    window.globeView.dispose();
                } else {
                    window.globeView.deactivate();
                }
                if (window.globeView.globeGroup && window.globeView.globeGroup.parent) {
                    window.scene.remove(window.globeView.globeGroup);
                }
                if (window.globeView.satellite && window.globeView.satellite.parent) {
                    window.scene.remove(window.globeView.satellite);
                }
                if (window.globeView.spaceBackground && window.globeView.spaceBackground.parent) {
                    window.scene.remove(window.globeView.spaceBackground);
                }
                window.globeView = null;
            }

            // Hide starfield
            if (this.starfield) {
                this.starfield.visible = false;
            }

            // Initialize gameplay sky system
            if (typeof window.initializeGameplaySky === 'function') {
                window.initializeGameplaySky();
            }

            // Set game started flag
            window.gameStarted = true;

            // Show game UI
            this.showGameUI();

            // Load the city with OSM data
            if (this.selectedCityData) {
                console.log(`📍 Loading city: ${this.selectedCityData.name}`);
                this.loadCityDataForLocation(this.selectedCityData.lat, this.selectedCityData.lng, this.selectedCityData.name);
            } else {
                console.error("❌ No city data selected!");
            }
        },

        // Generate procedural city method
        generateProceduralCity: function() {
            console.log('🏗️ Generating procedural city...');

            // Create simple ground
            const groundGeometry = new THREE.PlaneGeometry(2000, 2000);
            const groundMaterial = new THREE.MeshLambertMaterial({
                color: 0x3a3a3a
            });
            const ground = new THREE.Mesh(groundGeometry, groundMaterial);
            ground.rotation.x = -Math.PI / 2;
            ground.receiveShadow = true;
            window.scene.add(ground);

            // Generate procedural blocks (if generator exists)
            if (window.cityBlockGenerator) {
                try {
                    const blockCount = window.cityBlockGenerator.generateCityBlocks({ ways: [] }, {});
                    console.log(`✅ Generated ${blockCount} procedural city blocks`);
                } catch (error) {
                    console.warn('⚠️ Could not generate city blocks:', error);
                }
            } else {
                console.log('⚠️ City block generator not available, skipping road generation');
            }

            // Generate buildings
            const buildingGroup = new THREE.Group();
            buildingGroup.name = 'buildings';
            window.scene.add(buildingGroup);
            
            const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
            const buildingMaterial = new THREE.MeshLambertMaterial({ color: 0x808080 });

            for (let i = 0; i < 100; i++) {
                const width = 10 + Math.random() * 20;
                const depth = 10 + Math.random() * 20;
                const height = 15 + Math.random() * 50;

                const building = new THREE.Mesh(buildingGeometry, buildingMaterial);
                building.scale.set(width, height, depth);
                building.position.set(
                    (Math.random() - 0.5) * 1000,
                    height / 2,
                    (Math.random() - 0.5) * 1000
                );
                building.castShadow = true;
                building.receiveShadow = true;

                buildingGroup.add(building);
            }

            // Initialize building system for navigation
            window.buildingSystem = {
                buildingGroup: buildingGroup,
                buildings: [],
                buildingMeshes: [],
                toggle3DBuildings: function() {
                    buildingGroup.visible = !buildingGroup.visible;
                    return buildingGroup.visible;
                }
            };

            // Collect building meshes
            buildingGroup.traverse((child) => {
                if (child.isMesh && child !== buildingGroup) {
                    window.buildingSystem.buildingMeshes.push(child);
                    window.buildingSystem.buildings.push({
                        id: `procedural-${child.id}`,
                        center: child.position.clone(),
                        tags: { building: 'residential' },
                        nodes: []
                    });
                }
            });

            // Hide loading message if it exists
            const loadingDiv = document.getElementById('loading');
            if (loadingDiv) {
                loadingDiv.style.display = 'none';
            }

            // Initialize character model
            this.initCharacterModel();
        },

        // Initialize character model
        initCharacterModel: function() {
            window.character = initCharacter(window.scene, window.camera, window.pointerLockControls, window.orbitControls);
            
            window.character.load().then((loadedCharacter) => {
                console.log("✅ Character loaded successfully");
                // Set character loaded flag for title screen to track
                if (window.titleScreenSystem) {
                    window.titleScreenSystem.characterLoaded = true;
                    window.titleScreenSystem.checkAssetsReady();
                }

                // Initialize navigation
                if (typeof createNavigationSystem === 'function') {
                    window.navigationSystem = createNavigationSystem(window.scene, window.camera, window.character);
                    console.log("🗺️ Navigation system initialized:", window.navigationSystem);
                    console.log("🗺️ Navigation active:", window.navigationSystem.isActive);
                    // Make sure it's visible
                    if (!window.navigationSystem.isActive) {
                        window.navigationSystem.toggle();
                    }
                    console.log("🗺️ Navigation system should now be visible");
                } else {
                    console.error("❌ createNavigationSystem function not found!");
                }

                // Initialize enhanced frustum culling system
                if (typeof initEnhancedFrustumCulling === 'function') {
                    window.frustumCullingSystem = initEnhancedFrustumCulling(window.scene, window.camera, window.renderer);
                    if (window.buildingSystem) {
                        window.frustumCullingSystem.registerBuildings(window.buildingSystem);
                    }
                    if (window.roadSystem) {
                        window.frustumCullingSystem.registerRoads(window.roadSystem);
                    }
                    console.log("🎯 Enhanced frustum culling system initialized");
                }

                // Initialize GUI
                if (typeof createGUIContainer === 'function') {
                    window.guiContainer = createGUIContainer(window.scene, window.camera, window.character, window.skySystem, window.buildingSystem);
                    console.log("🎛️ GUI system initialized");
                }

                // Initialize third-person camera
                console.log("📸 Checking third-person camera initialization...");
                try {
                    console.log("📸 ThirdPersonCamera:", typeof ThirdPersonCamera);
                    console.log("📸 window.camera:", !!window.camera);
                    console.log("📸 window.character:", !!window.character);

                    if (typeof ThirdPersonCamera !== 'undefined' && window.camera && window.character) {
                        console.log("📷 Creating ThirdPersonCamera instance...");
                        window.thirdPersonCamera = new ThirdPersonCamera(window.camera, window.character);
                        console.log("📷 Setting camera active...");
                        window.thirdPersonCamera.setActive(true); // Enable by default for game mode
                        console.log("📷 Third-person camera initialized and activated");
                        console.log("📷 Third-person camera active:", window.thirdPersonCamera.active);
                        console.log("📷 Character reference:", !!window.thirdPersonCamera.character);

                        // Make character visible
                        if (window.character.group) {
                            window.character.group.visible = true;
                        }
                    } else {
                        console.warn("⚠️ Could not initialize third-person camera");
                        console.warn("⚠️ ThirdPersonCamera available:", typeof ThirdPersonCamera !== 'undefined');
                        console.warn("⚠️ window.camera:", !!window.camera);
                        console.warn("⚠️ window.character:", !!window.character);
                    }
                } catch (error) {
                    console.error("❌ Error initializing third-person camera:", error);
                    console.error("❌ Error stack:", error.stack);
                }

                // Position camera initially (only if third-person camera not active)
                if (!window.thirdPersonCamera && window.character && window.character.controls) {
                    // Position camera behind character
                    const offset = new THREE.Vector3(0, 5, -10);
                    if (window.camera && window.orbitControls) {
                        window.camera.position.copy(window.character.controls.position).add(offset);
                        window.orbitControls.target.copy(window.character.controls.position).add(new THREE.Vector3(0, 1, 0));
                        window.orbitControls.update();
                        
                        // Make character visible
                        if (window.character.group) {
                            window.character.group.visible = true;
                        }
                    }
                }

            }).catch((error) => {
                console.error("Failed to load character:", error);
            });
        },

        // Start exploration with procedural city (for arcade mode)
        startExploringProcedural: function() {
            console.log("Starting procedural exploration...");

            // Disable title screen
            this.isActive = false;

            // Remove the Three.js starfield immediately
            this.removeStarfield();

            // Dispose globe view completely (don't just hide it)
            if (window.globeView) {
                if (typeof window.globeView.dispose === 'function') {
                    window.globeView.dispose();
                } else {
                    window.globeView.deactivate();
                }
                window.globeView = null;
            }

            // Initialize sky system for gameplay
            if (typeof window.initializeGameplaySky === 'function') {
                window.initializeGameplaySky();
            }

            // Fade out overlay
            if (this.titleOverlay) {
                this.titleOverlay.style.opacity = '0';

                // After fade completes, remove overlay and setup game
                setTimeout(() => {
                    // Remove title overlay
                    if (this.titleOverlay && this.titleOverlay.parentNode) {
                        this.titleOverlay.parentNode.removeChild(this.titleOverlay);
                    }

                    // Generate procedural city
                    this.generateProceduralCity();

                    // Set game started flag
                    if (typeof window.gameStarted !== 'undefined') {
                        window.gameStarted = true;
                    }
                    
                    // Show game UI
                    this.showGameUI();
                }, 1000); // Wait for fade animation
            } else {
                this.generateProceduralCity();
                if (typeof window.gameStarted !== 'undefined') {
                    window.gameStarted = true;
                }
                this.showGameUI();
            }
        },

        // Load city data for a specific location
        loadCityDataForLocation: function(lat, lon, cityName) {
            console.log(`🌍 Loading OSM data for ${cityName}...`);
            
            const centerLat = lat;
            const centerLon = lon;

            const citySize = 0.008; // About 800m x 800m - smaller to reduce API timeout risk
            const bounds = {
                minLat: centerLat - citySize/2,
                maxLat: centerLat + citySize/2,
                minLon: centerLon - citySize/2,
                maxLon: centerLon + citySize/2
            };

            const query = `
                [out:json][timeout:30];
                (
                    way["building"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
                    way["highway"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
                    relation["building"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
                    node(${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
                );
                out body;
                >;
                out skel qt;
            `;

            // Process OSM data into a unified structure
            function processOSMData(data) {
                const nodes = {};
                const ways = [];

                // Extract all nodes
                data.elements.forEach(element => {
                    if (element.type === 'node') {
                        nodes[element.id] = {
                            lat: element.lat,
                            lon: element.lon
                        };
                    }
                });

                // Process ways
                data.elements.forEach(element => {
                    if (element.type === 'way') {
                        const wayNodes = [];

                        // Get node coordinates
                        if (element.nodes) {
                            element.nodes.forEach(nodeId => {
                                if (nodes[nodeId]) {
                                    wayNodes.push(nodes[nodeId]);
                                }
                            });
                        }

                        if (wayNodes.length >= 2) {
                            ways.push({
                                id: element.id,
                                tags: element.tags || {},
                                nodes: wayNodes
                            });
                        }
                    }
                });

                return { ways, nodes, bounds };
            }

            // Generate buildings on city blocks
            function generateBuildingsOnBlocks(osmData) {
                const buildingGroup = new THREE.Group();
                buildingGroup.name = 'buildings';
                window.scene.add(buildingGroup);

                const buildingMaterials = [
                    new THREE.MeshLambertMaterial({ color: 0x808080 }),
                    new THREE.MeshLambertMaterial({ color: 0x909090 }),
                    new THREE.MeshLambertMaterial({ color: 0x707070 }),
                    new THREE.MeshLambertMaterial({ color: 0xa0a0a0 })
                ];

                let buildingCount = 0;

                // Process building ways from OSM
                osmData.ways.filter(way => way.tags?.building).forEach((way, index) => {
                    if (way.nodes.length < 3) return;

                    const shape = new THREE.Shape();
                    const points = way.nodes.map(node => {
                        // Convert lat/lon to ground plane coordinates (matching road texture and city blocks)
                        // Ground plane is 2000 units, spanning from bounds.min to bounds.max
                        const x = ((node.lon - osmData.bounds.minLon) / (osmData.bounds.maxLon - osmData.bounds.minLon) - 0.5) * 2000;
                        const z = ((node.lat - osmData.bounds.minLat) / (osmData.bounds.maxLat - osmData.bounds.minLat) - 0.5) * 2000;
                        return new THREE.Vector2(x, z);
                    });

                    shape.setFromPoints(points);

                    // Determine building height
                    let height = 10 + Math.random() * 30;
                    if (way.tags['building:levels']) {
                        height = parseFloat(way.tags['building:levels']) * 3.5;
                    } else if (way.tags.height) {
                        height = parseFloat(way.tags.height);
                    }

                    const extrudeSettings = {
                        depth: height,
                        bevelEnabled: true,
                        bevelThickness: 0.2,
                        bevelSize: 0.2,
                        bevelSegments: 1
                    };

                    const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
                    geometry.rotateX(-Math.PI / 2);

                    const material = buildingMaterials[index % buildingMaterials.length];
                    const building = new THREE.Mesh(geometry, material);
                    building.position.y = 0.25; // Slightly above blocks
                    building.castShadow = true;
                    building.receiveShadow = true;

                    buildingGroup.add(building);
                    buildingCount++;
                });

                // If no buildings from OSM, generate procedural ones
                if (buildingCount === 0) {
                    console.log('📦 Generating procedural buildings...');
                    generateProceduralBuildings(buildingGroup);
                }

                console.log(`✅ Generated ${buildingCount} buildings`);

                // Store references
                window.buildingGroup = buildingGroup;
                window.buildingSystem = {
                    buildingGroup: buildingGroup,
                    buildings: [], // Array for navigation system
                    buildingMeshes: [], // Array for frustum culling
                    toggle3DBuildings: function() {
                        buildingGroup.visible = !buildingGroup.visible;
                        return buildingGroup.visible;
                    }
                };

                // Collect individual building meshes for frustum culling
                buildingGroup.traverse((child) => {
                    if (child.isMesh && child !== buildingGroup) {
                        window.buildingSystem.buildingMeshes.push(child);
                    }
                });

                // Process building ways from OSM to create navigation data
                osmData.ways.filter(way => way.tags?.building).forEach((way) => {
                    if (way.nodes.length < 3) return;

                    // Calculate center of building for navigation system
                    let sumX = 0, sumZ = 0;
                    way.nodes.forEach(node => {
                        const x = (node.lon - centerLon) * 100000;
                        const z = (node.lat - centerLat) * 100000; // Remove negative for real north orientation
                        sumX += x;
                        sumZ += z;
                    });

                    const centerX = sumX / way.nodes.length;
                    const centerZ = sumZ / way.nodes.length;

                    // Add building data for navigation system
                    window.buildingSystem.buildings.push({
                        id: way.id,
                        center: new THREE.Vector3(centerX, 0, centerZ),
                        tags: way.tags,
                        nodes: way.nodes
                    });
                });
            }

            // Generate procedural buildings
            function generateProceduralBuildings(buildingGroup) {
                const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
                const buildingMaterial = new THREE.MeshLambertMaterial({ color: 0x808080 });

                for (let i = 0; i < 100; i++) {
                    const width = 10 + Math.random() * 20;
                    const depth = 10 + Math.random() * 20;
                    const height = 15 + Math.random() * 50;

                    const building = new THREE.Mesh(buildingGeometry, buildingMaterial);
                    building.scale.set(width, height, depth);
                    building.position.set(
                        (Math.random() - 0.5) * 1000,
                        height / 2,
                        (Math.random() - 0.5) * 1000
                    );
                    building.castShadow = true;
                    building.receiveShadow = true;

                    buildingGroup.add(building);

                    // Add building data for navigation system (for procedural buildings)
                    if (window.buildingSystem && window.buildingSystem.buildings) {
                        window.buildingSystem.buildings.push({
                            id: `procedural-${i}`,
                            center: building.position.clone(),
                            tags: { building: 'residential' },
                            nodes: [] // No actual nodes for procedural
                        });
                    }

                    // Add building mesh for frustum culling
                    if (window.buildingSystem && window.buildingSystem.buildingMeshes) {
                        window.buildingSystem.buildingMeshes.push(building);
                    }
                }
            }

            // Generate procedural city
            const generateProceduralCityFallback = () => {
                console.log('🏗️ Generating procedural city fallback...');

                // Create simple ground
                const groundGeometry = new THREE.PlaneGeometry(2000, 2000);
                const groundMaterial = new THREE.MeshLambertMaterial({
                    color: 0x3a3a3a
                });
                const ground = new THREE.Mesh(groundGeometry, groundMaterial);
                ground.rotation.x = -Math.PI / 2;
                ground.receiveShadow = true;
                window.scene.add(ground);

                // Generate procedural blocks (if generator exists)
                if (window.cityBlockGenerator) {
                    try {
                        const blockCount = window.cityBlockGenerator.generateCityBlocks({ ways: [] }, bounds);
                        console.log(`✅ Generated ${blockCount} procedural city blocks`);
                    } catch (error) {
                        console.warn('⚠️ Could not generate city blocks:', error);
                    }
                } else {
                    console.log('⚠️ City block generator not available, skipping road generation');
                }

                // Generate buildings
                const buildingGroup = new THREE.Group();
                buildingGroup.name = 'buildings';
                window.scene.add(buildingGroup);
                generateProceduralBuildings(buildingGroup);

                // Initialize building system for navigation (similar to OSM case)
                window.buildingSystem = {
                    buildingGroup: buildingGroup,
                    buildings: [], // Will be populated by generateProceduralBuildings
                    toggle3DBuildings: function() {
                        buildingGroup.visible = !buildingGroup.visible;
                        return buildingGroup.visible;
                    }
                };

                // Hide loading message if it exists
                const loadingDiv = document.getElementById('loading');
                if (loadingDiv) {
                    loadingDiv.style.display = 'none';
                }

                // Initialize character model
                initCharacterModel();
            };
            
            const generateProceduralCity = this.generateProceduralCity;

            // Initialize character
            function initCharacterModel() {
                window.character = initCharacter(window.scene, window.camera, window.pointerLockControls, window.orbitControls);
                
                window.character.load().then((loadedCharacter) => {
                    console.log("✅ Character loaded successfully");
                    // Set character loaded flag for title screen to track
                    if (window.titleScreenSystem) {
                        window.titleScreenSystem.characterLoaded = true;
                        window.titleScreenSystem.checkAssetsReady();
                    }

                    // Initialize navigation
                    if (typeof createNavigationSystem === 'function') {
                        window.navigationSystem = createNavigationSystem(window.scene, window.camera, window.character);
                        console.log("🗺️ Navigation system initialized:", window.navigationSystem);
                        console.log("🗺️ Navigation active:", window.navigationSystem.isActive);
                        // Make sure it's visible
                        if (!window.navigationSystem.isActive) {
                            window.navigationSystem.toggle();
                        }
                        console.log("🗺️ Navigation system should now be visible");
                    } else {
                        console.error("❌ createNavigationSystem function not found!");
                    }

                    // Initialize enhanced frustum culling system
                    if (typeof initEnhancedFrustumCulling === 'function') {
                        window.frustumCullingSystem = initEnhancedFrustumCulling(window.scene, window.camera, window.renderer);
                        if (window.buildingSystem) {
                            window.frustumCullingSystem.registerBuildings(window.buildingSystem);
                        }
                        if (window.roadSystem) {
                            window.frustumCullingSystem.registerRoads(window.roadSystem);
                        }
                        console.log("🎯 Enhanced frustum culling system initialized");
                    }

                    // Initialize GUI
                    try {
                        if (typeof createGUIContainer === 'function') {
                            window.guiContainer = createGUIContainer(window.scene, window.camera, window.character, window.skySystem, window.buildingSystem);
                            console.log("🎛️ GUI system initialized");
                        }
                    } catch (guiError) {
                        console.error("❌ Error initializing GUI:", guiError);
                    }

                    console.log("📸 Checking third-person camera initialization...");

                    try {
                        console.log("📸 ThirdPersonCamera:", typeof ThirdPersonCamera);
                        console.log("📸 window.camera:", !!window.camera);
                        console.log("📸 window.character:", !!window.character);

                        // Initialize third-person camera
                        if (typeof ThirdPersonCamera !== 'undefined' && window.camera && window.character) {
                            console.log("📷 Creating ThirdPersonCamera instance...");
                            window.thirdPersonCamera = new ThirdPersonCamera(window.camera, window.character);
                            console.log("📷 Setting camera active...");
                            window.thirdPersonCamera.setActive(true); // Enable by default for game mode
                            console.log("📷 Third-person camera initialized and activated");
                            console.log("📷 Third-person camera active:", window.thirdPersonCamera.active);
                            console.log("📷 Character reference:", !!window.thirdPersonCamera.character);
                        } else {
                            console.warn("⚠️ Could not initialize third-person camera");
                            console.warn("⚠️ ThirdPersonCamera available:", typeof ThirdPersonCamera !== 'undefined');
                            console.warn("⚠️ window.camera:", !!window.camera);
                            console.warn("⚠️ window.character:", !!window.character);
                        }
                    } catch (error) {
                        console.error("❌ Error initializing third-person camera:", error);
                        console.error("❌ Error stack:", error.stack);
                    }

                    // Position camera initially (if third-person camera not active)
                    if (!window.thirdPersonCamera && window.character && window.character.controls) {
                        // Position camera behind character
                        const offset = new THREE.Vector3(0, 5, -10);
                        if (window.camera && window.orbitControls) {
                            window.camera.position.copy(window.character.controls.position).add(offset);
                            window.orbitControls.target.copy(window.character.controls.position).add(new THREE.Vector3(0, 1, 0));
                            window.orbitControls.update();

                            // Make character visible
                            if (window.character.group) {
                                window.character.group.visible = true;
                            }
                        }
                    } else if (window.character && window.character.group) {
                        // Just make character visible
                        window.character.group.visible = true;
                    }

                }).catch((error) => {
                    console.error("Failed to load character:", error);
                });
            }

            // Start loading city data
            async function loadCityDataInternal() {
                try {
                    console.log('🌍 Fetching OSM data for city area...');
                    console.log(`🌍 Fetching OSM data for ${cityName || 'city'}...`);
                    const response = await fetch('https://overpass-api.de/api/interpreter', {
                        method: 'POST',
                        body: query,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded'
                        }
                    });

                    if (!response.ok) {
                        if (response.status === 429) {
                        console.warn(`⚠️ Rate limited for ${cityName || 'city'}, generating procedural city...`);
                        generateProceduralCityFallback();
                        return;
                        }
                        throw new Error(`API error: ${response.status}`);
                    }

                    const data = await response.json();
                    console.log(`✅ Loaded ${data.elements.length} OSM elements`);

                    // Process OSM data to create proper structure
                    const processedData = processOSMData(data);

                    // Debug: Check what's available in window
                    console.log('🔍 Checking window.cityBlockGenerator:', window.cityBlockGenerator);
                    console.log('🔍 Checking window.roadTextureRenderer:', window.roadTextureRenderer);

                    // Generate city blocks with roads cut out
                    if (window.cityBlockGenerator) {
                        const blockCount = window.cityBlockGenerator.generateCityBlocks(processedData, bounds);
                        console.log(`✅ Generated ${blockCount} city blocks with sidewalks`);
                    } else {
                        console.warn('⚠️ City block generator not available for OSM data processing');
                    }

                    // Render roads to texture
                    if (window.roadTextureRenderer) {
                        window.roadTextureRenderer.drawRoads(processedData);
                    } else {
                        console.warn('⚠️ Road texture renderer not available');
                    }

                    // Create textured ground
                    if (window.roadTextureRenderer) {
                        const groundMesh = window.roadTextureRenderer.createGroundMesh(2000, centerLat, centerLon);
                        groundMesh.position.y = 0;
                        window.scene.add(groundMesh);
                        console.log('✅ Road texture applied to ground');
                    } else {
                        console.warn('⚠️ Cannot create ground mesh - roadTextureRenderer not available');
                    }

                    // Generate buildings on the blocks
                    generateBuildingsOnBlocks(processedData);

                    // Initialize character after city data is loaded
                    initCharacterModel();

                } catch (error) {
                    console.error('❌ Failed to load OSM data:', error);
                    console.log('🔄 Falling back to procedural city generation...');
                    generateProceduralCityFallback();
                }
            }

            // Start loading city data
            loadCityDataInternal();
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