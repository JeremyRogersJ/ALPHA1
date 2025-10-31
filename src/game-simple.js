// Game.js - SIMPLIFIED VERSION WITHOUT TITLE SCREEN BULLSHIT
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { ThreePerf } from 'three-perf';
import CityBlockFoundationGenerator from './city-block-foundation-generator-improved.js';
import RoadTextureRenderer from './road-texture-renderer.js';

// Make THREE globally available
window.THREE = THREE;
window.OrbitControls = OrbitControls;
window.PointerLockControls = PointerLockControls;
window.GLTFLoader = GLTFLoader;
window.Sky = Sky;

console.log('🚀 Initializing game...');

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
        
        await loadScript('./src/sky.js');
        console.log('✅ Sky system loaded');
        
        await loadScript('./src/character.js');
        console.log('✅ Character system loaded');
        
        await loadScript('./src/gui.js');
        console.log('✅ GUI system loaded');
        
        await loadScript('./src/third-person-camera-standalone.js');
        console.log('✅ Third person camera loaded');
        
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
        
        console.log('🎉 All game scripts loaded!');
        
        // Now initialize the game
        initializeGame();
        
    } catch (error) {
        console.error('❌ Error loading game scripts:', error);
    }
}

// Initialize the game
function initializeGame() {
    // Hide loading message
    const loadingEl = document.getElementById('loading');
    if (loadingEl) loadingEl.style.display = 'none';
    
    // Scene setup
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x87CEEB, 100, 2000);
    
    // Camera setup
    const camera = new THREE.PerspectiveCamera(
        60, window.innerWidth / window.innerHeight, 0.1, 5000
    );
    camera.position.set(0, 10, 20);
    
    // Renderer setup
    const renderer = new THREE.WebGLRenderer({ 
        antialias: true,
        powerPreference: "high-performance"
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x87CEEB, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('mainView').appendChild(renderer.domElement);
    
    // Make globally accessible
    window.camera = camera;
    window.renderer = renderer;
    window.scene = scene;
    
    // Initialize frustum culling
    let frustumCullingSystem = null;
    if (window.initEnhancedFrustumCulling) {
        frustumCullingSystem = window.initEnhancedFrustumCulling(scene, camera, renderer);
    }
    
    // Clock for timing
    const clock = new THREE.Clock();
    
    // Orbit controls
    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.target.set(0, 1, 0);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.1;
    orbitControls.enablePan = true;
    orbitControls.minDistance = 4;
    orbitControls.maxDistance = 100;
    orbitControls.update();
    window.orbitControls = orbitControls;
    
    // Pointer lock controls
    const pointerLockControls = new PointerLockControls(camera, document.body);
    
    // Movement variables
    let moveForward = false;
    let moveBackward = false;
    let moveLeft = false;
    let moveRight = false;
    let moveUp = false;
    let moveDown = false;
    let flyMode = false;
    
    // Character
    let character = null;
    let characterLoaded = false;
    window.character = null;
    
    // Systems
    let navigationSystem = null;
    let playerCameraView = null;
    let guiContainer = null;
    let statsDisplay = null;
    let roadSystem = null;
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
    
    // Initialize sky
    const skySystem = initSky(scene, renderer, directionalLight);
    
    // Initialize stats
    if (typeof createStatsDisplay === 'function') {
        statsDisplay = createStatsDisplay();
        console.log('📊 Stats display initialized');
    }
    
    // Initialize player camera view
    if (typeof createPlayerCameraView === 'function') {
        playerCameraView = createPlayerCameraView(scene, camera, renderer);
        console.log("🎥 Player camera view initialized");
    }
    
    // Center coordinates
    const centerLat = -25.284238483707604;
    const centerLon = -57.56716371360101;
    
    const coordinateSystem = {
        centerLat: centerLat,
        centerLon: centerLon
    };
    window.coordinateSystem = coordinateSystem;
    
    // Setup bounds
    const citySize = 0.02;
    const bounds = {
        minLat: centerLat - citySize/2,
        maxLat: centerLat + citySize/2,
        minLon: centerLon - citySize/2,
        maxLon: centerLon + citySize/2
    };
    
    // Initialize city blocks
    cityBlockGenerator = new CityBlockFoundationGenerator(scene);
    window.cityBlockGenerator = cityBlockGenerator;
    console.log('🏗️ City block generator initialized');
    
    // Initialize road texture
    roadTextureRenderer = new RoadTextureRenderer(2048, 2048, bounds);
    window.roadTextureRenderer = roadTextureRenderer;
    console.log('🛣️ Road texture renderer initialized');
    
    // Initialize road system
    if (typeof createRoadSystem === 'function') {
        roadSystem = createRoadSystem(scene, coordinateSystem, camera);
        window.roadSystem = roadSystem;
        console.log("🛣️ Road system initialized");
    }
    
    // GPS conversion
    window.GPSRelativePosition = function(lonLat, centerLonLat) {
        const x = (lonLat[0] - centerLonLat[0]) * 100000;
        const z = -(lonLat[1] - centerLonLat[1]) * 100000;
        return [x, z];
    };
    
    // Load city data
    async function loadCityData() {
        const query = `
            [out:json][timeout:30];
            (
                way["building"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
                way["highway"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
                node(${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
            );
            out body;
            >;
            out skel qt;
        `;
        
        try {
            console.log('🌍 Fetching OSM data...');
            const response = await fetch('https://overpass-api.de/api/interpreter', {
                method: 'POST',
                body: query
            });
            
            if (!response.ok) {
                console.warn('⚠️ API error, using procedural city');
                generateProceduralCity();
                return;
            }
            
            const data = await response.json();
            console.log(`✅ Loaded ${data.elements.length} OSM elements`);
            
            // Process data
            const processedData = processOSMData(data);
            
            // Generate city blocks
            const blockCount = cityBlockGenerator.generateCityBlocks(processedData, bounds);
            console.log(`✅ Generated ${blockCount} city blocks`);
            
            // Render roads
            roadTextureRenderer.drawRoads(processedData);
            const groundMesh = roadTextureRenderer.createGroundMesh(2000, centerLat, centerLon);
            groundMesh.position.y = 0;
            scene.add(groundMesh);
            
            // Generate buildings
            generateBuildingsOnBlocks(processedData);
            
            // Initialize character
            initCharacter();
            
            // Initialize GUI after everything loads
            setTimeout(() => {
                if (typeof createGUIContainer === 'function') {
                    guiContainer = createGUIContainer(scene, camera, character, skySystem, null);
                    console.log("🎛️ GUI initialized");
                }
            }, 500);
            
        } catch (error) {
            console.error('❌ Error loading OSM:', error);
            generateProceduralCity();
        }
    }
    
    function processOSMData(data) {
        const nodes = {};
        const ways = [];
        
        data.elements.forEach(element => {
            if (element.type === 'node') {
                nodes[element.id] = {
                    lat: element.lat,
                    lon: element.lon
                };
            }
        });
        
        data.elements.forEach(element => {
            if (element.type === 'way') {
                const wayNodes = [];
                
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
    
    function generateBuildingsOnBlocks(osmData) {
        const buildingGroup = new THREE.Group();
        buildingGroup.name = 'buildings';
        scene.add(buildingGroup);
        
        const materials = [
            new THREE.MeshLambertMaterial({ color: 0x808080 }),
            new THREE.MeshLambertMaterial({ color: 0x909090 }),
            new THREE.MeshLambertMaterial({ color: 0x707070 })
        ];
        
        let count = 0;
        osmData.ways.filter(way => way.tags?.building).forEach((way, idx) => {
            if (way.nodes.length < 3) return;
            
            const shape = new THREE.Shape();
            const points = way.nodes.map(node => {
                const x = (node.lon - centerLon) * 100000;
                const z = -(node.lat - centerLat) * 100000;
                return new THREE.Vector2(x, z);
            });
            
            shape.setFromPoints(points);
            
            let height = 10 + Math.random() * 30;
            if (way.tags['building:levels']) {
                height = parseFloat(way.tags['building:levels']) * 3.5;
            }
            
            const geometry = new THREE.ExtrudeGeometry(shape, {
                depth: height,
                bevelEnabled: false
            });
            geometry.rotateX(-Math.PI / 2);
            
            const material = materials[idx % materials.length];
            const building = new THREE.Mesh(geometry, material);
            building.position.y = 0.25;
            building.castShadow = true;
            building.receiveShadow = true;
            
            buildingGroup.add(building);
            count++;
        });
        
        console.log(`✅ Generated ${count} buildings`);
        window.buildingGroup = buildingGroup;
    }
    
    function generateProceduralCity() {
        console.log('🏗️ Generating procedural city...');
        
        const groundGeometry = new THREE.PlaneGeometry(2000, 2000);
        const groundMaterial = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);
        
        cityBlockGenerator.generateCityBlocks({ ways: [] }, bounds);
        
        const buildingGroup = new THREE.Group();
        buildingGroup.name = 'buildings';
        scene.add(buildingGroup);
        
        for (let i = 0; i < 100; i++) {
            const width = 10 + Math.random() * 20;
            const depth = 10 + Math.random() * 20;
            const height = 15 + Math.random() * 50;
            
            const geometry = new THREE.BoxGeometry(width, height, depth);
            const material = new THREE.MeshLambertMaterial({ 
                color: new THREE.Color(Math.random() * 0xffffff) 
            });
            
            const building = new THREE.Mesh(geometry, material);
            building.position.set(
                (Math.random() - 0.5) * 1000,
                height / 2,
                (Math.random() - 0.5) * 1000
            );
            building.castShadow = true;
            building.receiveShadow = true;
            
            buildingGroup.add(building);
        }
        
        window.buildingGroup = buildingGroup;
        initCharacter();
    }
    
    function initCharacter() {
        if (typeof initCharacter === 'function') {
            character = window.initCharacter(scene, camera, pointerLockControls, orbitControls);
            window.character = character;
            
            character.load().then(() => {
                console.log("✅ Character loaded");
                characterLoaded = true;
                
                character.controls.position.set(0, 0, 0);
                character.group.position.copy(character.controls.position);
                character.group.visible = true;
                
                if (typeof ThirdPersonCamera !== 'undefined') {
                    window.thirdPersonCamera = new ThirdPersonCamera(camera, character);
                    window.thirdPersonCamera.setActive(true);
                    console.log('🎥 Third-person camera ready');
                }
                
                if (typeof createNavigationSystem === 'function') {
                    navigationSystem = createNavigationSystem(scene, camera, character);
                    window.navigationSystem = navigationSystem;
                }
            }).catch(error => {
                console.error("Character load failed:", error);
            });
        }
    }
    
    // Keyboard controls
    document.addEventListener('keydown', (event) => {
        if (character && characterLoaded) {
            character.onKeyDown(event);
        }
        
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
            case 'KeyQ':
                flyMode = !flyMode;
                console.log(`🚁 Fly mode ${flyMode ? 'ON' : 'OFF'}`);
                break;
            case 'KeyB':
                if (cityBlockGenerator) {
                    cityBlockGenerator.setVisible(!cityBlockGenerator.blockGroup.visible);
                }
                break;
            case 'KeyN':
                if (window.buildingGroup) {
                    window.buildingGroup.visible = !window.buildingGroup.visible;
                }
                break;
        }
    });
    
    document.addEventListener('keyup', (event) => {
        if (character && characterLoaded) {
            character.onKeyUp(event);
        }
        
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
    });
    
    // Window resize
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
    
    // Animation loop
    function animate() {
        requestAnimationFrame(animate);
        
        const delta = clock.getDelta();
        
        // Update character
        if (character && characterLoaded) {
            character.update(delta, orbitControls, window.thirdPersonCamera);
            
            if (window.thirdPersonCamera) {
                window.thirdPersonCamera.update(delta);
            }
        }
        
        // Fly mode controls
        if (flyMode) {
            const speed = 100 * delta;
            const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
            const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
            
            if (moveForward) {
                camera.position.addScaledVector(forward, speed);
                orbitControls.target.addScaledVector(forward, speed);
            }
            if (moveBackward) {
                camera.position.addScaledVector(forward, -speed);
                orbitControls.target.addScaledVector(forward, -speed);
            }
            if (moveLeft) {
                camera.position.addScaledVector(right, -speed);
                orbitControls.target.addScaledVector(right, -speed);
            }
            if (moveRight) {
                camera.position.addScaledVector(right, speed);
                orbitControls.target.addScaledVector(right, speed);
            }
            if (moveUp) {
                camera.position.y += speed;
                orbitControls.target.y += speed;
            }
            if (moveDown) {
                camera.position.y -= speed;
                orbitControls.target.y -= speed;
            }
        }
        
        // Update systems
        if (navigationSystem) navigationSystem.update(delta);
        if (playerCameraView && character && characterLoaded) {
            playerCameraView.update(character);
        }
        if (guiContainer && guiContainer.update) guiContainer.update();
        if (frustumCullingSystem) frustumCullingSystem.update(delta);
        if (statsDisplay) statsDisplay.update(renderer, { total: scene.children.length, frustumCulled: 0 });
        
        orbitControls.update();
        
        // Render
        renderer.render(scene, camera);
        
        if (playerCameraView && character && characterLoaded) {
            playerCameraView.render(renderer, scene);
        }
    }
    
    // Start everything
    loadCityData();
    animate();
}

// Start the game
loadGameScripts();