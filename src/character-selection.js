// Character Selection System
// Shows 4 character slots with models that animate on hover

function createCharacterSelection(scene, camera, renderer) {
    const characterSelection = {
        isActive: false,
        characters: [],
        characterSlots: [],
        selectedCharacter: null,
        container: null,

        // Initialize the character selection screen
        init: function() {
            console.log('🎮 Initializing character selection...');

            // Create UI container
            this.createUI();

            // Create 4 character slots
            this.createCharacterSlots();

            // Set up raycaster for hover detection
            this.setupRaycaster();

            console.log('✅ Character selection initialized');
        },

        // Create UI elements
        createUI: function() {
            // Create container - much smaller, just for title
            this.container = document.createElement('div');
            this.container.id = 'character-selection';
            this.container.style.cssText = `
                position: fixed;
                top: 20px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(0, 0, 0, 0.7);
                display: none;
                padding: 15px 40px;
                border-radius: 10px;
                border: 2px solid #00ffff;
                z-index: 5000;
                backdrop-filter: blur(5px);
            `;

            // Add title - smaller
            const title = document.createElement('h1');
            title.textContent = 'SELECT YOUR RUNNER';
            title.style.cssText = `
                color: #00ffff;
                font-family: 'Courier New', monospace;
                font-size: 28px;
                margin: 0;
                text-shadow: 0 0 10px rgba(0, 255, 255, 0.8);
                letter-spacing: 3px;
            `;
            this.container.appendChild(title);

            document.body.appendChild(this.container);
        },

        // Create 4 character slots
        createCharacterSlots: function() {
            const slotsContainer = document.getElementById('character-slots');
            const spacing = 8; // Space between characters (closer together)

            for (let i = 0; i < 4; i++) {
                // Calculate position (spread out horizontally)
                // Position them in a line at Z = 0, spread horizontally
                const xPos = (i - 1.5) * spacing;

                // Create slot object
                const slot = {
                    index: i,
                    position: new THREE.Vector3(xPos, 0, 0),
                    character: null,
                    mixer: null,
                    actions: null,
                    boundingBox: null,
                    backPanel: null,
                    isHovered: false
                };

                // Load character model for this slot
                this.loadCharacterForSlot(slot);

                this.characterSlots.push(slot);
            }
        },

        // Load character model for a specific slot
        loadCharacterForSlot: function(slot) {
            // Create colored back panel (like arcade screen backgrounds)
            const colors = [0x4ECDC4, 0xFFD93D, 0xFF6B9D, 0x95E1D3]; // Cyan, Yellow, Pink, Mint
            const panelGeometry = new THREE.PlaneGeometry(6, 12);
            const panelMaterial = new THREE.MeshBasicMaterial({
                color: colors[slot.index],
                transparent: true,
                opacity: 0.8,
                side: THREE.DoubleSide
            });
            const panel = new THREE.Mesh(panelGeometry, panelMaterial);
            panel.position.copy(slot.position);
            panel.position.z = -2; // Behind character
            panel.userData.isCharacterPanel = true;
            panel.userData.isTitleAsset = true;

            slot.backPanel = panel;
            scene.add(panel);

            const loader = new window.GLTFLoader();

            loader.load('https://threejs.org/examples/models/gltf/Soldier.glb', (gltf) => {
                const character = gltf.scene;
                character.position.copy(slot.position);
                character.rotation.y = Math.PI; // Rotate 180 degrees to face camera
                character.scale.set(2.5, 2.5, 2.5); // Larger for visibility
                character.userData.slotIndex = slot.index;
                character.userData.isCharacterSlot = true;
                character.userData.isTitleAsset = true;

                // Set up animations
                slot.mixer = new THREE.AnimationMixer(character);
                const animations = gltf.animations;

                console.log(`Character ${slot.index} animations:`, animations.map((a, i) => `${i}: ${a.name}`));

                // Map animations by name for reliability
                const idleAnim = animations.find(a => a.name === 'Idle') || animations[0];
                const runAnim = animations.find(a => a.name === 'Run') || animations[1];

                slot.actions = {
                    Idle: slot.mixer.clipAction(idleAnim),
                    Run: slot.mixer.clipAction(runAnim)
                };

                // Initialize with idle animation - make sure it loops and plays
                slot.actions.Idle.setLoop(THREE.LoopRepeat, Infinity);
                slot.actions.Idle.clampWhenFinished = false;
                slot.actions.Idle.enabled = true;
                slot.actions.Idle.setEffectiveTimeScale(1.0);
                slot.actions.Idle.setEffectiveWeight(1.0);
                slot.actions.Idle.reset();
                slot.actions.Idle.play();

                slot.actions.Run.setLoop(THREE.LoopRepeat, Infinity);
                slot.actions.Run.enabled = true;
                slot.actions.Run.setEffectiveTimeScale(1.0);
                slot.actions.Run.setEffectiveWeight(0);

                // Enable the mixer
                slot.mixer.timeScale = 1.0;

                console.log(`Character ${slot.index} - Idle animation playing:`, slot.actions.Idle.isRunning());
                console.log(`Character ${slot.index} - Mixer time scale:`, slot.mixer.timeScale);

                // Set up materials and lighting
                character.traverse((object) => {
                    if (object.isMesh) {
                        object.castShadow = true;
                        object.receiveShadow = true;
                        // Make materials brighter
                        if (object.material) {
                            object.material.emissive = new THREE.Color(0x222222);
                            object.material.emissiveIntensity = 0.2;
                        }
                    }
                });

                // Create selection box
                const boxGeometry = new THREE.BoxGeometry(6, 11, 3);
                const boxMaterial = new THREE.MeshBasicMaterial({
                    color: 0xffffff,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.5
                });
                const box = new THREE.Mesh(boxGeometry, boxMaterial);
                box.position.copy(slot.position);
                box.position.y = 4.5; // Center vertically
                box.userData.isCharacterBox = true;
                box.userData.slotIndex = slot.index;
                box.userData.isTitleAsset = true;

                slot.character = character;
                slot.boundingBox = box;

                // Start hidden
                character.visible = false;
                box.visible = false;

                scene.add(character);
                scene.add(box);

                console.log(`✅ Character slot ${slot.index} loaded at position:`, slot.position);
            }, undefined, (error) => {
                console.error(`❌ Error loading character for slot ${slot.index}:`, error);
            });
        },

        // Set up raycaster for hover detection
        setupRaycaster: function() {
            this.raycaster = new THREE.Raycaster();
            this.mouse = new THREE.Vector2();

            // Mouse move handler
            this.mouseMoveHandler = (event) => {
                if (!this.isActive) return;

                // Calculate mouse position in normalized device coordinates
                this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
                this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

                // Update raycaster
                this.raycaster.setFromCamera(this.mouse, camera);

                // Check for intersections with character boxes
                const boxes = this.characterSlots.map(slot => slot.boundingBox).filter(box => box !== null);
                const intersects = this.raycaster.intersectObjects(boxes);

                // Reset hover state for slots that are no longer hovered
                this.characterSlots.forEach(slot => {
                    // Only call onSlotHoverExit if the slot WAS hovered and now should NOT be hovered
                    if (slot.isHovered && (intersects.length === 0 || intersects[0].object.userData.slotIndex !== slot.index)) {
                        this.onSlotHoverExit(slot);
                    }
                });

                // Set hover state for intersected slot
                if (intersects.length > 0) {
                    const slotIndex = intersects[0].object.userData.slotIndex;
                    const slot = this.characterSlots[slotIndex];
                    if (!slot.isHovered) {
                        this.onSlotHoverEnter(slot);
                    }
                }
            };

            // Click handler
            this.clickHandler = (event) => {
                if (!this.isActive) return;

                // Check for intersections with character boxes
                const boxes = this.characterSlots.map(slot => slot.boundingBox).filter(box => box !== null);
                const intersects = this.raycaster.intersectObjects(boxes);

                if (intersects.length > 0) {
                    const slotIndex = intersects[0].object.userData.slotIndex;
                    this.selectCharacter(slotIndex);
                }
            };

            document.addEventListener('mousemove', this.mouseMoveHandler);
            document.addEventListener('click', this.clickHandler);
        },

        // Handle hover enter
        onSlotHoverEnter: function(slot) {
            console.log(`👆 onSlotHoverEnter called for slot ${slot.index}`);

            if (!slot.character || !slot.actions) {
                console.warn(`Slot ${slot.index} missing character or actions`);
                return;
            }

            slot.isHovered = true;

            // Transition to run animation
            console.log(`Starting run animation for slot ${slot.index}`);
            slot.actions.Idle.fadeOut(0.3);
            slot.actions.Run.reset();
            slot.actions.Run.setEffectiveWeight(1.0);
            slot.actions.Run.fadeIn(0.3);
            slot.actions.Run.play();

            // Highlight bounding box with brighter glow
            if (slot.boundingBox) {
                slot.boundingBox.material.opacity = 1.0;
                slot.boundingBox.material.color.set(0xffff00); // Yellow highlight
            }

            // Brighten back panel
            if (slot.backPanel) {
                slot.backPanel.material.opacity = 1.0;
            }

            // Scale character slightly larger
            if (slot.character) {
                slot.character.scale.set(2.8, 2.8, 2.8);
            }
        },

        // Handle hover exit
        onSlotHoverExit: function(slot) {
            console.log(`👋 onSlotHoverExit called for slot ${slot.index}`);

            if (!slot.character || !slot.actions) return;

            slot.isHovered = false;

            // Transition back to idle animation
            console.log(`Returning to idle animation for slot ${slot.index}`);
            slot.actions.Run.fadeOut(0.3);
            slot.actions.Idle.reset();
            slot.actions.Idle.setEffectiveWeight(1.0);
            slot.actions.Idle.fadeIn(0.3);
            slot.actions.Idle.play();

            // Reset bounding box
            if (slot.boundingBox) {
                slot.boundingBox.material.opacity = 0.5;
                slot.boundingBox.material.color.set(0xffffff);
            }

            // Reset back panel
            if (slot.backPanel) {
                slot.backPanel.material.opacity = 0.8;
            }

            // Reset character scale
            if (slot.character) {
                slot.character.scale.set(2.5, 2.5, 2.5);
            }
        },

        // Select character
        selectCharacter: function(slotIndex) {
            console.log(`🎯 Selected character slot ${slotIndex}`);
            this.selectedCharacter = slotIndex;

            // Hide character selection
            this.hide();

            // Start the game
            if (window.titleScreenSystem) {
                window.titleScreenSystem.startGameWithCharacter(slotIndex);
            }
        },

        // Show character selection
        show: function() {
            console.log('📺 Showing character selection');
            this.isActive = true;

            if (this.container) {
                this.container.style.display = 'flex';
            }

            // Hide starfield and globe/satellite so they don't block view
            if (window.titleScreenSystem && window.titleScreenSystem.starfield) {
                window.titleScreenSystem.starfield.visible = false;
            }
            if (window.globeView) {
                if (window.globeView.globeGroup) {
                    window.globeView.globeGroup.visible = false;
                }
                if (window.globeView.satellite) {
                    window.globeView.satellite.visible = false;
                }
                if (window.globeView.spaceBackground) {
                    window.globeView.spaceBackground.visible = false;
                }
            }

            // Position camera to view characters
            // Move camera back to see all 4 characters
            camera.position.set(0, 4, 25); // Back and slightly up
            camera.lookAt(0, 4, 0); // Look at center of characters

            // Add extra lighting for character selection
            const frontLight = new THREE.DirectionalLight(0xffffff, 1.5);
            frontLight.position.set(0, 5, 20);
            frontLight.userData.isCharacterSelectionLight = true;
            frontLight.userData.isTitleAsset = true;
            scene.add(frontLight);

            const backLight = new THREE.DirectionalLight(0xffffff, 0.5);
            backLight.position.set(0, 5, -20);
            backLight.userData.isCharacterSelectionLight = true;
            backLight.userData.isTitleAsset = true;
            scene.add(backLight);

            // Make character slots visible and restart animations
            this.characterSlots.forEach(slot => {
                if (slot.character) {
                    slot.character.visible = true;
                    console.log(`Character ${slot.index} visible at:`, slot.character.position);
                }
                if (slot.boundingBox) {
                    slot.boundingBox.visible = true;
                }
                if (slot.backPanel) {
                    slot.backPanel.visible = true;
                }
                // Restart idle animation to ensure it's playing
                if (slot.actions && slot.actions.Idle) {
                    slot.actions.Idle.reset();
                    slot.actions.Idle.play();
                    console.log(`Character ${slot.index} animation restarted`);
                }
            });

            console.log('Camera position:', camera.position);
            console.log('Camera looking at: 0, 4, 0');
        },

        // Hide character selection
        hide: function() {
            console.log('📺 Hiding character selection');
            this.isActive = false;

            if (this.container) {
                this.container.style.display = 'none';
            }

            // Remove character selection lights
            const lightsToRemove = [];
            scene.traverse((object) => {
                if (object.userData.isCharacterSelectionLight) {
                    lightsToRemove.push(object);
                }
            });
            lightsToRemove.forEach(light => scene.remove(light));

            // Remove character slots from scene (not just hide)
            this.characterSlots.forEach(slot => {
                if (slot.character && slot.character.parent) {
                    scene.remove(slot.character);
                }
                if (slot.boundingBox && slot.boundingBox.parent) {
                    scene.remove(slot.boundingBox);
                }
                if (slot.backPanel && slot.backPanel.parent) {
                    scene.remove(slot.backPanel);
                }
            });

            console.log('✅ Character selection hidden and removed from scene');
        },

        // Update animations
        update: function(delta) {
            // Update animations even when not active (during loading)
            // This ensures animations play smoothly when characters become visible
            this.characterSlots.forEach(slot => {
                if (slot.mixer) {
                    slot.mixer.update(delta);
                }
            });
        },

        // Clean up
        dispose: function() {
            console.log('🗑️ Disposing character selection');

            // Remove event listeners
            if (this.mouseMoveHandler) {
                document.removeEventListener('mousemove', this.mouseMoveHandler);
            }
            if (this.clickHandler) {
                document.removeEventListener('click', this.clickHandler);
            }

            // Remove characters, boxes, and panels
            this.characterSlots.forEach(slot => {
                if (slot.character) {
                    scene.remove(slot.character);
                    slot.character.traverse((object) => {
                        if (object.isMesh) {
                            object.geometry.dispose();
                            if (object.material.map) object.material.map.dispose();
                            object.material.dispose();
                        }
                    });
                }
                if (slot.boundingBox) {
                    scene.remove(slot.boundingBox);
                    slot.boundingBox.geometry.dispose();
                    slot.boundingBox.material.dispose();
                }
                if (slot.backPanel) {
                    scene.remove(slot.backPanel);
                    slot.backPanel.geometry.dispose();
                    slot.backPanel.material.dispose();
                }
            });

            // Remove UI
            if (this.container) {
                document.body.removeChild(this.container);
            }

            this.characterSlots = [];
        }
    };

    return characterSelection;
}

// Make globally available
window.createCharacterSelection = createCharacterSelection;
