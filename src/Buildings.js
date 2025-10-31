// Buildings.js - Consolidated building system with all features

// ============================================================================
// PART 1: FRUSTUM BUILDING SYSTEM (from building-system-frustum.js)
// ============================================================================

function createFrustumBuildingSystem(scene) {
    const buildingSystem = {
        // Storage
        buildings: [],
        buildingGroup: new THREE.Group(),
        buildingMeshes: new Map(),
        
        // Materials for different building types with metric green variations
        materials: {
            residential: new THREE.MeshLambertMaterial({ color: 0x00FF00 }), // Bright green
            commercial: new THREE.MeshLambertMaterial({ color: 0x32CD32 }), // Lime green
            industrial: new THREE.MeshLambertMaterial({ color: 0x228B22 }), // Forest green
            office: new THREE.MeshLambertMaterial({ color: 0x00FA9A }), // Medium spring green
            retail: new THREE.MeshLambertMaterial({ color: 0x3CB371 }), // Medium sea green
            apartment: new THREE.MeshLambertMaterial({ color: 0x2E8B57 }), // Sea green
            hotel: new THREE.MeshLambertMaterial({ color: 0x00FF7F }), // Spring green
            public: new THREE.MeshLambertMaterial({ color: 0x90EE90 }), // Light green
            generic: new THREE.MeshLambertMaterial({ color: 0x008000 }) // Green default
        },
        
        // Color palette for variety - all metric green shades
        colorPalette: [
            0x00FF00, // Bright green
            0x32CD32, // Lime green
            0x00FA9A, // Medium spring green
            0x3CB371, // Medium sea green
            0x2E8B57, // Sea green
            0x228B22, // Forest green
            0x008000, // Green
            0x006400, // Dark green
            0x90EE90, // Light green
            0x98FB98, // Pale green
            0x00FF7F, // Spring green
            0x00FA9A, // Medium spring green
            0x00FF00, // Lime
            0x7FFF00, // Chartreuse
            0x7CFC00, // Lawn green
            0xADFF2F, // Green yellow
            0x00FF00, // Green
            0x008B8B, // Dark cyan (blue-green)
            0x20B2AA, // Light sea green
            0x66CDAA  // Medium aquamarine
        ],
        
        // Frustum culling settings
        cullingEnabled: true,
        frustum: new THREE.Frustum(),
        cameraMatrix: new THREE.Matrix4(),
        
        // Stats
        stats: {
            totalBuildings: 0,
            visibleBuildings: 0,
            culledBuildings: 0
        },
        
        // Initialize
        init: function() {
            console.log("🏢 Initializing Clean Building System with Frustum Culling");
            scene.add(this.buildingGroup);
            return this;
        },
        
        // Add all buildings at once
        addBuildings: function(buildingData) {
            console.log(`Creating ${buildingData.length} buildings...`);
            
            this.buildings = buildingData;
            this.stats.totalBuildings = buildingData.length;
            
            buildingData.forEach((building, index) => {
                if (!building.coords || building.coords.length < 3) return;
                
                try {
                    const mesh = this.createBuildingMesh(building, index);
                    if (mesh) {
                        this.buildingMeshes.set(building.id, mesh);
                        this.buildingGroup.add(mesh);
                        
                        // Store reference for frustum culling
                        mesh.userData.buildingId = building.id;
                        mesh.userData.building = building;
                        
                        // Compute bounding sphere for frustum culling
                        mesh.geometry.computeBoundingSphere();
                    }
                } catch (error) {
                    console.error(`Error creating building ${index}:`, error);
                }
            });
            
            console.log(`✅ Created ${this.buildingMeshes.size} building meshes`);
            this.updateStats();
            
            return this;
        },
        
        // Create a single building mesh
        createBuildingMesh: function(building, index) {
            // Create shape from building outline
            const shape = new THREE.Shape();
            shape.moveTo(building.coords[0].x, building.coords[0].z);
            
            for (let i = 1; i < building.coords.length; i++) {
                shape.lineTo(building.coords[i].x, building.coords[i].z);
            }
            shape.lineTo(building.coords[0].x, building.coords[0].z);
            
            // Set height
            const height = building.height || (5 + Math.random() * 25);
            
            // Create geometry
            const geometry = new THREE.ExtrudeGeometry(shape, {
                steps: 1,
                depth: height,
                bevelEnabled: false
            });
            
            // Choose material based on type or random color
            let material;
            const buildingType = building.type ? building.type.toLowerCase() : 'generic';
            
            // Check if we have a specific material for this type
            if (this.materials[buildingType]) {
                material = this.materials[buildingType];
            } else {
                // Use a color from our palette based on building properties
                const colorIndex = this.getColorIndex(building, index);
                const color = this.colorPalette[colorIndex % this.colorPalette.length];
                material = new THREE.MeshLambertMaterial({ color: color });
            }
            
            // Create mesh
            const mesh = new THREE.Mesh(geometry, material);
            mesh.rotation.x = -Math.PI / 2;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            
            return mesh;
        },
        
        // Get color index based on building properties for consistent coloring
        getColorIndex: function(building, index) {
            // Use a combination of factors for color selection
            let hash = index;
            
            // Factor in height for color variation
            if (building.height) {
                hash += Math.floor(building.height) * 7;
            }
            
            // Factor in building size
            if (building.coords && building.coords.length > 0) {
                hash += building.coords.length * 3;
            }
            
            // Factor in position for spatial variety
            if (building.center) {
                hash += Math.floor(Math.abs(building.center.x + building.center.z));
            }
            
            return hash;
        },
        
        // Update frustum culling
        update: function(camera) {
            if (!this.cullingEnabled) {
                // Show all buildings if culling is disabled
                this.buildingMeshes.forEach(mesh => {
                    mesh.visible = true;
                });
                this.stats.visibleBuildings = this.buildingMeshes.size;
                this.stats.culledBuildings = 0;
                return;
            }
            
            // Update frustum from camera
            this.cameraMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            this.frustum.setFromProjectionMatrix(this.cameraMatrix);
            
            let visibleCount = 0;
            let culledCount = 0;
            
            // Test each building against frustum
            this.buildingMeshes.forEach(mesh => {
                if (mesh.geometry.boundingSphere) {
                    // Get world position of bounding sphere
                    const center = mesh.geometry.boundingSphere.center.clone();
                    mesh.localToWorld(center);
                    
                    const sphere = new THREE.Sphere(center, mesh.geometry.boundingSphere.radius);
                    
                    // Test if sphere is in frustum
                    if (this.frustum.intersectsSphere(sphere)) {
                        mesh.visible = true;
                        visibleCount++;
                    } else {
                        mesh.visible = false;
                        culledCount++;
                    }
                }
            });
            
            this.stats.visibleBuildings = visibleCount;
            this.stats.culledBuildings = culledCount;
        },
        
        // Toggle buildings visibility
        toggle3DBuildings: function() {
            this.buildingGroup.visible = !this.buildingGroup.visible;
            console.log(`Buildings ${this.buildingGroup.visible ? 'shown' : 'hidden'}`);
            return this.buildingGroup.visible;
        },
        
        // Toggle frustum culling
        toggleCulling: function() {
            this.cullingEnabled = !this.cullingEnabled;
            console.log(`Frustum culling ${this.cullingEnabled ? 'enabled' : 'disabled'}`);
            return this.cullingEnabled;
        },
        
        // Update stats display
        updateStats: function() {
            const statsElement = document.getElementById('stats');
            if (statsElement) {
                const percentage = this.stats.totalBuildings > 0 ? 
                    Math.round((this.stats.culledBuildings / this.stats.totalBuildings) * 100) : 0;
                
                statsElement.innerHTML = `
                    Buildings: ${this.stats.visibleBuildings}/${this.stats.totalBuildings} rendered 
                    (${percentage}% culled)
                `;
            }
        },
        
        // Get stats
        getStats: function() {
            return {
                totalBuildings: this.stats.totalBuildings,
                renderedBuildings: this.stats.visibleBuildings,
                activeBuildings: this.stats.visibleBuildings,
                culledByFrustum: this.stats.culledBuildings,
                culledByDistance: 0,
                culledByOcclusion: 0,
                system: 'Frustum Culling Only'
            };
        },
        
        // Get list of visible building IDs
        getVisibleBuildings: function() {
            const visibleIds = [];
            this.buildingMeshes.forEach((mesh, buildingId) => {
                if (mesh.visible) {
                    visibleIds.push(buildingId);
                }
            });
            return visibleIds;
        },
        
        // Log building stats
        logBuildingStats: function() {
            console.log('=== Clean Frustum Building System ===');
            console.log(`Total Buildings: ${this.stats.totalBuildings}`);
            console.log(`Visible Buildings: ${this.stats.visibleBuildings}`);
            console.log(`Culled Buildings: ${this.stats.culledBuildings}`);
            console.log(`Culling Enabled: ${this.cullingEnabled}`);
            console.log('=====================================');
        }
    };
    
    return buildingSystem.init();
}

// Integration function
function integrateFrustumBuildingSystem(scene, buildingData, camera) {
    console.log("🚀 Setting up clean frustum building system...");
    
    const system = createFrustumBuildingSystem(scene);
    
    if (buildingData && buildingData.length > 0) {
        system.addBuildings(buildingData);
    }
    
    return {
        system: system,
        update: function(deltaTime, camera) {
            system.update(camera);
            system.updateStats();
        }
    };
}

// ============================================================================
// PART 2: OCCLUSION CULLING ENHANCEMENT (from building-system-occlusion.js)
// ============================================================================

function enhanceBuildingSystemWithOcclusion(buildingSystem, scene, camera) {
    // Detect if mobile for performance tuning
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    
    // Add occlusion properties to existing building system
    buildingSystem.occlusion = {
        enabled: true,
        occluders: new Set(),
        occluderMeshes: [],
        
        // Performance-tuned parameters
        maxOccluders: isMobile ? 20 : 50,  // Fewer occluders on mobile
        updateInterval: isMobile ? 15 : 10, // Update less frequently on mobile
        maxTestDistance: isMobile ? 300 : 500, // Shorter view distance on mobile
        
        // Occluder selection parameters
        minBuildingHeight: 15, // Minimum height to be an occluder (meters)
        minBuildingArea: 200,  // Minimum area to be an occluder (m²)
        
        // Frame timing
        frameCounter: 0,
        lastUpdateTime: 0,
        targetFrameTime: 33.33, // Target 30 FPS (1000ms / 30)
        
        // Spatial acceleration
        spatialGrid: null,
        gridSize: 40, // 40x40 grid cells
        cellSize: 0,
        worldBounds: null,
        
        // Performance monitoring
        performanceMode: 'auto', // 'auto', 'quality', 'performance'
        avgFrameTime: 33.33,
        frameTimeHistory: [],
        
        // Stats
        stats: {
            occludersActive: 0,
            occlusionCulled: 0,
            frustumCulled: 0,
            totalVisible: 0,
            lastUpdateTime: 0,
            testCount: 0
        }
    };
    
    // Initialize occlusion system after buildings are loaded
    buildingSystem.initializeOcclusionSystem = function() {
        console.log('🎯 Initializing occlusion system for', this.buildings.length, 'buildings');
        
        // Calculate world bounds
        let minX = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxZ = -Infinity;
        
        this.buildings.forEach(building => {
            if (building.center) {
                minX = Math.min(minX, building.center.x);
                maxX = Math.max(maxX, building.center.x);
                minZ = Math.min(minZ, building.center.z);
                maxZ = Math.max(maxZ, building.center.z);
            }
        });
        
        this.occlusion.worldBounds = {
            min: { x: minX, z: minZ },
            max: { x: maxX, z: maxZ },
            size: { x: maxX - minX, z: maxZ - minZ }
        };
        
        const worldSize = Math.max(maxX - minX, maxZ - minZ);
        this.occlusion.cellSize = worldSize / this.occlusion.gridSize;
        
        // Create spatial grid
        this.occlusion.spatialGrid = new Map();
        
        // Pre-calculate building scores and populate grid
        let potentialOccluders = 0;
        
        this.buildingMeshes.forEach((mesh, buildingId) => {
            const building = mesh.userData.building;
            if (!building || !building.center) return;
            
            // Calculate building properties
            const area = this.calculateBuildingArea(building);
            const height = building.height || 10;
            const volume = area * height;
            
            // Store calculated properties
            building.area = area;
            building.volume = volume;
            building.occluderScore = this.calculateOccluderScore(building);
            
            // Check if building qualifies as potential occluder
            if (height >= this.occlusion.minBuildingHeight && 
                area >= this.occlusion.minBuildingArea) {
                potentialOccluders++;
                building.isPotentialOccluder = true;
            }
            
            // Add to spatial grid
            const gridKey = this.getGridKey(building.center);
            if (!this.occlusion.spatialGrid.has(gridKey)) {
                this.occlusion.spatialGrid.set(gridKey, []);
            }
            
            this.occlusion.spatialGrid.get(gridKey).push({
                id: buildingId,
                mesh: mesh,
                building: building
            });
        });
        
        console.log(`✅ Occlusion system initialized: ${potentialOccluders} potential occluders out of ${this.buildings.length} buildings`);
        console.log(`📊 World bounds: ${worldSize.toFixed(0)}m, Grid: ${this.occlusion.gridSize}x${this.occlusion.gridSize} cells`);
    };
    
    // Calculate building footprint area using shoelace formula
    buildingSystem.calculateBuildingArea = function(building) {
        if (!building.coords || building.coords.length < 3) return 0;
        
        let area = 0;
        const n = building.coords.length;
        
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            area += building.coords[i].x * building.coords[j].z;
            area -= building.coords[j].x * building.coords[i].z;
        }
        
        return Math.abs(area / 2);
    };
    
    // Calculate occluder score (higher = better occluder)
    buildingSystem.calculateOccluderScore = function(building) {
        const height = building.height || 10;
        const area = building.area || 100;
        
        // Prioritize tall buildings with large footprints
        // Height is more important for occlusion
        return (height * height) * Math.sqrt(area);
    };
    
    // Get grid key for position
    buildingSystem.getGridKey = function(position) {
        if (!this.occlusion.worldBounds) return '0,0';
        
        const x = Math.floor((position.x - this.occlusion.worldBounds.min.x) / this.occlusion.cellSize);
        const z = Math.floor((position.z - this.occlusion.worldBounds.min.z) / this.occlusion.cellSize);
        
        // Clamp to grid bounds
        const clampedX = Math.max(0, Math.min(this.occlusion.gridSize - 1, x));
        const clampedZ = Math.max(0, Math.min(this.occlusion.gridSize - 1, z));
        
        return `${clampedX},${clampedZ}`;
    };
    
    // Dynamic performance adjustment
    buildingSystem.updatePerformanceMode = function() {
        const frameTime = performance.now() - this.occlusion.lastUpdateTime;
        this.occlusion.frameTimeHistory.push(frameTime);
        
        // Keep last 30 frames
        if (this.occlusion.frameTimeHistory.length > 30) {
            this.occlusion.frameTimeHistory.shift();
        }
        
        // Calculate average frame time
        this.occlusion.avgFrameTime = this.occlusion.frameTimeHistory.reduce((a, b) => a + b, 0) / 
                                      this.occlusion.frameTimeHistory.length;
        
        // Auto-adjust quality based on performance
        if (this.occlusion.performanceMode === 'auto') {
            if (this.occlusion.avgFrameTime > 40) { // Below 25 FPS
                // Reduce quality for better performance
                this.occlusion.maxOccluders = Math.max(10, this.occlusion.maxOccluders - 5);
                this.occlusion.updateInterval = Math.min(30, this.occlusion.updateInterval + 2);
                this.occlusion.maxTestDistance = Math.max(200, this.occlusion.maxTestDistance - 50);
            } else if (this.occlusion.avgFrameTime < 28) { // Above 35 FPS
                // Increase quality
                const baseMax = isMobile ? 20 : 50;
                this.occlusion.maxOccluders = Math.min(baseMax, this.occlusion.maxOccluders + 2);
                this.occlusion.updateInterval = Math.max(5, this.occlusion.updateInterval - 1);
                this.occlusion.maxTestDistance = Math.min(isMobile ? 300 : 500, this.occlusion.maxTestDistance + 25);
            }
        }
    };
    
    // Update occluders based on camera position
    buildingSystem.updateOccluders = function(camera) {
        this.occlusion.frameCounter++;
        
        // Only update at specified interval
        if (this.occlusion.frameCounter % this.occlusion.updateInterval !== 0) {
            return;
        }
        
        const startTime = performance.now();
        
        // Clear previous occluders
        this.occlusion.occluders.clear();
        this.occlusion.occluderMeshes = [];
        
        // Reset occluder flags
        this.buildingMeshes.forEach(mesh => {
            mesh.userData.isOccluder = false;
        });
        
        // Get camera grid position
        const cameraGridKey = this.getGridKey(camera.position);
        const [camX, camZ] = cameraGridKey.split(',').map(Number);
        
        // Determine search radius based on camera height (for fly mode)
        const cameraHeight = camera.position.y;
        const searchRadius = cameraHeight > 100 ? 8 : 5; // Larger radius when flying
        
        // Collect candidate buildings from nearby grid cells
        const candidates = [];
        
        for (let dx = -searchRadius; dx <= searchRadius; dx++) {
            for (let dz = -searchRadius; dz <= searchRadius; dz++) {
                const distance = Math.sqrt(dx * dx + dz * dz);
                if (distance > searchRadius) continue; // Circular search
                
                const key = `${camX + dx},${camZ + dz}`;
                const cellBuildings = this.occlusion.spatialGrid.get(key);
                
                if (cellBuildings) {
                    cellBuildings.forEach(entry => {
                        if (entry.building.isPotentialOccluder) {
                            candidates.push(entry);
                        }
                    });
                }
            }
        }
        
        // Score candidates based on current view
        const scoredCandidates = candidates.map(candidate => {
            const building = candidate.building;
            const distance = camera.position.distanceTo(building.center);
            
            // Skip if too far
            if (distance > this.occlusion.maxTestDistance) {
                return null;
            }
            
            // Calculate view angle score
            const toBuilding = building.center.clone().sub(camera.position).normalize();
            const cameraDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
            const angleScore = Math.max(0, toBuilding.dot(cameraDir));
            
            // Calculate screen coverage approximation
            const screenCoverage = (building.height * building.area) / (distance * distance);
            
            // Combined score: prefer large, close buildings in view direction
            const finalScore = building.occluderScore * angleScore * screenCoverage / (distance + 1);
            
            return {
                ...candidate,
                distance: distance,
                angleScore: angleScore,
                screenCoverage: screenCoverage,
                finalScore: finalScore
            };
        }).filter(c => c !== null);
        
        // Sort by score and select top N as occluders
        scoredCandidates
            .sort((a, b) => b.finalScore - a.finalScore)
            .slice(0, this.occlusion.maxOccluders)
            .forEach(candidate => {
                this.occlusion.occluders.add(candidate.id);
                this.occlusion.occluderMeshes.push(candidate.mesh);
                candidate.mesh.userData.isOccluder = true;
            });
        
        this.occlusion.stats.occludersActive = this.occlusion.occluders.size;
        this.occlusion.stats.lastUpdateTime = performance.now() - startTime;
    };
    
        // Optimized occlusion testing using bounding boxes
        buildingSystem.performOcclusionCulling = function(camera) {
            if (!this.occlusion.enabled || this.occlusion.occluderMeshes.length === 0) {
                return;
            }
            
            let occlusionCulled = 0;
            let testCount = 0;
            const cameraPos = camera.position;
            
            // Create frustum for additional culling
            const frustum = new THREE.Frustum();
            const cameraMatrix = new THREE.Matrix4();
            cameraMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            frustum.setFromProjectionMatrix(cameraMatrix);
            
            // Test each visible building for occlusion
            this.buildingMeshes.forEach((mesh, buildingId) => {
                // Skip if already invisible, is an occluder, or too far
                if (!mesh.visible || this.occlusion.occluders.has(buildingId)) {
                    return;
                }
                
                const building = mesh.userData.building;
                if (!building || !building.center) return;
                
                const distance = cameraPos.distanceTo(building.center);
                if (distance > this.occlusion.maxTestDistance) {
                    mesh.visible = false;
                    occlusionCulled++;
                    return;
                }
                
                // Enhanced occlusion test
                let isOccluded = false;
                testCount++;
                
                // Direction from camera to building
                const toBuildingDir = building.center.clone().sub(cameraPos).normalize();
                const distanceToBuilding = distance;
                
                // Test against each occluder
                for (let i = 0; i < this.occlusion.occluderMeshes.length; i++) {
                    const occluderMesh = this.occlusion.occluderMeshes[i];
                    const occluder = occluderMesh.userData.building;
                    
                    if (!occluder || !occluder.center) continue;
                    
                    const distanceToOccluder = cameraPos.distanceTo(occluder.center);
                    
                    // Check if occluder is closer than the building
                    if (distanceToOccluder >= distanceToBuilding) continue;
                    
                    // Enhanced occlusion test using ray intersection
                    // Create ray from camera to building
                    const ray = new THREE.Ray(cameraPos, toBuildingDir);
                    
                    // Get occluder bounding box
                    const occluderBox = new THREE.Box3().setFromObject(occluderMesh);
                    
                    // Test if ray intersects occluder bounding box
                    const intersection = ray.intersectBox(occluderBox, new THREE.Vector3());
                    
                    if (intersection) {
                        // Additional check: verify the intersection is before the building
                        const intersectionDistance = cameraPos.distanceTo(intersection);
                        if (intersectionDistance < distanceToBuilding) {
                            // Check if building center is within occluder's shadow
                            const occluderHeight = occluder.height || 10;
                            const occluderWidth = Math.sqrt(occluder.area || 100);
                            
                            // Project building position onto occluder plane
                            const toOccluder = occluder.center.clone().sub(cameraPos).normalize();
                            const angleToOccluder = toBuildingDir.angleTo(toOccluder);
                            
                            // Calculate angular size of occluder from camera perspective
                            const occluderAngularSize = Math.atan2(occluderWidth * 0.5, distanceToOccluder) * 2;
                            
                            // If building is within occluder's angular shadow, it's occluded
                            if (angleToOccluder < occluderAngularSize * 0.5) {
                                isOccluded = true;
                                break;
                            }
                        }
                    }
                }
                
                if (isOccluded) {
                    mesh.visible = false;
                    occlusionCulled++;
                }
            });
            
            this.occlusion.stats.occlusionCulled = occlusionCulled;
            this.occlusion.stats.testCount = testCount;
        };
    
    // Update red wireframes when occluders change
    const originalUpdateOccluders = buildingSystem.updateOccluders;
    buildingSystem.updateOccluders = function(camera) {
        originalUpdateOccluders.call(this, camera);
        
        // Update red wireframes if debug visualization is active
        if (this.debugOccluders) {
            // Remove old wireframes
            this.occluderWireframes.forEach(wireframe => {
                scene.remove(wireframe);
            });
            this.occluderWireframes = [];
            
            // Create new wireframes for current occluders
            this.occlusion.occluderMeshes.forEach(mesh => {
                const edges = new THREE.EdgesGeometry(mesh.geometry);
                const wireframe = new THREE.LineSegments(
                    edges,
                    new THREE.LineBasicMaterial({ 
                        color: 0xff0000,  // RED
                        linewidth: 2,
                        transparent: true,
                        opacity: 0.8
                    })
                );
                
                wireframe.rotation.copy(mesh.rotation);
                wireframe.position.copy(mesh.position);
                wireframe.scale.copy(mesh.scale);
                
                scene.add(wireframe);
                this.occluderWireframes.push(wireframe);
            });
        }
    };
    const originalUpdate = buildingSystem.update;
    buildingSystem.update = function(camera) {
        const updateStart = performance.now();
        
        // Call original frustum culling
        originalUpdate.call(this, camera);
        
        if (this.occlusion.enabled) {
            // Update performance monitoring
            this.updatePerformanceMode();
            
            // Update occluders
            this.updateOccluders(camera);
            
            // Perform occlusion culling
            this.performOcclusionCulling(camera);
        }
        
        // Count total visible
        let visibleCount = 0;
        this.buildingMeshes.forEach(mesh => {
            if (mesh.visible) visibleCount++;
        });
        this.occlusion.stats.totalVisible = visibleCount;
        
        this.occlusion.lastUpdateTime = updateStart;
        
        // Update stats display
        this.updateStats();
    };
    
    // Toggle occlusion culling
    buildingSystem.toggleOcclusion = function() {
        this.occlusion.enabled = !this.occlusion.enabled;
        console.log(`🎯 Occlusion culling ${this.occlusion.enabled ? 'ENABLED' : 'DISABLED'}`);
        
        // Make all buildings visible if occlusion is disabled
        if (!this.occlusion.enabled) {
            this.buildingMeshes.forEach(mesh => {
                mesh.visible = true;
            });
            this.update(camera); // Re-run frustum culling only
        }
        
        return this.occlusion.enabled;
    };
    
    // Debug visualization for occluders
    buildingSystem.debugOccluders = null;
    buildingSystem.occluderWireframes = [];
    buildingSystem.toggleDebugVisualization = function() {
        if (this.debugOccluders) {
            // Remove debug visualization
            scene.remove(this.debugOccluders);
            this.debugOccluders = null;
            
            // Remove red wireframes
            this.occluderWireframes.forEach(wireframe => {
                scene.remove(wireframe);
            });
            this.occluderWireframes = [];
        } else {
            // Create debug visualization
            this.debugOccluders = new THREE.Group();
            this.occluderWireframes = [];
            
            this.occlusion.occluderMeshes.forEach(mesh => {
                const building = mesh.userData.building;
                if (!building) return;
                
                // Create RED wireframe around occluder building
                const edges = new THREE.EdgesGeometry(mesh.geometry);
                const wireframe = new THREE.LineSegments(
                    edges,
                    new THREE.LineBasicMaterial({ 
                        color: 0xff0000,  // RED color for occluders
                        linewidth: 2,
                        transparent: true,
                        opacity: 0.8
                    })
                );
                
                // Match the mesh transformation
                wireframe.rotation.copy(mesh.rotation);
                wireframe.position.copy(mesh.position);
                wireframe.scale.copy(mesh.scale);
                
                scene.add(wireframe);
                this.occluderWireframes.push(wireframe);
                
                // Create bounding box helper in green
                const box = new THREE.Box3().setFromObject(mesh);
                const helper = new THREE.Box3Helper(box, 0x00ff00);
                this.debugOccluders.add(helper);
                
                // Add height indicator
                const height = building.height || 10;
                const lineGeometry = new THREE.BufferGeometry().setFromPoints([
                    new THREE.Vector3(building.center.x, 0, building.center.z),
                    new THREE.Vector3(building.center.x, height, building.center.z)
                ]);
                const line = new THREE.Line(
                    lineGeometry,
                    new THREE.LineBasicMaterial({ color: 0x00ff00 })
                );
                this.debugOccluders.add(line);
            });
            
            scene.add(this.debugOccluders);
        }
    };
    
    // Enhanced stats
    const originalGetStats = buildingSystem.getStats;
    buildingSystem.getStats = function() {
        const stats = originalGetStats.call(this);
        return {
            ...stats,
            culledByOcclusion: this.occlusion.stats.occlusionCulled,
            activeOccluders: this.occlusion.stats.occludersActive,
            occlusionTests: this.occlusion.stats.testCount,
            avgFrameTime: this.occlusion.avgFrameTime.toFixed(1),
            targetFPS: Math.round(1000 / this.occlusion.targetFrameTime),
            actualFPS: Math.round(1000 / this.occlusion.avgFrameTime)
        };
    };
    
    // Enhanced logging
    const originalLogStats = buildingSystem.logBuildingStats;
    buildingSystem.logBuildingStats = function() {
        originalLogStats.call(this);
        
        if (this.occlusion.enabled) {
            console.log('=== Occlusion Culling Stats ===');
            console.log(`Active Occluders: ${this.occlusion.stats.occludersActive}`);
            console.log(`Occlusion Culled: ${this.occlusion.stats.occlusionCulled}`);
            console.log(`Occlusion Tests: ${this.occlusion.stats.testCount}`);
            console.log(`Update Interval: every ${this.occlusion.updateInterval} frames`);
            console.log(`Max Test Distance: ${this.occlusion.maxTestDistance}m`);
            console.log(`Performance Mode: ${this.occlusion.performanceMode}`);
            console.log(`Average Frame Time: ${this.occlusion.avgFrameTime.toFixed(1)}ms (${Math.round(1000/this.occlusion.avgFrameTime)} FPS)`);
            console.log('================================');
        }
    };
    
    // Set performance mode
    buildingSystem.setOcclusionPerformanceMode = function(mode) {
        this.occlusion.performanceMode = mode;
        
        if (mode === 'quality') {
            this.occlusion.maxOccluders = isMobile ? 30 : 70;
            this.occlusion.updateInterval = 5;
            this.occlusion.maxTestDistance = isMobile ? 400 : 600;
        } else if (mode === 'performance') {
            this.occlusion.maxOccluders = isMobile ? 10 : 20;
            this.occlusion.updateInterval = 20;
            this.occlusion.maxTestDistance = 200;
        }
        // 'auto' mode adjusts dynamically
        
        console.log(`Occlusion performance mode set to: ${mode}`);
    };
    
    return buildingSystem;
}

// ============================================================================
// PART 3: BUILDING INSTANCE DEBUG (from building-instance-debug.js)
// ============================================================================

class BuildingInstanceDebugSystem {
    constructor(scene, buildings, coordinateSystem, buildingSystem = null) {
        this.scene = scene;
        this.buildings = buildings;
        this.coordinateSystem = coordinateSystem;
        this.buildingSystem = buildingSystem;
        
        // Debug state
        this.enabled = false;
        this.debugGroup = new THREE.Group();
        this.debugGroup.name = 'BuildingInstanceDebug';
        this.scene.add(this.debugGroup);
        
        // Visual settings
        this.settings = {
            scaleFactor: 1.0, // Use actual footprint size
            showOriginPoints: true,
            showAreaBoxes: true,
            originPointSize: 0.5,
            colors: {
                wireframe: 0xffffff,     // White dashed wireframe
                originPoint: 0xff0000    // Red origin point
            }
        };
        
        // Storage for debug objects
        this.debugObjects = new Map();
        
        console.log('🔧 Building Instance Debug System initialized');
    }
    
    /**
     * Calculate placement area from building polygon using same coordinate system as buildings
     * Coordinate system: Y-up, +Z north, +X east
     */
    calculatePlacementArea(building, scaleFactor = 1.0) {
        if (!building.coords || building.coords.length < 3) {
            return null;
        }
        
        // Find dominant edge (longest side) for orientation
        // building.coords are {x, z} pairs on the XZ plane
        let maxLengthSq = 0;
        let dominantAngle = 0;
        
        for (let i = 0; i < building.coords.length - 1; i++) {
            const current = building.coords[i];
            const next = building.coords[i + 1] || building.coords[0];
            
            // Calculate edge vector in XZ plane
            const dx = next.x - current.x;  // East-west direction
            const dz = next.z - current.z;  // North-south direction
            const lengthSq = dx * dx + dz * dz;
            
            if (lengthSq > maxLengthSq) {
                maxLengthSq = lengthSq;
                // atan2(dz, dx) gives angle from +X axis towards +Z axis
                // This is correct for our Y-up, +Z north, +X east system
                dominantAngle = Math.atan2(dz, dx);
            }
        }
        
        // Calculate perpendicular angle (90° rotation)
        const perpAngle = dominantAngle + Math.PI / 2;
        
        // Unit vectors for both directions in XZ plane
        const mainDir = new THREE.Vector2(Math.cos(dominantAngle), Math.sin(dominantAngle));
        const perpDir = new THREE.Vector2(Math.cos(perpAngle), Math.sin(perpAngle));
        
        // Project all building points onto both axes to get dimensions
        let mainMin = Infinity, mainMax = -Infinity;
        let perpMin = Infinity, perpMax = -Infinity;
        
        building.coords.forEach(coord => {
            const point = new THREE.Vector2(coord.x, coord.z);  // XZ plane point
            const mainProj = point.dot(mainDir);
            const perpProj = point.dot(perpDir);
            
            mainMin = Math.min(mainMin, mainProj);
            mainMax = Math.max(mainMax, mainProj);
            perpMin = Math.min(perpMin, perpProj);
            perpMax = Math.max(perpMax, perpProj);
        });
        
        // Get building dimensions (actual footprint)
        const width = mainMax - mainMin;   // Along dominant edge
        const depth = perpMax - perpMin;   // Perpendicular to dominant edge
        
        return {
            center: building.center.clone(), // Use the same center as building creation
            rotation: dominantAngle,         // Rotation around Y-axis
            dimensions: {
                width: width * scaleFactor,
                depth: depth * scaleFactor,
                height: building.height
            },
            area: width * depth * scaleFactor * scaleFactor
        };
    }
    
    /**
     * Create debug visualization for a single building using SAME method as buildings
     * Buildings use shape coordinates directly, not center + offset
     */
    createBuildingDebugVis(building, index) {
        if (!building.coords || building.coords.length < 3) {
            return null;
        }
        
        // Debug logging for first few buildings
        if (index < 3) {
            console.log(`🔧 Building ${index} (using shape coordinates like buildings):`);
            console.log('  Building coords (first 3):');
            building.coords.slice(0, 3).forEach((coord, i) => {
                console.log(`    [${i}]: x=${coord.x.toFixed(2)}, z=${coord.z.toFixed(2)}`);
            });
            console.log('  Center (for reference):', {
                x: building.center.x.toFixed(2),
                y: building.center.y.toFixed(2), 
                z: building.center.z.toFixed(2)
            });
            console.log('  Coords length:', building.coords.length);
            
            // Check coordinate system transforms
            if (index === 0 && this.buildingSystem) {
                console.log('  === COORDINATE SYSTEM CHECK ===');
                console.log('  BuildingGroup position:', {
                    x: this.buildingSystem.buildingGroup.position.x,
                    y: this.buildingSystem.buildingGroup.position.y,
                    z: this.buildingSystem.buildingGroup.position.z
                });
                console.log('  DebugGroup position:', {
                    x: this.debugGroup.position.x,
                    y: this.debugGroup.position.y,
                    z: this.debugGroup.position.z
                });
            }
        }
        
        const debugGroup = new THREE.Group();
        debugGroup.name = `BuildingDebug_${building.id || index}`;
        
        // Create debug visualization using the SAME coordinates as the building shape
        if (this.settings.showAreaBoxes) {
            // Create rectangle points using the actual building outline
            const points = [];
            
            // Use the same coordinates that buildings use for their shape
            // Buildings rotate -90° around X axis, so we need to match that transform
            building.coords.forEach(coord => {
                points.push(new THREE.Vector3(coord.x, 0, -coord.z)); // Try without negation first
            });
            
            // Close the rectangle by returning to first point
            if (points.length > 0) {
                points.push(points[0].clone());
            }
            
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            
            // Dashed white line material
            const material = new THREE.LineDashedMaterial({
                color: this.settings.colors.wireframe,
                dashSize: 1,
                gapSize: 0.5,
                transparent: false,
                opacity: 0.8
            });
            
            const line = new THREE.Line(geometry, material);
            line.computeLineDistances(); // Required for dashed lines
            
            // NO position offset - coordinates are already in world space
            line.position.set(0, 0.1, 0); // Only slightly above ground
            
            debugGroup.add(line);
        }
        
        // Calculate building orientation from dominant edge (needed for both visualization and data)
        let maxLengthSq = 0;
        let buildingAngle = 0;
        
        for (let i = 0; i < building.coords.length - 1; i++) {
            const current = building.coords[i];
            const next = building.coords[i + 1] || building.coords[0];
            
            const dx = next.x - current.x;
            const dz = next.z - current.z;
            const lengthSq = dx * dx + dz * dz;
            
            if (lengthSq > maxLengthSq) {
                maxLengthSq = lengthSq;
                buildingAngle = Math.atan2(dz, dx); // Angle of dominant edge
            }
        }
        
        // Debug logging for building angle
        if (index < 2) {
            console.log(`  Building orientation: ${(buildingAngle * 180 / Math.PI).toFixed(1)}° (${buildingAngle.toFixed(3)} radians)`);
        }
        
        // Create origin point visualization like the reference photo
        if (this.settings.showOriginPoints) {
            // Yellow circle as line (not mesh)
            const circlePoints = [];
            const radius = 1.0;
            const segments = 32;
            for (let i = 0; i <= segments; i++) {
                const angle = (i / segments) * Math.PI * 2;
                circlePoints.push(new THREE.Vector3(
                    Math.cos(angle) * radius,
                    0,
                    Math.sin(angle) * radius
                ));
            }
            
            const circleGeometry = new THREE.BufferGeometry().setFromPoints(circlePoints);
            const circleMaterial = new THREE.LineBasicMaterial({ 
                color: 0xffff00, // Yellow
                transparent: true,
                opacity: 0.9
            });
            
            const circle = new THREE.Line(circleGeometry, circleMaterial);
            // Apply same coordinate fix as debug tile areas
            circle.position.set(building.center.x, 0.1, -building.center.z); // Invert Z to match debug areas
            
            debugGroup.add(circle);
            
            // Debug: Compare building.center vs calculated center
            if (index < 2) {
                // Calculate center manually from coordinates
                const calcCenterX = building.coords.reduce((sum, coord) => sum + coord.x, 0) / building.coords.length;
                const calcCenterZ = building.coords.reduce((sum, coord) => sum + coord.z, 0) / building.coords.length;
                
                console.log(`  === CENTER POSITION DEBUG ===`);
                console.log(`  building.center: x=${building.center.x.toFixed(2)}, z=${building.center.z.toFixed(2)}`);
                console.log(`  calculated center: x=${calcCenterX.toFixed(2)}, z=${calcCenterZ.toFixed(2)}`);
                console.log(`  difference: x=${Math.abs(building.center.x - calcCenterX).toFixed(2)}, z=${Math.abs(building.center.z - calcCenterZ).toFixed(2)}`);
                
                // Check if we can get actual building mesh position
                if (this.buildingSystem && this.buildingSystem.buildingMeshes) {
                    const mesh = this.buildingSystem.buildingMeshes.get(building.id);
                    if (mesh) {
                        console.log(`  mesh position: x=${mesh.position.x.toFixed(2)}, y=${mesh.position.y.toFixed(2)}, z=${mesh.position.z.toFixed(2)}`);
                        
                        // Get mesh bounding box center
                        const box = new THREE.Box3().setFromObject(mesh);
                        const meshCenter = box.getCenter(new THREE.Vector3());
                        console.log(`  mesh bbox center: x=${meshCenter.x.toFixed(2)}, y=${meshCenter.y.toFixed(2)}, z=${meshCenter.z.toFixed(2)}`);
                    }
                }
            }
            
            // Coordinate axes for building orientation (rotated to match building)
            const axisLength = 3;
            
            // X-axis (Green) - Along building's dominant edge
            const xGeometry = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(0, 0, 0),
                new THREE.Vector3(axisLength, 0, 0)
            ]);
            const xMaterial = new THREE.LineBasicMaterial({ color: 0x00ff00 }); // Green
            const xLine = new THREE.Line(xGeometry, xMaterial);
            xLine.position.set(building.center.x, 0.2, -building.center.z);
            xLine.rotation.y = buildingAngle; // Rotate to align with building
            debugGroup.add(xLine);
            
            // Y-axis (Blue) - Up direction (no rotation needed)
            const yGeometry = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(0, 0, 0),
                new THREE.Vector3(0, axisLength, 0)
            ]);
            const yMaterial = new THREE.LineBasicMaterial({ color: 0x0000ff }); // Blue
            const yLine = new THREE.Line(yGeometry, yMaterial);
            yLine.position.set(building.center.x, 0.2, -building.center.z);
            // Y-axis doesn't need rotation - always points up
            debugGroup.add(yLine);
            
            // Z-axis (Red) - Perpendicular to building's dominant edge
            const zGeometry = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(0, 0, 0),
                new THREE.Vector3(0, 0, axisLength)
            ]);
            const zMaterial = new THREE.LineBasicMaterial({ color: 0xff0000 }); // Red
            const zLine = new THREE.Line(zGeometry, zMaterial);
            zLine.position.set(building.center.x, 0.2, -building.center.z);
            zLine.rotation.y = buildingAngle; // Rotate to align with building
            debugGroup.add(zLine);
        }
        
        return {
            group: debugGroup,
            data: {
                center: building.center.clone(),
                coords: building.coords,
                rotation: buildingAngle, // Building's dominant edge orientation
                dimensions: {
                    // Calculate dimensions from actual coordinates
                    width: Math.max(...building.coords.map(c => c.x)) - Math.min(...building.coords.map(c => c.x)),
                    depth: Math.max(...building.coords.map(c => c.z)) - Math.min(...building.coords.map(c => c.z)),
                    height: building.height
                },
                area: this.calculatePolygonArea(building.coords),
                // Instance placement data with corrected coordinates
                instancePlacement: {
                    position: {
                        x: building.center.x,
                        y: 0,
                        z: -building.center.z // Apply Z inversion for proper placement
                    },
                    rotation: buildingAngle // Rotation to align with building orientation
                }
            }
        };
    }
    
    /**
     * Calculate polygon area from coordinates (for data export)
     */
    calculatePolygonArea(coords) {
        if (!coords || coords.length < 3) return 0;
        
        let area = 0;
        for (let i = 0; i < coords.length; i++) {
            const j = (i + 1) % coords.length;
            area += coords[i].x * coords[j].z;
            area -= coords[j].x * coords[i].z;
        }
        return Math.abs(area) / 2;
    }
    
    /**
     * Create debug visualizations using allBuildings array with proper coordinate conversion
     */
    createAllDebugVis() {
        this.clearDebugVis();
        
        if (!this.buildings || this.buildings.length === 0) {
            console.warn('🔧 No buildings data available');
            return;
        }
        
        let visibleBuildings = this.buildings;
        
        // Filter by visible buildings if we have a building system
        if (this.buildingSystem && this.buildingSystem.getVisibleBuildings) {
            const visibleIds = this.buildingSystem.getVisibleBuildings();
            visibleBuildings = this.buildings.filter(building => 
                visibleIds.includes(building.id)
            );
            console.log('🔧 Creating debug visualizations for', visibleBuildings.length, 'visible buildings (from', this.buildings.length, 'total)');
        } else {
            console.log('🔧 Creating debug visualizations for all', this.buildings.length, 'buildings');
        }
        
        visibleBuildings.forEach((building, index) => {
            const debugVis = this.createBuildingDebugVis(building, index);
            if (debugVis) {
                this.debugGroup.add(debugVis.group);
                this.debugObjects.set(building.id || index, debugVis);
            }
        });
        
        console.log('✅ Created debug visualizations for', this.debugObjects.size, 'buildings using allBuildings coordinate system');
    }
    
    /**
     * Clear all debug visualizations
     */
    clearDebugVis() {
        while (this.debugGroup.children.length > 0) {
            const child = this.debugGroup.children[0];
            this.debugGroup.remove(child);
            
            // Dispose of geometries and materials
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(mat => mat.dispose());
                } else {
                    child.material.dispose();
                }
            }
        }
        this.debugObjects.clear();
    }
    
    /**
     * Update debug visualizations based on current building visibility
     */
    update() {
        if (!this.enabled) return;
        
        // Only update occasionally to avoid performance issues
        if (!this.lastUpdate) this.lastUpdate = 0;
        const now = Date.now();
        if (now - this.lastUpdate < 500) return; // Update max every 500ms
        
        this.lastUpdate = now;
        this.createAllDebugVis();
    }
    
    /**
     * Toggle debug system on/off
     */
    toggle() {
        this.enabled = !this.enabled;
        
        if (this.enabled) {
            this.createAllDebugVis();
            this.debugGroup.visible = true;
            console.log('🔧 Building instance debug visualization ENABLED');
        } else {
            this.debugGroup.visible = false;
            console.log('🔧 Building instance debug visualization DISABLED');
        }
        
        return this.enabled;
    }
    
    /**
     * Update settings and recreate visualizations
     */
    updateSettings(newSettings) {
        Object.assign(this.settings, newSettings);
        
        if (this.enabled) {
            this.createAllDebugVis();
        }
    }
    
    /**
     * Get placement data for a specific building
     */
    getBuildingPlacementData(buildingId) {
        const debugVis = this.debugObjects.get(buildingId);
        return debugVis ? debugVis.data : null;
    }
    
    /**
     * Get all placement data
     */
    getAllPlacementData() {
        const allData = [];
        this.debugObjects.forEach((debugVis, buildingId) => {
            allData.push({
                buildingId: buildingId,
                ...debugVis.data
            });
        });
        return allData;
    }
    
    /**
     * Export placement data to console for analysis
     */
    exportPlacementData() {
        const data = this.getAllPlacementData();
        console.table(data);
        console.log('📊 Placement data exported to console table');
        return data;
    }
    
    /**
     * Cleanup
     */
    dispose() {
        this.clearDebugVis();
        this.scene.remove(this.debugGroup);
        console.log('🔧 Building instance debug system disposed');
    }
}

/**
 * Initialize the building instance debug system
 */
function initBuildingInstanceDebug(scene, buildings, coordinateSystem, buildingSystem = null) {
    return new BuildingInstanceDebugSystem(scene, buildings, coordinateSystem, buildingSystem);
}

// ============================================================================
// PART 4: SCI-FI BUILDING GENERATOR (from scifi-building-generator.js)
// ============================================================================

class SciFiBuildingGenerator {
    constructor(scene) {
        this.scene = scene;
        this.textureLoader = new THREE.TextureLoader();
        this.buildingGroup = new THREE.Group();
        this.buildingGroup.name = 'SciFiBuildings';
        this.scene.add(this.buildingGroup);
        
        // Building style presets inspired by Syd Mead
        this.buildingStyles = {
            megaTower: {
                baseModules: ['foundation', 'core', 'midsection', 'crown'],
                heightRange: [80, 200],
                widthRange: [15, 40]
            },
            cantilever: {
                baseModules: ['pillar', 'platform', 'overhang', 'cap'],
                heightRange: [40, 120],
                widthRange: [20, 50]
            },
            industrial: {
                baseModules: ['base', 'machinery', 'pipes', 'tower'],
                heightRange: [30, 80],
                widthRange: [25, 60]
            },
            pyramid: {
                baseModules: ['base', 'stepped', 'peak'],
                heightRange: [50, 150],
                widthRange: [30, 70]
            }
        };
        
        // Material library
        this.materials = this.createMaterials();
        
        // Greeble geometries for detail
        this.greebles = this.createGreebleLibrary();
        
        console.log('🏢 Sci-Fi Building Generator initialized');
    }
    
    createMaterials() {
        const materials = {};
        
        // Main building material - dark metal with subtle roughness
        materials.darkMetal = new THREE.MeshStandardMaterial({
            color: 0x1a1a1a,
            metalness: 0.9,
            roughness: 0.3,
            envMapIntensity: 1.5
        });
        
        // Concrete/brutalist material
        materials.concrete = new THREE.MeshStandardMaterial({
            color: 0x383838,
            metalness: 0.1,
            roughness: 0.9
        });
        
        // Glowing window material
        materials.windowGlow = new THREE.MeshStandardMaterial({
            color: 0x00ffff,
            emissive: 0x00ffff,
            emissiveIntensity: 2,
            metalness: 0.5,
            roughness: 0.1
        });
        
        // Alternative window colors
        materials.windowOrange = new THREE.MeshStandardMaterial({
            color: 0xff6600,
            emissive: 0xff6600,
            emissiveIntensity: 1.5,
            metalness: 0.5,
            roughness: 0.1
        });
        
        materials.windowRed = new THREE.MeshStandardMaterial({
            color: 0xff0040,
            emissive: 0xff0040,
            emissiveIntensity: 1.8,
            metalness: 0.5,
            roughness: 0.1
        });
        
        // Accent materials
        materials.chrome = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            metalness: 1.0,
            roughness: 0.1
        });
        
        materials.warning = new THREE.MeshStandardMaterial({
            color: 0xffaa00,
            emissive: 0xffaa00,
            emissiveIntensity: 0.5
        });
        
        // Panel material with normal map potential
        materials.techPanel = new THREE.MeshStandardMaterial({
            color: 0x2a2a2a,
            metalness: 0.8,
            roughness: 0.4
        });
        
        return materials;
    }
    
    createGreebleLibrary() {
        const greebles = {};
        
        // Antenna
        greebles.antenna = new THREE.Group();
        const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.1, 0.1, 8),
            this.materials.chrome
        );
        pole.position.y = 4;
        greebles.antenna.add(pole);
        
        const dish = new THREE.Mesh(
            new THREE.CylinderGeometry(0.1, 2, 0.5),
            this.materials.techPanel
        );
        dish.position.y = 7;
        greebles.antenna.add(dish);
        
        // Vent box
        greebles.vent = new THREE.Mesh(
            new THREE.BoxGeometry(2, 1, 2),
            this.materials.darkMetal
        );
        
        // Pipes
        greebles.pipeCluster = new THREE.Group();
        for (let i = 0; i < 3; i++) {
            const pipe = new THREE.Mesh(
                new THREE.CylinderGeometry(0.3, 0.3, 5),
                this.materials.techPanel
            );
            pipe.position.x = (i - 1) * 0.8;
            pipe.rotation.z = Math.PI / 2;
            greebles.pipeCluster.add(pipe);
        }
        
        // Landing pad marker
        greebles.landingPad = new THREE.Group();
        const padBase = new THREE.Mesh(
            new THREE.BoxGeometry(10, 0.2, 10),
            this.materials.concrete
        );
        greebles.landingPad.add(padBase);
        
        const padLight = new THREE.Mesh(
            new THREE.RingGeometry(3, 4, 8),
            this.materials.warning
        );
        padLight.rotation.x = -Math.PI / 2;
        padLight.position.y = 0.11;
        greebles.landingPad.add(padLight);
        
        return greebles;
    }
    
    /**
     * Generate a building module based on type
     */
    generateModule(type, params) {
        const { width, depth, height, offset = 0 } = params;
        const module = new THREE.Group();
        
        switch (type) {
            case 'foundation':
                // Brutalist base with inset
                const base = new THREE.Mesh(
                    new THREE.BoxGeometry(width * 1.2, height, depth * 1.2),
                    this.materials.concrete
                );
                base.position.y = height / 2;
                module.add(base);
                
                // Recessed center
                const recess = new THREE.Mesh(
                    new THREE.BoxGeometry(width * 0.8, height * 0.8, depth * 0.8),
                    this.materials.darkMetal
                );
                recess.position.y = height / 2;
                recess.position.z = depth * 0.1;
                module.add(recess);
                break;
                
            case 'core':
                // Main tower section with windows
                const tower = new THREE.Mesh(
                    new THREE.BoxGeometry(width, height, depth),
                    this.materials.darkMetal
                );
                tower.position.y = height / 2;
                module.add(tower);
                
                // Window strips
                const windowHeight = 2;
                const windowSpacing = 4;
                const numFloors = Math.floor(height / windowSpacing);
                
                for (let floor = 0; floor < numFloors; floor++) {
                    const y = floor * windowSpacing + windowSpacing / 2;
                    
                    // Front windows
                    const frontWindow = new THREE.Mesh(
                        new THREE.BoxGeometry(width * 0.9, windowHeight, 0.2),
                        this.getRandomWindowMaterial()
                    );
                    frontWindow.position.set(0, y, depth / 2 + 0.1);
                    module.add(frontWindow);
                    
                    // Side windows
                    const sideWindow1 = new THREE.Mesh(
                        new THREE.BoxGeometry(0.2, windowHeight, depth * 0.7),
                        this.getRandomWindowMaterial()
                    );
                    sideWindow1.position.set(width / 2 + 0.1, y, 0);
                    module.add(sideWindow1);
                    
                    const sideWindow2 = new THREE.Mesh(
                        new THREE.BoxGeometry(0.2, windowHeight, depth * 0.7),
                        this.getRandomWindowMaterial()
                    );
                    sideWindow2.position.set(-width / 2 - 0.1, y, 0);
                    module.add(sideWindow2);
                }
                break;
                
            case 'cantilever':
                // Dramatic overhang section
                const overhang = new THREE.Mesh(
                    new THREE.BoxGeometry(width * 1.5, height, depth),
                    this.materials.techPanel
                );
                overhang.position.y = height / 2;
                overhang.position.x = width * 0.3 * (Math.random() > 0.5 ? 1 : -1);
                module.add(overhang);
                
                // Support strut
                const strut = new THREE.Mesh(
                    new THREE.BoxGeometry(width * 0.2, height * 1.2, depth * 0.3),
                    this.materials.chrome
                );
                strut.position.y = height / 2;
                strut.position.x = -overhang.position.x * 0.3;
                strut.rotation.z = overhang.position.x > 0 ? -0.2 : 0.2;
                module.add(strut);
                break;
                
            case 'crown':
                // Top section with details
                const top = new THREE.Mesh(
                    new THREE.BoxGeometry(width * 0.8, height, depth * 0.8),
                    this.materials.darkMetal
                );
                top.position.y = height / 2;
                module.add(top);
                
                // Helipad or equipment
                if (Math.random() > 0.5) {
                    const pad = this.greebles.landingPad.clone();
                    pad.position.y = height;
                    pad.scale.setScalar(width / 15);
                    module.add(pad);
                } else {
                    // Equipment cluster
                    for (let i = 0; i < 3; i++) {
                        const antenna = this.greebles.antenna.clone();
                        antenna.position.set(
                            (Math.random() - 0.5) * width * 0.6,
                            height,
                            (Math.random() - 0.5) * depth * 0.6
                        );
                        antenna.scale.setScalar(0.5 + Math.random() * 0.5);
                        module.add(antenna);
                    }
                }
                break;
                
            case 'platform':
                // Horizontal platform element
                const platform = new THREE.Mesh(
                    new THREE.BoxGeometry(width * 2, height * 0.3, depth * 1.5),
                    this.materials.concrete
                );
                platform.position.y = height / 2;
                module.add(platform);
                
                // Edge lighting
                const edgeLight = new THREE.Mesh(
                    new THREE.BoxGeometry(width * 2.1, 0.1, depth * 1.6),
                    this.materials.warning
                );
                edgeLight.position.y = height / 2 + height * 0.16;
                module.add(edgeLight);
                break;
        }
        
        module.position.y = offset;
        return module;
    }
    
    /**
     * Get random window material for variety
     */
    getRandomWindowMaterial() {
        const rand = Math.random();
        if (rand < 0.6) return this.materials.windowGlow;
        if (rand < 0.8) return this.materials.windowOrange;
        return this.materials.windowRed;
    }
    
    /**
     * Generate a complete building
     */
    generateBuilding(style = 'megaTower') {
        const building = new THREE.Group();
        const styleConfig = this.buildingStyles[style] || this.buildingStyles.megaTower;
        
        const totalHeight = styleConfig.heightRange[0] + 
            Math.random() * (styleConfig.heightRange[1] - styleConfig.heightRange[0]);
        const baseWidth = styleConfig.widthRange[0] + 
            Math.random() * (styleConfig.widthRange[1] - styleConfig.widthRange[0]);
        const baseDepth = baseWidth * (0.6 + Math.random() * 0.8);
        
        let currentHeight = 0;
        
        // Foundation
        if (Math.random() > 0.3) {
            const foundationHeight = 5 + Math.random() * 10;
            const foundation = this.generateModule('foundation', {
                width: baseWidth,
                depth: baseDepth,
                height: foundationHeight,
                offset: currentHeight
            });
            building.add(foundation);
            currentHeight += foundationHeight;
        }
        
        // Main sections
        const numSections = 2 + Math.floor(Math.random() * 3);
        const sectionHeight = (totalHeight - currentHeight) / numSections;
        
        for (let i = 0; i < numSections; i++) {
            const sectionType = i === numSections - 1 ? 'crown' : 'core';
            const widthScale = 1 - (i * 0.1); // Slight taper
            
            const section = this.generateModule(sectionType, {
                width: baseWidth * widthScale,
                depth: baseDepth * widthScale,
                height: sectionHeight,
                offset: currentHeight
            });
            
            building.add(section);
            currentHeight += sectionHeight;
            
            // Add random cantilever
            if (i < numSections - 1 && Math.random() > 0.6) {
                const cantilever = this.generateModule('cantilever', {
                    width: baseWidth * widthScale * 0.6,
                    depth: baseDepth * widthScale * 0.8,
                    height: sectionHeight * 0.3,
                    offset: currentHeight - sectionHeight * 0.5
                });
                building.add(cantilever);
            }
        }
        
        // Add greebles
        this.addGreebles(building, baseWidth, baseDepth, totalHeight);
        
        return building;
    }
    
    /**
     * Add detail elements to building
     */
    addGreebles(building, width, depth, height) {
        // Side pipes
        if (Math.random() > 0.5) {
            const pipes = this.greebles.pipeCluster.clone();
            pipes.position.set(
                width / 2 + 1,
                height * (0.3 + Math.random() * 0.4),
                0
            );
            pipes.scale.y = height / 20;
            building.add(pipes);
        }
        
        // Vents
        const numVents = Math.floor(Math.random() * 4);
        for (let i = 0; i < numVents; i++) {
            const vent = this.greebles.vent.clone();
            vent.position.set(
                (Math.random() - 0.5) * width * 0.8,
                Math.random() * height,
                depth / 2
            );
            building.add(vent);
        }
    }
    
    /**
     * Place building instance at specific location with rotation
     */
    placeBuilding(position, rotation, buildingData) {
        const styles = Object.keys(this.buildingStyles);
        const style = styles[Math.floor(Math.random() * styles.length)];
        
        const building = this.generateBuilding(style);
        
        // Apply position and rotation
        building.position.copy(position);
        building.rotation.y = rotation;
        
        // Scale based on plot size if available
        if (buildingData && buildingData.dimensions) {
            const scaleFactor = Math.min(
                buildingData.dimensions.width / 40,
                buildingData.dimensions.depth / 40,
                1.5
            );
            building.scale.setScalar(scaleFactor);
        }
        
        // Add shadow casting
        building.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        
        this.buildingGroup.add(building);
        return building;
    }
    
    /**
     * Generate buildings for all debug tiles
     */
    populateDebugTiles(debugSystem) {
        if (!debugSystem || !debugSystem.enabled) {
            console.warn('Debug system not enabled');
            return;
        }
        
        const placementData = debugSystem.getAllPlacementData();
        let buildingsPlaced = 0;
        
        placementData.forEach((data) => {
            // Use the instance placement data we calculated
            if (data.instancePlacement) {
                const building = this.placeBuilding(
                    new THREE.Vector3(
                        data.instancePlacement.position.x,
                        data.instancePlacement.position.y,
                        data.instancePlacement.position.z
                    ),
                    data.instancePlacement.rotation,
                    data
                );
                buildingsPlaced++;
            }
        });
        
        console.log(`🏢 Placed ${buildingsPlaced} sci-fi buildings`);
    }
    
    /**
     * Clear all buildings
     */
    clearBuildings() {
        while (this.buildingGroup.children.length > 0) {
            const child = this.buildingGroup.children[0];
            this.buildingGroup.remove(child);
            
            // Dispose of geometries and materials
            child.traverse((node) => {
                if (node.geometry) node.geometry.dispose();
                if (node.material) {
                    if (Array.isArray(node.material)) {
                        node.material.forEach(mat => mat.dispose());
                    } else {
                        node.material.dispose();
                    }
                }
            });
        }
    }
    
    /**
     * Toggle visibility
     */
    toggle() {
        this.buildingGroup.visible = !this.buildingGroup.visible;
        return this.buildingGroup.visible;
    }
}

// Initialize the generator
window.initSciFiBuildingGenerator = function(scene) {
    return new SciFiBuildingGenerator(scene);
};

// ============================================================================
// PART 5: INSTANCED BUILDING SYSTEM
// ============================================================================

function createInstancedBuildingSystem(scene) {
    const buildingSystem = {
        // Storage
        buildings: [],
        buildingGroup: new THREE.Group(),
        // Remove buildingMeshes or make it optional
        
        // Instanced mesh properties
        instancedMeshes: new Map(),
        maxInstancesPerMesh: 5000,
        
        // Add flag to identify this as instanced system
        isInstanced: true,
        
        // Materials (reuse existing)
        materials: {
            residential: new THREE.MeshLambertMaterial({ color: 0x00FF00 }),
            commercial: new THREE.MeshLambertMaterial({ color: 0x32CD32 }),
            industrial: new THREE.MeshLambertMaterial({ color: 0x228B22 }),
            office: new THREE.MeshLambertMaterial({ color: 0x00FA9A }),
            generic: new THREE.MeshLambertMaterial({ color: 0x008000 })
        },
        
        // Culling
        cullingEnabled: true,
        frustum: new THREE.Frustum(),
        cameraMatrix: new THREE.Matrix4(),
        
        // Stats
        stats: {
            totalBuildings: 0,
            visibleBuildings: 0,
            culledBuildings: 0
        },
        
        init: function() {
            console.log("🏢 Initializing Instanced Building System");
            scene.add(this.buildingGroup);
            return this;
        },
        
        addBuildings: function(buildingData) {
            console.log(`Creating ${buildingData.length} instanced buildings...`);
            
            this.buildings = buildingData;
            this.stats.totalBuildings = buildingData.length;
            
            // Group buildings by approximate size
            const buildingsBySize = new Map();
            
            buildingData.forEach((building, index) => {
                if (!building.coords || building.coords.length < 3) return;
                
                const height = building.height || 20;
                const sizeKey = Math.ceil(height / 10) * 10; // Round to nearest 10m
                
                if (!buildingsBySize.has(sizeKey)) {
                    buildingsBySize.set(sizeKey, []);
                }
                
                buildingsBySize.get(sizeKey).push({ building, index });
            });
            
            // Create instanced mesh for each size group
            buildingsBySize.forEach((buildings, sizeKey) => {
                this.createInstancedMeshForGroup(buildings, sizeKey);
            });
            
            console.log('✅ Instanced buildings created');
            return this;
        },
        
        createInstancedMeshForGroup: function(buildingGroup, sizeKey) {
            const geometry = new THREE.BoxGeometry(1, 1, 1);
            const material = this.materials.generic.clone();
            
            // Add visibility support to material
            material.onBeforeCompile = (shader) => {
                shader.vertexShader = `
                    attribute float instanceVisibility;
                    ${shader.vertexShader}
                `.replace(
                    '#include <begin_vertex>',
                    `
                    #include <begin_vertex>
                    if (instanceVisibility < 0.5) {
                        transformed = vec3(0.0);
                    }
                    `
                );
            };
            
            const count = Math.min(buildingGroup.length, this.maxInstancesPerMesh);
            const mesh = new THREE.InstancedMesh(geometry, material, count);
            mesh.frustumCulled = false;
            
            // Set layers for the mesh
            mesh.layers.set(0); // MAIN_CAMERA_LAYER
            mesh.layers.enable(1); // OVERVIEW_CAMERA_LAYER
            
            // Add visibility attribute
            const visibility = new Float32Array(count);
            visibility.fill(1);
            mesh.geometry.setAttribute(
                'instanceVisibility',
                new THREE.InstancedBufferAttribute(visibility, 1)
            );
            
            // Store instance data
            const instances = [];
            
            buildingGroup.slice(0, count).forEach((item, idx) => {
                const building = item.building;
                
                // Calculate dimensions
                let minX = Infinity, maxX = -Infinity;
                let minZ = Infinity, maxZ = -Infinity;
                
                building.coords.forEach(coord => {
                    minX = Math.min(minX, coord.x);
                    maxX = Math.max(maxX, coord.x);
                    minZ = Math.min(minZ, coord.z);
                    maxZ = Math.max(maxZ, coord.z);
                });
                
                const width = maxX - minX;
                const depth = maxZ - minZ;
                const height = building.height || 20;
                
                // Create transform matrix
                const matrix = new THREE.Matrix4();
                const position = building.center.clone();
                position.y = height / 2;
                
                const scale = new THREE.Vector3(width, height, depth);
                matrix.compose(position, new THREE.Quaternion(), scale);
                
                mesh.setMatrixAt(idx, matrix);
                
                // Store instance info
                instances.push({
                    building: building,
                    index: idx,
                    center: position,
                    boundingSphere: new THREE.Sphere(position, Math.sqrt(width*width + height*height + depth*depth) / 2)
                });
            });
            
            mesh.instanceMatrix.needsUpdate = true;
            mesh.count = instances.length;
            
            // Store the instanced mesh
            this.instancedMeshes.set(sizeKey, {
                mesh: mesh,
                instances: instances,
                visibility: visibility
            });
            
            this.buildingGroup.add(mesh);
        },
        
        calculateBuildingBounds: function(coords) {
            let minX = Infinity, maxX = -Infinity;
            let minZ = Infinity, maxZ = -Infinity;
            
            coords.forEach(coord => {
                minX = Math.min(minX, coord.x);
                maxX = Math.max(maxX, coord.x);
                minZ = Math.min(minZ, coord.z);
                maxZ = Math.max(maxZ, coord.z);
            });
            
            return { 
                min: { x: minX, z: minZ }, 
                max: { x: maxX, z: maxZ } 
            };
        },
        
        update: function(camera) {
            if (!this.cullingEnabled) {
                this.stats.visibleBuildings = this.stats.totalBuildings;
                this.stats.culledBuildings = 0;
                return;
            }
            
            // Update frustum
            this.cameraMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            this.frustum.setFromProjectionMatrix(this.cameraMatrix);
            
            let visibleCount = 0;
            let culledCount = 0;
            
            // Update each instanced mesh group
            this.instancedMeshes.forEach((group) => {
                // Reset visibility
                group.visibility.fill(0);
                
                // Test each instance
                group.instances.forEach(instance => {
                    if (this.frustum.intersectsSphere(instance.boundingSphere)) {
                        group.visibility[instance.index] = 1;
                        visibleCount++;
                    } else {
                        culledCount++;
                    }
                });
                
                // Update GPU buffer
                group.mesh.geometry.attributes.instanceVisibility.needsUpdate = true;
            });
            
            this.stats.visibleBuildings = visibleCount;
            this.stats.culledBuildings = culledCount;
            
            this.updateStats();
        },
        
        // Compatibility methods
        toggle3DBuildings: function() {
            this.buildingGroup.visible = !this.buildingGroup.visible;
            console.log(`Buildings ${this.buildingGroup.visible ? 'shown' : 'hidden'}`);
            return this.buildingGroup.visible;
        },
        
        toggleCulling: function() {
            this.cullingEnabled = !this.cullingEnabled;
            console.log(`Frustum culling ${this.cullingEnabled ? 'enabled' : 'disabled'}`);
            return this.cullingEnabled;
        },
        
        updateStats: function() {
            const statsElement = document.getElementById('stats');
            if (statsElement) {
                const percentage = this.stats.totalBuildings > 0 ? 
                    Math.round((this.stats.culledBuildings / this.stats.totalBuildings) * 100) : 0;
                
                statsElement.innerHTML = `
                    Instanced Buildings: ${this.stats.visibleBuildings}/${this.stats.totalBuildings} rendered 
                    (${percentage}% culled)
                `;
            }
        },
        
        getStats: function() {
            return {
                totalBuildings: this.stats.totalBuildings,
                renderedBuildings: this.stats.visibleBuildings,
                activeBuildings: this.stats.visibleBuildings,
                culledByFrustum: this.stats.culledBuildings,
                culledByDistance: 0,
                culledByOcclusion: 0,
                system: 'Instanced Frustum Culling'
            };
        },
        
        getVisibleBuildings: function() {
            // Return empty array for now since this is used by debug systems
            return [];
        },
        
        logBuildingStats: function() {
            console.log('=== Instanced Building System ===');
            console.log(`Total Buildings: ${this.stats.totalBuildings}`);
            console.log(`Visible Buildings: ${this.stats.visibleBuildings}`);
            console.log(`Culled Buildings: ${this.stats.culledBuildings}`);
            console.log(`Instance Groups: ${this.instancedMeshes.size}`);
            console.log('=================================');
        }
    };
    
    return buildingSystem.init();
}

// ============================================================================
// GLOBAL EXPORTS
// ============================================================================

// Export all functions and classes
window.createFrustumBuildingSystem = createFrustumBuildingSystem;
window.integrateFrustumBuildingSystem = integrateFrustumBuildingSystem;
window.enhanceBuildingSystemWithOcclusion = enhanceBuildingSystemWithOcclusion;
window.initBuildingInstanceDebug = initBuildingInstanceDebug;
window.BuildingInstanceDebugSystem = BuildingInstanceDebugSystem;
window.SciFiBuildingGenerator = SciFiBuildingGenerator;
window.createInstancedBuildingSystem = createInstancedBuildingSystem;
