// globe-view.js - Globe view for campaign mode in MORPHWORLD

class GlobeView {
    constructor(scene, camera, renderer) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        
        // Globe properties
        this.globe = null;
        this.globeGroup = null;
        this.atmosphere = null;
        this.clouds = null;
        this.cityMarkers = [];
        this.cityLabels = [];
        this.selectedCity = null;
        this.connectionArcs = [];
        this.spaceBackground = null;
        this.satellite = null;
        this.satelliteOrbit = {
            radius: 150,
            speed: 0.3,
            angle: 0,
            tilt: 0.4
        };
        
        // State
        this.isActive = false;
        this.mouseDown = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.autoRotate = true;
        this.citySelectionEnabled = false;

        // Globe rotation parameters
        this.globeRotationSpeed = 0.1;
        this.globeRotationX = 0;
        this.globeRotationY = 0;

        // Raycaster for city selection
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        // City data callback
        this.onCitySelected = null;
        
        // Initialize the globe
        this.init();
    }
    
    init() {
        // Create a group to hold the globe
        this.globeGroup = new THREE.Group();
        this.globeGroup.userData.isGlobe = true;
        this.globeGroup.userData.isTitleAsset = true;

        // Set initial tilt for better viewing angle (slightly tilted to show equator)
        this.globeGroup.rotation.x = 0.2; // Fixed tilt angle for optimal view

        this.scene.add(this.globeGroup);

        // Create space background (starfield)
        this.createSpaceBackground();

        // Create the Earth sphere with realistic textures
        const earthGeometry = new THREE.SphereGeometry(100, 128, 64);

        // Create Earth material with texture or gradient
        const earthMaterial = this.createEarthMaterial();

        this.globe = new THREE.Mesh(earthGeometry, earthMaterial);
        this.globeGroup.add(this.globe);

        // Add atmosphere glow
        this.createAtmosphere();

        // Add cloud layer
        this.createClouds();

        // Add real city markers with actual coordinates
        this.createCityMarkers();

        // Create connection arcs between cities (GitHub-style)
        this.createConnectionArcs();

        // Load satellite model
        this.loadSatellite();

        // Set up event listeners for globe interaction
        this.setupEventListeners();

        // Set initial camera position for globe view
        this.camera.position.set(0, 0, 250);
        this.camera.lookAt(0, 0, 0);
    }
    
    // Create realistic Earth material with high-quality textures
    createEarthMaterial() {
        console.log('🌍 Loading realistic Earth textures...');

        // Use NASA's high-quality Earth texture sources
        const textureUrls = {
            // NASA Blue Marble - 8K resolution Earth texture
            dayMap: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_atmos_2048.jpg',
            // Fallback: Lower resolution but reliable
            dayMapFallback: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/97/The_Earth_seen_from_Apollo_17.jpg/1024px-The_Earth_seen_from_Apollo_17.jpg',
            // Night lights (optional enhancement)
            nightMap: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_lights_2048.png',
            // Bump map for terrain elevation (optional)
            bumpMap: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_normal_2048.jpg',
            // Specular map for ocean reflectivity
            specularMap: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_specular_2048.jpg'
        };

        const textureLoader = new THREE.TextureLoader();

        // Create material with placeholder while textures load
        const earthMaterial = new THREE.MeshPhongMaterial({
            color: 0x2233ff, // Ocean blue as fallback
            shininess: 5
        });

        // Load day texture (Earth surface)
        textureLoader.load(
            textureUrls.dayMap,
            (texture) => {
                console.log('✅ Earth day texture loaded');
                earthMaterial.map = texture;
                earthMaterial.needsUpdate = true;
            },
            undefined,
            (error) => {
                console.warn('⚠️ Primary Earth texture failed, trying fallback...');
                // Try fallback texture
                textureLoader.load(
                    textureUrls.dayMapFallback,
                    (texture) => {
                        console.log('✅ Earth fallback texture loaded');
                        earthMaterial.map = texture;
                        earthMaterial.needsUpdate = true;
                    },
                    undefined,
                    (error) => {
                        console.warn('⚠️ Could not load Earth textures, using procedural material');
                    }
                );
            }
        );

        // Load bump map for 3D terrain effect
        textureLoader.load(
            textureUrls.bumpMap,
            (texture) => {
                console.log('✅ Earth bump map loaded (terrain elevation)');
                earthMaterial.bumpMap = texture;
                earthMaterial.bumpScale = 0.5;
                earthMaterial.needsUpdate = true;
            },
            undefined,
            (error) => {
                console.log('ℹ️ Bump map not loaded (optional)');
            }
        );

        // Load specular map for ocean shininess
        textureLoader.load(
            textureUrls.specularMap,
            (texture) => {
                console.log('✅ Earth specular map loaded (ocean reflections)');
                earthMaterial.specularMap = texture;
                earthMaterial.specular = new THREE.Color(0x333333);
                earthMaterial.shininess = 15;
                earthMaterial.needsUpdate = true;
            },
            undefined,
            (error) => {
                console.log('ℹ️ Specular map not loaded (optional)');
            }
        );

        return earthMaterial;
    }
    
    // Create atmosphere glow effect
    createAtmosphere() {
        const atmosphereGeometry = new THREE.SphereGeometry(105, 64, 64);
        const atmosphereMaterial = new THREE.ShaderMaterial({
            vertexShader: `
                varying vec3 vNormal;
                void main() {
                    vNormal = normalize(normalMatrix * normal);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                varying vec3 vNormal;
                void main() {
                    float intensity = pow(0.7 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.0);
                    gl_FragColor = vec4(0.3, 0.6, 1.0, 1.0) * intensity;
                }
            `,
            side: THREE.BackSide,
            blending: THREE.AdditiveBlending,
            transparent: true
        });
        
        this.atmosphere = new THREE.Mesh(atmosphereGeometry, atmosphereMaterial);
        this.globeGroup.add(this.atmosphere);
    }
    
    // Create cloud layer with real-time satellite data
    createClouds() {
        console.log('☁️ Loading real-time cloud data...');

        const cloudGeometry = new THREE.SphereGeometry(102, 64, 64); // Slightly larger than Earth

        // Get current date for NASA GIBS API
        const now = new Date();
        const year = now.getUTCFullYear();
        const month = String(now.getUTCMonth() + 1).padStart(2, '0');
        const day = String(now.getUTCDate()).padStart(2, '0');
        const dateString = `${year}-${month}-${day}`;

        // Try multiple cloud data sources with fallback
        const cloudSources = [
            // NASA GIBS - MODIS Terra Corrected Reflectance (shows clouds well)
            `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${dateString}/250m/0/0/0.jpg`,
            // Fallback: OpenWeatherMap clouds (requires API key, but has free tier)
            // 'https://tile.openweathermap.org/map/clouds_new/0/0/0.png?appid=YOUR_API_KEY',
            // Ultimate fallback: procedural clouds
            null
        ];

        const textureLoader = new THREE.TextureLoader();

        // Try to load cloud texture
        textureLoader.load(
            cloudSources[0],
            (texture) => {
                // Success - create material with real cloud texture
                console.log('✅ Real-time cloud data loaded successfully');
                const cloudMaterial = new THREE.MeshPhongMaterial({
                    map: texture,
                    transparent: true,
                    opacity: 0.4, // Semi-transparent to see Earth underneath
                    depthWrite: false, // Don't block Earth rendering
                    side: THREE.FrontSide
                });

                this.clouds = new THREE.Mesh(cloudGeometry, cloudMaterial);
                this.clouds.rotation.y = Math.PI; // Align with Earth texture
                this.globeGroup.add(this.clouds);

                // Animate clouds slowly rotating
                this.animateClouds();
            },
            undefined,
            (error) => {
                // Fallback to procedural clouds
                console.warn('⚠️ Could not load real-time cloud data, using procedural clouds:', error.message);
                const cloudMaterial = new THREE.MeshPhongMaterial({
                    color: 0xffffff,
                    transparent: true,
                    opacity: 0.2,
                    depthWrite: false
                });

                this.clouds = new THREE.Mesh(cloudGeometry, cloudMaterial);
                this.globeGroup.add(this.clouds);
            }
        );
    }

    // Animate clouds rotating slowly (separate from Earth rotation)
    animateClouds() {
        if (!this.clouds) return;

        const animateCloudRotation = () => {
            if (this.clouds && this.isActive) {
                // Clouds rotate slightly faster than Earth for realism
                this.clouds.rotation.y += 0.00005;
            }
            requestAnimationFrame(animateCloudRotation);
        };

        animateCloudRotation();
    }

    // Create space background with stars
    createSpaceBackground() {
        // Create starfield
        const starGeometry = new THREE.BufferGeometry();
        const starVertices = [];
        const starColors = [];

        for (let i = 0; i < 10000; i++) {
            const x = (Math.random() - 0.5) * 4000;
            const y = (Math.random() - 0.5) * 4000;
            const z = (Math.random() - 0.5) * 4000;
            starVertices.push(x, y, z);

            // Random star colors (mostly white, some blue/yellow tint)
            const color = new THREE.Color();
            const rand = Math.random();
            if (rand < 0.7) {
                color.setRGB(1, 1, 1); // White
            } else if (rand < 0.85) {
                color.setRGB(0.7, 0.8, 1); // Blue tint
            } else {
                color.setRGB(1, 0.9, 0.7); // Yellow tint
            }
            starColors.push(color.r, color.g, color.b);
        }

        starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starVertices, 3));
        starGeometry.setAttribute('color', new THREE.Float32BufferAttribute(starColors, 3));

        const starMaterial = new THREE.PointsMaterial({
            size: 1.5,
            vertexColors: true,
            transparent: true,
            opacity: 0.8
        });

        this.spaceBackground = new THREE.Points(starGeometry, starMaterial);
        this.spaceBackground.userData.isTitleAsset = true;
        this.scene.add(this.spaceBackground);
    }

    // Create connection arcs between cities (GitHub-style)
    // Load satellite model (tank cube)
    loadSatellite() {
        console.log("Loading satellite model...");

        // Use window.GLTFLoader instead of THREE.GLTFLoader
        if (!window.GLTFLoader) {
            console.warn("GLTFLoader not available, satellite will not be loaded");
            return;
        }

        const loader = new window.GLTFLoader();
        loader.load(
            '/Tank_Cube.glb',
            (gltf) => {
                this.satellite = gltf.scene;
                this.satellite.userData.isTitleAsset = true;

                // Scale down the satellite to appropriate size
                this.satellite.scale.set(3, 3, 3);

                // Position the satellite in orbit
                this.satellite.position.set(this.satelliteOrbit.radius, 0, 0);

                // Add to scene (not globeGroup so it orbits independently)
                this.scene.add(this.satellite);

                // Add some lights to illuminate the satellite
                const satelliteLight = new THREE.PointLight(0xffffff, 0.5, 300);
                satelliteLight.position.copy(this.satellite.position);
                this.scene.add(satelliteLight);
                this.satellite.userData.light = satelliteLight;

                console.log("✅ Satellite model loaded and positioned in orbit");
            },
            (progress) => {
                console.log(`Loading satellite: ${(progress.loaded / progress.total * 100).toFixed(2)}%`);
            },
            (error) => {
                console.error("❌ Error loading satellite model:", error);
            }
        );
    }

    createConnectionArcs() {
        // Create arcs between random city pairs for visual effect
        const arcCount = 15; // Number of animated arcs

        for (let i = 0; i < arcCount; i++) {
            // Pick two random cities
            const city1Index = Math.floor(Math.random() * this.cityMarkers.length);
            let city2Index = Math.floor(Math.random() * this.cityMarkers.length);

            // Make sure we don't connect a city to itself
            while (city2Index === city1Index) {
                city2Index = Math.floor(Math.random() * this.cityMarkers.length);
            }

            const city1 = this.cityMarkers[city1Index];
            const city2 = this.cityMarkers[city2Index];

            if (!city1 || !city2 || !city1.children[0] || !city2.children[0]) continue;

            const pos1 = city1.children[0].position;
            const pos2 = city2.children[0].position;

            // Create arc curve
            const midPoint = new THREE.Vector3()
                .addVectors(pos1, pos2)
                .multiplyScalar(0.5)
                .normalize()
                .multiplyScalar(115); // Arc height above globe

            const curve = new THREE.QuadraticBezierCurve3(pos1, midPoint, pos2);
            const points = curve.getPoints(50);

            // Create arc geometry
            const arcGeometry = new THREE.BufferGeometry().setFromPoints(points);
            const arcMaterial = new THREE.LineBasicMaterial({
                color: 0x00ffff,
                transparent: true,
                opacity: 0.3,
                linewidth: 2
            });

            const arc = new THREE.Line(arcGeometry, arcMaterial);
            arc.userData.animationPhase = Math.random() * Math.PI * 2; // Random start phase
            this.globeGroup.add(arc);
            this.connectionArcs.push(arc);
        }
    }
    
    createCityMarkers() {
        // Define major cities with real coordinates and OSM data availability
        const cityLocations = [
            { name: "New York", lat: 40.7128, lng: -74.0060, country: "USA", population: "8.3M" },
            { name: "London", lat: 51.5074, lng: -0.1278, country: "UK", population: "9.0M" },
            { name: "Tokyo", lat: 35.6762, lng: 139.6503, country: "Japan", population: "13.9M" },
            { name: "Paris", lat: 48.8566, lng: 2.3522, country: "France", population: "2.1M" },
            { name: "Sydney", lat: -33.8688, lng: 151.2093, country: "Australia", population: "5.3M" },
            { name: "São Paulo", lat: -23.5505, lng: -46.6333, country: "Brazil", population: "12.3M" },
            { name: "Mumbai", lat: 19.0760, lng: 72.8777, country: "India", population: "20.4M" },
            { name: "Cairo", lat: 30.0444, lng: 31.2357, country: "Egypt", population: "9.5M" },
            { name: "Moscow", lat: 55.7558, lng: 37.6173, country: "Russia", population: "12.5M" },
            { name: "Beijing", lat: 39.9042, lng: 116.4074, country: "China", population: "21.5M" },
            { name: "Dubai", lat: 25.2048, lng: 55.2708, country: "UAE", population: "3.3M" },
            { name: "Singapore", lat: 1.3521, lng: 103.8198, country: "Singapore", population: "5.7M" },
            { name: "Los Angeles", lat: 34.0522, lng: -118.2437, country: "USA", population: "4.0M" },
            { name: "Barcelona", lat: 41.3851, lng: 2.1734, country: "Spain", population: "1.6M" },
            { name: "Berlin", lat: 52.5200, lng: 13.4050, country: "Germany", population: "3.7M" },
            { name: "Toronto", lat: 43.6532, lng: -79.3832, country: "Canada", population: "2.9M" },
            { name: "Mexico City", lat: 19.4326, lng: -99.1332, country: "Mexico", population: "8.9M" },
            { name: "Buenos Aires", lat: -34.6037, lng: -58.3816, country: "Argentina", population: "3.0M" },
            { name: "Cape Town", lat: -33.9249, lng: 18.4241, country: "South Africa", population: "4.6M" },
            { name: "Seoul", lat: 37.5665, lng: 126.9780, country: "South Korea", population: "9.7M" },
            { name: "Bangkok", lat: 13.7563, lng: 100.5018, country: "Thailand", population: "10.5M" },
            { name: "Istanbul", lat: 41.0082, lng: 28.9784, country: "Turkey", population: "15.5M" },
            { name: "Asunción", lat: -25.2637, lng: -57.5759, country: "Paraguay", population: "0.5M" }
        ];
        
        cityLocations.forEach(city => {
            // Convert lat/lng to 3D position
            const position = this.latLonToVector3(city.lat, city.lng, 101);
            
            // Create a glowing marker for the city
            const markerGroup = new THREE.Group();
            
            // Create base marker
            const markerGeometry = new THREE.ConeGeometry(1.5, 3, 8);
            const markerMaterial = new THREE.MeshPhongMaterial({ 
                color: 0x00ffff,
                emissive: 0x00ffff,
                emissiveIntensity: 0.5
            });
            const marker = new THREE.Mesh(markerGeometry, markerMaterial);
            marker.position.copy(position);
            
            // Point the marker outward from the globe center
            marker.lookAt(position.clone().multiplyScalar(2));
            marker.rotateX(Math.PI / 2);
            
            // Create glowing ring
            const ringGeometry = new THREE.RingGeometry(2, 3, 16);
            const ringMaterial = new THREE.MeshBasicMaterial({ 
                color: 0x00ffff, 
                transparent: true, 
                opacity: 0.5,
                side: THREE.DoubleSide
            });
            const ring = new THREE.Mesh(ringGeometry, ringMaterial);
            ring.position.copy(position);
            ring.lookAt(new THREE.Vector3(0, 0, 0));
            
            // Store city data
            marker.userData = city;
            ring.userData = city;
            
            markerGroup.add(marker);
            markerGroup.add(ring);
            markerGroup.userData = city;
            
            this.globeGroup.add(markerGroup);
            this.cityMarkers.push(markerGroup);
            
            // Animate the ring
            marker.userData.animationOffset = Math.random() * Math.PI * 2;
        });
    }

    
    latLonToVector3(lat, lon, radius) {
        // Convert latitude and longitude to 3D vector
        const phi = (90 - lat) * Math.PI / 180;
        const theta = (lon + 180) * Math.PI / 180;
        
        const x = -(radius * Math.sin(phi) * Math.cos(theta));
        const z = (radius * Math.sin(phi) * Math.sin(theta));
        const y = (radius * Math.cos(phi));
        
        return new THREE.Vector3(x, y, z);
    }
    
    setupEventListeners() {
        // Store bound event handlers for cleanup
        this.boundHandlers = {
            mousedown: this.onMouseDown.bind(this),
            mouseup: this.onMouseUp.bind(this),
            mousemove: this.onMouseMove.bind(this),
            click: this.onClick.bind(this),
            mousemove2: this.onHoverCheck.bind(this)
        };
        
        window.addEventListener('mousedown', this.boundHandlers.mousedown);
        window.addEventListener('mouseup', this.boundHandlers.mouseup);
        window.addEventListener('mousemove', this.boundHandlers.mousemove);
        window.addEventListener('click', this.boundHandlers.click);
        window.addEventListener('mousemove', this.boundHandlers.mousemove2);
    }
    
    onMouseDown(event) {
        if (!this.isActive) return;
        this.mouseDown = true;
        this.lastMouseX = event.clientX;
        this.lastMouseY = event.clientY;
    }

    onMouseUp() {
        this.mouseDown = false;
    }

    onMouseMove(event) {
        if (!this.isActive || !this.mouseDown) return;

        const deltaX = event.clientX - this.lastMouseX;
        const deltaY = event.clientY - this.lastMouseY;

        // Rotate the globe horizontally only (Y-axis)
        // Removed vertical rotation (X-axis) for easier city selection
        this.globeGroup.rotation.y += deltaX * 0.005;

        this.lastMouseX = event.clientX;
        this.lastMouseY = event.clientY;
    }

    onHoverCheck(event) {
        if (!this.isActive) return;

        // Update mouse position for raycasting
        this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
        
        // Check for hover over cities
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObjects(
            this.cityMarkers.map(m => m.children).flat()
        );
        
        // Update cursor style
        document.body.style.cursor = intersects.length > 0 ? 'pointer' : 'default';
        
        // Highlight hovered city
        this.cityMarkers.forEach(marker => {
            const isHovered = intersects.some(i => 
                i.object.parent === marker || i.object === marker.children[0]
            );
            if (marker.children[0]) {
                marker.children[0].material.emissiveIntensity = isHovered ? 1.0 : 0.5;
            }
        });
    }
    
    onClick(event) {
        if (!this.isActive) return;
        this.checkCityClick(event.clientX, event.clientY);
    }
    
    checkCityClick(mouseX, mouseY) {
        // Update mouse coordinates
        this.mouse.x = (mouseX / window.innerWidth) * 2 - 1;
        this.mouse.y = -(mouseY / window.innerHeight) * 2 + 1;
        
        // Set up raycaster
        this.raycaster.setFromCamera(this.mouse, this.camera);
        
        // Find intersections with city markers
        const allMarkerMeshes = [];
        this.cityMarkers.forEach(marker => {
            marker.children.forEach(child => {
                allMarkerMeshes.push(child);
            });
        });
        
        const intersects = this.raycaster.intersectObjects(allMarkerMeshes);
        
        if (intersects.length > 0) {
            const cityData = intersects[0].object.userData;
            if (cityData && cityData.name) {
                console.log(`Selected city: ${cityData.name}`);
                this.selectCity(cityData);
            }
        }
    }
    
    selectCity(cityData) {
        this.selectedCity = cityData;
        
        // Show city info overlay
        this.showCityInfo(cityData);
        
        // Trigger city loading after a short delay
        setTimeout(() => {
            if (this.onCitySelected) {
                this.onCitySelected(cityData);
            } else if (window.titleScreenSystem) {
                // Pass city data to title screen for loading
                window.titleScreenSystem.loadSelectedCity(cityData);
            }
        }, 1500);
    }
    
    showCityInfo(cityData) {
        // Remove existing info if any
        const existingInfo = document.getElementById('city-info-overlay');
        if (existingInfo) existingInfo.remove();
        
        // Create city info overlay
        const infoOverlay = document.createElement('div');
        infoOverlay.id = 'city-info-overlay';
        infoOverlay.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0, 0, 0, 0.9);
            border: 2px solid #00ffff;
            border-radius: 10px;
            padding: 30px;
            color: white;
            font-family: 'Arial', sans-serif;
            z-index: 10000;
            text-align: center;
            min-width: 300px;
            animation: fadeIn 0.5s ease-out;
        `;
        
        infoOverlay.innerHTML = `
            <h2 style="color: #00ffff; margin: 0 0 15px 0; font-size: 32px;">${cityData.name}</h2>
            <p style="margin: 5px 0; font-size: 18px;">${cityData.country}</p>
            <p style="margin: 5px 0; color: #888;">Population: ${cityData.population}</p>
            <p style="margin-top: 20px; color: #00ffff;">Loading city data...</p>
            <div style="margin-top: 15px; height: 4px; background: rgba(255,255,255,0.2); border-radius: 2px; overflow: hidden;">
                <div style="height: 100%; background: linear-gradient(90deg, #00ffff, #0088ff); width: 0%; animation: loadingBar 1.5s ease-out forwards;"></div>
            </div>
        `;
        
        // Add animation styles
        const style = document.createElement('style');
        style.textContent = `
            @keyframes fadeIn {
                from { opacity: 0; transform: translate(-50%, -50%) scale(0.8); }
                to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
            }
            @keyframes loadingBar {
                to { width: 100%; }
            }
        `;
        document.head.appendChild(style);
        
        document.body.appendChild(infoOverlay);
        
        // Remove after animation
        setTimeout(() => {
            if (infoOverlay.parentNode) {
                infoOverlay.style.opacity = '0';
                setTimeout(() => infoOverlay.remove(), 500);
            }
        }, 1400);
    }
    
    activate() {
        this.isActive = true;
        this.autoRotate = true;

        // Show the globe
        this.globeGroup.visible = true;

        // Show space background
        if (this.spaceBackground) {
            this.spaceBackground.visible = true;
        }

        // Show satellite
        if (this.satellite) {
            this.satellite.visible = true;
            if (this.satellite.userData.light) {
                this.satellite.userData.light.visible = true;
            }
        }

        // Set up camera for globe view with smooth transition
        const targetPosition = new THREE.Vector3(0, 50, 200);

        // Animate camera to position
        const startPosition = this.camera.position.clone();
        const animationDuration = 1000;
        const startTime = Date.now();

        const animateCamera = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / animationDuration, 1);
            const easeProgress = 1 - Math.pow(1 - progress, 3); // Ease out cubic

            this.camera.position.lerpVectors(startPosition, targetPosition, easeProgress);
            this.camera.lookAt(0, 0, 0);

            if (progress < 1) {
                requestAnimationFrame(animateCamera);
            }
        };

        animateCamera();

        // Add lighting for the globe
        if (!this.globeLight) {
            this.globeLight = new THREE.DirectionalLight(0xffffff, 1);
            this.globeLight.position.set(5, 3, 5);
            this.scene.add(this.globeLight);
        }
    }
    
    deactivate() {
        this.isActive = false;
        this.autoRotate = false;

        // Hide the globe
        this.globeGroup.visible = false;

        // Hide space background
        if (this.spaceBackground) {
            this.spaceBackground.visible = false;
        }

        // Hide satellite
        if (this.satellite) {
            this.satellite.visible = false;
            if (this.satellite.userData.light) {
                this.satellite.userData.light.visible = false;
            }
        }

        // Remove globe lighting
        if (this.globeLight) {
            this.scene.remove(this.globeLight);
        }

        // Clean up event listeners
        if (this.boundHandlers) {
            window.removeEventListener('mousedown', this.boundHandlers.mousedown);
            window.removeEventListener('mouseup', this.boundHandlers.mouseup);
            window.removeEventListener('mousemove', this.boundHandlers.mousemove);
            window.removeEventListener('click', this.boundHandlers.click);
            window.removeEventListener('mousemove', this.boundHandlers.mousemove2);
        }

        // Reset cursor
        document.body.style.cursor = 'default';
    }

    // Completely dispose of globe view (used when switching to game mode)
    dispose() {
        console.log("🧹 Disposing globe view...");
        this.deactivate();

        // Dispose globe geometry and materials
        if (this.globeGroup) {
            this.globeGroup.traverse((child) => {
                if (child.geometry) {
                    child.geometry.dispose();
                }
                if (child.material) {
                    if (Array.isArray(child.material)) {
                        child.material.forEach(mat => mat.dispose());
                    } else {
                        child.material.dispose();
                    }
                }
            });
            this.scene.remove(this.globeGroup);
        }

        // Dispose space background
        if (this.spaceBackground) {
            if (this.spaceBackground.geometry) {
                this.spaceBackground.geometry.dispose();
            }
            if (this.spaceBackground.material) {
                this.spaceBackground.material.dispose();
            }
            this.scene.remove(this.spaceBackground);
        }

        // Dispose satellite
        if (this.satellite) {
            this.satellite.traverse((child) => {
                if (child.geometry) {
                    child.geometry.dispose();
                }
                if (child.material) {
                    if (Array.isArray(child.material)) {
                        child.material.forEach(mat => {
                            // Dispose textures
                            Object.keys(mat).forEach(key => {
                                if (mat[key] && mat[key].isTexture) {
                                    mat[key].dispose();
                                }
                            });
                            mat.dispose();
                        });
                    } else {
                        // Dispose textures
                        Object.keys(child.material).forEach(key => {
                            if (child.material[key] && child.material[key].isTexture) {
                                child.material[key].dispose();
                            }
                        });
                        child.material.dispose();
                    }
                }
            });
            if (this.satellite.userData.light) {
                this.scene.remove(this.satellite.userData.light);
            }
            this.scene.remove(this.satellite);
        }

        console.log("✅ Globe view disposed");
    }

    // Enable city selection mode (called when campaign mode is active)
    enableCitySelection() {
        console.log("City selection mode enabled");
        this.citySelectionEnabled = true;

        // Stop auto-rotation to let user examine cities
        this.autoRotate = false;

        // Show instruction overlay
        this.showCitySelectionInstructions();
    }

    // Show instructions for city selection
    showCitySelectionInstructions() {
        const instructionOverlay = document.createElement('div');
        instructionOverlay.id = 'city-selection-instructions';
        instructionOverlay.style.cssText = `
            position: fixed;
            bottom: 30px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(0, 0, 0, 0.7);
            border: 2px solid #00ffff;
            border-radius: 10px;
            padding: 15px 30px;
            color: white;
            font-family: 'Courier New', monospace;
            font-size: 18px;
            z-index: 1001;
            text-align: center;
            backdrop-filter: blur(10px);
            animation: fadeInUp 0.5s ease-out;
        `;

        instructionOverlay.innerHTML = `
            <div style="color: #00ffff; margin-bottom: 5px;">🌍 SELECT A CITY</div>
            <div style="font-size: 14px; color: #aaa;">Drag to rotate • Click a glowing marker to explore</div>
        `;

        // Add animation styles
        const style = document.createElement('style');
        style.textContent = `
            @keyframes fadeInUp {
                from { opacity: 0; transform: translate(-50%, 20px); }
                to { opacity: 1; transform: translate(-50%, 0); }
            }
        `;
        document.head.appendChild(style);

        document.body.appendChild(instructionOverlay);
    }

    update(delta) {
        if (!this.isActive) return;

        // Debug logging (only log once per 60 frames)
        if (!this._debugFrameCount) this._debugFrameCount = 0;
        this._debugFrameCount++;
        if (this._debugFrameCount % 60 === 0) {
            console.log("🔄 Globe update - autoRotate:", this.autoRotate, "citySelectionEnabled:", this.citySelectionEnabled);
        }

        // Auto-rotate the globe slowly when enabled
        if (this.autoRotate) {
            this.globeGroup.rotation.y += this.globeRotationSpeed * delta;
        }

        // Rotate cloud layer
        if (this.clouds) {
            this.clouds.rotation.y += 0.02 * delta;
        }

        // Animate satellite orbit
        if (this.satellite) {
            // Update orbit angle
            this.satelliteOrbit.angle += this.satelliteOrbit.speed * delta;

            // Calculate position in 3D space with tilted orbit
            const x = Math.cos(this.satelliteOrbit.angle) * this.satelliteOrbit.radius;
            const z = Math.sin(this.satelliteOrbit.angle) * this.satelliteOrbit.radius;
            const y = Math.sin(this.satelliteOrbit.angle) * this.satelliteOrbit.radius * Math.sin(this.satelliteOrbit.tilt);

            this.satellite.position.set(x, y, z);

            // Rotate satellite for more dynamic look
            this.satellite.rotation.y += 0.5 * delta;
            this.satellite.rotation.x += 0.3 * delta;

            // Make satellite point towards direction of travel
            const lookAheadAngle = this.satelliteOrbit.angle + Math.PI / 2;
            const lookAheadX = Math.cos(lookAheadAngle) * this.satelliteOrbit.radius;
            const lookAheadZ = Math.sin(lookAheadAngle) * this.satelliteOrbit.radius;
            this.satellite.lookAt(lookAheadX, y, lookAheadZ);

            // Update light position if it exists
            if (this.satellite.userData.light) {
                this.satellite.userData.light.position.copy(this.satellite.position);
            }
        }

        // Animate city markers
        const time = Date.now() * 0.001;
        this.cityMarkers.forEach((marker, index) => {
            if (marker.children[1]) { // Ring
                const ring = marker.children[1];
                const offset = marker.userData.animationOffset || 0;
                ring.scale.setScalar(1 + Math.sin(time * 2 + offset) * 0.2);
                ring.material.opacity = 0.3 + Math.sin(time * 2 + offset) * 0.2;
            }
        });

        // Animate connection arcs (GitHub-style pulse effect)
        this.connectionArcs.forEach(arc => {
            const phase = arc.userData.animationPhase;
            const opacity = 0.2 + Math.sin(time * 2 + phase) * 0.15;
            arc.material.opacity = Math.max(0.05, opacity);
        });

        // Slowly rotate stars for parallax effect
        if (this.spaceBackground) {
            this.spaceBackground.rotation.y += 0.01 * delta;
            this.spaceBackground.rotation.x += 0.005 * delta;
        }
    }
}

// Global function to create globe view
function createGlobeView(scene, camera, renderer) {
    return new GlobeView(scene, camera, renderer);
}

// Make it globally available
window.GlobeView = GlobeView;
window.createGlobeView = createGlobeView;

// Export is handled by global assignment above