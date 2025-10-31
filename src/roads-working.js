// road-system-combined.js - Complete Road System with Integrated Culling
// Combines road creation, processing, and culling into a single system

function createRoadSystem(scene, coordinateSystem, camera) {
    const roadSystem = {
        // Main road group
        roadGroup: new THREE.Group(),
        lineGroup: new THREE.Group(),
        
        // Road data storage
        roads: [],
        roadMeshes: [],
        
        // Scene references
        scene: scene,
        camera: camera,
        
        // Materials
        materials: {
            road: new THREE.MeshStandardMaterial({
                color: 0x404040, // Dark grey
                roughness: 0.9,
                metalness: 0.1,
                side: THREE.DoubleSide
            })
        },
        
        // Enhanced culling configuration
        cullingSettings: {
            enabled: true,
            maxDistance: 500, // Cull roads beyond this distance
            frustumEnabled: true,
            updateInterval: 5,  // Update every N frames
            frameCounter: 0
        },

        // Debug settings
        debugPaused: false,
        
        // Culling support
        frustum: new THREE.Frustum(),
        cameraMatrix: new THREE.Matrix4(),
        
        // Combined stats
        stats: {
            // Road stats
            totalSegments: 0,
            visibleSegments: 0,
            culledSegments: 0,
            // Performance stats
            lastUpdateTime: 0,
            totalRoads: 0,
            visibleRoads: 0,
            culledRoads: 0
        },
        
        // Initialize
        init: function() {
            this.scene.add(this.roadGroup);
            this.scene.add(this.lineGroup);
            console.log("🛣️ Road system with culling initialized");
            return this;
        },
        
        // Process roads from OSM data
        processRoads: function(osmData) {
            console.log("Processing roads from OSM data...");
            
            if (!osmData || !osmData.elements || !Array.isArray(osmData.elements)) {
                console.error('Invalid OSM data provided to processRoads');
                return [];
            }
            
            const roads = [];
            const nodes = {};
            
            // Extract nodes
            osmData.elements.forEach(element => {
                if (element.type === "node") {
                    nodes[element.id] = {
                        lat: element.lat,
                        lon: element.lon
                    };
                }
            });
            
            // Process ways that are roads
            osmData.elements.forEach((element, index) => {
                if (!element || element.type !== "way" || !element.tags || !element.tags.highway) {
                    return;
                }
                
                // Skip certain types of paths
                if (element.tags.highway === "pedestrian" || 
                    element.tags.highway === "footway" || 
                    element.tags.highway === "path") {
                    return;
                }
                
                // Calculate road width
                const roadWidth = this.calculateRoadWidth(element.tags);
                
                const roadNodes = [];
                
                // Get nodes for this road
                element.nodes.forEach(nodeId => {
                    if (nodes[nodeId]) {
                        roadNodes.push(nodes[nodeId]);
                    }
                });
                
                // Only add if we have at least 2 nodes
                if (roadNodes.length >= 2 && element.tags) {
                    // Add road with 3D mesh
                    this.addRoad(roadNodes, element.tags, roadWidth);
                    
                    // Store road for reference
                    roads.push({
                        id: `road-${element.id || index}`,
                        info: element.tags,
                        name: element.tags.name || "",
                        width: roadWidth
                    });
                }
            });
            
            this.roads = roads;
            this.stats.totalSegments = this.roadMeshes.length;
            this.stats.totalRoads = this.roadMeshes.length;
            console.log(`✅ Processed ${roads.length} roads with ${this.roadMeshes.length} segments from OSM data`);
            return roads;
        },
        
        // Calculate road width from OSM tags
        calculateRoadWidth: function(tags) {
            if (!tags) {
                return 0.08; // Default width
            }
            
            // Default widths by road type (in scene units)
            const defaultRoadWidths = {
                motorway: 0.20,  // 20 meters / 100
                trunk: 0.18,     // 18 meters / 100
                primary: 0.15,   // 15 meters / 100
                secondary: 0.12, // 12 meters / 100
                tertiary: 0.10,  // 10 meters / 100
                residential: 0.08, // 8 meters / 100
                service: 0.06,   // 6 meters / 100
                unclassified: 0.08, // 8 meters / 100
            };
            
            let width;
            
            if (tags.width) {
                width = parseFloat(tags.width) / 100;
            } else if (tags.lanes && !isNaN(parseInt(tags.lanes))) {
                width = parseInt(tags.lanes) * 4.5 / 100;
            } else {
                width = defaultRoadWidths[tags.highway] || 0.08;
            }
            
            return width;
        },
        
        // Add a road - matches building coordinate system
        addRoad: function(data, info, roadWidth) {
            if (data.length < 2) return;
            
            if (!info) {
                console.warn('Road info is undefined, skipping road');
                return;
            }
            
            // Choose material
            const roadMaterial = this.materials.road;
            
            // Convert all road nodes to world coordinates
            const points = [];
            for (let i = 0; i < data.length; i++) {
                const node = data[i];
                
                if (!node.lat || !node.lon) continue;
                
                // Convert position using GPSRelativePosition function
                const pos = window.GPSRelativePosition(
                    [node.lon, node.lat], 
                    [coordinateSystem.centerLon, coordinateSystem.centerLat]
                );
                
                if (isNaN(pos[0]) || isNaN(pos[1])) {
                    console.warn('Invalid GPS position for road node:', node);
                    continue;
                }
                
                // Store as x,z coordinates to match buildings
                points.push({
                    x: pos[0],
                    z: pos[1]  // pos[1] is the z coordinate (north-south)
                });
            }
            
            if (points.length < 2) return;

            // Create road segments between points
            for (let i = 0; i < points.length - 1; i++) {
                const start = points[i];
                const end = points[i + 1];
                
                // Calculate segment properties
                const dx = end.x - start.x;
                const dz = end.z - start.z;
                const length = Math.sqrt(dx * dx + dz * dz);
                
                if (isNaN(length) || length <= 0) continue;
                
                const finalWidth = roadWidth * 100;
                if (isNaN(finalWidth) || finalWidth <= 0) continue;
                
                // Create shape in XZ plane
                const perpX = -dz / length * finalWidth / 2;
                const perpZ = dx / length * finalWidth / 2;
                
                const shape = new THREE.Shape();
                shape.moveTo(start.x - perpX, start.z - perpZ);
                shape.lineTo(start.x + perpX, start.z + perpZ);
                shape.lineTo(end.x + perpX, end.z + perpZ);
                shape.lineTo(end.x - perpX, end.z - perpZ);
                shape.lineTo(start.x - perpX, start.z - perpZ);
                
                // Create extruded geometry like buildings
                const roadGeometry = new THREE.ExtrudeGeometry(shape, {
                    steps: 1,
                    depth: 0.1, // Small extrusion height
                    bevelEnabled: false
                });
                
                const roadMesh = new THREE.Mesh(roadGeometry, roadMaterial);
                
                // Apply same rotation as buildings
                roadMesh.rotation.x = -Math.PI / 2; // Rotate to horizontal
                roadMesh.position.y = 0.02; // Slightly above ground
                
                // Enable shadows
                roadMesh.receiveShadow = true;
                
                // Store road info
                roadMesh.info = info;
                roadMesh.userData = {
                    type: 'road',
                    segmentIndex: this.roadMeshes.length
                };
                
                // Compute bounding sphere for culling
                roadGeometry.computeBoundingSphere();
                
                // Add to the road group
                this.roadGroup.add(roadMesh);
                this.roadMeshes.push(roadMesh);
            }
        },
        
        // Main update function that handles culling
        update: function(camera) {
            // Update camera reference if provided
            if (camera) {
                this.camera = camera;
            }

            // Skip update if debug paused
            if (this.debugPaused) {
                return;
            }

            // Use basic culling if camera not available
            if (!this.camera) {
                this.updateBasicCulling();
                return;
            }

            // Use enhanced culling with all features
            this.updateEnhancedCulling();
        },
        
        // Basic culling (backwards compatibility)
        updateBasicCulling: function() {
            if (!this.cullingSettings.enabled) {
                this.roadMeshes.forEach(mesh => {
                    mesh.visible = true;
                });
                this.stats.visibleSegments = this.roadMeshes.length;
                this.stats.culledSegments = 0;
                return;
            }
            
            // Without camera, just use basic frustum culling
            if (!this.camera) return;
            
            // Update frustum from camera
            this.cameraMatrix.multiplyMatrices(
                this.camera.projectionMatrix, 
                this.camera.matrixWorldInverse
            );
            this.frustum.setFromProjectionMatrix(this.cameraMatrix);
            
            let visibleCount = 0;
            let culledCount = 0;
            
            // Test each road segment
            this.roadMeshes.forEach(mesh => {
                if (mesh.geometry.boundingSphere) {
                    const center = mesh.geometry.boundingSphere.center.clone();
                    mesh.localToWorld(center);
                    
                    const sphere = new THREE.Sphere(center, mesh.geometry.boundingSphere.radius);
                    
                    if (this.frustum.intersectsSphere(sphere)) {
                        mesh.visible = true;
                        visibleCount++;
                    } else {
                        mesh.visible = false;
                        culledCount++;
                    }
                }
            });
            
            this.stats.visibleSegments = visibleCount;
            this.stats.culledSegments = culledCount;
        },
        
        // Enhanced culling with all features
        updateEnhancedCulling: function() {
            if (!this.cullingSettings.enabled) {
                // Show all roads if culling is disabled
                this.roadMeshes.forEach(mesh => {
                    mesh.visible = true;
                });
                this.stats.visibleRoads = this.stats.totalRoads;
                this.stats.culledRoads = 0;
                this.stats.visibleSegments = this.roadMeshes.length;
                this.stats.culledSegments = 0;
                return;
            }
            
            // Frame-based update throttling
            this.cullingSettings.frameCounter++;
            if (this.cullingSettings.frameCounter % this.cullingSettings.updateInterval !== 0) {
                return;
            }
            
            const startTime = performance.now();
            
            // Update frustum from camera
            this.cameraMatrix.multiplyMatrices(
                this.camera.projectionMatrix, 
                this.camera.matrixWorldInverse
            );
            this.frustum.setFromProjectionMatrix(this.cameraMatrix);
            
            let visibleCount = 0;
            let culledCount = 0;
            
            // Cull road segments with distance and frustum checks
            this.roadMeshes.forEach(mesh => {
                if (!mesh.geometry || !mesh.geometry.boundingSphere) {
                    mesh.visible = true;
                    visibleCount++;
                    return;
                }
                
                // Get world center of bounding sphere
                const center = mesh.geometry.boundingSphere.center.clone();
                mesh.localToWorld(center);
                
                // Distance culling
                const distance = this.camera.position.distanceTo(center);
                if (distance > this.cullingSettings.maxDistance) {
                    mesh.visible = false;
                    culledCount++;
                    return;
                }
                
                // Frustum culling
                if (this.cullingSettings.frustumEnabled) {
                    const sphere = new THREE.Sphere(center, mesh.geometry.boundingSphere.radius);
                    
                    if (this.frustum.intersectsSphere(sphere)) {
                        mesh.visible = true;
                        visibleCount++;
                    } else {
                        mesh.visible = false;
                        culledCount++;
                    }
                } else {
                    mesh.visible = true;
                    visibleCount++;
                }
            });
            
            // Update all stats
            this.stats.visibleRoads = visibleCount;
            this.stats.culledRoads = culledCount;
            this.stats.visibleSegments = visibleCount;
            this.stats.culledSegments = culledCount;
            this.stats.lastUpdateTime = performance.now() - startTime;
        },
        
        // Toggle culling on/off
        toggleCulling: function() {
            this.cullingSettings.enabled = !this.cullingSettings.enabled;
            console.log(`🛣️ Road culling ${this.cullingSettings.enabled ? 'ENABLED' : 'DISABLED'}`);
            
            // For backwards compatibility
            this.cullingEnabled = this.cullingSettings.enabled;
            
            return this.cullingSettings.enabled;
        },
        
        // Toggle frustum culling
        toggleFrustumCulling: function() {
            this.cullingSettings.frustumEnabled = !this.cullingSettings.frustumEnabled;
            console.log(`🛣️ Road frustum culling ${this.cullingSettings.frustumEnabled ? 'ENABLED' : 'DISABLED'}`);
            return this.cullingSettings.frustumEnabled;
        },
        
        // Set maximum culling distance
        setMaxCullingDistance: function(distance) {
            this.cullingSettings.maxDistance = distance;
            console.log(`🛣️ Road culling distance set to ${distance}m`);
        },
        
        // Set update interval
        setUpdateInterval: function(interval) {
            this.cullingSettings.updateInterval = interval;
            console.log(`🛣️ Road culling update interval set to every ${interval} frames`);
        },

        // Debug function to pause rendering
        pauseRendering: function() {
            this.debugPaused = true;
            console.log('🛣️ Road rendering paused for debugging');
            console.log('📊 Current stats:', this.getStats());
            console.log('🔍 Visible roads:', this.roadMeshes.filter(m => m.visible).length);
            console.log('🚫 Hidden roads:', this.roadMeshes.filter(m => !m.visible).length);
        },

        // Debug function to resume rendering
        resumeRendering: function() {
            this.debugPaused = false;
            console.log('🛣️ Road rendering resumed');
        },

        // Debug function to force single update
        forceUpdate: function() {
            console.log('🛣️ Forcing single road culling update...');
            this.updateEnhancedCulling();
            console.log('📊 Post-update stats:', this.getStats());
        },

        // Debug function to show visibility details
        debugVisibility: function() {
            console.log('🛣️ Road Visibility Debug:');
            this.roadMeshes.forEach((mesh, index) => {
                const distance = this.camera ? this.camera.position.distanceTo(mesh.position) : 'N/A';
                console.log(`  Road ${index}: visible=${mesh.visible}, distance=${distance.toFixed(1)}m`);
            });
        },
        
        // Get comprehensive stats
        getStats: function() {
            const percentage = this.stats.totalSegments > 0 ? 
                Math.round((this.stats.culledSegments / this.stats.totalSegments) * 100) : 0;
            
            return {
                // Basic stats
                totalSegments: this.stats.totalSegments,
                visibleSegments: this.stats.visibleSegments,
                culledSegments: this.stats.culledSegments,
                cullingPercentage: percentage,
                
                // Enhanced stats
                totalRoads: this.stats.totalRoads,
                visibleRoads: this.stats.visibleRoads,
                culledRoads: this.stats.culledRoads,
                updateTime: this.stats.lastUpdateTime ? this.stats.lastUpdateTime.toFixed(2) : '0.00',
                
                // Settings
                cullingEnabled: this.cullingSettings.enabled,
                frustumEnabled: this.cullingSettings.frustumEnabled,
                maxDistance: this.cullingSettings.maxDistance,
                updateInterval: this.cullingSettings.updateInterval
            };
        },
        
        // Log detailed stats
        logStats: function() {
            const stats = this.getStats();
            console.log('╔══════════════════════════════╗');
            console.log('║    Road Culling Statistics    ║');
            console.log('╠══════════════════════════════╣');
            console.log(`║ Total Segments: ${String(stats.totalSegments).padEnd(13)}║`);
            console.log(`║ Visible: ${String(stats.visibleSegments).padEnd(20)}║`);
            console.log(`║ Culled: ${String(stats.culledSegments + ' (' + stats.cullingPercentage + '%)').padEnd(21)}║`);
            console.log('╠══════════════════════════════╣');
            console.log(`║ Update Time: ${String(stats.updateTime + 'ms').padEnd(16)}║`);
            console.log(`║ Max Distance: ${String(stats.maxDistance + 'm').padEnd(15)}║`);
            console.log(`║ Update Rate: ${String('1/' + stats.updateInterval + ' frames').padEnd(16)}║`);
            console.log('╠══════════════════════════════╣');
            console.log(`║ Culling: ${String(stats.cullingEnabled ? 'ON' : 'OFF').padEnd(20)}║`);
            console.log(`║ Frustum: ${String(stats.frustumEnabled ? 'ON' : 'OFF').padEnd(20)}║`);
            console.log('╚══════════════════════════════╝');
        },
        
        // Utility function to get culling efficiency
        getCullingEfficiency: function() {
            const stats = this.getStats();
            return {
                efficiency: stats.cullingPercentage,
                memoryOptimized: stats.culledSegments > 0,
                performanceGain: Math.round(stats.cullingPercentage * 0.7) // Rough estimate
            };
        },
        
        // Clean up resources
        dispose: function() {
            // Dispose of geometries and materials
            this.roadMeshes.forEach(mesh => {
                if (mesh.geometry) mesh.geometry.dispose();
                if (mesh.material) mesh.material.dispose();
            });
            
            // Remove from scene
            this.scene.remove(this.roadGroup);
            this.scene.remove(this.lineGroup);
            
            // Clear arrays
            this.roadMeshes = [];
            this.roads = [];
            
            console.log('🛣️ Road system disposed');
        }
    };
    
    return roadSystem.init();
}

// Enhanced Road Culling System Class (optional standalone usage)
class RoadCullingSystem {
    constructor(roadSystem, scene, camera) {
        this.roadSystem = roadSystem;
        this.scene = scene;
        this.camera = camera || roadSystem.camera;
        
        console.log('🛣️ Standalone road culling system initialized');
    }
    
    initialize() {
        if (this.roadSystem.roadMeshes) {
            console.log(`🛣️ Culling system managing ${this.roadSystem.roadMeshes.length} road segments`);
        }
    }
    
    update() {
        // Delegate to road system's update method
        if (this.roadSystem && this.roadSystem.update) {
            this.roadSystem.update(this.camera);
        }
    }
    
    toggle() {
        if (this.roadSystem && this.roadSystem.toggleCulling) {
            return this.roadSystem.toggleCulling();
        }
        return false;
    }
    
    toggleFrustum() {
        if (this.roadSystem && this.roadSystem.toggleFrustumCulling) {
            return this.roadSystem.toggleFrustumCulling();
        }
        return false;
    }
    
    setMaxDistance(distance) {
        if (this.roadSystem && this.roadSystem.setMaxCullingDistance) {
            this.roadSystem.setMaxCullingDistance(distance);
        }
    }
    
    getStats() {
        if (this.roadSystem && this.roadSystem.getStats) {
            return this.roadSystem.getStats();
        }
        return {};
    }
    
    logStats() {
        if (this.roadSystem && this.roadSystem.logStats) {
            this.roadSystem.logStats();
        }
    }
}

// Export with multiple names for compatibility
window.createRoadSystem = createRoadSystem;
window.createCulledRoadSystem = createRoadSystem;
window.createSimpleMarkedRoadSystem = createRoadSystem;
window.createMarkedRoadSystem = createRoadSystem;
window.createAlignedRoadSystem = createRoadSystem;
window.createFixedRoadSystem = createRoadSystem;
window.createEnhancedRoadSystem = createRoadSystem;
window.createSimpleInstancedRoadSystem = createRoadSystem;
window.createInstancedRoadSystem = createRoadSystem;

// Export the culling system class
window.RoadCullingSystem = RoadCullingSystem;

// Also export as ES6 module if supported
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        createRoadSystem,
        RoadCullingSystem
    };
}

console.log('✅ Combined road system with integrated culling loaded');
console.log('📝 Usage: createRoadSystem(scene, coordinateSystem, camera)');
console.log('📝 Camera parameter is optional but enables enhanced culling features');
