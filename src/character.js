// Character implementation for Three.js city visualization
// Save this file as "character.js" in your project folder

function initCharacter(scene, camera, controls, orbitControls) {
    const character = {
        model: null,
        skeleton: null,
        mixer: null,
        actions: null,
        group: null,
        followGroup: null,
        
        // Character control parameters
        controls: {
            key: [0, 0, 0], // Forward/back, left/right, run
            ease: new THREE.Vector3(),
            position: new THREE.Vector3(0, 0, 0),
            up: new THREE.Vector3(0, 1, 0),
            rotate: new THREE.Quaternion(),
            current: 'Idle',
            fadeDuration: 0.5,
            runVelocity: 5,
            walkVelocity: 1.8,
            rotateSpeed: 0.05,
            // Jump properties
            velocity: new THREE.Vector3(0, 0, 0),
            isJumping: false,
            jumpForce: 8,
            gravity: -25,
            groundLevel: 0
        },
        
        // Settings
        settings: {
            showSkeleton: false,
            fixeTransition: true
        },
        
        // Load the character model
        load: function() {
            const loader = new GLTFLoader();
            
            // Create groups for character and following objects
            this.group = new THREE.Group();
            scene.add(this.group);
            
            this.followGroup = new THREE.Group();
            scene.add(this.followGroup);
            
            // Add a light that follows the character
            const dirLight = new THREE.DirectionalLight(0xffffff, 2);
            dirLight.position.set(-2, 5, -3);
            dirLight.castShadow = true;
            const cam = dirLight.shadow.camera;
            cam.top = cam.right = 2;
            cam.bottom = cam.left = -2;
            cam.near = 3;
            cam.far = 8;
            dirLight.shadow.bias = -0.005;
            dirLight.shadow.radius = 4;
            this.followGroup.add(dirLight);
            this.followGroup.add(dirLight.target);
            
            // Load the character model
            return new Promise((resolve, reject) => {
                loader.load('https://threejs.org/examples/models/gltf/Soldier.glb', (gltf) => {
                    this.model = gltf.scene;
                    this.group.add(this.model);
                    
                    // Rotate to face forward
                    this.model.rotation.y = Math.PI;
                    this.group.rotation.y = Math.PI;
                    
                    // Set up materials and shadows
                    this.model.traverse((object) => {
                        if (object.isMesh) {
                            // Enable shadows for all meshes
                            object.castShadow = true;
                            object.receiveShadow = true;
                            
                            // Apply proper material settings based on the mesh
                            if (object.name === 'vanguard_Mesh') {
                                // This is the main character mesh
                                // Make sure textures are properly loaded and applied
                                object.material.shadowSide = THREE.DoubleSide;
                                object.material.needsUpdate = true;
                                
                                // Fix material settings but keep the textures
                                object.material.metalness = 0.5;    // Reduce metalness
                                object.material.roughness = 0.7;   // Increase roughness
                                
                                // Make sure color isn't overriding the texture
                                object.material.color.set(0xffffff);
                                
                                // Make sure the material isn't using the map as metalness map
                                if (object.material.metalnessMap === object.material.map) {
                                    object.material.metalnessMap = null;
                                }
                                
                                // Make sure environment mapping is appropriate
                                if (scene.environment) {
                                    object.material.envMap = scene.environment;
                                    object.material.envMapIntensity = 0.5;
                                }
                            } else {
                                // These are likely secondary parts (equipment, accessories)
                                object.material.metalness = 0.8;
                                object.material.roughness = 0.2;
                                object.material.transparent = true;
                                object.material.opacity = 1.0;      // Make fully opaque
                                object.material.color.set(0xffffff);  // White base color
                            }
                        }
                    });
                    
                    // Add skeleton helper
                    this.skeleton = new THREE.SkeletonHelper(this.model);
                    this.skeleton.visible = this.settings.showSkeleton;
                    scene.add(this.skeleton);
                    
                    // Set up animations
                    const animations = gltf.animations;
                    this.mixer = new THREE.AnimationMixer(this.model);
                    
                    this.actions = {
                        Idle: this.mixer.clipAction(animations[0]),
                        Walk: this.mixer.clipAction(animations[3]),
                        Run: this.mixer.clipAction(animations[1])
                    };
                    
                    // Initialize animations
                    for (const m in this.actions) {
                        this.actions[m].enabled = true;
                        this.actions[m].setEffectiveTimeScale(1);
                        if (m !== 'Idle') this.actions[m].setEffectiveWeight(0);
                    }
                    
                    this.actions.Idle.play();
                    
                    // Position character at camera position
                    this.setPositionFromCamera(camera);
                    
                    resolve(this);
                }, undefined, (error) => {
                    console.error('Error loading character model:', error);
                    reject(error);
                });
            });
        },
        
        // Set character position based on camera
        setPositionFromCamera: function(camera) {
            // Place character in front of camera
            const direction = new THREE.Vector3(0, 0, -1);
            direction.applyQuaternion(camera.quaternion);
            direction.y = 0; // Keep on ground
            direction.normalize().multiplyScalar(3); // 3 units in front of camera
            
            // Set position from camera plus offset
            this.controls.position.copy(camera.position).add(direction);
            this.controls.position.y = 0; // Place on ground
            
            // Update group positions
            this.group.position.copy(this.controls.position);
            this.followGroup.position.copy(this.controls.position);
        },
        
        // Update character position and animation
        update: function(delta, orbitControls, thirdPersonCamera = null) {
            const fade = this.controls.fadeDuration;
            const key = this.controls.key;
            const up = this.controls.up;
            const ease = this.controls.ease;
            const rotate = this.controls.rotate;
            const position = this.controls.position;
            
            // Determine which controls to use for direction
            let azimuth = 0;
            if (thirdPersonCamera && thirdPersonCamera.active) {
                // Use third-person camera for direction when active
                // Get the camera's horizontal rotation angle
                if (thirdPersonCamera.getCameraAngle) {
                    // Use the camera's current theta angle for direction
                    azimuth = thirdPersonCamera.getCameraAngle();
                } else {
                    // Fallback: calculate based on camera's world direction
                    const cameraForward = new THREE.Vector3();
                    orbitControls.object.getWorldDirection(cameraForward);
                    azimuth = Math.atan2(cameraForward.x, -cameraForward.z); // Convert to azimuth angle
                }
            } else {
                // Use orbit controls when third-person camera is not active
                azimuth = orbitControls.getAzimuthalAngle();
            }
            
            const active = key[0] === 0 && key[1] === 0 ? false : true;
            const play = active ? (key[2] ? 'Run' : 'Walk') : 'Idle';
            
            // Change animation if needed
            if (this.controls.current != play) {
                const current = this.actions[play];
                const old = this.actions[this.controls.current];
                this.controls.current = play;
                
                if (this.settings.fixeTransition) {
                    current.reset();
                    current.weight = 1.0;
                    current.stopFading();
                    old.stopFading();
                    
                    // Synchro if not idle
                    if (play !== 'Idle') current.time = old.time * (current.getClip().duration / old.getClip().duration);
                    old._scheduleFading(fade, old.getEffectiveWeight(), 0);
                    current._scheduleFading(fade, current.getEffectiveWeight(), 1);
                    current.play();
                } else {
                    this.setWeight(current, 1.0);
                    old.fadeOut(fade);
                    current.reset().fadeIn(fade).play();
                }
            }
            
            // Move character if not idle
            if (this.controls.current !== 'Idle') {
                // Run/walk velocity
                const velocity = this.controls.current == 'Run' ? this.controls.runVelocity : this.controls.walkVelocity;
                
                // Direction with key
                ease.set(key[1], 0, key[0]).multiplyScalar(velocity * delta);
                
                // Calculate camera direction - with proper adjustment for third person
                if (thirdPersonCamera && thirdPersonCamera.active) {
                    // For third-person camera: use camera-relative movement
                    // Get forward and right vectors from the third-person camera if available
                    if (thirdPersonCamera.getForwardVector && thirdPersonCamera.getRightVector) {
                        const forward = thirdPersonCamera.getForwardVector();
                        const right = thirdPersonCamera.getRightVector();
                        
                        // Calculate movement based on forward and right vectors
                        const movement = new THREE.Vector3();
                        
                        // Apply forward/backward movement
                        // When key[0] is -1 (W pressed), move forward in camera direction
                        // When key[0] is 1 (S pressed), move backward in camera direction  
                        if (key[0] !== 0) {
                            movement.add(forward.multiplyScalar(-key[0] * velocity * delta));
                        }
                        // Apply left/right movement  
                        // When key[1] is -1 (A pressed), move left in camera's right vector direction * -1 = left
                        // When key[1] is 1 (D pressed), move right in camera's right vector direction
                        if (key[1] !== 0) {
                            movement.add(right.multiplyScalar(key[1] * velocity * delta));
                        }
                        
                        // Update position
                        position.add(movement);
                        
                        // DEBUG: Log movement for troubleshooting
                        // console.log(`Key: [${key[0]}, ${key[1]}], Movement: [${movement.x.toFixed(2)}, ${movement.z.toFixed(2)}]`);
                        
                        // Rotate character to face movement direction
                        // Calculate target direction based on movement vector
                        const movementDir = new THREE.Vector3(movement.x, 0, movement.z);
                        if (movementDir.length() > 0.001) { // Only rotate if there's actual movement
                            movementDir.normalize();
                            // Correct coordinate system for Three.js (Z is forward)
                            const targetAngle = Math.atan2(movementDir.x, movementDir.z);
                            rotate.setFromAxisAngle(up, targetAngle);
                            
                            // DEBUG: Uncomment to diagnose rotation issues
                            // console.log(`Movement: [${movement.x.toFixed(2)}, ${movement.z.toFixed(2)}]`);
                            // console.log(`MovementDir: [${movementDir.x.toFixed(2)}, ${movementDir.z.toFixed(2)}]`);
                            // console.log(`TargetAngle: ${targetAngle.toFixed(2)}, Degrees: ${(targetAngle * 180 / Math.PI).toFixed(1)}`);
                            // console.log(`Character rotation Y: ${(this.group.rotation.y * 180 / Math.PI).toFixed(1)}`);
                        }
                    } else {
                        // Fallback: use original logic with azimuth
                        const angle = this.unwrapRad(Math.atan2(ease.x, ease.z) + azimuth);
                        rotate.setFromAxisAngle(up, angle);
                        
                        // Apply camera angle on ease
                        this.controls.ease.applyAxisAngle(up, azimuth);
                        
                        // Update position
                        position.add(ease);
                    }
                } else {
                    // Original logic for orbit controls
                    const angle = this.unwrapRad(Math.atan2(ease.x, ease.z) + azimuth);
                    rotate.setFromAxisAngle(up, angle);
                    
                    // Apply camera angle on ease
                    this.controls.ease.applyAxisAngle(up, azimuth);
                    
                    // Update position
                    position.add(ease);
                }

                // Apply gravity and jump physics
                if (this.controls.isJumping) {
                    // Apply gravity
                    this.controls.velocity.y += this.controls.gravity * delta;

                    // Update position based on velocity
                    position.y += this.controls.velocity.y * delta;

                    // Check if landed on ground
                    if (position.y <= this.controls.groundLevel) {
                        position.y = this.controls.groundLevel;
                        this.controls.velocity.y = 0;
                        this.controls.isJumping = false;
                    }
                } else {
                    // Keep character on ground if not jumping
                    if (position.y > this.controls.groundLevel) {
                        position.y = this.controls.groundLevel;
                    }
                }

                // Update group positions
                this.group.position.copy(position);
                this.group.quaternion.rotateTowards(rotate, this.controls.rotateSpeed);
                this.followGroup.position.copy(position);

                // Update orbit controls target to follow character
                if (orbitControls) {
                    orbitControls.target.copy(position).add(new THREE.Vector3(0, 1, 0));
                }
            }

            // Update animation mixer
            if (this.mixer) this.mixer.update(delta);
            
            // Update skeleton if enabled
            if (this.skeleton) this.skeleton.visible = this.settings.showSkeleton;
        },
        
        // Helper function to set animation weight
        setWeight: function(action, weight) {
            action.enabled = true;
            action.setEffectiveTimeScale(1);
            action.setEffectiveWeight(weight);
        },
        
        // Helper function to unwrap angle
        unwrapRad: function(r) {
            return Math.atan2(Math.sin(r), Math.cos(r));
        },
        
        // Replace the onKeyDown and onKeyUp methods in character.js with these improved ones

// Handle key down events
onKeyDown: function(event) {
    // Character movement is now always active since fly mode was removed
    // (This comment replaces the flyMode check that was causing errors)
    
    // Get the current key state
    const key = this.controls.key;
    
    // Ensure event.code is defined
    if (!event.code) return;
    
    // Handle mapped keys for movement
    // Multiple key mappings for better usability
    switch (event.code) {
        // Forward movement
        case 'ArrowUp': 
        case 'KeyW': 
        case 'KeyZ': 
            key[0] = -1; 
            event.preventDefault(); 
            break;
            
        // Backward movement
        case 'ArrowDown': 
        case 'KeyS': 
            key[0] = 1; 
            event.preventDefault(); 
            break;
            
        // Left movement
        case 'ArrowLeft': 
        case 'KeyA': 
        case 'KeyQ': 
            key[1] = -1; 
            event.preventDefault(); 
            break;
            
        // Right movement
        case 'ArrowRight': 
        case 'KeyD': 
            key[1] = 1; 
            event.preventDefault(); 
            break;
            
        // Run (shift key)
        case 'ShiftLeft': 
        case 'ShiftRight': 
            key[2] = 1; 
            event.preventDefault(); 
            break;
    }
    
    // Log key press for debugging (uncomment if needed)
    // console.log("Key Down:", event.code, "Movement state:", key);
},

// Handle key up events
onKeyUp: function(event) {
    // Character movement is now always active since fly mode was removed
    // (This comment replaces the flyMode check that was causing errors)
    
    // Get the current key state
    const key = this.controls.key;
    
    // Ensure event.code is defined
    if (!event.code) return;
    
    // Reset the corresponding movement value when key is released
    switch (event.code) {
        // Forward movement
        case 'ArrowUp': 
        case 'KeyW': 
        case 'KeyZ': 
            if (key[0] < 0) key[0] = 0; 
            event.preventDefault(); 
            break;
            
        // Backward movement
        case 'ArrowDown': 
        case 'KeyS': 
            if (key[0] > 0) key[0] = 0; 
            event.preventDefault(); 
            break;
            
        // Left movement
        case 'ArrowLeft': 
        case 'KeyA': 
        case 'KeyQ': 
            if (key[1] < 0) key[1] = 0; 
            event.preventDefault(); 
            break;
            
        // Right movement
        case 'ArrowRight': 
        case 'KeyD': 
            if (key[1] > 0) key[1] = 0; 
            event.preventDefault(); 
            break;
            
        // Run (shift key)
        case 'ShiftLeft': 
        case 'ShiftRight': 
            key[2] = 0; 
            event.preventDefault(); 
            break;
    }
    
    // Log key release for debugging (uncomment if needed)
    // console.log("Key Up:", event.code, "Movement state:", key);
},
        
        // Toggle skeleton visibility
        toggleSkeleton: function() {
            this.settings.showSkeleton = !this.settings.showSkeleton;
            if (this.skeleton) this.skeleton.visible = this.settings.showSkeleton;
        },

        // Jump function
        jump: function() {
            if (!this.controls.isJumping) {
                this.controls.velocity.y = this.controls.jumpForce;
                this.controls.isJumping = true;
                console.log('🦘 Character jumping!');
            }
        }
    };
    
    return character;
}

// Player circle function removed - no longer needed
