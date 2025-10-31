// Game.js - Cityblock-focused version (NO DECK.GL)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { ThreePerf } from 'three-perf';
import CityBlockFoundationGenerator from './city-block-foundation-generator-improved.js';
import RoadTextureRenderer from './road-texture-renderer.js';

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
        
        await loadScript('./src/title-screen.js');
        console.log('✅ Title screen loaded');
        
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
    scene.fog = new THREE.Fog(0x87CEEB, 100, 2000);
    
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
    renderer.setClearColor(0x87CEEB, 1); // Sky blue background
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
    
    // Initialize the sky
    const skySystem = initSky(scene, renderer, directionalLight);
    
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
    cityBlockGenerator = new CityBlockFoundationGenerator(scene);
    window.cityBlockGenerator = cityBlockGenerator;
    console.log('🏗️ City block foundation generator initialized');
    
    // Initialize road texture renderer
    roadTextureRenderer = new RoadTextureRenderer(2048, 2048, bounds);
    window.roadTextureRenderer = roadTextureRenderer;
    console.log('🛣️ Road texture renderer initialized');
    
    // Load OSM data and generate city
    async function loadCityData() {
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
        
        try {
            console.log('🌍 Fetching OSM data for city area...');
            const response = await fetch('https://overpass-api.de/api/interpreter', {
                method: 'POST',
                body: query,
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });
            
            if (!response.ok) {
                if (response.status === 429) {
                    console.warn('⚠️ Rate limited, generating procedural city...');
                    generateProceduralCity();
                    return;
                }
                throw new Error(`API error: ${response.status}`);
            }
            
            const data = await response.json();
            console.log(`✅ Loaded ${data.elements.length} OSM elements`);
            
            // Process OSM data to create proper structure
            const processedData = processOSMData(data);
            
            // Generate city blocks with roads cut out
            const blockCount = cityBlockGenerator.generateCityBlocks(processedData, bounds);
            console.log(`✅ Generated ${blockCount} city blocks with sidewalks`);
            
            // Render roads to texture
            roadTextureRenderer.drawRoads(processedData);
            
            // Create textured ground
            const groundMesh = roadTextureRenderer.createGroundMesh(2000, centerLat, centerLon);
            groundMesh.position.y = 0;
            scene.add(groundMesh);
            console.log('✅ Road texture applied to ground');
            
            // Generate buildings on the blocks
            generateBuildingsOnBlocks(processedData);
            
            // Hide loading message
            const loadingDiv = document.getElementById('loading');
            if (loadingDiv) {
                loadingDiv.style.display = 'none';
            }
            
            // Initialize other systems
            initCharacterModel();
            
            setTimeout(() => {
                initializeGUI();
            }, 500);
            
        } catch (error) {
            console.error('❌ Failed to load OSM data:', error);
            generateProceduralCity();
        }
    }
    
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
        
        return { ways, nodes };
    }
    
    // Generate buildings on city blocks
    function generateBuildingsOnBlocks(osmData) {
        const buildingGroup = new THREE.Group();
        buildingGroup.name = 'buildings';
        scene.add(buildingGroup);
        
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
                const x = (node.lon - centerLon) * 100000;
                const z = (node.lat - centerLat) * 100000; // Remove negative for real north orientation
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
    
    // Generate procedural city as fallback
    function generateProceduralCity() {
        console.log('🏗️ Generating procedural city...');
        
        // Create simple ground
        const groundGeometry = new THREE.PlaneGeometry(2000, 2000);
        const groundMaterial = new THREE.MeshLambertMaterial({ 
            color: 0x3a3a3a 
        });
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);
        
        // Generate procedural blocks
        const blockCount = cityBlockGenerator.generateCityBlocks({ ways: [] }, bounds);
        console.log(`✅ Generated ${blockCount} procedural city blocks`);
        
        // Generate buildings
        const buildingGroup = new THREE.Group();
        buildingGroup.name = 'buildings';
        scene.add(buildingGroup);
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
        
        // Hide loading message
        const loadingDiv = document.getElementById('loading');
        if (loadingDiv) {
            loadingDiv.style.display = 'none';
        }
        
        // Initialize other systems
        initCharacterModel();
        
        setTimeout(() => {
            initializeGUI();
        }, 500);
    }
    
    // GPS coordinate conversion - FIXED to match real world north orientation
    window.GPSRelativePosition = function(lonLat, centerLonLat) {
        const x = (lonLat[0] - centerLonLat[0]) * 100000;
        const z = (lonLat[1] - centerLonLat[1]) * 100000; // Remove negative for real north orientation
        return [x, z];
    };
    
    // Initialize road system
    if (typeof createRoadSystem === 'function') {
        roadSystem = createRoadSystem(scene, coordinateSystem, camera);
        window.roadSystem = roadSystem;
        console.log("🛣️ Road system initialized");
    }
    
    // Keyboard controls
    document.addEventListener('keydown', (event) => {
        // Handle movement keys
        switch (event.code) {
            case 'KeyW':
            case 'ArrowUp':
                moveForward = true;
                break;
            case 'KeyS':
            case 'ArrowDown':
                moveBackward = true;
                break;
            case 'KeyA':
            case 'ArrowLeft':
                moveLeft = true;
                break;
            case 'KeyD':
            case 'ArrowRight':
                moveRight = true;
                break;
            case 'Space':
                moveUp = true;
                break;
            case 'ShiftLeft':
            case 'ShiftRight':
                moveDown = true;
                break;
        }
        
        // Toggle controls
        if (event.code === 'KeyY' && !event.repeat) {
            const perfElement = document.querySelector('.three-perf');
            if (perfElement) {
                perfElement.style.display = perfElement.style.display === 'none' ? 'block' : 'none';
            }
        }
        
        if (event.code === 'KeyG' && !event.repeat && guiContainer) {
            guiContainer.toggle();
        }
        
        if (event.code === 'KeyB' && !event.repeat) {
            cityBlockGenerator.setVisible(!cityBlockGenerator.blockGroup.visible);
            console.log(`🏗️ City blocks ${cityBlockGenerator.blockGroup.visible ? 'VISIBLE' : 'HIDDEN'}`);
        }
        
        if (event.code === 'KeyN' && !event.repeat && window.buildingGroup) {
            window.buildingGroup.visible = !window.buildingGroup.visible;
            console.log(`🏢 Buildings ${window.buildingGroup.visible ? 'VISIBLE' : 'HIDDEN'}`);
        }
        
        if (event.code === 'KeyM' && !event.repeat && statsDisplay) {
            statsDisplay.toggle();
        }
        
        if (event.code === 'KeyQ' && !event.repeat) {
            flyMode = !flyMode;
            console.log(`🚁 Fly mode ${flyMode ? 'ENABLED' : 'DISABLED'}`);
        }
        
        if (event.code === 'KeyT' && !event.repeat && window.thirdPersonCamera) {
            window.thirdPersonCamera.setActive(!window.thirdPersonCamera.active);
            console.log(`🎮 Third person camera ${window.thirdPersonCamera.active ? 'ENABLED' : 'DISABLED'}`);
        }
        
        if (character && characterLoaded) {
            character.onKeyDown(event);
        }
    });
    
    document.addEventListener('keyup', (event) => {
        switch (event.code) {
            case 'KeyW':
            case 'ArrowUp':
                moveForward = false;
                break;
            case 'KeyS':
            case 'ArrowDown':
                moveBackward = false;
                break;
            case 'KeyA':
            case 'ArrowLeft':
                moveLeft = false;
                break;
            case 'KeyD':
            case 'ArrowRight':
                moveRight = false;
                break;
            case 'Space':
                moveUp = false;
                break;
            case 'ShiftLeft':
            case 'ShiftRight':
                moveDown = false;
                break;
        }
        
        if (character && characterLoaded) {
            character.onKeyUp(event);
        }
    });
    
    // Handle fly controls
    function handleFlyControls(delta) {
        if (!flyMode) return;
        
        const moveSpeed = 100 * delta;
        const cameraDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        const cameraRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        
        if (moveForward) {
            camera.position.addScaledVector(cameraDirection, moveSpeed);
            orbitControls.target.addScaledVector(cameraDirection, moveSpeed);
        }
        if (moveBackward) {
            camera.position.addScaledVector(cameraDirection, -moveSpeed);
            orbitControls.target.addScaledVector(cameraDirection, -moveSpeed);
        }
        if (moveLeft) {
            camera.position.addScaledVector(cameraRight, -moveSpeed);
            orbitControls.target.addScaledVector(cameraRight, -moveSpeed);
        }
        if (moveRight) {
            camera.position.addScaledVector(cameraRight, moveSpeed);
            orbitControls.target.addScaledVector(cameraRight, moveSpeed);
        }
        if (moveUp) {
            camera.position.y += moveSpeed;
            orbitControls.target.y += moveSpeed;
        }
        if (moveDown) {
            camera.position.y -= moveSpeed;
            orbitControls.target.y -= moveSpeed;
        }
    }
    
    // Handle window resize
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        
        if (frustumCullingSystem) {
            frustumCullingSystem.handleResize();
        }
    });
    
    // Initialize GUI
    function initializeGUI() {
        if (typeof createGUIContainer === 'function') {
            guiContainer = createGUIContainer(scene, camera, character, skySystem, buildingSystem);
            console.log("🎛️ GUI system initialized");
        }
    }
    
    // Initialize character
    function initCharacterModel() {
        character = initCharacter(scene, camera, pointerLockControls, orbitControls);
        window.character = character;
        
        character.load().then((loadedCharacter) => {
            console.log("✅ Character loaded successfully");
            characterLoaded = true;
            
            character.controls.position.set(0, 0, 0);
            character.group.position.copy(character.controls.position);
            character.followGroup.position.copy(character.controls.position);
            
            // Character should be visible initially
            character.group.visible = true;
            
            // Initialize third-person camera
            window.thirdPersonCamera = new ThirdPersonCamera(camera, character);
            window.thirdPersonCamera.setActive(true);
            console.log('🎥 Third-person camera ready');
            
            // Initialize navigation
            navigationSystem = createNavigationSystem(scene, camera, character);
            window.navigationSystem = navigationSystem;
            
            // Initialize enhanced frustum culling system
            if (typeof initEnhancedFrustumCulling === 'function') {
                frustumCullingSystem = initEnhancedFrustumCulling(scene, camera, renderer);
                window.frustumCullingSystem = frustumCullingSystem;
                
                // Register building system with frustum culling
                if (window.buildingSystem && frustumCullingSystem.registerBuildings) {
                    frustumCullingSystem.registerBuildings(window.buildingSystem);
                }
                
                // Register road system with frustum culling
                if (window.roadSystem && frustumCullingSystem.registerRoads) {
                    frustumCullingSystem.registerRoads(window.roadSystem);
                }
                
                console.log("🎯 Enhanced frustum culling system initialized");
            }
            
            // Update title screen if it exists
            if (titleScreenSystem) {
                titleScreenSystem.updateCharacterLoadingStatus();
            }
            
        }).catch((error) => {
            console.error("Failed to load character:", error);
        });
    }
    
    // Initialize title screen (but make it skippable)
    titleScreenSystem = createTitleScreen(scene, camera, renderer);
    window.titleScreenSystem = titleScreenSystem;  // Make globally accessible
    
    // Main animation loop
    function animate() {
        requestAnimationFrame(animate);
        
        if (perf) perf.begin();
        
        const delta = clock.getDelta();
        
        // Update title screen if active
        if (titleScreenSystem && titleScreenSystem.isActive) {
            titleScreenSystem.updateCinematicCamera(delta);
            // Render using frustum culling system if available
            if (frustumCullingSystem) {
                frustumCullingSystem.render();
            } else {
                renderer.render(scene, camera);
            }
            if (perf) perf.end();
            return;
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
            character.update(delta, orbitControls, window.thirdPersonCamera);
            
            if (window.thirdPersonCamera && !flyMode) {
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
    
    // Start loading city data
    loadCityData();
    
    // Start animation loop
    animate();
    
    // Auto-skip title screen after data loads (for development)
    setTimeout(() => {
        if (titleScreenSystem && titleScreenSystem.isActive) {
            console.log('Auto-skipping title screen...');
            titleScreenSystem.buildingsLoaded = true;
            titleScreenSystem.characterLoaded = true;
            titleScreenSystem.checkAssetsReady();
            setTimeout(() => {
                titleScreenSystem.startExploring();
            }, 1000);
        }
    }, 3000);
}

// Start loading game scripts
loadGameScripts();