// frustum-culling.js - Enhanced Frustum Culling System with Dual Camera View

(function() {
    // Layers for selective rendering
    const MAIN_CAMERA_LAYER = 0;
    const OVERVIEW_CAMERA_LAYER = 1;
    const ALWAYS_VISIBLE_LAYER = 2;
    
    window.initEnhancedFrustumCulling = function(scene, mainCamera, renderer) {
        const frustumCullingSystem = {
            // Cameras
            mainCamera: mainCamera,
            overviewCamera: null,
            overviewRenderer: null,
            
            // Visualization elements
            frustumHelper: null,
            cameraModel: null,
            
            // State
            isDualViewEnabled: false,
            debugMode: false,
            
            // Settings
            cullingSettings: {
                enableFrustumCulling: true,
                showFrustum: false,
                showCameraModel: true,
                overviewShowAll: false
            },
            
            // Performance tracking
            performanceStats: {
                fps: 0,
                drawCalls: 0,
                triangles: 0,
                geometries: 0,
                textures: 0,
                lastTime: performance.now(),
                frames: 0
            },
            
            // Culling statistics
            cullingStats: {
                total: 0,
                frustumCulled: 0,
                visible: 0
            },
            
            // Building system reference
            buildingSystem: null,

            // Road system reference
            roadSystem: null,

            // Road culling system
            roadCullingSystem: null,

            // Initialize the system
            init: function() {
                console.log("🎯 Initializing Enhanced Frustum Culling System");

                // Set up cameras
                this.setupCameras();

                // Create visualization elements
                this.createCameraVisualizationModel();
                this.setupFrustumVisualization();

                // Set up UI controls
                this.setupCullingControls();

                // Set up performance monitoring
                this.setupPerformanceMonitoring();

                return this;
            },
            
            // Set up dual camera system
            setupCameras: function() {
                // Configure main camera layers
                this.mainCamera.layers.enable(MAIN_CAMERA_LAYER);
                this.mainCamera.layers.enable(ALWAYS_VISIBLE_LAYER);
                this.mainCamera.layers.disable(OVERVIEW_CAMERA_LAYER);
                
                // Create overview camera
                this.overviewCamera = new THREE.PerspectiveCamera(
                    75, 
                    (window.innerWidth * 0.3) / window.innerHeight, 
                    0.1, 
                    1000
                );
                this.overviewCamera.position.set(50, 100, 50);
                this.overviewCamera.lookAt(0, 0, 0);
                this.overviewCamera.layers.enableAll();
                
                // Create overview renderer
                this.overviewRenderer = new THREE.WebGLRenderer({ antialias: true });
                this.overviewRenderer.setSize(window.innerWidth * 0.3, window.innerHeight);
                this.overviewRenderer.shadowMap.enabled = true;
                this.overviewRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
                
                // Add overview renderer to DOM (initially hidden)
                document.getElementById('secondaryView').appendChild(this.overviewRenderer.domElement);
            },
            
            // Create camera visualization model for overview
            createCameraVisualizationModel: function() {
                // Camera model removed - no longer needed for cleaner visualization
                this.cameraModel = null;
            },
            
            // Set up frustum visualization
            setupFrustumVisualization: function() {
                this.frustumHelper = new THREE.CameraHelper(this.mainCamera);
                // Start with helper invisible until game actually starts
                this.frustumHelper.visible = false;
                this.frustumHelper.layers.set(ALWAYS_VISIBLE_LAYER);
                scene.add(this.frustumHelper);
            },
            
            // Set up UI controls
            setupCullingControls: function() {
                const self = this;
                
                // Frustum culling toggle
                const frustumToggle = document.getElementById('enableFrustumCulling');
                if (frustumToggle) {
                    frustumToggle.addEventListener('change', (e) => {
                        self.cullingSettings.enableFrustumCulling = e.target.checked;
                        if (self.buildingSystem && self.buildingSystem.toggleCulling) {
                            self.buildingSystem.toggleCulling();
                        }
                    });
                }
                
                // Remove occlusion culling checkbox since we're not using it
                const occlusionToggle = document.getElementById('enableOcclusionCulling');
                if (occlusionToggle && occlusionToggle.parentElement) {
                    occlusionToggle.parentElement.parentElement.style.display = 'none';
                }

                // Road culling toggle
                const roadCullingToggle = document.getElementById('enableRoadCulling');
                if (roadCullingToggle) {
                    roadCullingToggle.addEventListener('change', (e) => {
                        if (self.roadCullingSystem) {
                            self.roadCullingSystem.toggle();
                        }
                    });
                }

                // Road frustum culling toggle
                const roadFrustumToggle = document.getElementById('enableRoadFrustumCulling');
                if (roadFrustumToggle) {
                    roadFrustumToggle.addEventListener('change', (e) => {
                        if (self.roadCullingSystem) {
                            self.roadCullingSystem.toggleFrustum();
                        }
                    });
                }
                
                // Frustum visualization toggle
                const frustumVizToggle = document.getElementById('showFrustum');
                if (frustumVizToggle) {
                    frustumVizToggle.addEventListener('change', (e) => {
                        self.cullingSettings.showFrustum = e.target.checked;
                        if (self.frustumHelper) self.frustumHelper.visible = e.target.checked;
                    });
                }
                
                // Camera model toggle (hidden since camera model is removed)
                const cameraModelToggle = document.getElementById('showCameraModel');
                if (cameraModelToggle) {
                    // Hide the camera model toggle since we removed the camera model
                    if (cameraModelToggle.parentElement && cameraModelToggle.parentElement.parentElement) {
                        cameraModelToggle.parentElement.parentElement.style.display = 'none';
                    }
                }
                
                // Overview show all toggle
                const showAllToggle = document.getElementById('overviewShowAll');
                if (showAllToggle) {
                    showAllToggle.addEventListener('change', (e) => {
                        self.cullingSettings.overviewShowAll = e.target.checked;
                        self.updateOverviewLayers();
                    });
                }
            },
            
            // Update overview camera layers
            updateOverviewLayers: function() {
                if (this.cullingSettings.overviewShowAll) {
                    // Show all buildings in overview
                    this.overviewCamera.layers.enableAll();
                    
                    // Make all buildings visible to overview camera
                    if (this.buildingSystem && this.buildingSystem.buildingMeshes) {
                        this.buildingSystem.buildingMeshes.forEach(mesh => {
                            mesh.layers.enable(OVERVIEW_CAMERA_LAYER);
                        });
                    }
                } else {
                    // Show only what main camera sees
                    this.overviewCamera.layers.set(MAIN_CAMERA_LAYER);
                    this.overviewCamera.layers.enable(ALWAYS_VISIBLE_LAYER);
                }
            },
            
            // Set up performance monitoring
            setupPerformanceMonitoring: function() {
                const self = this;
                
                setInterval(() => {
                    const now = performance.now();
                    const delta = now - self.performanceStats.lastTime;
                    
                    if (delta >= 1000) {
                        self.performanceStats.fps = Math.round((self.performanceStats.frames * 1000) / delta);
                        self.performanceStats.frames = 0;
                        self.performanceStats.lastTime = now;
                        
                        self.updatePerformanceDisplay();
                    }
                }, 100);
            },
            
            // Update performance display
            updatePerformanceDisplay: function() {
                const info = renderer.info;
                
                // Helper function to get color class based on value and thresholds
                const getColorClass = function(value, goodThreshold, warningThreshold, inverted = false) {
                    if (inverted) {
                        // For metrics where lower is better (like draw calls)
                        if (value <= goodThreshold) return 'perf-good';
                        if (value <= warningThreshold) return 'perf-warning';
                        return 'perf-bad';
                    } else {
                        // For metrics where higher is better (like FPS)
                        if (value >= goodThreshold) return 'perf-good';
                        if (value >= warningThreshold) return 'perf-warning';
                        return 'perf-bad';
                    }
                };
                
                // Helper function to format large numbers
                const formatNumber = function(num) {
                    if (num >= 1000000) {
                        return (num / 1000000).toFixed(1) + 'M';
                    } else if (num >= 1000) {
                        return (num / 1000).toFixed(1) + 'K';
                    }
                    return num.toString();
                };
                
                // FPS (higher is better)
                const fpsElement = document.getElementById('fps');
                if (fpsElement) {
                    fpsElement.textContent = this.performanceStats.fps;
                    fpsElement.className = getColorClass(this.performanceStats.fps, 50, 30);
                }
                
                // Draw Calls (lower is better)
                const drawCallsElement = document.getElementById('drawCalls');
                if (drawCallsElement) {
                    const drawCalls = info.render.calls;
                    drawCallsElement.textContent = formatNumber(drawCalls);
                    drawCallsElement.className = getColorClass(drawCalls, 20, 50, true);
                }
                
                // Triangles (lower is better)
                const trianglesElement = document.getElementById('triangles');
                if (trianglesElement) {
                    const triangles = info.render.triangles;
                    trianglesElement.textContent = formatNumber(triangles);
                    trianglesElement.className = getColorClass(triangles, 20000, 50000, true);
                }
                
                // Geometries (lower is better)
                const geometriesElement = document.getElementById('geometries');
                if (geometriesElement) {
                    const geometries = info.memory.geometries;
                    geometriesElement.textContent = formatNumber(geometries);
                    geometriesElement.className = getColorClass(geometries, 2000, 5000, true);
                }
                
                // Textures (lower is better)
                const texturesElement = document.getElementById('textures');
                if (texturesElement) {
                    const textures = info.memory.textures;
                    texturesElement.textContent = textures;
                    texturesElement.className = getColorClass(textures, 10, 20, true);
                }
                
                // Culling Savings (higher is better)
                const savingsElement = document.getElementById('cullingSavings');
                if (savingsElement) {
                    const savingsPercent = this.cullingStats.total > 0 ? 
                        Math.round((this.cullingStats.frustumCulled / this.cullingStats.total) * 100) : 0;
                    savingsElement.textContent = savingsPercent + '%';
                    savingsElement.className = getColorClass(savingsPercent, 70, 50);
                }
            },
            
            // Register building system
            registerBuildings: function(buildingSystem) {
                this.buildingSystem = buildingSystem;

                // Check if it's an instanced building system
                if (buildingSystem.instancedMeshes) {
                    // Handle instanced meshes
                    buildingSystem.instancedMeshes.forEach((group) => {
                        if (group.mesh) {
                            group.mesh.layers.set(MAIN_CAMERA_LAYER);
                            group.mesh.layers.enable(OVERVIEW_CAMERA_LAYER);
                        }
                    });
                } else if (buildingSystem.buildingMeshes) {
                    // Handle regular meshes
                    buildingSystem.buildingMeshes.forEach((mesh) => {
                        // Check if it's an actual mesh object
                        if (mesh && mesh.layers) {
                            mesh.layers.set(MAIN_CAMERA_LAYER);
                            mesh.layers.enable(OVERVIEW_CAMERA_LAYER);
                        }
                    });
                }

                console.log("Building system registered with frustum culling");
            },

            // Register road system
            registerRoads: function(roadSystem) {
                if (!roadSystem) {
                    console.warn("No road system to register");
                    return;
                }
                
                this.roadSystem = roadSystem;

                // Set road meshes to appropriate layers
                if (roadSystem && roadSystem.roadMeshes) {
                    roadSystem.roadMeshes.forEach((mesh) => {
                        if (mesh && mesh.layers) {
                            mesh.layers.set(MAIN_CAMERA_LAYER);
                            mesh.layers.enable(OVERVIEW_CAMERA_LAYER);
                        }
                    });
                }

                // Initialize road culling system
                if (typeof RoadCullingSystem !== 'undefined') {
                    this.roadCullingSystem = new RoadCullingSystem(roadSystem, scene, this.mainCamera);
                    this.roadCullingSystem.initialize();
                    console.log("🛣️ Road culling system integrated");
                } else {
                    console.warn("RoadCullingSystem not available, road culling disabled");
                }

                console.log("Road system registered with frustum culling");
            },
            
            // Update culling statistics
            updateCullingVisualization: function() {
                let totalObjects = 0;
                let visibleObjects = 0;
                let frustumCulled = 0;

                // Get stats from building system
                if (this.buildingSystem && this.buildingSystem.getStats) {
                    const buildingStats = this.buildingSystem.getStats();
                    totalObjects += buildingStats.totalBuildings || 0;
                    visibleObjects += buildingStats.activeBuildings || buildingStats.renderedBuildings || 0;
                    frustumCulled += buildingStats.culledByFrustum || 0;
                }

                // Get stats from road system
                if (this.roadSystem && this.roadSystem.getStats) {
                    const roadStats = this.roadSystem.getStats();
                    totalObjects += roadStats.totalSegments || 0;
                    visibleObjects += roadStats.visibleSegments || 0;
                    frustumCulled += roadStats.culledSegments || 0;
                }

                // Get stats from road culling system if available
                if (this.roadCullingSystem && this.roadCullingSystem.getStats) {
                    const roadCullStats = this.roadCullingSystem.getStats();
                    totalObjects += roadCullStats.totalRoads || 0;
                    visibleObjects += roadCullStats.visibleRoads || 0;
                    frustumCulled += roadCullStats.culledRoads || 0;
                }

                this.cullingStats.total = totalObjects;
                this.cullingStats.visible = visibleObjects;
                this.cullingStats.frustumCulled = frustumCulled;

                // Update UI display
                const totalElement = document.getElementById('totalObjects');
                if (totalElement) totalElement.textContent = this.cullingStats.total;

                const frustumElement = document.getElementById('frustumCulled');
                if (frustumElement) frustumElement.textContent = this.cullingStats.frustumCulled;

                const occlusionElement = document.getElementById('occlusionCulled');
                if (occlusionElement) occlusionElement.textContent = '0'; // No occlusion culling

                const visibleElement = document.getElementById('visibleObjects');
                if (visibleElement) visibleElement.textContent = this.cullingStats.visible;

                // Update road culling stats
                const roadCulledElement = document.getElementById('roadCulled');
                if (roadCulledElement && this.roadCullingSystem) {
                    const roadStats = this.roadCullingSystem.getStats();
                    roadCulledElement.textContent = roadStats.culledRoads || 0;
                }

                const roadVisibleElement = document.getElementById('roadVisible');
                if (roadVisibleElement && this.roadCullingSystem) {
                    const roadStats = this.roadCullingSystem.getStats();
                    roadVisibleElement.textContent = roadStats.visibleRoads || 0;
                }

                const occludersElement = document.getElementById('activeOccluders');
                if (occludersElement) occludersElement.textContent = '0'; // No occlusion
            },
            
            // Update camera visualization
            updateCameraVisualization: function() {
                if (!this.isDualViewEnabled) return;
                
                try {
                    // Update overview camera to follow main camera at a distance
                    const offset = new THREE.Vector3(30, 50, 30);
                    this.overviewCamera.position.copy(this.mainCamera.position).add(offset);
                    this.overviewCamera.lookAt(this.mainCamera.position);
                } catch (error) {
                    console.warn('Camera visualization update error:', error);
                }
            },
            
            // Toggle dual view - REMOVED, functionality replaced with aerial camera toggle
            toggleDualView: function() {
                // Dual view functionality removed
                console.log('Dual view has been removed. Use Q to toggle aerial camera instead.');
            },
            
            // Toggle debug mode
            toggleDebugMode: function() {
                this.debugMode = !this.debugMode;
                
                if (this.debugMode) {
                    if (!this.isDualViewEnabled) {
                        this.toggleDualView();
                    }
                    console.log('🐛 Debug mode enabled');
                } else {
                    console.log('Debug mode disabled');
                }
            },
            
            // Update renderer size
            updateRendererSize: function() {
                // Always use full window size since dual view is removed
                renderer.setSize(window.innerWidth, window.innerHeight);
                this.mainCamera.aspect = window.innerWidth / window.innerHeight;
                this.mainCamera.updateProjectionMatrix();
            },
            
            // Handle window resize
            handleResize: function() {
                this.updateRendererSize();
                
                if (this.overviewRenderer && this.isDualViewEnabled) {
                    this.overviewCamera.aspect = (window.innerWidth * 0.3) / window.innerHeight;
                    this.overviewCamera.updateProjectionMatrix();
                    this.overviewRenderer.setSize(window.innerWidth * 0.3, window.innerHeight);
                }
            },
            
            // Update method called every frame
            update: function(delta) {
                // Ensure performanceStats exists
                if (!this.performanceStats) {
                    this.performanceStats = {
                        fps: 0,
                        drawCalls: 0,
                        triangles: 0,
                        geometries: 0,
                        textures: 0,
                        lastTime: performance.now(),
                        frames: 0
                    };
                }
                
                this.performanceStats.frames++;
                
                // Update frustum helper
                if (this.frustumHelper) {
                    this.frustumHelper.update();
                }
                
                // Update camera visualization
                if (this.isDualViewEnabled) {
                    // Dual view removed - no need to update camera visualization
                }
                
                // Update culling visualization
                this.updateCullingVisualization();
                
                // Perform frustum culling if enabled
                if (this.cullingSettings.enableFrustumCulling) {
                    this.performFrustumCulling();
                }
                
                // Update building visibility layers based on culling
                // Only update layers if the building system doesn't have its own culling logic
                if (this.buildingSystem && this.buildingSystem.buildingMeshes && !this.cullingSettings.overviewShowAll && 
                    (!this.buildingSystem.update || typeof this.buildingSystem.update !== 'function')) {
                    this.buildingSystem.buildingMeshes.forEach(mesh => {
                        if (mesh.visible) {
                            mesh.layers.enable(MAIN_CAMERA_LAYER);
                        } else {
                            mesh.layers.disable(MAIN_CAMERA_LAYER);
                        }
                    });
                }

                // Update road visibility layers based on culling
                // Only update layers if the road system doesn't have its own culling logic
                if (this.roadSystem && this.roadSystem.roadMeshes && !this.cullingSettings.overviewShowAll && 
                    (!this.roadSystem.update || typeof this.roadSystem.update !== 'function')) {
                    this.roadSystem.roadMeshes.forEach(mesh => {
                        if (mesh.visible) {
                            mesh.layers.enable(MAIN_CAMERA_LAYER);
                        } else {
                            mesh.layers.disable(MAIN_CAMERA_LAYER);
                        }
                    });
                }

                // Update road culling system (this will handle road visibility separately to avoid conflicts)
                if (this.roadCullingSystem) {
                    this.roadCullingSystem.update();
                }
            },

            // Perform actual frustum culling on buildings (roads are handled separately by roadCullingSystem to avoid conflicts)
            performFrustumCulling: function() {
                // Create frustum from camera
                const frustum = new THREE.Frustum();
                const cameraMatrix = new THREE.Matrix4();
                cameraMatrix.multiplyMatrices(
                    this.mainCamera.projectionMatrix,
                    this.mainCamera.matrixWorldInverse
                );
                frustum.setFromProjectionMatrix(cameraMatrix);

                // Cull buildings only (roads are handled by the dedicated road culling system to avoid conflicts)
                if (this.buildingSystem) {
                    if (this.buildingSystem.instancedMeshes) {
                        // Handle instanced meshes
                        this.buildingSystem.instancedMeshes.forEach(pool => {
                            if (pool.mesh && pool.mesh.instances) {
                                pool.mesh.instances.forEach(instance => {
                                    if (instance && instance.position) {
                                        const sphere = new THREE.Sphere(instance.position, 50); // Rough bounding sphere
                                        instance.visible = frustum.intersectsSphere(sphere);
                                    }
                                });
                            }
                        });
                    } else if (this.buildingSystem.buildingMeshes) {
                        // Handle regular meshes
                        this.buildingSystem.buildingMeshes.forEach(mesh => {
                            if (mesh && mesh.geometry) {
                                // Compute bounding sphere if not exists
                                if (!mesh.geometry.boundingSphere) {
                                    mesh.geometry.computeBoundingSphere();
                                }
                                
                                const sphere = mesh.geometry.boundingSphere;
                                if (sphere) {
                                    const worldCenter = sphere.center.clone();
                                    mesh.localToWorld(worldCenter);
                                    const testSphere = new THREE.Sphere(worldCenter, sphere.radius);
                                    mesh.visible = frustum.intersectsSphere(testSphere);
                                }
                            }
                        });
                    }
                }
            },
            
            // Render method
            render: function() {
                // Only render main view since dual view is removed
                renderer.render(scene, this.mainCamera);
            },
            
            // Log statistics
            logStats: function() {
                console.log('=== Frustum Culling Statistics ===');
                console.log(`Total Objects: ${this.cullingStats.total}`);
                console.log(`Visible Objects: ${this.cullingStats.visible}`);
                console.log(`Frustum Culled: ${this.cullingStats.frustumCulled}`);
                console.log(`FPS: ${this.performanceStats.fps}`);

                // Log detailed breakdown
                if (this.buildingSystem && this.buildingSystem.getStats) {
                    const buildingStats = this.buildingSystem.getStats();
                    console.log(`  Buildings: ${buildingStats.totalBuildings || 0} total, ${buildingStats.activeBuildings || buildingStats.renderedBuildings || 0} visible`);
                }
                if (this.roadSystem && this.roadSystem.getStats) {
                    const roadStats = this.roadSystem.getStats();
                    console.log(`  Roads: ${roadStats.totalSegments || 0} total, ${roadStats.visibleSegments || 0} visible`);
                }
                if (this.roadCullingSystem && this.roadCullingSystem.getStats) {
                    const roadCullStats = this.roadCullingSystem.getStats();
                    console.log(`  Road Culling: ${roadCullStats.totalRoads || 0} total, ${roadCullStats.visibleRoads || 0} visible, ${roadCullStats.cullingPercentage || 0}% culled`);
                }
                console.log('==================================');
            }
        };
        
        return frustumCullingSystem.init();
    };
})();