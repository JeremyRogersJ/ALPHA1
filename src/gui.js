// gui.js - GUI and stats system for the 3D city visualization
function createGUIContainer(scene, camera, character, skySystem, buildingSystem) {
    const guiContainer = {
        gui: null,
        stats: null,
        panels: {},
        
        // Initialize GUI and Stats
        init: function() {
            // Initialize Stats (FPS counter)
            this.initStats();
            
            // Initialize GUI controls
            this.initGUI();
            
            return this;
        },
        
        // Initialize Stats.js for performance monitoring
        initStats: function() {
            // Create Stats instance
            if (typeof Stats !== 'undefined') {
                this.stats = new Stats();
                // Check if Stats object was created properly with dom property
                if (this.stats && this.stats.dom) {
                    this.stats.showPanel(0); // 0: fps, 1: ms, 2: mb
                    this.stats.dom.style.position = 'absolute';
                    this.stats.dom.style.top = '10px';
                    this.stats.dom.style.left = '10px';
                    this.stats.dom.style.zIndex = '100';
                    document.body.appendChild(this.stats.dom);
                } else {
                    console.warn('Stats.js loaded but dom property missing - performance monitoring disabled');
                    this.stats = null;
                }
            } else {
                console.warn('Stats.js not loaded - performance monitoring disabled');
            }
        },
        
        // Initialize GUI controls
        initGUI: function() {
            // Check if GUI library is available
            if (typeof GUI === 'undefined' && typeof lil === 'undefined') {
                console.warn('GUI library not loaded - controls disabled');
                return;
            }
            
            // Create GUI instance (handle both lil-gui and legacy dat.gui)
            const GUIConstructor = window.GUI || window.lil.GUI;
            this.gui = new GUIConstructor();
            
            // Sky controls
            if (skySystem && skySystem.effectController) {
                const skyFolder = this.gui.addFolder('Sky Settings');
                skyFolder.add(skySystem.effectController, 'turbidity', 0.0, 20.0, 0.1)
                    .onChange(() => skySystem.updateSky());
                skyFolder.add(skySystem.effectController, 'rayleigh', 0.0, 4, 0.001)
                    .onChange(() => skySystem.updateSky());
                skyFolder.add(skySystem.effectController, 'mieCoefficient', 0.0, 0.1, 0.001)
                    .onChange(() => skySystem.updateSky());
                skyFolder.add(skySystem.effectController, 'mieDirectionalG', 0.0, 1, 0.001)
                    .onChange(() => skySystem.updateSky());
                skyFolder.add(skySystem.effectController, 'elevation', -90, 90, 0.1)
                    .onChange(() => skySystem.updateSky());
                skyFolder.add(skySystem.effectController, 'azimuth', -180, 180, 0.1)
                    .onChange(() => skySystem.updateSky());
                skyFolder.add(skySystem.effectController, 'exposure', 0, 1, 0.001)
                    .onChange(() => skySystem.updateSky());
                skyFolder.open(); // Open by default
            }
            
            // Character controls
            if (character) {
                const characterFolder = this.gui.addFolder('Character');
                characterFolder.add(character.settings, 'showSkeleton')
                    .name('Show Skeleton')
                    .onChange((value) => {
                        character.toggleSkeleton();
                    });
                characterFolder.add(character.controls, 'walkVelocity', 0.5, 5, 0.1)
                    .name('Walk Speed');
                characterFolder.add(character.controls, 'runVelocity', 3, 15, 0.1)
                    .name('Run Speed');
                characterFolder.open(); // Open by default
            }
            
            // Building system controls
            if (buildingSystem) {
                const buildingFolder = this.gui.addFolder('Buildings');
                
                // Add toggle for buildings
                buildingFolder.add({ toggle: () => buildingSystem.toggle3DBuildings() }, 'toggle')
                    .name('Toggle Buildings');
                
                // If occlusion system exists, add its controls
                if (buildingSystem.toggleOcclusion) {
                    buildingFolder.add({ toggle: () => buildingSystem.toggleOcclusion() }, 'toggle')
                        .name('Toggle Occlusion');
                    
                    buildingFolder.add({ debug: () => buildingSystem.toggleDebugVisualization() }, 'debug')
                        .name('Debug Occluders');
                    
                    // Performance mode selector
                    if (buildingSystem.occlusion) {
                        const perfModes = { Auto: 'auto', Quality: 'quality', Performance: 'performance' };
                        buildingFolder.add(
                            buildingSystem.occlusion, 
                            'performanceMode', 
                            perfModes
                        ).name('Performance Mode').onChange((value) => {
                            buildingSystem.setOcclusionPerformanceMode(value);
                        });
                        
                        // Occluder count control
                        buildingFolder.add(buildingSystem.occlusion, 'maxOccluders', 10, 100, 5)
                            .name('Max Occluders')
                            .onChange(() => {
                                buildingSystem.occlusion.performanceMode = 'manual';
                            });
                    }
                }
                
                // Add stats display
                buildingFolder.add({ stats: () => buildingSystem.logBuildingStats() }, 'stats')
                    .name('Log Statistics');
                buildingFolder.open(); // Open by default
            }
            
            // Camera controls
            const cameraFolder = this.gui.addFolder('Camera');
            cameraFolder.add(camera, 'fov', 30, 120, 1)
                .name('Field of View')
                .onChange(() => camera.updateProjectionMatrix());
            cameraFolder.add(camera, 'near', 0.1, 10, 0.1)
                .name('Near Clip')
                .onChange(() => camera.updateProjectionMatrix());
            cameraFolder.add(camera, 'far', 100, 5000, 10)
                .name('Far Clip')
                .onChange(() => camera.updateProjectionMatrix());
            cameraFolder.open(); // Open by default
            
            // Ensure all folders are visible
            this.gui.open();
            
            // Position GUI
            this.gui.domElement.style.position = 'absolute';
            this.gui.domElement.style.top = '10px';
            this.gui.domElement.style.right = '10px';
            this.gui.domElement.style.zIndex = '1000'; // Ensure it's above other elements
            
            // Prevent GUI from capturing keyboard events
            this.gui.domElement.addEventListener('mouseenter', () => {
                // Don't prevent keyboard events, just blur any focused input
                const activeElement = document.activeElement;
                if (activeElement && activeElement.tagName === 'INPUT') {
                    activeElement.blur();
                }
            });
            
            // Blur any focused GUI inputs when clicking on the canvas
            document.addEventListener('click', (e) => {
                if (!this.gui.domElement.contains(e.target)) {
                    const activeElement = document.activeElement;
                    if (activeElement && activeElement.tagName === 'INPUT') {
                        activeElement.blur();
                    }
                }
            });
        },
        
        // Update stats
        update: function() {
            if (this.stats) {
                this.stats.update();
            }
        },
        
        // Show/hide GUI
        toggle: function() {
            if (this.gui) {
                this.gui.domElement.style.display = 
                    this.gui.domElement.style.display === 'none' ? 'block' : 'none';
            }
            if (this.stats) {
                this.stats.dom.style.display = 
                    this.stats.dom.style.display === 'none' ? 'block' : 'none';
            }
        }
    };
    
    return guiContainer.init();
}

// Initialize GUI after scene is set up
document.addEventListener('DOMContentLoaded', function() {
    // Wait a bit for other systems to initialize
    setTimeout(() => {
        if (typeof scene !== 'undefined' && typeof camera !== 'undefined') {
            // Get references to other systems if they exist
            const skySystem = window.skySystem || null;
            const character = window.character || null;
            const buildingSystem = window.buildingSystem || null;
            
            // Create GUI container
            window.guiContainer = createGUIContainer(scene, camera, character, skySystem, buildingSystem);
            console.log("GUI system initialized");
        }
    }, 1000);
});
