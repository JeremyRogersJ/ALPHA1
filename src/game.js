// Game.js - Cityblock-focused version (NO DECK.GL)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { ThreePerf } from 'three-perf';
import CityBlockFoundationGenerator from './city-block-foundation-generator.js';
import RoadTextureRenderer from './road-texture-renderer.js';
import './globe-view.js';

// Make THREE globally available for other scripts
window.THREE = THREE;
window.OrbitControls = OrbitControls;
window.PointerLockControls = PointerLockControls;
window.GLTFLoader = GLTFLoader;
window.Sky = Sky;

console.log('🚀 Initializing MORPH CITY with cityblock system...');

// Wait for DOM to be ready before initializing three-perf
let perf = null;

function initThreePerf(renderer) {
    try {
        // Create container for three-perf UI
        const perfContainer = document.createElement('div');
        perfContainer.id = 'three-perf-container';
        perfContainer.style.position = 'fixed';
        perfContainer.style.top = '10px';
        perfContainer.style.left = '10px';
        perfContainer.style.zIndex = '10000';
        document.body.appendChild(perfContainer);

        // Initialize three-perf with renderer's canvas context
        perf = new ThreePerf({
            anchorX: 'left',
            anchorY: 'top',
            minimal: false,
            domElement: perfContainer,
            renderer: renderer
        });

        // Expose perf globally
        window.perf = perf;
        window.ThreePerf = ThreePerf;

        console.log('✅ three-perf initialized! Press Y to toggle UI.');
    } catch (error) {
        console.warn('⚠️ three-perf initialization failed:', error.message);
        console.log('💡 Continuing without three-perf monitoring');
        // Create a dummy perf object so the game doesn't crash
        window.perf = {
            begin: () => {},
            end: () => {}
        };
    }
}

// Function to load external scripts
function loadScript(src) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.body.appendChild(script);
    });
}

// Load game scripts
async function loadGameScripts() {
    try {
        console.log('Loading game scripts...');

        // Load scripts in dependency order
        await loadScript('./src/sky.js');
        console.log('✅ Sky system loaded');

        await loadScript('./src/character.js');
        console.log('✅ Character system loaded');

        await loadScript('./src/gui.js');
        console.log('✅ GUI system loaded');

        await loadScript('./src/third-person-camera-standalone.js');
        console.log('✅ Third person camera loaded');

        // Load working road system
        try {
            await loadScript('./src/roads-working.js');
            console.log('✅ Working road system loaded');
        } catch (e) {
            await loadScript('./src/roads-all.js');
            console.log('✅ Road system loaded');
        }

        await loadScript('./src/Buildings.js');
        console.log('✅ Building system loaded');

        await loadScript('./src/spatial-culling.js');
        console.log('✅ Spatial culling loaded');

        await loadScript('./src/globe-view.js');
        console.log('✅ Globe view loaded');

        await loadScript('./src/title-screen.js');
        console.log('✅ Title screen loaded');

        await loadScript('./src/character-selection.js');
        console.log('✅ Character selection loaded');

        await loadScript('./src/navigation.js');
        console.log('✅ Navigation loaded');

        await loadScript('./src/player-camera-view.js');
        console.log('✅ Player camera view loaded');

        await loadScript('./src/frustum-culling.js');
        console.log('✅ Frustum culling loaded');

        await loadScript('./src/mobile-controls.js');
        console.log('✅ Mobile controls loaded');

        await loadScript('./src/stats.js');
        console.log('✅ Stats display loaded');

        await loadScript('./src/crosshair.js');
        console.log('✅ Crosshair system loaded');

        console.log('🎉 All game scripts loaded! Starting game initialization...');

        // Now initialize the game
        initializeGame();

    } catch (error) {
        console.error('❌ Error loading game scripts:', error);
        document.getElementById('loading').textContent = 'Error loading game scripts. Check console.';
    }
}

// Initialize the game
function initializeGame() {
    // Scene setup
    const scene = new THREE.Scene();
    // Fog will be set after title screen
    scene.fog = null;

    // Camera setup
    const camera = new THREE.PerspectiveCamera(
        60, window.innerWidth / window.innerHeight, 0.1, 5000
    );

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance"
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 1); // Black background for title screen (will change to sky blue after title screen)
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('mainView').appendChild(renderer.domElement);

    // Make globally accessible
    window.camera = camera;
    window.renderer = renderer;
    window.scene = scene;

    // Initialize three-perf after renderer is created
    initThreePerf(renderer);

    // Camera helper variables
    let mainCameraHelper = null;
    let cameraHelperEnabled = false;

    // Initialize enhanced frustum culling system
    let frustumCullingSystem = null;
    if (typeof initEnhancedFrustumCulling === 'function') {
        frustumCullingSystem = initEnhancedFrustumCulling(scene, camera, renderer);
        window.frustumCullingSystem = frustumCullingSystem;
    }

    // Clock for timing
    const clock = new THREE.Clock();

    // Controls
    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.target.set(0, 1, 0);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.1;
    orbitControls.enablePan = true;
    orbitControls.minDistance = 4;
    orbitControls.maxDistance = 100;
    orbitControls.update();

    window.orbitControls = orbitControls;

    // Movement state variables
    let moveForward = false;
    let moveBackward = false;
    let moveLeft = false;
    let moveRight = false;
    let moveUp = false;
    let moveDown = false;

    // First-person controls
    const pointerLockControls = new PointerLockControls(camera, document.body);
    window.moveLeft = moveLeft;
    window.moveRight = moveRight;

    // Character variable
    let character = null;
    let characterLoaded = false;
    window.character = null;

    // Game state (make globally accessible)
    let gameStarted = false;
    let flyMode = false;
    let debugCameraMode = false;

    // Expose game state globally
    window.gameStarted = false;
    window.flyMode = false;
    window.debugCameraMode = false;

    // Systems
    let titleScreenSystem = null;
    let navigationSystem = null;
    let playerCameraView = null;
    let buildingSystem = null;
    let guiContainer = null;
    let statsDisplay = null;
    let roadSystem = null;
    let mobileControls = null;

    // City systems
    let cityBlockGenerator = null;
    let roadTextureRenderer = null;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(100, 100, 50);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;
    directionalLight.shadow.camera.left = -100;
    directionalLight.shadow.camera.right = 100;
    directionalLight.shadow.camera.top = 100;
    directionalLight.shadow.camera.bottom = -100;
    scene.add(directionalLight);

    // Sky system - will be initialized after title screen
    let skySystem = null;

    // Initialize stats display
    if (typeof createStatsDisplay === 'function') {
        statsDisplay = createStatsDisplay();
        console.log('📊 Stats display initialized');
    }

    // Initialize mobile controls
    if (typeof MobileControls !== 'undefined') {
        mobileControls = new MobileControls();
        window.mobileControls = mobileControls;
        if (mobileControls.isEnabled()) {
            console.log('📱 Mobile controls initialized');
        }
    }

    // Initialize player camera view system
    playerCameraView = createPlayerCameraView(scene, camera, renderer);
    console.log("🎥 Player camera view system initialized");

    // Center coordinates for Asunción, Paraguay
    const centerLat = -25.284238483707604;
    const centerLon = -57.56716371360101;

    const coordinateSystem = {
        centerLat: centerLat,
        centerLon: centerLon
    };

    window.coordinateSystem = coordinateSystem;

    // Initialize single-area city with city blocks
    console.log('🏙️ Initializing city block system...');

    // Setup bounds for the city area
    const citySize = 0.02; // About 2km x 2km
    const bounds = {
        minLat: centerLat - citySize/2,
        maxLat: centerLat + citySize/2,
        minLon: centerLon - citySize/2,
        maxLon: centerLon + citySize/2
    };

    // Initialize city block generator
    console.log('🏗️ Creating city block generator...');
    try {
        cityBlockGenerator = new CityBlockFoundationGenerator(scene);
        window.cityBlockGenerator = cityBlockGenerator;
        console.log('✅ City block foundation generator initialized successfully:', window.cityBlockGenerator);
    } catch (error) {
        console.error('❌ Failed to initialize city block generator:', error);
    }

    // Initialize road texture renderer
    console.log('🛣️ Creating road texture renderer...');
    try {
        roadTextureRenderer = new RoadTextureRenderer(2048, 2048, bounds);
        window.roadTextureRenderer = roadTextureRenderer;
        console.log('✅ Road texture renderer initialized successfully:', window.roadTextureRenderer);
    } catch (error) {
        console.error('❌ Failed to initialize road texture renderer:', error);
    }

    // Initialize title screen (but make it skippable)
    console.log('📺 Creating title screen system...');
    titleScreenSystem = createTitleScreen(scene, camera, renderer);
    window.titleScreenSystem = titleScreenSystem;  // Make globally accessible
    console.log('✅ Title screen system initialized')

    // Function to initialize sky system when gameplay starts
    window.initializeGameplaySky = function() {
        console.log('🌤️ Initializing sky system for gameplay...');

        // Set sky blue background
        renderer.setClearColor(0x87CEEB, 1);

        // Set fog
        scene.fog = new THREE.Fog(0x87CEEB, 100, 2000);

        // Initialize sky system
        if (!skySystem) {
            skySystem = initSky(scene, renderer, directionalLight);
            window.skySystem = skySystem;
            console.log('✅ Sky system initialized');
        }
    };

    // Make other necessary objects globally accessible for the title screen
    window.pointerLockControls = pointerLockControls;
    window.skySystem = skySystem;
    window.coordinateSystem = coordinateSystem;

    // Main animation loop
    function animate() {
        requestAnimationFrame(animate);

        if (perf) perf.begin();

        const delta = clock.getDelta();

        // Update title screen if active
        if (titleScreenSystem && titleScreenSystem.isActive) {
            titleScreenSystem.updateCinematicCamera(delta);

            // Always update character selection animations if it exists (even during loading)
            if (titleScreenSystem.characterSelection) {
                titleScreenSystem.characterSelection.update(delta);
            }

            // Render using frustum culling system if available
            if (frustumCullingSystem) {
                frustumCullingSystem.render();
            } else {
                renderer.render(scene, camera);
            }
            if (perf) perf.end();
            return;
        }

        // Sync character and systems from window (set by title screen)
        // Only sync if character is fully loaded (has mixer and actions)
        if (window.character && !character && window.character.mixer && window.character.actions) {
            character = window.character;
            characterLoaded = true;
            console.log('🎮 Character synced from window to game loop');
            console.log('🎮 Character has mixer:', !!character.mixer);
            console.log('🎮 Character has actions:', !!character.actions);
            if (character.actions) {
                console.log('🎮 Idle action playing:', character.actions.Idle?.isRunning());
            }
        }

        // Sync other systems
        if (window.navigationSystem && !navigationSystem) {
            navigationSystem = window.navigationSystem;
        }
        if (window.buildingSystem && !buildingSystem) {
            buildingSystem = window.buildingSystem;
        }
        if (window.guiContainer && !guiContainer) {
            guiContainer = window.guiContainer;
        }

        // Update systems
        if (navigationSystem) {
            navigationSystem.update(delta);
        }

        // Update frustum culling system
        if (frustumCullingSystem) {
            frustumCullingSystem.update(delta);
        }

        if (playerCameraView && character && characterLoaded) {
            playerCameraView.update(character);
        }

        if (guiContainer && typeof guiContainer.update === 'function') {
            guiContainer.update();
        }

        if (character && characterLoaded) {
            // Debug: log once to verify update is being called
            if (!window.characterUpdateLogged) {
                console.log('🎮 Character update being called');
                console.log('🎮 Delta:', delta);
                console.log('🎮 Mixer exists:', !!character.mixer);
                console.log('🎮 Third-person camera exists:', !!window.thirdPersonCamera);
                console.log('🎮 Third-person camera active:', window.thirdPersonCamera?.active);
                window.characterUpdateLogged = true;
            }

            character.update(delta, orbitControls, window.thirdPersonCamera);

            if (window.thirdPersonCamera && window.thirdPersonCamera.active && !flyMode) {
                window.thirdPersonCamera.update(delta);
            }

            // Update with mobile controls
            if (mobileControls && mobileControls.isEnabled()) {
                const movement = mobileControls.getMovement();
                const cameraInput = mobileControls.getCamera();
                const jump = mobileControls.getJump();

                if (movement.forward || movement.backward || movement.left || movement.right) {
                    const speed = character.runSpeed || 50;
                    const movementDir = new THREE.Vector3(movement.x, 0, movement.y);
                    movementDir.applyQuaternion(camera.quaternion);
                    movementDir.y = 0;
                    movementDir.normalize();

                    character.controls.position.addScaledVector(movementDir, speed * delta);
                }

                if (cameraInput.active) {
                    const sensitivity = 2.0;
                    orbitControls.rotateLeft(-cameraInput.x * sensitivity * delta);
                    orbitControls.rotateUp(-cameraInput.y * sensitivity * delta);
                }

                if (jump && character.jump) {
                    character.jump();
                }
            }
        }

        if (frustumCullingSystem) {
            frustumCullingSystem.update(delta);
        }

        if (statsDisplay) {
            const stats = {
                total: scene.children.length,
                frustumCulled: 0
            };
            statsDisplay.update(renderer, stats);
        }

        if (flyMode) {
            handleFlyControls(delta);
        }

        orbitControls.update();

        if (roadSystem && roadSystem.updateFrustumCulling) {
            roadSystem.updateFrustumCulling(camera);
        }

        // Render using frustum culling system if available
        if (frustumCullingSystem) {
            frustumCullingSystem.render();
        } else {
            renderer.render(scene, camera);
        }

        if (perf) perf.end();

        if (playerCameraView && character && characterLoaded && !titleScreenSystem.isActive) {
            playerCameraView.render(renderer, scene);
        }
    }

    // Keyboard controls for character movement
    const keys = {
        w: false,
        a: false,
        s: false,
        d: false,
        shift: false,
        space: false
    };

    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();

        // Character movement keys
        if (key === 'w') keys.w = true;
        if (key === 'a') keys.a = true;
        if (key === 's') keys.s = true;
        if (key === 'd') keys.d = true;
        if (e.key === 'Shift') keys.shift = true;

        // Jump with spacebar (or up in fly mode)
        if (e.key === ' ' || e.code === 'Space') {
            if (flyMode) {
                keys.space = true;
            } else if (character && character.jump) {
                character.jump();
            }
            e.preventDefault(); // Prevent page scroll
        }

        // Toggle fly mode with C key
        if (e.code === 'KeyC' && !e.repeat) {
            flyMode = !flyMode;
            window.flyMode = flyMode;

            if (flyMode) {
                console.log('🎥 Fly mode enabled - WASD to move, Mouse to look, Shift/Space for up/down');
                // Disable third-person camera
                if (window.thirdPersonCamera) {
                    window.thirdPersonCamera.setActive(false);
                }
                // Enable orbit controls for free camera
                orbitControls.enabled = true;
            } else {
                console.log('🎮 Fly mode disabled - returning to character control');
                // Re-enable third-person camera
                if (window.thirdPersonCamera) {
                    window.thirdPersonCamera.setActive(true);
                }
            }
        }

        // Update character controls if available (only when not in fly mode)
        if (character && character.controls && !flyMode) {
            // key array: [forward/back, left/right, run]
            // forward/back: -1 = forward (W), 1 = back (S), 0 = none
            // left/right: -1 = left (A), 1 = right (D), 0 = none
            // run: 1 = shift held, 0 = walking

            let forward = 0;
            if (keys.w) forward = -1;
            if (keys.s) forward = 1;

            let strafe = 0;
            if (keys.a) strafe = -1;
            if (keys.d) strafe = 1;

            character.controls.key[0] = forward;
            character.controls.key[1] = strafe;
            character.controls.key[2] = keys.shift ? 1 : 0;
        }
    });

    window.addEventListener('keyup', (e) => {
        const key = e.key.toLowerCase();

        if (key === 'w') keys.w = false;
        if (key === 'a') keys.a = false;
        if (key === 's') keys.s = false;
        if (key === 'd') keys.d = false;
        if (e.key === 'Shift') keys.shift = false;
        if (e.key === ' ' || e.code === 'Space') keys.space = false;

        // Update character controls if available
        if (character && character.controls) {
            let forward = 0;
            if (keys.w) forward = -1;
            if (keys.s) forward = 1;

            let strafe = 0;
            if (keys.a) strafe = -1;
            if (keys.d) strafe = 1;

            character.controls.key[0] = forward;
            character.controls.key[1] = strafe;
            character.controls.key[2] = keys.shift ? 1 : 0;
        }
    });

    // Fly mode camera controls (from ALPHA2)
    function handleFlyControls(delta) {
        if (!flyMode) return;

        const moveSpeed = 100 * delta;
        const cameraDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        const cameraRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);

        if (keys.w) {
            camera.position.addScaledVector(cameraDirection, moveSpeed);
            orbitControls.target.addScaledVector(cameraDirection, moveSpeed);
        }
        if (keys.s) {
            camera.position.addScaledVector(cameraDirection, -moveSpeed);
            orbitControls.target.addScaledVector(cameraDirection, -moveSpeed);
        }
        if (keys.a) {
            camera.position.addScaledVector(cameraRight, -moveSpeed);
            orbitControls.target.addScaledVector(cameraRight, -moveSpeed);
        }
        if (keys.d) {
            camera.position.addScaledVector(cameraRight, moveSpeed);
            orbitControls.target.addScaledVector(cameraRight, moveSpeed);
        }
        // Space to move up, Shift to move down
        if (keys.space) {
            camera.position.y += moveSpeed;
            orbitControls.target.y += moveSpeed;
        }
        if (keys.shift) {
            camera.position.y -= moveSpeed;
            orbitControls.target.y -= moveSpeed;
        }
    }

    // Window resize handler
    window.addEventListener('resize', () => {
        // Update camera aspect ratio
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();

        // Update renderer size
        renderer.setSize(window.innerWidth, window.innerHeight);

        // Update player camera view if it exists
        if (playerCameraView && playerCameraView.updateSize) {
            playerCameraView.updateSize();
        }

        console.log('🖼️ Window resized:', window.innerWidth, 'x', window.innerHeight);
    });

    // Start animation loop (for title screen)
    animate();

    // Only start loading city data when user selects an option from the title screen
    // The title screen will handle the loading via its startExploring method
}

// Start loading game scripts
loadGameScripts();